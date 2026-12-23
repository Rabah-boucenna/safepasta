# End-to-end test of the tray app. It runs inside its own window station, which
# has its own clipboard, so the clipboard of whoever runs the tests is untouched.
param([switch]$Inside, [string]$Log, [string]$App)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
function Write-Log($s) { if ($Inside) { Add-Content -Path $Log -Value $s -Encoding UTF8 } else { Write-Host $s } }
if (-not $Inside) {
  Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class Station {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct SI { public int cb; public string r, desktop, title; public int x, y, xs, ys, xc, yc, fill, flags; public short show, r2; public IntPtr r3, i, o, e; }
  [StructLayout(LayoutKind.Sequential)] struct PI { public IntPtr process, thread; public int pid, tid; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateWindowStation(string n, int f, uint a, IntPtr s);
  [DllImport("user32.dll", SetLastError = true)] static extern bool SetProcessWindowStation(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetProcessWindowStation();
  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateDesktop(string n, IntPtr d, IntPtr m, int f, uint a, IntPtr s);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcess(string app, string cmd, IntPtr a, IntPtr b, bool inherit, uint flags, IntPtr env, string dir, ref SI si, out PI pi);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetUserObjectInformation(IntPtr h, int i, System.Text.StringBuilder s, int n, out int need);
  [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h, uint ms);
  [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr h, out int code);
  [DllImport("kernel32.dll")] static extern bool TerminateProcess(IntPtr h, uint code);
  public static int Run(string cmd, string dir, uint ms) {
    // Only administrators may choose a name, so let Windows pick one.
    IntPtr old = GetProcessWindowStation(), ws = CreateWindowStation(null, 0, 0x000F037F, IntPtr.Zero);
    if (ws == IntPtr.Zero) throw new System.ComponentModel.Win32Exception();
    var sb = new System.Text.StringBuilder(256); int need;
    GetUserObjectInformation(ws, 2, sb, 512, out need);
    string name = sb.ToString();
    SetProcessWindowStation(ws);
    IntPtr desk = CreateDesktop("Default", IntPtr.Zero, IntPtr.Zero, 0, 0x000F01FF, IntPtr.Zero);
    int err = Marshal.GetLastWin32Error(); SetProcessWindowStation(old);
    if (desk == IntPtr.Zero) throw new System.ComponentModel.Win32Exception(err);
    var si = new SI { desktop = name + "\\Default" }; si.cb = Marshal.SizeOf(si); PI pi;
    if (!CreateProcess(null, cmd, IntPtr.Zero, IntPtr.Zero, false, 0x08000000, IntPtr.Zero, dir, ref si, out pi)) throw new System.ComponentModel.Win32Exception();
    if (WaitForSingleObject(pi.process, ms) != 0) { TerminateProcess(pi.process, 99); return 99; }
    int code; GetExitCodeProcess(pi.process, out code); return code;
  }
}
'@
  $Log = [IO.Path]::GetTempFileName()
  $extra = if ($App) { '-App "' + (Resolve-Path $App) + '"' } else { '' }
  # Windows gives all these sessions one shared clipboard per login, so take turns.
  $turn = New-Object Threading.Mutex $false, 'SafePastaTest'
  try { $null = $turn.WaitOne(100000) } catch [Threading.AbandonedMutexException] { }
  $code = [Station]::Run("powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Inside -Log `"$Log`" $extra", $root, 90000)
  $turn.ReleaseMutex()
  Get-Content $Log -Encoding UTF8; Remove-Item $Log
  exit $code
}

trap {
  if ($tray -and -not $tray.HasExited) { $tray.Kill() }
  if ($script:complaints -and $script:complaints.Wait(3000)) { Write-Log "the app said: $($script:complaints.Result)" }
  Write-Log "FAIL $_ $($_.InvocationInfo.PositionMessage)"
  exit 1
}
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -Namespace T -Name Win -MemberDefinition @'
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string t);
[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
public struct RECT { public int L, T, R, B; }
'@
$null = [T.Win]::SetProcessDPIAware()
$clip = [Windows.Forms.Clipboard]
function Wait-Until([scriptblock]$Test, [string]$What, [int]$Ms = 30000) {
  $sw = [Diagnostics.Stopwatch]::StartNew()
  while ($sw.ElapsedMilliseconds -lt $Ms) { try { if (& $Test) { Write-Log "ok $What ($($sw.ElapsedMilliseconds) ms)"; return } } catch { $last = $_ }; Start-Sleep -Milliseconds 100 }
  $on = try { $clip::GetDataObject().GetFormats() -join ', ' } catch { "$_" }
  throw "timed out: $What $last (on the clipboard: $on)"
}
# The plain commands first, with their own folder for remembered values.
$env:SAFEPASTA_HOME = Join-Path ([IO.Path]::GetTempPath()) "safepasta-e2e-$PID"
$sample = "caf" + [char]0xE9 + " a@b.co`r`npassword: hunter2"
$clip::SetText($sample)
# cmd keeps node's messages away from PowerShell, which treats them as errors.
cmd /c "node bin\safepasta.js 2>nul"
if ($clip::GetText() -notlike '*`[EMAIL_1`]*`[PASSWORD_1`]') { throw 'safepasta did not hide the clipboard' }
cmd /c "node bin\safepasta.js back 2>nul"
if ($clip::GetText() -cne $sample) { throw 'safepasta back did not restore the clipboard' }
Remove-Item -Recurse $env:SAFEPASTA_HOME
Write-Log 'ok the plain commands hide and restore the clipboard'

# With -App, test SafePasta.exe the way a double-click starts it.
$program = if ($App) { $App, '' } else { 'node', 'bin/safepasta.js start' }
$tray = New-Object Diagnostics.Process
$tray.StartInfo = New-Object Diagnostics.ProcessStartInfo $program[0], $program[1] -Property @{ WorkingDirectory = $root; UseShellExecute = $false; CreateNoWindow = $true; RedirectStandardError = $true }
$null = $tray.Start()
$script:complaints = $tray.StandardError.ReadToEndAsync()
$script:h = [IntPtr]::Zero
Wait-Until { $script:h = [T.Win]::FindWindow([NullString]::Value, 'SafePastaHotkeys'); $script:h -ne [IntPtr]::Zero } 'app started'
function Send-Hotkey([int]$Id) { $null = [T.Win]::PostMessage($script:h, 0x0312, [IntPtr]$Id, [IntPtr]::Zero) }

$original = "Sara sara@acme.io " + [char]0x0633 + [char]0x0627 + " " + [char]::ConvertFromUtf32(0x1F35D) + "`r`npassword: hunter2"
$clip::SetText($original); Send-Hotkey 1
Wait-Until { $clip::GetText() -like 'Sara `[EMAIL_1`]*password: `[PASSWORD_1`]' } 'text is hidden'
function Push-Undo {
  Start-Sleep -Milliseconds 250
  $w = [T.Win]::FindWindow([NullString]::Value, 'SafePasta')
  if ($w -eq [IntPtr]::Zero) { throw 'the card did not appear' }
  $r = New-Object T.Win+RECT; $null = [T.Win]::GetWindowRect($w, [ref]$r)
  $scale = ($r.R - $r.L) / 380
  # Undo sits at the bottom left of the text column.
  $at = [IntPtr](([int]($r.B - $r.T - 37 * $scale) -shl 16) -bor [int](100 * $scale))
  foreach ($m in 0x200, 0x201, 0x202) { $null = [T.Win]::PostMessage($w, $m, [IntPtr]::Zero, $at) }
}
Push-Undo
Wait-Until { $clip::GetText() -ceq $original } 'Undo brings the original text back'
Send-Hotkey 1
Wait-Until { $clip::GetText() -like '*`[PASSWORD_1`]' } 'text is hidden again'
Send-Hotkey 2
Wait-Until { $clip::GetText() -ceq $original } 'text is restored exactly'
if (-not $clip::ContainsData('ExcludeClipboardContentFromMonitorProcessing')) { throw 'restored text is not marked private' }
Write-Log 'ok restored text is kept out of clipboard history'

$b = New-Object Drawing.Bitmap 700, 120; $g = [Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::White)
# Pixels, not points, so the sample looks the same at every screen scaling.
$font = New-Object Drawing.Font 'Consolas', 19, ([Drawing.FontStyle]::Regular), ([Drawing.GraphicsUnit]::Pixel)
$g.DrawString('password: Tr0ub4dor-99', $font, [Drawing.Brushes]::Black, 20, 15)
$g.DrawString('Hello world this stays', $font, [Drawing.Brushes]::Black, 20, 65); $g.Dispose()
$clip::SetImage($b); Send-Hotkey 1
# The value sits near x=180, y=28; the second line must stay as it was.
Wait-Until { $i = [Drawing.Bitmap]$clip::GetImage(); (0..9 | Where-Object { $i.GetPixel(150 + 10 * $_, 28).GetBrightness() -lt 0.05 }).Count -eq 10 } 'screenshot is covered'
$i = [Drawing.Bitmap]$clip::GetImage()
Push-Undo
Wait-Until { ([Drawing.Bitmap]$clip::GetImage()).GetPixel(150, 40).GetBrightness() -gt 0.9 } 'Undo brings the original screenshot back'
for ($x = 0; $x -lt 700; $x += 3) { for ($y = 62; $y -lt 118; $y += 3) { if ($i.GetPixel($x, $y).ToArgb() -ne $b.GetPixel($x, $y).ToArgb()) { throw "changed a harmless line at $x,$y" } } }
Write-Log 'ok harmless line is untouched'
$second = [Diagnostics.Process]::Start((New-Object Diagnostics.ProcessStartInfo $program[0], $program[1] -Property @{ WorkingDirectory = $root; UseShellExecute = $false; CreateNoWindow = $true }))
if (-not $second.WaitForExit(25000)) { $second.Kill(); throw 'a second start did not close by itself' }
if ($second.ExitCode -ne 0) { throw "a second start failed with code $($second.ExitCode)" }
if ($tray.HasExited) { throw 'a second start closed the first app' }
Write-Log 'ok a second start says so and closes'
$tray.Kill()
Wait-Until { [T.Win]::FindWindow([NullString]::Value, 'SafePastaHotkeys') -eq [IntPtr]::Zero } 'helper closes when the app is killed'
exit 0
