# Резервная копия служебной базы (пользователи, параметры, отборы) в C:\plem-backup
param([string]$Distro = 'Ubuntu-24.04', [string]$AppDir = '/opt/plem', [string]$Target = 'C:\plem-backup')
New-Item -ItemType Directory -Force -Path $Target | Out-Null
$file = Join-Path $Target ("plem_app_{0:yyyyMMdd_HHmm}.sql" -f (Get-Date))
wsl -d $Distro -u root -- bash -lc "cd $AppDir && docker compose exec -T db pg_dump -U plem plem_app" | Out-File -Encoding utf8 $file
Write-Host "Сохранено: $file"
