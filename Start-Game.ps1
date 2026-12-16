$ErrorActionPreference = 'Stop'
$projectRoot = $PSScriptRoot
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCommand) { throw 'Install Node.js to launch the Money Quest preview.' }
$port = 4173
$argumentLine = 'tools/serve-game.js {0}' -f $port
$server = $null
$url = 'http://127.0.0.1:{0}/' -f $port
try {
    $server = Start-Process -FilePath $nodeCommand.Source -ArgumentList $argumentLine -WorkingDirectory $projectRoot -WindowStyle Minimized -PassThru
    $response = $null
    for ($attempt = 0; $attempt -lt 20 -and -not $response; $attempt++) {
        if ($server.HasExited) { throw 'The local Node.js server stopped.' }
        try { $response = Invoke-WebRequest -Uri $url -Method Head -TimeoutSec 2 } catch { Start-Sleep -Milliseconds 250 }
    }
    if (-not $response) { throw 'The local game server did not respond.' }
    if ($response.StatusCode -ne 200) { throw 'The game server did not respond.' }
    Start-Process $url
    Write-Host ('Money Quest 3D opened in your browser: {0}' -f $url)
    Write-Host 'Close the minimized Money Quest Node window to stop the local server.'
} catch {
    $failure = $_.Exception.Message
    if ($server -and -not $server.HasExited) { Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue }
    throw ('Could not launch Money Quest: {0}' -f $failure)
}
