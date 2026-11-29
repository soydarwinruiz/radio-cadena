$ErrorActionPreference = 'Stop'
$url = 'http://127.0.0.1:18764/'
$server = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,18764)
$server.Start()
try {
    Start-Process $url
    Write-Host 'Radio Cadena - Mantenga abierta esta ventana durante la emision.'
    while ($true) {
        $client = $server.AcceptTcpClient()
        try {
            $client.ReceiveTimeout = 2000
            $stream = $client.GetStream()
            $reader = [IO.StreamReader]::new($stream)
            $request = $reader.ReadLine()
            while ($reader.ReadLine()) {}
            $path = ($request -split ' ')[1]
            $files = @{'/'='index.html'; '/radio.js'='radio.js'}
            if ($path -and $files.ContainsKey($path)) {
                $body = [IO.File]::ReadAllBytes((Join-Path $PSScriptRoot $files[$path]))
                $type = if ($path -eq '/') {'text/html'} else {'application/javascript'}
                $status = '200 OK'
            } else {
                $body = [byte[]]@()
                $type = 'text/plain'
                $status = '404 Not Found'
            }
            $header = [Text.Encoding]::ASCII.GetBytes("HTTP/1.1 $status`r`nContent-Type: $type; charset=utf-8`r`nContent-Length: $($body.Length)`r`nConnection: close`r`n`r`n")
            $stream.Write($header,0,$header.Length)
            $stream.Write($body,0,$body.Length)
        } catch { Write-Verbose $_ } finally { $client.Close() }
    }
} finally { $server.Stop() }
