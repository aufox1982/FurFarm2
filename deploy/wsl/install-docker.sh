#!/usr/bin/env bash
# Установка Docker Engine внутри Ubuntu (WSL2) на Windows Server.
# Запуск в Ubuntu:  sudo bash /mnt/c/plem/deploy/wsl/install-docker.sh
set -euo pipefail
if [ "$(id -u)" -ne 0 ]; then echo "Запустите через sudo"; exit 1; fi

# systemd в WSL — чтобы Docker запускался автоматически вместе с дистрибутивом
if ! grep -q "systemd=true" /etc/wsl.conf 2>/dev/null; then
  printf '[boot]\nsystemd=true\n' >> /etc/wsl.conf
  echo "systemd включён — после установки выполните в PowerShell: wsl --shutdown, затем снова откройте Ubuntu"
fi

apt-get update
apt-get install -y ca-certificates curl gnupg netcat-openbsd
. /etc/os-release
if curl -fsI "https://download.docker.com/linux/ubuntu/dists/${VERSION_CODENAME}/Release" >/dev/null; then
  # официальный репозиторий Docker
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor --yes -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" > /etc/apt/sources.list.d/docker.list
  apt-get update
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
else
  # для новой версии Ubuntu репозитория Docker ещё нет — ставим пакеты из репозитория Ubuntu
  echo "Репозиторий Docker для ${VERSION_CODENAME} не найден, устанавливаю docker.io из Ubuntu"
  apt-get install -y docker.io docker-compose-v2 docker-buildx
fi
systemctl enable docker 2>/dev/null || true
service docker start || true
if [ -n "${SUDO_USER:-}" ]; then usermod -aG docker "$SUDO_USER"; fi
docker --version && docker compose version
echo "Готово. Перезапустите WSL: в PowerShell выполните  wsl --shutdown"
