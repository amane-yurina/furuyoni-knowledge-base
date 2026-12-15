param([switch]$Check,[switch]$NaEvents)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -AssemblyName System.Drawing
$root = (Resolve-Path "$PSScriptRoot/../..").Path
$task=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetGenericArguments().Count -eq 1
} | Select-Object -First 1
function Wait-PageTask($op,$type){
    $task.MakeGenericMethod($type).Invoke($null,@($op)).GetAwaiter().GetResult()
}
$action=[System.WindowsRuntimeSystemExtensions].GetMethod('AsTask',[type[]]@([Windows.Foundation.IAsyncAction,Windows.Foundation,ContentType=WindowsRuntime]))
$entries=@(@('saien','saien_rulebook'),@('shinmaku','furuyoni_rulebook'))
if($NaEvents){
    $entries=foreach($name in @('event_cardlist','event_cardlist_origins','event_record')){
        ,@($name,"bakafire.main.jp/furuyoni/na/dl/$name")
    }
}
foreach($entry in $entries){
    $source=(Resolve-Path "$root/../rawdata/$($entry[1]).pdf").Path
    $folder="$root/data/rules/basic/$($entry[0])-rulebook/revisions/r001"
    if($NaEvents){$folder="$root/data/tournament/NA/$($entry[0])"}
    [void][IO.Directory]::CreateDirectory($folder)
    $file=Wait-PageTask ([Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]::GetFileFromPathAsync($source)) ([Windows.Storage.StorageFile])
    $pdf=Wait-PageTask ([Windows.Data.Pdf.PdfDocument,Windows.Data.Pdf,ContentType=WindowsRuntime]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
    for($i=0;$i -lt $pdf.PageCount;$i++){
        $dest="$folder/page-$('{0:D2}' -f ($i+1)).jpg"
        if(!$Check -and (Test-Path -LiteralPath $dest)){continue}
        $page=$pdf.GetPage($i)
        $stream=[Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime]::new()
        $opts=[Windows.Data.Pdf.PdfPageRenderOptions,Windows.Data.Pdf,ContentType=WindowsRuntime]::new()
        $opts.DestinationWidth=1600
        if($NaEvents){$opts.DestinationWidth=2200}
        $action.Invoke($null,@($page.RenderToStreamAsync($stream,$opts))).Wait()
        $data=[IO.WindowsRuntimeStreamExtensions]::AsStream($stream)
        $data.Position=0
        $image=[Drawing.Image]::FromStream($data)
        if($Check){
            $buf=[IO.MemoryStream]::new()
            $image.Save($buf,[Drawing.Imaging.ImageFormat]::Jpeg)
            $buf.Position=0
            if((Get-FileHash -InputStream $buf).Hash -ne (Get-FileHash -LiteralPath $dest).Hash){throw "Mismatch $dest"}
            $buf.Dispose()
        }else{
            $image.Save($dest,[Drawing.Imaging.ImageFormat]::Jpeg)
        }
        $image.Dispose()
        $data.Dispose()
        $page.Dispose()
    }
    Write-Output "$source $($pdf.PageCount)"
}
