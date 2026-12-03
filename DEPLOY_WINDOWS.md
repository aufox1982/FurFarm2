# Развёртывание на Windows Server рядом с MASTERSAVVATEVO\MSSQLSERVER01

Приложение состоит из трёх Linux-контейнеров: `web` (nginx + web-клиент, он же отдаёт `/api`), `server` (Node.js API) и `db` (PostgreSQL — служебная база). Учётная база **farm_data** остаётся в установленном SQL Server, контейнеры подключаются к нему по сети.

```
Windows Server
├─ SQL Server MASTERSAVVATEVO\MSSQLSERVER01  ── farm_data  (порт 14330)
└─ WSL2 · Ubuntu · Docker Engine
     ├─ web    :8080  ← браузеры и телефоны в локальной сети
     ├─ server :4000  (внутри Docker) ──► SQL Server по IP сервера
     └─ db     PostgreSQL (том pgdata)
```

Docker Desktop на Windows Server официально не поддерживается, поэтому Linux-контейнеры запускаются через **WSL2 + Docker Engine в Ubuntu** — так Microsoft рекомендует запускать Linux-контейнеры на Windows Server 2022.

## 0. Требования

- Windows Server **2022** (сборка 20348.740 или новее) или **2025**. Для Server 2019 — см. раздел «Если Windows Server 2019».
- Аппаратная виртуализация. Если сам сервер — виртуальная машина, на хосте нужна вложенная виртуализация (Hyper-V: `Set-VMProcessor -VMName <ВМ> -ExposeVirtualizationExtensions $true`).
- 4 ГБ свободной памяти и 10 ГБ на диске.
- На время установки и сборки — доступ в интернет к `download.docker.com`, Docker Hub и `registry.npmjs.org`.
- Права администратора Windows и администратора SQL Server.

Скрипты лежат в папке `deploy`. PowerShell запускайте **от имени администратора**; если скрипты блокируются: `Set-ExecutionPolicy -Scope Process Bypass`.

## 1. WSL2 и Ubuntu

```powershell
cd C:\plem\deploy\windows
.\1-enable-wsl.ps1          # включит компоненты WSL и VirtualMachinePlatform
Restart-Computer
```

После перезагрузки:

```powershell
wsl --update
wsl --set-default-version 2
wsl --install -d Ubuntu-24.04     # задайте имя и пароль пользователя Ubuntu
```

Ограничьте память WSL (необязательно, рекомендуется): создайте `%USERPROFILE%\.wslconfig`:

```ini
[wsl2]
memory=4GB
```

## 2. Docker Engine в Ubuntu

Скопируйте папку проекта на сервер в `C:\plem` (архив или `git clone`), затем в Ubuntu:

```bash
sudo bash /mnt/c/plem/deploy/wsl/install-docker.sh
```

В PowerShell: `wsl --shutdown`, снова откройте Ubuntu и проверьте `docker run --rm hello-world`.

## 3. Доступ к SQL Server для контейнеров

Именованный экземпляр `MSSQLSERVER01` по умолчанию слушает **динамический** порт, который контейнеру неизвестен. Закрепите порт:

```powershell
cd C:\plem\deploy\windows
.\2-sql-network.ps1 -Port 14330     # TCP/IP, порт 14330, смешанная аутентификация, брандмауэр; перезапускает SQL Server
```

То же вручную: SQL Server Configuration Manager → Сетевая конфигурация → Протоколы для MSSQLSERVER01 → TCP/IP: включить; вкладка «IP-адреса» → IPAll: «Динамические TCP-порты» — пусто, «TCP-порт» — 14330. В SSMS: свойства сервера → Безопасность → «Проверка подлинности SQL Server и Windows». Перезапустить службу, открыть порт в брандмауэре.

**Отдельная учётная запись для приложения.** Учётную запись `sa` приложению не давайте. Откройте в SSMS `deploy\sql\01-create-app-login.sql`, замените `<НАДЁЖНЫЙ_ПАРОЛЬ>` и выполните — будет создан логин `plem_app` с правами чтения и записи только на `dbo.FarmAnimals` и `dbo.FarmYears`.

