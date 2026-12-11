$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
$backendScript = Join-Path $root 'run-backend.cmd'
$frontendScript = Join-Path $root 'run-frontend.cmd'
$idea = $env:IDEA_EXE
if (-not $idea) { $idea = (Get-Command idea64.exe -ErrorAction SilentlyContinue).Source }
$siteUrl = 'http://localhost:5500/frontend/index.html'
$errorLog = Join-Path $root 'launcher-error.log'

function Test-LocalPort([int]$Port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $task = $client.ConnectAsync('127.0.0.1', $Port)
        return $task.Wait(500) -and $client.Connected
    } catch {
        return $false
    } finally {
        $client.Dispose()
    }
}

function Wait-LocalPort([int]$Port, [int]$Seconds = 25) {
    for ($i = 0; $i -lt $Seconds; $i++) {
        if (Test-LocalPort $Port) { return $true }
        Start-Sleep -Seconds 1
    }
    return $false
}

try {
    Set-Location $root

    if (-not (Test-LocalPort 8080)) {
        Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', ('"{0}"' -f $backendScript) -WorkingDirectory $root -WindowStyle Hidden
    }

    if (-not (Test-LocalPort 5500)) {
        Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', ('"{0}"' -f $frontendScript) -WorkingDirectory $root -WindowStyle Hidden
    }

    $backendReady = Wait-LocalPort 8080
    $frontendReady = Wait-LocalPort 5500

    if (-not $backendReady) {
        throw 'Backend failed to start. Port 8080 is not ready. Run run-backend.cmd to inspect the Maven output.'
    }
    if (-not $frontendReady) {
        throw 'Frontend failed to start. Port 5500 is not ready. Run run-frontend.cmd to inspect the frontend output.'
    }

    if ($idea -and (Test-Path -LiteralPath $idea)) {
        Start-Process -FilePath $idea -ArgumentList ('"{0}"' -f $root)
    }
    Start-Process $siteUrl
} catch {
    $message = "Campus Trade failed to start:`r`n$($_.Exception.Message)"
    $message | Set-Content -LiteralPath $errorLog -Encoding UTF8
    Add-Type -AssemblyName PresentationFramework
    [System.Windows.MessageBox]::Show($message, 'Campus Trade Launcher', 'OK', 'Error') | Out-Null
    exit 1
}
