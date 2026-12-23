#!/bin/bash
# Hama OS canlı ISO derleyici (Ubuntu 26.04 tabanlı, BIOS + UEFI açılış).
# Kurulu 24.04 sistemler Ayarlar > Güncellemeler'den isteğe bağlı olarak 26.04'e yükseltilir (hama-release-upgrade).
# Kullanım:  sudo ./os/build-iso.sh          ->  build/hama-os-0.1-amd64.iso
# Gerekenler: debootstrap squashfs-tools xorriso mtools grub-pc-bin grub-efi-amd64-bin
set -euo pipefail

VERSION=$(tr -d ' \n' < "$(dirname "$0")/../VERSION")
# Electron sürümü ve paketin SHA256'sı: os/electron.txt (güncelleyici de aynı dosyayı kullanır)
read -r ELECTRON_VERSION ELECTRON_SHA256 < "$(dirname "$0")/electron.txt"
SUITE=${SUITE:-resolute}
MIRROR=${MIRROR:-http://archive.ubuntu.com/ubuntu}
ROOT_DIR=$(cd "$(dirname "$0")/.." && pwd)
WORK=${WORK:-/var/tmp/hama-build}
CHROOT=$WORK/chroot
IMAGE=$WORK/image
OUT=${OUT:-$ROOT_DIR/build}
ISO=$OUT/hama-os-$VERSION-amd64.iso

log() { printf '\n==> %s\n' "$*"; }
[ "$(id -u)" = 0 ] || { echo "Root olarak çalıştır: sudo $0"; exit 1; }

cleanup() {
  for m in dev/pts dev proc sys run; do umount -lf "$CHROOT/$m" 2>/dev/null || true; done
}
trap cleanup EXIT

in_chroot() { chroot "$CHROOT" /usr/bin/env -i HOME=/root PATH=/usr/sbin:/usr/bin:/sbin:/bin \
  DEBIAN_FRONTEND=noninteractive LANG=C.UTF-8 http_proxy="${http_proxy:-}" https_proxy="${https_proxy:-}" "$@"; }

# 1) Temel sistem
# Başka bir Ubuntu sürümüyle derlenmiş eski chroot kullanılmaz
if [ -x "$CHROOT/bin/bash" ] && [ "$(. "$CHROOT/etc/os-release"; echo "$VERSION_CODENAME")" != "$SUITE" ]; then
  log "Eski chroot farklı sürüm, siliniyor"
  cleanup; rm -rf "$CHROOT"
fi
if [ ! -x "$CHROOT/bin/bash" ]; then
  log "Temel sistem indiriliyor ($SUITE)"
  mkdir -p "$WORK"
  # Eski debootstrap yeni sürümün adını bilmeyebilir: Ubuntu betikleri hepsi aynı (gutsy)
  DBS=/usr/share/debootstrap/scripts/$SUITE; [ -e "$DBS" ] || DBS=/usr/share/debootstrap/scripts/gutsy
  debootstrap --arch=amd64 --variant=minbase --components=main,universe,restricted,multiverse "$SUITE" "$CHROOT" "$MIRROR" "$DBS"
fi

mount --bind /dev "$CHROOT/dev"; mount --bind /dev/pts "$CHROOT/dev/pts"
mount -t proc proc "$CHROOT/proc"; mount -t sysfs sysfs "$CHROOT/sys"; mount -t tmpfs tmpfs "$CHROOT/run"
rm -f "$CHROOT/etc/resolv.conf"; cp -L /etc/resolv.conf "$CHROOT/etc/resolv.conf" 2>/dev/null || true

cat > "$CHROOT/etc/apt/sources.list" <<EOF
deb $MIRROR $SUITE main restricted universe multiverse
deb $MIRROR $SUITE-updates main restricted universe multiverse
deb $MIRROR $SUITE-security main restricted universe multiverse
EOF
echo hama-os > "$CHROOT/etc/hostname"
printf '127.0.0.1 localhost\n127.0.1.1 hama-os\n' > "$CHROOT/etc/hosts"
# Kurulum sırasında servislerin başlamasını engelle
printf '#!/bin/sh\nexit 101\n' > "$CHROOT/usr/sbin/policy-rc.d"; chmod +x "$CHROOT/usr/sbin/policy-rc.d"

# 2) Paketler
log "Paketler kuruluyor"
PKGS=$(cat "$ROOT_DIR/os/packages.txt" "$ROOT_DIR/os/packages-extra.txt" 2>/dev/null | grep -v '^\s*#' | xargs)
in_chroot apt-get update -q
# 26.04: Rust coreutils yerine GNU coreutils (Hama betikleri GNU seçeneklerini kullanır). Ubuntu'nun önerdiği geçiş:
in_chroot apt-get install -y -q --allow-remove-essential coreutils-from-gnu coreutils-from-uutils-
# debootstrap sadece çıkış sürümünü kurar; güncellemeler (-updates, -security) de gelsin
in_chroot apt-get full-upgrade -y -q
in_chroot apt-get install -y -q --no-install-recommends $PKGS
# Artık kullanılmayan paketler (önceki derlemelerden kalmış olabilir): LibreOffice yerine Hama Ofis
in_chroot apt-get purge -y -q '^libreoffice.*' '^liblibreoffice.*' '^libuno.*' '^ure.*' '^uno-libs.*' >/dev/null 2>&1 || true
in_chroot apt-get autoremove --purge -y -q >/dev/null 2>&1 || true
in_chroot apt-get clean

# 3) Dil, saat dilimi, klavye
log "Türkçe ayarlar"
sed -i 's/^# *tr_TR.UTF-8/tr_TR.UTF-8/' "$CHROOT/etc/locale.gen" 2>/dev/null || echo 'tr_TR.UTF-8 UTF-8' >> "$CHROOT/etc/locale.gen"
grep -q '^en_US.UTF-8' "$CHROOT/etc/locale.gen" || echo 'en_US.UTF-8 UTF-8' >> "$CHROOT/etc/locale.gen"
sed -i 's/^# *en_US.UTF-8/en_US.UTF-8/' "$CHROOT/etc/locale.gen"
in_chroot locale-gen tr_TR.UTF-8 en_US.UTF-8
# Canlı USB İngilizce açılır; dil ve klavye kurulumun ilk adımlarında seçilir
echo 'LANG=en_US.UTF-8' > "$CHROOT/etc/default/locale"
ln -sf /usr/share/zoneinfo/Europe/Istanbul "$CHROOT/etc/localtime"; echo Europe/Istanbul > "$CHROOT/etc/timezone"
cat > "$CHROOT/etc/default/keyboard" <<'EOF'
XKBMODEL="pc105"
XKBLAYOUT="us"
XKBVARIANT=""
XKBOPTIONS=""
BACKSPACE="guess"
EOF

# 4) Kullanıcı: hama / şifre: hama
log "Kullanıcı oluşturuluyor"
if ! in_chroot id hama >/dev/null 2>&1; then
  in_chroot useradd -m -s /bin/bash -c Hama -G sudo,video,audio,input,render,netdev,bluetooth hama 2>/dev/null \
    || in_chroot useradd -m -s /bin/bash -c Hama -G sudo,video,audio,input hama
  echo 'hama:hama' | in_chroot chpasswd
fi
in_chroot usermod -aG systemd-journal hama 2>/dev/null || true
touch "$CHROOT/home/hama/.hushlogin"; in_chroot chown hama:hama /home/hama/.hushlogin
# Canlı açılışta casper kendi kullanıcısını oluşturmasın; bizim "hama" kullanıcımız kullanılır.
cat > "$CHROOT/etc/casper.conf" <<'EOF'
export USERNAME="hama"
export USERFULLNAME="Hama"
export HOST="hama-os"
export BUILD_SYSTEM="Ubuntu"
export FLAVOUR="Hama OS"
EOF

# 5) Hama OS dosyaları
log "Hama OS dosyaları kopyalanıyor"
cp -a "$ROOT_DIR/os/rootfs/." "$CHROOT/"
chmod 755 "$CHROOT/usr/local/bin/hama-session" "$CHROOT"/usr/local/sbin/hama-*
chmod 640 "$CHROOT/etc/hama/update.conf"; in_chroot chgrp sudo /etc/hama/update.conf
in_chroot systemctl enable hama-live-password.service
in_chroot /usr/local/sbin/hama-printing-setup
mkdir -p "$CHROOT/opt/hama"
install -m 644 "$ROOT_DIR/os/packages-extra.txt" "$CHROOT/opt/hama/packages-extra.txt"
rm -rf "$CHROOT/opt/hama/shell" "$CHROOT/opt/hama/runtime"
cp -a "$ROOT_DIR/shell" "$CHROOT/opt/hama/shell"
mkdir -p "$CHROOT/opt/hama/runtime"
cp "$ROOT_DIR/runtime/"*.js "$ROOT_DIR/runtime/package.json" "$CHROOT/opt/hama/runtime/"
cp "$ROOT_DIR/VERSION" "$CHROOT/opt/hama/VERSION"
# Hama Recovery: kurulumda bu imaj ayrı bir disk bölümüne kopyalanır (hama-install)
rm -rf "$CHROOT/opt/hama/recovery"; cp -a "$ROOT_DIR/recovery" "$CHROOT/opt/hama/recovery"
install -m 755 "$ROOT_DIR/os/rootfs/usr/local/sbin/hama-update" "$CHROOT/opt/hama/recovery/hama-update"
in_chroot systemd-sysusers /etc/sysusers.d/hama.conf
mkdir -p "$CHROOT/opt/hama/state"; in_chroot chown hama:hama /opt/hama/state; chmod 1777 "$CHROOT/opt/hama/state"
install -d -m 1777 "$CHROOT/var/lib/hama/profiles"
install -d -m 1777 "$CHROOT/var/lib/hama/sure"

# Eski bir derlemeden kalan farklı sürüm Electron silinir
[ "$(cat "$CHROOT/opt/hama/electron/version" 2>/dev/null)" = "$ELECTRON_VERSION" ] || rm -rf "$CHROOT/opt/hama/electron"
if [ ! -x "$CHROOT/opt/hama/electron/electron" ]; then
  log "Electron $ELECTRON_VERSION indiriliyor"
  ZIP=$WORK/electron-$ELECTRON_VERSION.zip
  [ -s "$ZIP" ] || curl -fL --retry 3 -o "$ZIP" \
    "https://github.com/electron/electron/releases/download/v$ELECTRON_VERSION/electron-v$ELECTRON_VERSION-linux-x64.zip"
  mkdir -p "$CHROOT/opt/hama/electron"
  echo "$ELECTRON_SHA256  $ZIP" | sha256sum -c --status || { echo "Electron paketi doğrulanamadı (SHA256)"; rm -f "$ZIP"; exit 1; }
  unzip -q -o "$ZIP" -d "$CHROOT/opt/hama/electron"
fi
chown root:root "$CHROOT/opt/hama/electron/chrome-sandbox"
chmod 4755 "$CHROOT/opt/hama/electron/chrome-sandbox"
echo "Hama OS $VERSION" > "$CHROOT/etc/hama-release"

# Açılış ekranı teması
in_chroot update-alternatives --install /usr/share/plymouth/themes/default.plymouth default.plymouth /usr/share/plymouth/themes/hama/hama.plymouth 300
in_chroot update-alternatives --set default.plymouth /usr/share/plymouth/themes/hama/hama.plymouth
# Broadcom Wi-Fi sürücüsü derlendi mi
ls "$CHROOT"/lib/modules/*/updates/dkms/wl.ko* >/dev/null 2>&1 || { echo "Broadcom Wi-Fi sürücüsü derlenemedi"; exit 1; }

# 6) Açılış imajı
log "initramfs güncelleniyor"
rm -f "$CHROOT/usr/sbin/policy-rc.d"
# USB'de paket deposu yok: casper açılışta boşuna 'apt-get update' çalıştırıp internetsizken bekletiyordu (Recovery'de de)
rm -f "$CHROOT/usr/share/initramfs-tools/scripts/casper-bottom/41apt_build_cache_cdrom"
in_chroot update-initramfs -u -k all
# DNS: NetworkManager systemd-resolved kullanır; resolv.conf onun adresini göstermeli
rm -f "$CHROOT/etc/resolv.conf"; ln -s ../run/systemd/resolve/stub-resolv.conf "$CHROOT/etc/resolv.conf"
in_chroot systemctl enable systemd-resolved.service NetworkManager.service >/dev/null 2>&1 || true
cleanup

log "squashfs oluşturuluyor"
# İmleç: sadece kullanılan iki Bibata teması kalsın (paket 6 tema getiriyor, ~180 MB)
rm -rf "$CHROOT"/usr/share/icons/Bibata-Modern-Amber "$CHROOT"/usr/share/icons/Bibata-Original-*
rm -f "$CHROOT"/var/log/hama-*.log   # derleme makinesindeki testlerden kalan kayıtlar ISO'ya girmesin
rm -rf "$IMAGE"; mkdir -p "$IMAGE/casper" "$IMAGE/boot/grub" "$IMAGE/.disk"
cp "$(ls -1 "$CHROOT"/boot/vmlinuz-* | sort -V | tail -1)" "$IMAGE/casper/vmlinuz"
cp "$(ls -1 "$CHROOT"/boot/initrd.img-* | sort -V | tail -1)" "$IMAGE/casper/initrd"
mksquashfs "$CHROOT" "$IMAGE/casper/filesystem.squashfs" -noappend -comp zstd -wildcards -e 'var/cache/apt/archives/*.deb'
du -sx --block-size=1 "$CHROOT" | cut -f1 > "$IMAGE/casper/filesystem.size"
echo "Hama OS $VERSION amd64" > "$IMAGE/.disk/info"

cat > "$IMAGE/boot/grub/grub.cfg" <<'EOF'
set timeout=3
set default=0
insmod all_video
set menu_color_normal=light-gray/black
set menu_color_highlight=white/magenta
menuentry "Hama OS" {
  linux /casper/vmlinuz boot=casper quiet splash loglevel=3 noprompt locale=en_US.UTF-8 keyboard-configuration/layoutcode=us ---
  initrd /casper/initrd
}
menuentry "Hama Recovery" {
  linux /casper/vmlinuz boot=casper quiet loglevel=3 vt.global_cursor_default=0 noprompt hama.recovery=1 systemd.unit=hama-recovery.target ---
  initrd /casper/initrd
}
menuentry "Hama OS (safe graphics)" {
  linux /casper/vmlinuz boot=casper nomodeset noprompt locale=en_US.UTF-8 ---
  initrd /casper/initrd
}
menuentry "Hama OS (console)" {
  linux /casper/vmlinuz boot=casper noprompt systemd.unit=multi-user.target ---
  initrd /casper/initrd
}
EOF

log "ISO oluşturuluyor"
mkdir -p "$OUT"
grub-mkrescue -o "$ISO" "$IMAGE" -- -volid HAMA_OS
ls -lh "$ISO"
log "Hazır: $ISO"
