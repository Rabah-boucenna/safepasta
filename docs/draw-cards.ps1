# Draws the app's cards into pictures, for the demo. Usage: draw-cards.ps1 <folder>
param([Parameter(Mandatory)][string]$Folder)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$source = Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot '../desktop/host.ps1')
$code = [regex]::Matches($source, "(?s)TypeDefinition @'\r?\n(.*?)\r?\n'@") | ForEach-Object { $_.Groups[1].Value } | Where-Object { $_ -match 'class SafePastaCard' }
Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition $code
[SafePastaCard]::SharpText()
$card = New-Object SafePastaCard
function Save-Card($Name, $Title, $Detail, [string[]]$Chips, $Picture, $Bad, $Undo) {
  $card.Draw($Title, $Detail, $Chips, $Picture, $Bad, $Undo).Save((Join-Path $Folder "$Name.png"))
}
$shot = [Drawing.Image]::FromFile((Join-Path $PSScriptRoot 'shot-after.png'))
Save-Card 'hidden' 'Safe to paste' '' @('2 passwords', '1 email', '1 phone', '1 IP address', '1 username') $null $false $true
Save-Card 'restored' 'Real values are back' '3 values restored in the text you copied.' @() $null $false $true
Save-Card 'screenshot' 'Screenshot covered' 'Give it a quick look before you send it.' @() $shot $false $true
Save-Card 'failed' 'That did not work' 'Your clipboard was not changed. This picture is too large to read.' @() $null $true $false
$shot.Dispose()