Проверка из Ubuntu (подставьте IP сервера, `ipconfig` в Windows):

```bash
nc -zv 192.168.0.10 14330      # должно быть «succeeded»
```

> Почему IP, а не `MASTERSAVVATEVO`: имя Windows-сервера из Linux-контейнера может не разрешаться, а IP в локальной сети работает всегда. Вариант с именем экземпляра (`MSSQL_INSTANCE=MSSQLSERVER01`) тоже поддерживается, но требует службу SQL Server Browser и открытый UDP 1434.

## 4. Настройка приложения

В Ubuntu:

```bash
sudo mkdir -p /opt/plem && sudo cp -r /mnt/c/plem/. /opt/plem/ && sudo chown -R $USER /opt/plem
cd /opt/plem
cp .env.example .env                 # WEB_PORT, POSTGRES_PASSWORD, FARM_DB
cp server/.env.example server/.env   # подключение к farm_data
nano .env
nano server/.env
```

Минимум в `server/.env`:

```ini
JWT_SECRET=<длинная случайная строка>
MSSQL_SERVER=<IP сервера, например 192.168.0.10>
MSSQL_PORT=14330
MSSQL_DATABASE=farm_data
MSSQL_USER=plem_app
MSSQL_PASSWORD=<пароль plem_app>
CURRENT_YEAR=2026
```

Файлы `.env` содержат пароли — не кладите их в репозиторий и ограничьте доступ к `/opt/plem`.

## 5. Проверка структуры farm_data

```bash
cd /opt/plem
docker compose build
docker compose run --rm server npm run db:check-farm -w server
```

Скрипт ничего не меняет: он покажет, каких колонок не хватает, найдёт колонку года в `dbo.FarmYears` и выведет фактические значения `TypeOfBeast` и `SexOfBeast`. Если что-то не совпадает:

- имена таблиц, колонка года, кодировка пола — правятся в `server/src/repo/mssqlFarm.ts` (объект `MAP`), затем `docker compose build server`;
- недостающие колонки показателей и статусов можно добавить скриптом `deploy\sql\02-add-missing-columns.sql` (только после резервной копии farm_data).

Для первой проверки интерфейса без farm_data можно поставить `FARM_DB=demo` в `.env`.

## 6. Запуск

```bash
docker compose up -d
docker compose exec server npm run user:create-admin -w server -- admin <пароль администратора>
docker compose ps          # все три сервиса в состоянии running / healthy
docker compose logs -f server
```

Остальных пользователей заводит администратор в web: Администрирование → Пользователи.

## 7. Доступ из локальной сети и автозапуск

WSL2 работает за NAT, поэтому порт нужно пробросить с Windows в WSL. Это делает скрипт (адрес WSL меняется после перезагрузки — скрипт обновляет его при каждом запуске):

```powershell
cd C:\plem\deploy\windows
.\3-start-plem.ps1 -Port 8080           # запуск контейнеров + проброс порта + правило брандмауэра
.\4-register-autostart.ps1 -Port 8080   # задача планировщика «Plem - start» при старте сервера
```

Задачу регистрируйте под той же учётной записью Windows, в которой устанавливали Ubuntu.

Откройте `http://<IP сервера>:8080` на любом компьютере в сети.

> Windows Server 2025: вместо проброса портов можно включить в `.wslconfig` режим `networkingMode=mirrored` — тогда порты WSL доступны напрямую. Скрипт `3-start-plem.ps1` всё равно можно использовать для запуска.

## 8. Мобильное приложение

На экране входа нажмите «Сервер: … (изменить)» и укажите `http://<IP сервера>:8080`. Телефон должен быть в той же сети (Wi-Fi) или подключён через VPN.

Для работы вне локальной сети нужен HTTPS: опубликуйте порт 8080 через обратный прокси с сертификатом (IIS ARR, nginx, Caddy) и используйте адрес `https://…`.

