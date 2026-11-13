# Шаг 3. Запуск приложения в WSL2 и публикация порта web в локальную сеть.
# Запуск: PowerShell от имени администратора (тот же пользователь, что устанавливал Ubuntu).
#   .\3-start-plem.ps1                    — запустить / обновить
#   .\3-start-plem.ps1 -Build             — пересобрать образы после обновления кода
#Requires -RunAsAdministrator
param([string]$Distro = 'Ubuntu-24.04', [string]$AppDir = '/opt/plem', [int]$Port = 8080, [switch]$Build)

$up = if ($Build) { 'docker compose up -d --build' } else { 'docker compose up -d' }
wsl -d $Distro -u root -- bash -lc "service docker status >/dev/null 2>&1 || service docker start; cd $AppDir && $up && docker compose ps"
if ($LASTEXITCODE -ne 0) { throw 'Не удалось запустить контейнеры — см. вывод выше' }

# WSL2 работает в NAT: пробрасываем порт Windows -> WSL, адрес WSL меняется после перезагрузки
$wslIp = (wsl -d $Distro -- hostname -I).Trim().Split(' ')[0]
netsh interface portproxy delete v4tov4 listenport=$Port listenaddress=0.0.0.0 2>$null | Out-Null
netsh interface portproxy add v4tov4 listenport=$Port listenaddress=0.0.0.0 connectport=$Port connectaddress=$wslIp | Out-Null
if (-not (Get-NetFirewallRule -DisplayName "Plem web $Port" -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName "Plem web $Port" -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow -Profile Domain,Private | Out-Null
}
Write-Host "WSL: $wslIp. Приложение: http://$(hostname):$Port  (и http://<IP сервера>:$Port)"
