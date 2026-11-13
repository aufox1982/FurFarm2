# Шаг 4. Автозапуск после перезагрузки сервера: задача планировщика запускает 3-start-plem.ps1.
# Запуск: PowerShell от имени администратора, под учётной записью, в которой установлен Ubuntu (WSL).
#Requires -RunAsAdministrator
param([string]$Distro = 'Ubuntu-24.04', [string]$AppDir = '/opt/plem', [int]$Port = 8080)
$script = Join-Path $PSScriptRoot '3-start-plem.ps1'
$user = "$env:USERDOMAIN\$env:USERNAME"
$cred = Get-Credential -UserName $user -Message 'Пароль учётной записи для задачи автозапуска'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$script`" -Distro $Distro -AppDir $AppDir -Port $Port"
$trigger = New-ScheduledTaskTrigger -AtStartup
$trigger.Delay = 'PT1M'
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Minutes 15) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 2)
Register-ScheduledTask -TaskName 'Plem - start' -Action $action -Trigger $trigger -Settings $settings -RunLevel Highest `
  -User $user -Password $cred.GetNetworkCredential().Password -Force | Out-Null
Write-Host "Задача «Plem - start» создана: запуск через 1 минуту после старта сервера от имени $user"
