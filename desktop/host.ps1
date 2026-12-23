# Windows side of SafePasta: clipboard, hotkeys, tray icon and text recognition,
# all with parts that ship with Windows. Every decision about WHAT to hide is
# made by the Node process on the other end of stdin/stdout (src/tray.js).
param(
  [ValidateSet('tray', 'image')][string]$Mode = 'tray',
  [string]$In, [string]$Out, [int]$ParentId = 0,
  [string]$CloakKey = 'M', [string]$RestoreKey = 'U'
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing, System.Windows.Forms, System.Runtime.WindowsRuntime
$utf8 = New-Object Text.UTF8Encoding $false
function ConvertTo-B64([string]$s) { [Convert]::ToBase64String($utf8.GetBytes($s)) }
function ConvertFrom-B64([string]$s) { $utf8.GetString([Convert]::FromBase64String($s)) }
function Send-Request([string[]]$Fields) {
  [Console]::Out.WriteLine($Fields -join "`t"); [Console]::Out.Flush()
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { [Environment]::Exit(0) }
  return , $line.Split("`t")
}

# --- Text recognition -------------------------------------------------------
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]
$asTask = [WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Wait-Async($Operation, [Type]$Type) {
  $task = $asTask.MakeGenericMethod($Type).Invoke($null, @($Operation))
  $null = $task.Wait(-1); $task.Result
}
function Get-Engine {
  # Keys and e-mail addresses are Latin text, so prefer English when installed.
  $en = [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | Where-Object { $_.LanguageTag -like 'en*' } | Select-Object -First 1
  if ($en) { return [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($en) }
  $e = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
  if (-not $e) { throw 'Windows has no text recognition language installed.' }
  $e
}

# Windows skips text it cannot read without saying so, and long keys are exactly
# what it cannot read. This finds text-shaped marks that no pass has read.
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System; using System.Collections.Generic; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices;
public static class SafePastaInk {
  // read: x, y, w, h of every recognised word. Returns x, y, w, h of unread text.
  public static float[] Unread(Bitmap bmp, float[] read) {
    int W = bmp.Width, H = bmp.Height;
    var data = bmp.LockBits(new Rectangle(0, 0, W, H), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
    var raw = new byte[data.Stride * H];
    Marshal.Copy(data.Scan0, raw, 0, raw.Length); int stride = data.Stride; bmp.UnlockBits(data);
    var lum = new int[W * H];
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { int p = y * stride + x * 3; lum[y * W + x] = (raw[p] * 29 + raw[p + 1] * 150 + raw[p + 2] * 77) >> 8; }
    // Ink = sharp changes in brightness.
    var ink = new bool[W * H];
    for (int y = 0; y < H - 1; y++) for (int x = 0; x < W - 1; x++) { int i = y * W + x; ink[i] = Math.Abs(lum[i] - lum[i + 1]) > 36 || Math.Abs(lum[i] - lum[i + W]) > 36; }
    // Long straight runs are borders and underlines, not letters.
    for (int y = 0; y < H; y++) for (int x = 0; x < W; ) { int e = x; while (e < W && ink[y * W + e]) e++; if (e - x > 60) for (int k = x; k < e; k++) ink[y * W + k] = false; x = Math.Max(e, x + 1); }
    for (int x = 0; x < W; x++) for (int y = 0; y < H; ) { int e = y; while (e < H && ink[e * W + x]) e++; if (e - y > 60) for (int k = y; k < e; k++) ink[k * W + x] = false; y = Math.Max(e, y + 1); }
    for (int b = 0; b + 3 < read.Length; b += 4) {
      int x0 = Math.Max(0, (int)read[b] - 2), y0 = Math.Max(0, (int)read[b + 1] - 3), x1 = Math.Min(W, (int)(read[b] + read[b + 2]) + 3), y1 = Math.Min(H, (int)(read[b + 1] + read[b + 3]) + 4);
      for (int y = y0; y < y1; y++) for (int x = x0; x < x1; x++) ink[y * W + x] = false;
    }
    // Join letters into runs, runs into blocks.
    var parent = new List<int>(); var box = new List<int[]>();
    Func<int, int> find = null; find = i => { while (parent[i] != i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    var rows = new List<int[]>[H];
    for (int y = 0; y < H; y++) {
      rows[y] = new List<int[]>(); int start = -1, last = -1, n = 0;
      for (int x = 0; x <= W; x++) {
        bool on = x < W && ink[y * W + x];
        if (on) { if (start < 0) { start = x; n = 0; } last = x; n++; }
        if (start >= 0 && (x == W || x - last > 14)) {
          int id = parent.Count; parent.Add(id); box.Add(new[] { start, y, last, y, n }); rows[y].Add(new[] { start, last, id }); start = -1;
        }
      }
      for (int up = 1; up <= 3 && y - up >= 0; up++) foreach (var a in rows[y]) foreach (var b in rows[y - up]) if (a[0] <= b[1] && b[0] <= a[1]) {
        int p = find(a[2]), q = find(b[2]); if (p == q) continue;
        parent[p] = q; var P = box[p]; var Q = box[q];
        Q[0] = Math.Min(P[0], Q[0]); Q[1] = Math.Min(P[1], Q[1]); Q[2] = Math.Max(P[2], Q[2]); Q[3] = Math.Max(P[3], Q[3]); Q[4] += P[4];
      }
    }
    var found = new List<float>();
    for (int i = 0; i < parent.Count; i++) if (parent[i] == i) {
      var b = box[i]; float w = b[2] - b[0] + 1, h = b[3] - b[1] + 1;
      // A line of text: letter height, clearly wider than tall, fairly dense.
      if (h >= 6 && h <= 90 && w >= 18 && w >= 1.8f * h && b[4] >= 0.1f * w * h) found.AddRange(new[] { (float)b[0], (float)b[1], w, h });
    }
    return found.ToArray();
  }
}
'@

function Read-Words([Drawing.Image]$Image, [double]$Scale) {
  $w = [int][Math]::Floor($Image.Width * $Scale); $h = [int][Math]::Floor($Image.Height * $Scale)
  $big = New-Object Drawing.Bitmap $w, $h
  $g = [Drawing.Graphics]::FromImage($big)
  $g.InterpolationMode = 'HighQualityBicubic'; $g.Clear([Drawing.Color]::White)
  $g.DrawImage($Image, 0, 0, $w, $h); $g.Dispose()
  $ms = New-Object IO.MemoryStream
  $big.Save($ms, [Drawing.Imaging.ImageFormat]::Bmp); $big.Dispose(); $ms.Position = 0
  $stream = [IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($ms)
  $decoder = Wait-Async ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $soft = Wait-Async ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $result = Wait-Async ($script:ocr.RecognizeAsync($soft)) ([Windows.Media.Ocr.OcrResult])
  $ms.Dispose()
  $result
}

# Returns a new bitmap with black bars, and how many places were covered.
function Protect-Image([Drawing.Image]$Image) {
  $longest = [Math]::Max($Image.Width, $Image.Height)
  $limit = [Windows.Media.Ocr.OcrEngine]::MaxImageDimension
  if ($longest -gt $limit) { throw "This picture is too large to read ($longest px, the limit is $limit)." }
  if (-not $script:ocr) { $script:ocr = Get-Engine }
  # A fresh bitmap carries no metadata.
  $safe = New-Object Drawing.Bitmap $Image.Width, $Image.Height, ([Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [Drawing.Graphics]::FromImage($safe)
  $g.Clear([Drawing.Color]::White)
  $g.DrawImage($Image, 0, 0, $Image.Width, $Image.Height)

  $inv = [Globalization.CultureInfo]::InvariantCulture
  $words = New-Object Collections.Generic.List[string]
  $read = New-Object Collections.Generic.List[single]
  $n = 0
  # Each size reads some words the others miss. Keep big screens under 50 MP.
  foreach ($scale in 1.0, 1.5, 2.0, 3.0) {
    if ($scale -gt 1 -and ($longest * $scale -gt $limit -or $Image.Width * $Image.Height * $scale * $scale -gt 50e6)) { continue }
    foreach ($line in (Read-Words $safe $scale).Lines) {
      foreach ($word in $line.Words) {
        $r = $word.BoundingRect
        $box = [single[]](($r.X / $scale), ($r.Y / $scale), ($r.Width / $scale), ($r.Height / $scale))
        $read.AddRange($box)
        $words.Add([string]::Format($inv, '{6},{0},{1:0.0},{2:0.0},{3:0.0},{4:0.0},{5}', $n, $box[0], $box[1], $box[2], $box[3], (ConvertTo-B64 $word.Text), ($scale * 10)))
      }
      $n++
    }
  }
  $marks = [SafePastaInk]::Unread($safe, $read.ToArray())
  $unread = for ($i = 0; $i -lt $marks.Length; $i += 4) { ($marks[$i..($i + 3)] | ForEach-Object { $_.ToString('0.0', $inv) }) -join ',' }
  $reply = Send-Request @('cover', ($words -join ';'), ($unread -join ';'))
  $bars = @($reply[1].Split(';') | Where-Object { $_ })
  foreach ($bar in $bars) {
    $x, $y, $w, $h = $bar.Split(',') | ForEach-Object { [single]::Parse($_, $inv) }
    $pad = [Math]::Max(3, [Math]::Min(8, $h * 0.25))
    # Solid black, because blur can be undone.
    $g.FillRectangle([Drawing.Brushes]::Black, ($x - $pad), ($y - $pad), ($w + 2 * $pad), ($h + 2 * $pad))
  }
  $g.Dispose()
  @{ Image = $safe; Count = $bars.Count; Words = $words.Count }
}

if ($Mode -eq 'image') {
  $source = [Drawing.Image]::FromFile($In)
  try { $r = Protect-Image $source; $r.Image.Save($Out, [Drawing.Imaging.ImageFormat]::Png) } finally { $source.Dispose() }
  [Console]::Out.WriteLine("done`t$($r.Count)`t$($r.Words)")
  exit 0
}

# --- Tray app ---------------------------------------------------------------
Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @'
using System; using System.Collections.Generic; using System.Drawing; using System.Drawing.Drawing2D; using System.Drawing.Text; using System.Runtime.InteropServices; using System.Windows.Forms;
// The card that slides in after each key press. It never takes the keyboard
// away from the program you are working in.
public class SafePastaCard : Form {
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern uint GetDpiForSystem();
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint flags);
  public static void SharpText() { try { SetProcessDPIAware(); } catch (EntryPointNotFoundException) { } }
  // Graphics.DpiX can be out of date here, so ask Windows (10 and later) first.
  static float Scaling(Graphics g) { try { return GetDpiForSystem() / 96f; } catch (EntryPointNotFoundException) { return g.DpiX / 96f; } }
  static readonly Color Tomato = Color.FromArgb(212, 42, 26), Pasta = Color.FromArgb(255, 197, 51), Ink = Color.FromArgb(43, 13, 18);
  readonly Timer life = new Timer { Interval = 5000 };
  string title = "", detail = ""; string[] chips = new string[0]; Image picture; bool bad, undo, hot; Rectangle undoBox, pictureBox; float dpi = 1;
  public event Action Undo;
  protected override bool ShowWithoutActivation { get { return true; } }
  protected override CreateParams CreateParams { get { var p = base.CreateParams; p.ExStyle |= 0x08000000 | 0x80 | 0x8; p.ClassStyle |= 0x20000; return p; } }
  public SafePastaCard() {
    FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; StartPosition = FormStartPosition.Manual; DoubleBuffered = true; Text = "SafePasta";
    life.Tick += delegate { if (!Bounds.Contains(Cursor.Position)) Dismiss(); };
  }
  void Dismiss() { life.Stop(); Hide(); if (picture != null) { picture.Dispose(); picture = null; } }
  Font F(string name, float px, FontStyle s) { return new Font(name, px * dpi, s, GraphicsUnit.Pixel); }
  int S(float v) { return (int)Math.Round(v * dpi); }
  void Fill(string title, string detail, string[] chips, Image shot, bool bad, bool undo) {
    if (picture != null) picture.Dispose();
    this.title = title; this.detail = detail; this.chips = chips; this.bad = bad; this.undo = undo; hot = false;
    picture = shot == null ? null : new Bitmap(shot);
    if (!IsHandleCreated) CreateHandle();
    using (var g = CreateGraphics()) { dpi = Scaling(g); Size = new Size(S(380), Arrange(g, false)); }
  }
  // The card as a picture, for the demo.
  public Bitmap Draw(string title, string detail, string[] chips, Image shot, bool bad, bool undo) {
    Fill(title, detail, chips, shot, bad, undo);
    var b = new Bitmap(Width, Height); using (var g = Graphics.FromImage(b)) OnPaint(new PaintEventArgs(g, new Rectangle(0, 0, Width, Height))); return b;
  }
  public void Pop(string title, string detail, string[] chips, Image shot, bool bad, bool undo) {
    Fill(title, detail, chips, shot, bad, undo);
    using (var p = Round(new Rectangle(0, 0, Width, Height), S(18))) { var old = Region; Region = new Region(p); if (old != null) old.Dispose(); }
    var area = Screen.FromPoint(Cursor.Position).WorkingArea;
    // Topmost, without activating.
    SetWindowPos(Handle, new IntPtr(-1), area.Right - Width - S(20), area.Bottom - Height - S(20), Width, Height, 0x0010);
    if (!Visible) Show(); Invalidate(); life.Stop(); life.Interval = bad ? 9000 : 5000; life.Start();
  }
  static GraphicsPath Round(Rectangle r, int d) {
    var p = new GraphicsPath(); d = Math.Min(d, Math.Min(r.Width, r.Height)); if (d < 1) d = 1;
    p.AddArc(r.X, r.Y, d, d, 180, 90); p.AddArc(r.Right - d, r.Y, d, d, 270, 90); p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90); p.AddArc(r.X, r.Bottom - d, d, d, 90, 90); p.CloseFigure(); return p;
  }
  // Measures, and paints when asked. Returns the height it needs.
  int Arrange(Graphics g, bool paint) {
    int left = S(82), right = S(380) - S(20), y = S(18);
    using (var head = F("Segoe UI Black", 19, FontStyle.Regular)) using (var body = F("Segoe UI", 14, FontStyle.Regular)) using (var strong = F("Segoe UI Semibold", 13.5f, FontStyle.Regular)) using (var white = new SolidBrush(Color.White)) using (var yellow = new SolidBrush(Pasta)) using (var ink = new SolidBrush(Ink)) {
      var t = g.MeasureString(title, head, right - left);
      if (paint) g.DrawString(title, head, white, new RectangleF(left, y, right - left, t.Height + 2));
      y += (int)Math.Ceiling(t.Height) + S(4);
      if (chips.Length > 0) {
        int x = left, h = S(26); y += S(4);
        foreach (var c in chips) {
          int w = (int)Math.Ceiling(g.MeasureString(c, strong).Width) + S(14);
          if (x + w > right && x > left) { x = left; y += h + S(6); }
          if (paint) { using (var p = Round(new Rectangle(x, y, w, h), S(12))) g.FillPath(ink, p); g.DrawString(c, strong, yellow, x + S(7), y + S(4)); }
          x += w + S(6);
        }
        y += h + S(8);
      }
      if (picture != null) {
        int w = right - left, h = Math.Min(S(150), Math.Max(S(24), (int)((long)w * picture.Height / Math.Max(1, picture.Width)))); w = Math.Min(w, Math.Max(S(24), (int)((long)h * picture.Width / Math.Max(1, picture.Height))));
        pictureBox = new Rectangle(left, y + S(4), w, h);
        if (paint) { g.InterpolationMode = InterpolationMode.HighQualityBicubic; g.DrawImage(picture, pictureBox); }
        y += h + S(12);
      }
      if (detail.Length > 0) {
        var d = g.MeasureString(detail, body, right - left);
        if (paint) g.DrawString(detail, body, white, new RectangleF(left, y, right - left, d.Height + 2));
        y += (int)Math.Ceiling(d.Height) + S(4);
      }
      if (undo) {
        int w = (int)Math.Ceiling(g.MeasureString("Undo", strong).Width) + S(28);
        undoBox = new Rectangle(left, y + S(6), w, S(34));
        if (paint) { using (var p = Round(undoBox, S(14))) using (var b = new SolidBrush(hot ? Color.White : Pasta)) g.FillPath(b, p); g.DrawString("Undo", strong, ink, undoBox.X + S(14), undoBox.Y + S(7)); }
        y += S(44);
      } else undoBox = Rectangle.Empty;
    }
    return Math.Max(y + S(16), S(92));
  }
  protected override void OnPaint(PaintEventArgs e) {
    var g = e.Graphics; g.SmoothingMode = SmoothingMode.AntiAlias; g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
    g.Clear(bad ? Ink : Tomato);
    // The mark: a yellow plate with a black bar, or an exclamation mark.
    int x = S(20), y = S(20), d = S(44);
    using (var a = new SolidBrush(bad ? Tomato : Pasta)) g.FillEllipse(a, x, y, d, d);
    if (bad) { g.FillRectangle(Brushes.White, x + S(20), y + S(9), S(5), S(16)); g.FillEllipse(Brushes.White, x + S(19), y + S(29), S(7), S(7)); }
    else using (var b = new SolidBrush(Ink)) g.FillRectangle(b, x + S(4), y + S(16), d - S(8), S(12));
    Arrange(g, true);
  }
  protected override void OnMouseMove(MouseEventArgs e) { bool h = undoBox.Contains(e.Location); Cursor = h ? Cursors.Hand : Cursors.Default; if (h != hot) { hot = h; Invalidate(undoBox); } base.OnMouseMove(e); }
  protected override void OnMouseUp(MouseEventArgs e) { base.OnMouseUp(e); bool u = undoBox.Contains(e.Location); Dismiss(); if (u && Undo != null) Undo(); }
}
public class SafePastaKeys : NativeWindow {
  [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h, int id, uint mod, uint vk);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string c, string t);
  public static bool Running() { return FindWindow(null, "SafePastaHotkeys") != IntPtr.Zero; }
  public event Action<int> Pressed;
  public SafePastaKeys() { CreateHandle(new CreateParams { Caption = "SafePastaHotkeys" }); }
  // 1 = Alt, 2 = Ctrl, 0x4000 = do not repeat while held
  public bool Add(int id, char key) { return RegisterHotKey(Handle, id, 0x4003, (uint)char.ToUpperInvariant(key)); }
  protected override void WndProc(ref Message m) {
    if (m.Msg == 0x0312 && Pressed != null) Pressed((int)m.WParam);
    base.WndProc(ref m);
  }
}
'@
$icon = New-Object Windows.Forms.NotifyIcon
$bmp = New-Object Drawing.Bitmap 32, 32
$g = [Drawing.Graphics]::FromImage($bmp)
$g.FillEllipse([Drawing.Brushes]::Gold, 1, 1, 30, 30); $g.FillRectangle([Drawing.Brushes]::Black, 3, 12, 26, 8); $g.Dispose()
$icon.Icon = [Drawing.Icon]::FromHandle($bmp.GetHicon())
[SafePastaCard]::SharpText()
$card = New-Object SafePastaCard
function Show-Card([string]$Title, [string]$Detail = '', [string[]]$Chips = @(), $Picture = $null, [switch]$Bad, [switch]$Undo) {
  $card.Pop($Title, $Detail, $Chips, $Picture, [bool]$Bad, [bool]$Undo)
}
# One tray app is enough. A second start only says so, then leaves.
if ([SafePastaKeys]::Running()) {
  $icon.Visible = $true
  Show-Card 'SafePasta is already running' 'Look for the yellow plate next to the clock.'
  $bye = New-Object Windows.Forms.Timer; $bye.Interval = 3000
  $bye.add_Tick({ [Windows.Forms.Application]::Exit() }); $bye.Start()
  [Windows.Forms.Application]::Run(); $icon.Visible = $false; exit 0
}
$keys = New-Object SafePastaKeys
# Another program may own a key already; take the next free one.
function Register-Key([int]$Id, [string]$Wanted, [string]$Others) {
  foreach ($k in ($Wanted + $Others).ToCharArray()) { if ($keys.Add($Id, $k)) { return [string]$k } }
  return ''
}
$asked = "$CloakKey,$RestoreKey"
$CloakKey = Register-Key 1 $CloakKey 'HJKP'
$RestoreKey = Register-Key 2 $RestoreKey 'YBGO'
$icon.Text = "SafePasta: Ctrl+Alt+$CloakKey hides, Ctrl+Alt+$RestoreKey restores"
# What the clipboard held before the last change, so Undo can put it back.
$script:before = $null
$card.add_Undo({
  Invoke-Safely {
    if ($script:before -is [string]) { Set-Text $script:before $true }
    elseif ($script:before) { [Windows.Forms.Clipboard]::SetDataObject($script:before, $true, 10, 50) }
    Show-Card 'Undone' 'Your clipboard is back to what you copied.'
  }
})

function Set-Text([string]$Text, [bool]$Private) {
  $data = New-Object Windows.Forms.DataObject
  $data.SetText($Text, 'UnicodeText')
  # Ask clipboard history and cloud sync not to keep restored real values.
  if ($Private) { $data.SetData('ExcludeClipboardContentFromMonitorProcessing', (New-Object IO.MemoryStream (, [byte[]](1, 0, 0, 0)))) }
  [Windows.Forms.Clipboard]::SetDataObject($data, $true, 10, 50)
}
# Another program may be using the clipboard for a moment. Returns text, a
# picture, or nothing when there is nothing usable on it.
function Read-Clipboard {
  for ($try = 1; ; $try++) {
    try {
      if ([Windows.Forms.Clipboard]::ContainsText()) { $got = [Windows.Forms.Clipboard]::GetText(); if ($got) { return $got } }
      elseif ([Windows.Forms.Clipboard]::ContainsImage()) { $got = [Windows.Forms.Clipboard]::GetImage(); if ($got) { return $got } }
      else { return }
    } catch { if ($try -ge 5) { throw } }
    if ($try -ge 5) { throw 'The clipboard is busy. Please try again.' }
    Start-Sleep -Milliseconds 100
  }
}
function Invoke-Cloak {
  $copied = Read-Clipboard
  if ($copied -is [string]) {
    $text = $copied
    $reply = Send-Request @('cloak', (ConvertTo-B64 $text))
    if ($reply[0] -eq 'ok') {
      Set-Text (ConvertFrom-B64 $reply[1]) $false
      $script:before = $text
      Show-Card 'Safe to paste' '' (ConvertFrom-B64 $reply[2]).Split("`n") -Undo
    } else { Show-Card 'Nothing to hide' 'I found nothing sensitive. Give it a quick look anyway.' }
  } elseif ($copied) {
    $image = $copied
    $r = Protect-Image $image
    if ($r.Count) {
      [Windows.Forms.Clipboard]::SetDataObject($r.Image, $true, 10, 50)
      if ($script:before -is [IDisposable]) { $script:before.Dispose() }
      $script:before = $image
      Show-Card 'Screenshot covered' 'Give it a quick look before you send it.' @() $r.Image -Undo
    } else { Show-Card 'Nothing to cover' 'I found nothing sensitive in this screenshot. Give it a quick look anyway.'; $image.Dispose() }
    $r.Image.Dispose()
  } else { Show-Card 'Nothing copied yet' "Copy some text or a screenshot, then press Ctrl+Alt+$CloakKey." }
}
function Invoke-Restore {
  $text = Read-Clipboard
  if ($text -isnot [string]) { Show-Card 'Nothing copied yet' "Copy the AI's answer first."; return }
  $reply = Send-Request @('restore', (ConvertTo-B64 $text))
  if ($reply[0] -eq 'ok') {
    Set-Text (ConvertFrom-B64 $reply[1]) $true
    $script:before = $text
    Show-Card 'Real values are back' (ConvertFrom-B64 $reply[2]) -Undo
  } else { Show-Card 'Nothing to restore' "I don't know any placeholders in this text." }
}
function Invoke-Safely([scriptblock]$Action) {
  try { & $Action } catch {
    # Say so loudly: the user must not believe a failed cloak worked.
    Show-Card 'That did not work' "Your clipboard was not changed. $($_.Exception.Message)" -Bad
    [Console]::Error.WriteLine($_.Exception.Message)
  }
}

$keys.add_Pressed({ param($id) if ($id -eq 1) { Invoke-Safely { Invoke-Cloak } } else { Invoke-Safely { Invoke-Restore } } })
$menu = New-Object Windows.Forms.ContextMenuStrip
$null = $menu.Items.Add("Hide secrets on clipboard`tCtrl+Alt+$CloakKey", $null, { Invoke-Safely { Invoke-Cloak } })
$null = $menu.Items.Add("Restore real values`tCtrl+Alt+$RestoreKey", $null, { Invoke-Safely { Invoke-Restore } })
$null = $menu.Items.Add('Forget remembered values', $null, { $null = Send-Request @('forget'); $script:before = $null; Show-Card 'Forgotten' 'SafePasta no longer remembers any values.' })
$null = $menu.Items.Add('Quit', $null, { [Windows.Forms.Application]::Exit() })
$icon.ContextMenuStrip = $menu
$timer = New-Object Windows.Forms.Timer
$timer.Interval = 3000
$timer.add_Tick({ if ($ParentId -and -not (Get-Process -Id $ParentId -ErrorAction SilentlyContinue)) { [Windows.Forms.Application]::Exit() } })
$timer.Start()
$icon.Visible = $true
$names = foreach ($k in $CloakKey, $RestoreKey) { if ($k) { "Ctrl+Alt+$k" } else { 'The tray icon' } }
Show-Card 'SafePasta is ready' "$($names[0]) hides what you copied.`n$($names[1]) puts the real values back."
[Console]::Out.WriteLine("ready`t$CloakKey`t$RestoreKey"); [Console]::Out.Flush()
# The first text recognition is slow because Windows loads it then. Do that now,
# so the first screenshot is quick. If it fails, the first real use will say why.
$warm = New-Object Windows.Forms.Timer; $warm.Interval = 300
$warm.add_Tick({
  $warm.Stop()
  try { $script:ocr = Get-Engine; $blank = New-Object Drawing.Bitmap 64, 64; $null = Read-Words $blank 1.0; $blank.Dispose() } catch { [Console]::Error.WriteLine($_.Exception.Message) }
})
$warm.Start()
[Windows.Forms.Application]::Run()
$icon.Visible = $false; $icon.Dispose()
