# public/logo.png(투명 배경의 검은 로고)로 앱 아이콘을 만든다.
# 어두운 정사각형 배경에 금색 로고를 가운데 놓는다. 로고를 바꾸면 다시 실행한다.
#   powershell -File scripts/make-icons.ps1
Add-Type -AssemblyName System.Drawing

$public = Join-Path $PSScriptRoot '..\public'
$logo = [Drawing.Image]::FromFile((Join-Path $public 'logo.png'))

function New-Icon([int]$size, [double]$logoRatio, [string]$name) {
  $bitmap = New-Object Drawing.Bitmap $size, $size
  $g = [Drawing.Graphics]::FromImage($bitmap)
  $g.SmoothingMode = 'HighQuality'
  $g.InterpolationMode = 'HighQualityBicubic'
  $g.PixelOffsetMode = 'HighQuality'
  $g.Clear([Drawing.Color]::FromArgb(255, 15, 15, 17))

  # 로고를 비율을 유지한 채 정사각형의 logoRatio만큼 차지하게 놓는다.
  $scale = [Math]::Min(($size * $logoRatio) / $logo.Width, ($size * $logoRatio) / $logo.Height)
  $w = [int]($logo.Width * $scale)
  $h = [int]($logo.Height * $scale)
  $rect = New-Object Drawing.Rectangle ([int](($size - $w) / 2)), ([int](($size - $h) / 2)), $w, $h

  # 검은 로고를 금색(#ddbd84)으로 칠한다. 투명도는 그대로 둔다.
  $matrix = New-Object Drawing.Imaging.ColorMatrix
  $matrix.Matrix00 = 0; $matrix.Matrix11 = 0; $matrix.Matrix22 = 0
  $matrix.Matrix40 = 221 / 255; $matrix.Matrix41 = 189 / 255; $matrix.Matrix42 = 132 / 255
  $attributes = New-Object Drawing.Imaging.ImageAttributes
  $attributes.SetColorMatrix($matrix)
  $g.DrawImage($logo, $rect, 0, 0, $logo.Width, $logo.Height, [Drawing.GraphicsUnit]::Pixel, $attributes)

  $bitmap.Save((Join-Path $public $name), [Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bitmap.Dispose()
  "$name ($size x $size)"
}

New-Icon 192 0.48 'icon-192.png'
New-Icon 512 0.48 'icon-512.png'
# 기기가 원형·둥근 사각형으로 잘라내는 아이콘. 로고를 가운데 안전 영역 안에 둔다.
New-Icon 512 0.38 'icon-maskable-512.png'
New-Icon 180 0.48 'apple-touch-icon.png'
$logo.Dispose()
