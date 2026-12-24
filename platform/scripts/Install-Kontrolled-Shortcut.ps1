# Run once to create a Kontrolled desktop shortcut with the website's K mark.
$ErrorActionPreference = "Stop"

$Launcher = Join-Path $PSScriptRoot "Start-Kontrolled.ps1"
$RepoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$LogoPng = Join-Path $RepoRoot "kontrolled-k-mark.png"
$IconDirectory = Join-Path $env:LOCALAPPDATA "Kontrolled"
$IconPath = Join-Path $IconDirectory "kontrolled-k-mark.ico"
$Desktop = [Environment]::GetFolderPath("Desktop")

if (-not (Test-Path $Launcher)) {
  throw "Kontrolled launcher not found: $Launcher"
}
if (-not (Test-Path $LogoPng)) {
  throw "Kontrolled website logo not found: $LogoPng"
}

# Windows shortcuts use .ico files. Build one from the exact PNG used by the website.
Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Path $IconDirectory -Force | Out-Null

$source = $null
$canvas = $null
$graphics = $null
$memory = $null
$writer = $null
try {
  $source = [System.Drawing.Image]::FromFile($LogoPng)
  $canvas = [System.Drawing.Bitmap]::new(256, 256)
  $graphics = [System.Drawing.Graphics]::FromImage($canvas)
  $graphics.Clear([System.Drawing.Color]::Transparent)
  $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

  $scale = [Math]::Min(256.0 / $source.Width, 256.0 / $source.Height)
  $width = [Math]::Max(1, [int][Math]::Round($source.Width * $scale))
  $height = [Math]::Max(1, [int][Math]::Round($source.Height * $scale))
  $left = [int][Math]::Floor((256 - $width) / 2)
  $top = [int][Math]::Floor((256 - $height) / 2)
  $graphics.DrawImage($source, $left, $top, $width, $height)

  $memory = New-Object System.IO.MemoryStream
  $canvas.Save($memory, [System.Drawing.Imaging.ImageFormat]::Png)
  $pngBytes = $memory.ToArray()

  # ICO header + one 256x256 PNG-backed image directory entry.
  $writer = [System.IO.BinaryWriter]::new([System.IO.File]::Create($IconPath))
  $writer.Write([UInt16]0)
  $writer.Write([UInt16]1)
  $writer.Write([UInt16]1)
  $writer.Write([Byte]0)
  $writer.Write([Byte]0)
  $writer.Write([Byte]0)
  $writer.Write([Byte]0)
  $writer.Write([UInt16]1)
  $writer.Write([UInt16]32)
  $writer.Write([UInt32]$pngBytes.Length)
  $writer.Write([UInt32]22)
  $writer.Write($pngBytes)
}
finally {
  if ($writer) { $writer.Dispose() }
  if ($memory) { $memory.Dispose() }
  if ($graphics) { $graphics.Dispose() }
  if ($canvas) { $canvas.Dispose() }
  if ($source) { $source.Dispose() }
}

$Shell = New-Object -ComObject WScript.Shell
$ShortcutPath = Join-Path $Desktop "Kontrolled.lnk"
$Shortcut = $Shell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = "powershell.exe"
$Shortcut.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Launcher`""
$Shortcut.WorkingDirectory = $RepoRoot
$Shortcut.Description = "Start Docker, n8n and Kontrolled Companion"
$Shortcut.IconLocation = "$IconPath,0"
$Shortcut.Save()

Write-Host "Created Kontrolled desktop shortcut with the website K logo."
Write-Host "Icon file: $IconPath"
