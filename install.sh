#!/bin/bash
# Hama OS'u kurulu bir Ubuntu 24.04 / Debian 12 sistemine kurar.
# Kullanım:  sudo ./install.sh
# Kurulumdan sonra bilgisayarı yeniden başlat: 1. konsolda otomatik olarak Hama OS açılır.
set -euo pipefail

ELECTRON_VERSION=33.2.1
ROOT_DIR=$(cd "$(dirname "$0")" && pwd)
TARGET_USER=${SUDO_USER:-}

[ "$(id -u)" = 0 ] || { echo "Root olarak çalıştır: sudo $0"; exit 1; }
[ -n "$TARGET_USER" ] && [ "$TARGET_USER" != root ] || { echo "Bu betiği normal kullanıcınla sudo ile çalıştır."; exit 1; }
case "$(uname -m)" in x86_64) EARCH=x64 ;; aarch64) EARCH=arm64 ;; *) echo "Sadece x86_64 ve ARM (aarch64) destekleniyor."; exit 1 ;; esac

echo "==> Paketler kuruluyor"
apt-get update -q
# Dağıtıma göre değişen paket adları (Ubuntu 24.04: t64 ekli)
pick() { for p in "$@"; do apt-cache show "$p" >/dev/null 2>&1 && { echo "$p"; return; }; done; }
PKGS="cage xwayland libgl1-mesa-dri pipewire pipewire-pulse wireplumber network-manager bluez rfkill brightnessctl
dbus-user-session libnss3 libgbm1 libxss1 libxkbcommon0 libdrm2 unzip curl
$(pick libgtk-3-0t64 libgtk-3-0) $(pick libasound2t64 libasound2) $(pick libatk-bridge2.0-0t64 libatk-bridge2.0-0)
$(pick libcups2t64 libcups2) $(pick polkitd policykit-1) $(pick fonts-ubuntu-classic fonts-ubuntu fonts-noto-core)"
DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends $PKGS pulseaudio-utils xdg-user-dirs

echo "==> Hama OS dosyaları /opt/hama altına kopyalanıyor"
mkdir -p /opt/hama/runtime
rm -rf /opt/hama/shell && cp -a "$ROOT_DIR/shell" /opt/hama/shell
cp "$ROOT_DIR/runtime/"*.js "$ROOT_DIR/runtime/package.json" /opt/hama/runtime/
cp "$ROOT_DIR/VERSION" /opt/hama/VERSION
rm -rf /opt/hama/recovery && cp -a "$ROOT_DIR/recovery" /opt/hama/recovery
install -m 755 "$ROOT_DIR/os/rootfs/usr/local/sbin/hama-update" /opt/hama/recovery/hama-update
mkdir -p /opt/hama/state && chown "$TARGET_USER" /opt/hama/state
# Betikler, servisler ve izinler (otomatik giriş ayrıca, kullanıcıya göre yapılır)
tar -C "$ROOT_DIR/os/rootfs" --exclude='./etc/systemd/system/getty@tty1.service.d' --exclude='./etc/systemd/system/hama-live-password.service' -cf - . | tar -C / --no-same-owner -xf -
[ $EARCH = x64 ] || tar -C "$ROOT_DIR/os/rootfs-arm64" -cf - . | tar -C / --no-same-owner -xf -
chmod 755 /usr/local/bin/hama-session /usr/local/sbin/hama-*
systemd-sysusers /etc/sysusers.d/hama.conf || true
chmod 640 /etc/hama/update.conf && chgrp sudo /etc/hama/update.conf
usermod -aG sudo "$TARGET_USER"

if [ ! -x /opt/hama/electron/electron ]; then
  echo "==> Electron $ELECTRON_VERSION indiriliyor"
  tmp=$(mktemp -d)
  curl -fL --retry 3 -o "$tmp/e.zip" "https://github.com/electron/electron/releases/download/v$ELECTRON_VERSION/electron-v$ELECTRON_VERSION-linux-$EARCH.zip"
  mkdir -p /opt/hama/electron && unzip -q -o "$tmp/e.zip" -d /opt/hama/electron && rm -rf "$tmp"
fi
chown root:root /opt/hama/electron/chrome-sandbox && chmod 4755 /opt/hama/electron/chrome-sandbox

echo "==> $TARGET_USER için otomatik giriş ayarlanıyor"
for g in video audio input render netdev bluetooth systemd-journal; do getent group "$g" >/dev/null && usermod -aG "$g" "$TARGET_USER"; done
mkdir -p /etc/systemd/system/getty@tty1.service.d
sed "s/--autologin hama/--autologin $TARGET_USER/" "$ROOT_DIR/os/rootfs/etc/systemd/system/getty@tty1.service.d/hama-autologin.conf" \
  > /etc/systemd/system/getty@tty1.service.d/hama-autologin.conf
# Grafik giriş ekranı varsa devre dışı bırak (Hama OS kendi kilit ekranını kullanır)
systemctl set-default multi-user.target >/dev/null
systemctl daemon-reload

echo
echo "Hama OS kuruldu. Yeniden başlatınca açılacak:  sudo reboot"
echo "Eski masaüstüne dönmek için:  sudo systemctl set-default graphical.target && sudo rm /etc/profile.d/hama-session.sh"