Сборка APK: `cd mobile && npx eas build -p android --profile preview` (нужна учётная запись Expo). Для разработки — `npx expo start` и приложение Expo Go.

## 9. Обновление

```bash
cd /opt/plem && git pull        # или скопировать новые файлы из C:\plem
```
```powershell
C:\plem\deploy\windows\3-start-plem.ps1 -Build
```

Служебная база PostgreSQL хранится в томе Docker `plem_pgdata` и при обновлении не теряется.

## 10. Резервные копии

- farm_data — штатными средствами SQL Server, как сейчас.
- Служебная база (пользователи, параметры, отборы): `C:\plem\deploy\windows\backup-db.ps1` — добавьте в планировщик раз в сутки.
- Восстановление: `docker compose exec -T db psql -U plem plem_app < файл.sql`.

## 11. Если что-то не работает

| Признак | Что проверить |
| --- | --- |
| `wsl --install` не находит дистрибутив | `wsl --update`, установить обновления Windows; `wsl --list --online` |
| Docker не стартует в WSL | в `/etc/wsl.conf` есть `systemd=true`, выполнен `wsl --shutdown` |
| db:check-farm: «Failed to connect … ETIMEOUT» | `nc -zv <IP> 14330` из Ubuntu; порт закреплён, служба перезапущена, правило брандмауэра для профиля «Любой» |
| «Login failed for user plem_app» | смешанная аутентификация включена, пароль в `server/.env`, выполнен `01-create-app-login.sql` |
| «Invalid column name …» | вывод db:check-farm; поправить `MAP` или выполнить `02-add-missing-columns.sql` |
| Web открывается на сервере, но не из сети | `netsh interface portproxy show all`; правило «Plem web 8080»; перезапустить `3-start-plem.ps1` |
| После перезагрузки не открывается | задача «Plem - start» в планировщике, журнал её запуска |
| Телефон: «Нет связи с сервером» | адрес `http://<IP>:8080`, телефон в той же сети |

## Если Windows Server 2019

WSL2 на Server 2019 недоступен. Создайте в Hyper-V виртуальную машину Ubuntu Server 24.04 (2 vCPU, 4 ГБ), подключите её к внешнему виртуальному коммутатору и выполните шаги 2 (только `install-docker.sh`, без WSL), 3–6. Порт пробрасывать не нужно: приложение будет доступно по адресу ВМ `http://<IP ВМ>:8080`, а в `MSSQL_SERVER` укажите IP Windows-сервера.

### Автозапуск ВМ и приложения после перезагрузки (вариант с Hyper-V ВМ)

Нужны три звена — все три должны быть включены:

1. **ВМ стартует вместе с Windows** (PowerShell на хосте от администратора):
   ```powershell
   Set-VM -Name plemweb -AutomaticStartAction Start -AutomaticStartDelay 120 -AutomaticStopAction ShutDown
   Get-VM plemweb | Select Name, AutomaticStartAction, AutomaticStartDelay, AutomaticStopAction
   ```
   Задержка 120 с даёт SQL Server подняться раньше приложения. `ShutDown` — при выключении хоста ВМ корректно завершает работу (нужны «Службы интеграции» → «Завершение работы», в Ubuntu включены по умолчанию).
2. **Docker стартует вместе с Ubuntu** (в ВМ):
   ```bash
   sudo systemctl enable docker containerd
   systemctl is-enabled docker        # должно быть enabled
   ```
3. **Контейнеры поднимаются вместе с Docker** — в `docker-compose.yml` у всех сервисов `restart: unless-stopped`, ничего делать не нужно. Исключение: контейнеры, остановленные вручную (`docker compose stop`/`down`), после перезагрузки не стартуют — запустите `docker compose up -d`.

Если сервер приложения стартовал раньше SQL Server, он не падает: подключение к farm_data устанавливается при первом запросе.

Проверка: перезагрузите хост, через 3–4 минуты откройте `http://192.168.90.163:8080`, в ВМ — `docker compose ps` (все `Up`).
