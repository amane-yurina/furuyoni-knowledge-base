param([int]$Start=0,[int]$Count=12,[int]$Width=350,[int]$Cols=4,[string]$Out,[string]$Mode='full')
Add-Type -AssemblyName System.Drawing
$base=Join-Path $PSScriptRoot '../../data/references/shinmaku-cards'
$a=[string[]](Get-ChildItem $base -Filter 'na_*.png' -Name)
[Array]::Sort($a,[StringComparer]::Ordinal)
$h=[int]($Width*860/620)
if($Mode -eq 'ids'){$h=40}
if($Mode -eq 'wide'){$h=[int]($Width*620/860)}
if($Mode -eq 'text'){$h=[int]($Width*0.49)}
$b=[Drawing.Bitmap]::new($Width*$Cols,$h*[Math]::Ceiling($Count/$Cols))
$g=[Drawing.Graphics]::FromImage($b)
$g.InterpolationMode='HighQualityBicubic'
for($j=0;$j -lt $Count;$j++){
 $img=[Drawing.Image]::FromFile((Join-Path $base $a[$Start+$j]))
 $rect=[Drawing.Rectangle]::new(($j%$Cols)*$Width,[Math]::Floor($j/$Cols)*$h,$Width,$h)
 if($Mode -eq 'ids'){$g.DrawImage($img,$rect,0,($img.Height-65),$img.Width,55,[Drawing.GraphicsUnit]::Pixel)}
 elseif($Mode -eq 'text'){$g.DrawImage($img,$rect,100,568,510,250,[Drawing.GraphicsUnit]::Pixel)}
 else{$g.DrawImage($img,$rect)}
 $img.Dispose()
}
$b.Save($Out,[Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$b.Dispose()