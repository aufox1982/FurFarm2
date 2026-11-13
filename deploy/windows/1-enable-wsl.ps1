# Шаг 1. Включение WSL2 на Windows Server 2022/2025. Запуск: PowerShell от имени администратора.
#Requires -RunAsAdministrator
$build = [System.Environment]::OSVersion.Version.Build
$ubr = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion').UBR
Write-Host "Сборка Windows: $build.$ubr"
if ($build -lt 20348) { throw 'WSL2 нужен Windows Server 2022 или новее. Для Server 2019 используйте Linux-ВМ в Hyper-V (см. DEPLOY_WINDOWS.md).' }
if ($build -eq 20348 -and $ubr -lt 740) { throw 'Установите обновления Windows (нужна сборка 20348.740 или новее), затем запустите скрипт снова.' }

Enable-WindowsOptionalFeature -Online -FeatureName Microsoft-Windows-Subsystem-Linux -NoRestart | Out-Null
Enable-WindowsOptionalFeature -Online -FeatureName VirtualMachinePlatform -NoRestart | Out-Null
Write-Host 'Компоненты WSL и VirtualMachinePlatform включены.'
Write-Host 'Перезагрузите сервер, затем выполните:'
Write-Host '  wsl --update'
Write-Host '  wsl --set-default-version 2'
Write-Host '  wsl --install -d Ubuntu-24.04'
