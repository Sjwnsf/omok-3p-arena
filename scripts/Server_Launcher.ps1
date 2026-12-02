$ErrorActionPreference = 'Continue'
try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    $Host.UI.RawUI.WindowTitle = '3인 특수 오목 - 통합 서버 런처'
} catch {}

$port = if ($env:OMOK_PORT) { $env:OMOK_PORT } else { '3000' }
$ngrokFixedUrl = if ($env:OMOK_NGROK_URL) { $env:OMOK_NGROK_URL.Trim() } else { '' }
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = if ($scriptDir) { Split-Path -Parent $scriptDir } else { $null }
if ($rootDir) { Set-Location -LiteralPath $rootDir }

function Read-LogShared([string]$path) {
    if (-not (Test-Path -LiteralPath $path)) { return '' }
    try {
        $fs = [System.IO.File]::Open($path, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
        try {
            $sr = New-Object System.IO.StreamReader($fs, [System.Text.Encoding]::UTF8)
            try { return $sr.ReadToEnd() } finally { $sr.Close() }
        } finally {
            $fs.Close()
        }
    } catch {
        return ''
    }
}

function Stop-ProcTree([int]$procId) {
    if ($procId -le 0) { return }
    try { & taskkill /PID $procId /T /F 2>&1 | Out-Null } catch {}
}

function Resolve-NgrokPath {
    $cmd = Get-Command 'ngrok' -ErrorAction SilentlyContinue
    if ($cmd -and $cmd.Source -and (Test-Path -LiteralPath $cmd.Source)) {
        return $cmd.Source
    }
    $winGetLink = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Links\ngrok.exe'
    if (Test-Path -LiteralPath $winGetLink) {
        return $winGetLink
    }
    $pkgRoot = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages'
    if (Test-Path -LiteralPath $pkgRoot) {
        $found = Get-ChildItem -Path $pkgRoot -Filter 'ngrok.exe' -Recurse -ErrorAction SilentlyContinue |
            Select-Object -First 1 -ExpandProperty FullName
        if ($found) { return $found }
    }
    return $null
}

function Test-LocalPortReady([string]$localPort, [int]$maxWaitSec = 8) {
    $deadline = (Get-Date).AddSeconds($maxWaitSec)
    while ((Get-Date) -lt $deadline) {
        try {
            $resp = Invoke-WebRequest -Uri "http://127.0.0.1:$localPort/" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
            if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 500) {
                return $true
            }
        } catch {}
        Start-Sleep -Milliseconds 300
    }
    return $false
}

function Test-TunnelReachable([string]$candidateUrl, [int]$maxWaitSec = 8, [hashtable]$headers = $null) {
    try {
        $hostName = ([uri]$candidateUrl).Host
    } catch {
        return $false
    }
    $deadline = (Get-Date).AddSeconds($maxWaitSec)
    while ((Get-Date) -lt $deadline) {
        $resolved = $null
        try {
            $resolved = Resolve-DnsName -Name $hostName -Server 1.1.1.1 -ErrorAction SilentlyContinue
        } catch {}
        if (-not $resolved) {
            try { $resolved = Resolve-DnsName -Name $hostName -Server 8.8.8.8 -ErrorAction SilentlyContinue } catch {}
        }
        $isLastAttempt = ((Get-Date).AddSeconds(1.2) -ge $deadline)
        if ($resolved -or $isLastAttempt) {
            if ($resolved) {
                try { & ipconfig /flushdns 2>&1 | Out-Null } catch {}
                Start-Sleep -Milliseconds 250
            }
            try {
                if ($headers -and $headers.Count -gt 0) {
                    $resp = Invoke-WebRequest -Uri $candidateUrl -Headers $headers -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
                } else {
                    $resp = Invoke-WebRequest -Uri $candidateUrl -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
                }
                if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 400) {
                    return $true
                }
            } catch {}
        }
        Start-Sleep -Seconds 1
    }
    return $false
}

if (-not (Get-Command 'node' -ErrorAction SilentlyContinue)) {
    Write-Host '[오류] Node.js가 설치되어 있지 않습니다.' -ForegroundColor Red
    exit 1
}

if (-not (Test-Path -LiteralPath 'node_modules')) {
    Write-Host '[안내] node_modules가 없어 npm install을 실행합니다...' -ForegroundColor Yellow
    & npm install
    if ($LASTEXITCODE -ne 0) { exit 1 }
}

$ngrokExe = Resolve-NgrokPath
$hasNgrok = [bool]$ngrokExe
$hasSsh = [bool](Get-Command 'ssh' -ErrorAction SilentlyContinue)
if (-not $hasNgrok -and -not $hasSsh) {
    Write-Host '[오류] ngrok과 ssh가 모두 설치되어 있지 않습니다.' -ForegroundColor Red
    Write-Host '터미널에 winget install --id Ngrok.Ngrok 를 입력해 설치해 주세요.' -ForegroundColor Gray
    exit 1
}

