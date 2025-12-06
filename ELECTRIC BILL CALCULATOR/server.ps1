# Simple HTTP Server for Windows PowerShell
$Port = 8080
$Folder = "c:\Users\Administrator\Downloads\ELECTRIC BILL CALCULATOR"

# Change to project directory
Set-Location $Folder

# Create HTTP listener
$HttpListener = New-Object System.Net.HttpListener
$HttpListener.Prefixes.Add("http://localhost:$Port/")
$HttpListener.Start()

Write-Host "Server running at http://localhost:$Port/" -ForegroundColor Green
Write-Host "Press Ctrl+C to stop" -ForegroundColor Yellow

while ($HttpListener.IsListening) {
    try {
        $Context = $HttpListener.GetContext()
        $Request = $Context.Request
        $Response = $Context.Response
        
        # Get requested file path
        $FilePath = $Request.Url.LocalPath
        if ($FilePath -eq "/") { $FilePath = "/index.html" }
        
        $FullPath = Join-Path $Folder $FilePath.TrimStart("/")
        
        # Security: prevent directory traversal
        if (-not (Test-Path $FullPath) -or (Test-Path $FullPath -PathType Container)) {
            $Response.StatusCode = 404
            $Response.Close()
            continue
        }
        
        # Get MIME type
        $Ext = [System.IO.Path]::GetExtension($FullPath)
        $MimeTypes = @{
            ".html" = "text/html";
            ".css" = "text/css";
            ".js" = "application/javascript";
            ".json" = "application/json";
            ".png" = "image/png";
            ".jpg" = "image/jpeg";
            ".gif" = "image/gif";
            ".svg" = "image/svg+xml";
            ".woff" = "font/woff";
            ".woff2" = "font/woff2"
        }
        $ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "text/plain" }
        
        # Read and send file
        $FileContent = [System.IO.File]::ReadAllBytes($FullPath)
        $Response.ContentType = $ContentType
        $Response.ContentLength64 = $FileContent.Length
        $Response.OutputStream.Write($FileContent, 0, $FileContent.Length)
        $Response.Close()
        
        Write-Host "OK: $($Request.HttpMethod) $FilePath" -ForegroundColor Cyan
    }
    catch {
        Write-Host "Error: $_" -ForegroundColor Red
    }
}

$HttpListener.Stop()
