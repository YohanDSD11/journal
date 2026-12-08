Add-Type -AssemblyName System.Drawing
$dir = Join-Path (Split-Path $PSScriptRoot -Parent) 'icons'
New-Item -ItemType Directory -Force $dir | Out-Null
$taupe = [System.Drawing.ColorTranslator]::FromHtml('#74655c')
$cream = [System.Drawing.ColorTranslator]::FromHtml('#f1eeeb')

function New-Icon($size, $path, $rounded, $scale) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAliasGridFit'
  $g.Clear([System.Drawing.Color]::Transparent)
  $brush = New-Object System.Drawing.SolidBrush $taupe
  if ($rounded) {
    $r = $size * 0.22
    $gp = New-Object System.Drawing.Drawing2D.GraphicsPath
    $gp.AddArc(0, 0, 2*$r, 2*$r, 180, 90); $gp.AddArc($size-2*$r, 0, 2*$r, 2*$r, 270, 90)
    $gp.AddArc($size-2*$r, $size-2*$r, 2*$r, 2*$r, 0, 90); $gp.AddArc(0, $size-2*$r, 2*$r, 2*$r, 90, 90)
    $gp.CloseFigure(); $g.FillPath($brush, $gp)
  } else { $g.FillRectangle($brush, 0, 0, $size, $size) }
  # cadre arrondi crème (comme les cartes de la maquette)
  $m = $size * (1 - $scale) / 2 + $size * 0.12 * $scale
  $w = $size - 2 * $m
  $pen = New-Object System.Drawing.Pen $cream, ([single]($size * 0.018))
  $rr = $w * 0.28
  $gp2 = New-Object System.Drawing.Drawing2D.GraphicsPath
  $gp2.AddArc($m, $m, 2*$rr, 2*$rr, 180, 90); $gp2.AddArc($m+$w-2*$rr, $m, 2*$rr, 2*$rr, 270, 90)
  $gp2.AddArc($m+$w-2*$rr, $m+$w-2*$rr, 2*$rr, 2*$rr, 0, 90); $gp2.AddArc($m, $m+$w-2*$rr, 2*$rr, 2*$rr, 90, 90)
  $gp2.CloseFigure(); $g.DrawPath($pen, $gp2)
  # lettre R
  $font = New-Object System.Drawing.Font 'Impact', ([single]($w * 0.62)), ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
  $sf = New-Object System.Drawing.StringFormat; $sf.Alignment = 'Center'; $sf.LineAlignment = 'Center'
  $rect = New-Object System.Drawing.RectangleF $m, ($m + $w * 0.02), $w, $w
  $g.DrawString('R', $font, (New-Object System.Drawing.SolidBrush $cream), $rect, $sf)
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}
New-Icon 192 (Join-Path $dir 'icon-192.png') $true 1.0
New-Icon 512 (Join-Path $dir 'icon-512.png') $true 1.0
New-Icon 512 (Join-Path $dir 'icon-maskable-512.png') $false 0.78
New-Icon 180 (Join-Path $dir 'apple-touch-icon.png') $false 1.0
Get-ChildItem $dir | Select-Object Name, Length