foreach ($f in @('tunnel_ngrok.log', 'tunnel_ssh.log', 'tunnel.log', '.omok_pids.tmp')) {
    if (Test-Path -LiteralPath $f) { Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue }
}

Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '  3인 특수 오목 로컬 서버 및 외부 터널을 여는 중...' -ForegroundColor White
Write-Host '============================================================' -ForegroundColor Cyan

$startedPids = New-Object System.Collections.Generic.List[int]
$askPassFile = $null

try {
    $nodeProc = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c node server.js' -WindowStyle Minimized -PassThru
    $startedPids.Add($nodeProc.Id)

    if (-not (Test-LocalPortReady $port 8)) {
        Write-Host "[오류] 로컬 게임 서버(포트 $port)가 응답하지 않습니다. 다른 창에서 이미 서버가 켜져 있는지 확인하세요." -ForegroundColor Red
        exit 1
    }

    $url = $null
    $kind = $null
    $ngrokFailReason = 'NGROK_NOT_FOUND'

    if ($hasNgrok) {
        if ($ngrokFixedUrl) {
            $ngrokArg = "/c `"`"$ngrokExe`" http $port --url $ngrokFixedUrl --log=stdout > tunnel_ngrok.log 2>&1`""
        } else {
            $ngrokArg = "/c `"`"$ngrokExe`" http $port --log=stdout > tunnel_ngrok.log 2>&1`""
        }
        $ngrokProc = Start-Process -FilePath 'cmd.exe' -ArgumentList $ngrokArg -WindowStyle Minimized -PassThru
        $ngrokReady = $false
        $ngrokCandidate = $null
        $ngrokErr = $null

        for ($i = 0; $i -lt 24; $i++) {
            Start-Sleep -Milliseconds 500
            $c = Read-LogShared 'tunnel_ngrok.log'
            if ($c -match 'ERR_NGROK_3200|ERR_NGROK_725|bandwidth|limit|quota|usage') {
                $ngrokErr = 'NGROK_QUOTA'
                break
            }
            if ($c -match 'ERR_NGROK_121') {
                $ngrokErr = 'NGROK_OLD_VERSION'
                break
            }
            if ($c -match 'ERR_NGROK_|lvl=crit|command failed') {
                $ngrokErr = 'NGROK_ERR'
                break
            }
            if ($ngrokFixedUrl) {
                if ($c -match 'started tunnel' -or $c -match [regex]::Escape("url=$ngrokFixedUrl")) {
                    $ngrokCandidate = $ngrokFixedUrl
                    $ngrokReady = $true
                    break
                }
            } elseif ($c -match 'url=(https://[^\s"]+)') {
                $ngrokCandidate = $Matches[1]
                $ngrokReady = $true
                break
            }
            if ($ngrokProc.HasExited) {
                Start-Sleep -Milliseconds 150
                $c2 = Read-LogShared 'tunnel_ngrok.log'
                if ($c2 -match 'ERR_NGROK_3200|ERR_NGROK_725|bandwidth|limit|quota|usage') {
                    $ngrokErr = 'NGROK_QUOTA'
                } elseif ($c2 -match 'ERR_NGROK_121') {
                    $ngrokErr = 'NGROK_OLD_VERSION'
                } else {
                    $ngrokErr = 'NGROK_EXIT'
                }
                break
            }
        }

        if ($ngrokReady -and $ngrokCandidate -and -not $ngrokErr) {
            if (Test-TunnelReachable $ngrokCandidate 10 @{ 'ngrok-skip-browser-warning' = '1' }) {
                $url = $ngrokCandidate
                $kind = if ($ngrokFixedUrl) { 'ngrok 고정 도메인' } else { 'ngrok 임시 도메인' }
                $startedPids.Add($ngrokProc.Id)
            } else {
                $ngrokErr = 'NGROK_UNREACHABLE'
            }
        }

        if (-not $url) {
            $ngrokFailReason = if ($ngrokErr) { $ngrokErr } else { 'NGROK_TIMEOUT' }
            Stop-ProcTree $ngrokProc.Id
        }
    }

    if (-not $url -and $hasSsh) {
        if ($ngrokFailReason -eq 'NGROK_NOT_FOUND') {
            Write-Host '[안내] ngrok 미설치 감지 - 대체 터널(Pinggy) 연결 중...' -ForegroundColor DarkYellow
        } elseif ($ngrokFailReason -eq 'NGROK_QUOTA') {
            Write-Host '[안내] ngrok 월 한도 초과/제한 감지 - 대체 터널(Pinggy) 연결 중...' -ForegroundColor DarkYellow
        } elseif ($ngrokFailReason -eq 'NGROK_OLD_VERSION') {
            Write-Host '[안내] ngrok 버전 구버전(ERR_NGROK_121) 감지 - 대체 터널(Pinggy) 연결 중...' -ForegroundColor DarkYellow
        } else {
            Write-Host "[안내] ngrok 연결 실패($ngrokFailReason) - 대체 터널(Pinggy) 연결 중..." -ForegroundColor DarkYellow
        }

        $askPassFile = Join-Path $env:TEMP ("omok_pinggy_askpass_{0}.cmd" -f $PID)
        [System.IO.File]::WriteAllText($askPassFile, "@echo.`r`n", [System.Text.Encoding]::ASCII)

        $prevAskPass = $env:SSH_ASKPASS
        $prevAskReq = $env:SSH_ASKPASS_REQUIRE
        $prevDisplay = $env:DISPLAY
        $env:SSH_ASKPASS = $askPassFile
        $env:SSH_ASKPASS_REQUIRE = 'force'
        $env:DISPLAY = '1'

        try {
            $sshCmd = "ssh -p 443 -T -o StrictHostKeyChecking=no -o UserKnownHostsFile=NUL -o ServerAliveInterval=30 -o ConnectTimeout=10 -R0:127.0.0.1:$port a.pinggy.io > tunnel_ssh.log 2>&1"
            $sshProc = Start-Process -FilePath 'cmd.exe' -ArgumentList "/c $sshCmd" -WindowStyle Minimized -PassThru
        } finally {
            if ($null -eq $prevAskPass) { Remove-Item Env:SSH_ASKPASS -ErrorAction SilentlyContinue } else { $env:SSH_ASKPASS = $prevAskPass }
            if ($null -eq $prevAskReq) { Remove-Item Env:SSH_ASKPASS_REQUIRE -ErrorAction SilentlyContinue } else { $env:SSH_ASKPASS_REQUIRE = $prevAskReq }
            if ($null -eq $prevDisplay) { Remove-Item Env:DISPLAY -ErrorAction SilentlyContinue } else { $env:DISPLAY = $prevDisplay }
        }

        $sshDone = $false
        for ($i = 0; $i -lt 30; $i++) {
            Start-Sleep -Milliseconds 500
            $c = Read-LogShared 'tunnel_ssh.log'
            if ($c -match 'https://[a-zA-Z0-9.-]+\.(?:pinggy-free\.link|pinggy\.link|free\.pinggy\.net)') {
                $pinggyCandidate = $Matches[0]
                if (Test-TunnelReachable $pinggyCandidate 10 @{ 'X-Pinggy-No-Screen' = '1' }) {
                    $url = $pinggyCandidate
                    $kind = 'Pinggy'
                    $startedPids.Add($sshProc.Id)
                    $sshDone = $true
                }
                break
            }
            if ($sshProc.HasExited) { break }
        }

        if (-not $sshDone) {
            Stop-ProcTree $sshProc.Id
        }
    }

    Write-Host ''
    Write-Host '============================================================' -ForegroundColor Cyan
    Write-Host '  [입장 주소 안내] 서버가 정상적으로 열렸습니다!' -ForegroundColor Green
    Write-Host '------------------------------------------------------------' -ForegroundColor Cyan
    Write-Host ("  1. 본인 접속 (로컬) : http://localhost:$port") -ForegroundColor White
    if ($url) {
        try { Set-Clipboard -Value $url } catch {}
        Write-Host ("  2. 친구 공유 (외부) : $url ($kind)") -ForegroundColor Yellow
        Write-Host '     -> 외부 입장 주소가 클립보드에 자동 복사되었습니다! (Ctrl+V)' -ForegroundColor Gray
    } else {
        Write-Host ("  2. 외부 터널 연결 실패 ($ngrokFailReason) - 로컬 접속만 가능") -ForegroundColor Red
        Write-Host '     -> 잠시 후 다시 실행하거나 tunnel_ngrok.log / tunnel_ssh.log 를 확인하세요.' -ForegroundColor DarkGray
    }
    Write-Host '============================================================' -ForegroundColor Cyan
    Write-Host ''

    if ($env:OMOK_TEST_MODE -ne '1') {
        try { Start-Process "http://localhost:$port" } catch {}
        Write-Host '[안내] 대국 종료 후 이 창에서 아무 키나 누르면 서버와 터널이 모두 종료됩니다.' -ForegroundColor White
        if ([Console]::IsInputRedirected) {
            Read-Host | Out-Null
        } else {
            $null = [Console]::ReadKey($true)
        }
    }
} finally {
    foreach ($pidToKill in $startedPids) {
        Stop-ProcTree $pidToKill
    }
    if ($askPassFile -and (Test-Path -LiteralPath $askPassFile)) {
        Remove-Item -LiteralPath $askPassFile -Force -ErrorAction SilentlyContinue
    }
    foreach ($f in @('tunnel_ngrok.log', 'tunnel_ssh.log', 'tunnel.log', '.omok_pids.tmp')) {
        if (Test-Path -LiteralPath $f) { Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue }
    }
    Write-Host '서버와 외부 터널이 안전하게 종료되었습니다.' -ForegroundColor Green
    if ($env:OMOK_TEST_MODE -ne '1') {
        Start-Sleep -Milliseconds 800
    }
}
