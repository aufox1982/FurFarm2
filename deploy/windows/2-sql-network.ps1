# Шаг 2. Сетевой доступ к экземпляру MASTERSAVVATEVO\MSSQLSERVER01 для контейнеров:
#   фиксированный TCP-порт, включённый TCP/IP, смешанная аутентификация, правило брандмауэра.
# Запуск: PowerShell от имени администратора.  Пример: .\2-sql-network.ps1 -Port 14330
# Скрипт перезапускает службу SQL Server — выполняйте в окно обслуживания.
#Requires -RunAsAdministrator
param([string]$Instance = 'MSSQLSERVER01', [int]$Port = 14330, [switch]$SkipMixedAuth)

$id = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Microsoft SQL Server\Instance Names\SQL').$Instance
if (-not $id) { throw "Экземпляр $Instance не найден" }
$root = "HKLM:\SOFTWARE\Microsoft\Microsoft SQL Server\$id\MSSQLServer"
Write-Host "Экземпляр $Instance ($id)"

Set-ItemProperty "$root\SuperSocketNetLib\Tcp" -Name Enabled -Value 1
Set-ItemProperty "$root\SuperSocketNetLib\Tcp\IPAll" -Name TcpDynamicPorts -Value ''
Set-ItemProperty "$root\SuperSocketNetLib\Tcp\IPAll" -Name TcpPort -Value "$Port"
Write-Host "TCP/IP включён, порт $Port"

if (-not $SkipMixedAuth) {
  Set-ItemProperty $root -Name LoginMode -Value 2
  Write-Host 'Включена смешанная аутентификация (SQL Server и Windows)'
}

if (-not (Get-NetFirewallRule -DisplayName "SQL $Instance TCP $Port" -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName "SQL $Instance TCP $Port" -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow -Profile Any | Out-Null
}
Write-Host 'Правило брандмауэра добавлено'

$svc = "MSSQL`$$Instance"
Restart-Service -Name $svc -Force
Write-Host "Служба $svc перезапущена. Проверка:"
Test-NetConnection -ComputerName 127.0.0.1 -Port $Port | Select-Object ComputerName, RemotePort, TcpTestSucceeded
