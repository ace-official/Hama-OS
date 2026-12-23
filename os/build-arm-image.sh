#!/bin/bash
# Hama OS hazır imajı: SD karta ya da USB belleğe yazılır, kurulum gerektirmez. Dil, saat ve hesap ilk açılışta sorulur,
# disk ilk açılışta kendiliğinden tam boyuta büyür.
#   sudo ./os/build-arm-image.sh pi         ->  build/hama-os-SÜRÜM-raspberry-pi.img.xz    (Raspberry Pi 4, 400, 5, 500)
#   sudo ./os/build-arm-image.sh kompanio   ->  build/hama-os-SÜRÜM-kompanio.img.xz        (MediaTek Kompanio Chromebook'lar)
# ARM sistemi os/build-iso.sh derler (ARCH=arm64); yoksa ya da eskiyse bu betik onu çalıştırır.
# Gerekenler: build-iso.sh'inkiler + dosfstools mtools e2fsprogs fdisk xz-utils, Chromebook için cgpt
set -euo pipefail

BOARD=${1:-}
case "$BOARD" in pi) NAME=raspberry-pi ;; kompanio) NAME=kompanio ;; *) echo "Kullanım: sudo $0 pi | kompanio"; exit 1 ;; esac
[ "$(id -u)" = 0 ] || { echo "Root olarak çalıştır: sudo $0 $BOARD"; exit 1; }
ROOT_DIR=$(cd "$(dirname "$0")/.." && pwd)
VERSION=$(tr -d ' \n' < "$ROOT_DIR/VERSION")
export WORK=${WORK:-/var/tmp/hama-build-arm64}
export OUT=${OUT:-$ROOT_DIR/build}
BASE=$WORK/chroot
IMG=$OUT/hama-os-$VERSION-$NAME.img
T=$WORK/img
log() { printf '\n==> %s\n' "$*"; }

if [ "$(cat "$BASE/etc/hama-release" 2>/dev/null)" != "Hama OS $VERSION" ]; then
  log "Önce ARM sistemi derleniyor"
  ARCH=arm64 "$ROOT_DIR/os/build-iso.sh"
fi

LB=""; LR=""
cleanup() {
  for m in dev/pts dev proc sys run; do umount -lf "$T/$m" 2>/dev/null || true; done
  umount "$T" 2>/dev/null || umount -lf "$T" 2>/dev/null || true
  for l in $LB $LR; do losetup -d "$l" 2>/dev/null || true; done
}
trap cleanup EXIT

# --- Boş imaj ve bölümler (MiB) ---
MB=1048576
USED=$(( $(du -sx --block-size=1M "$BASE" | cut -f1) ))
if [ "$BOARD" = pi ]; then P1=1; P1S=512; RS=$((P1 + P1S)); else P1=4; P1S=256; RS=$((P1 + 2 * P1S)); fi
SIZE=$(( RS + USED + USED / 10 + 1200 ))
mkdir -p "$OUT" "$T"
log "İmaj hazırlanıyor ($SIZE MiB)"
rm -f "$IMG"; truncate -s "${SIZE}M" "$IMG"
if [ "$BOARD" = pi ]; then
  sfdisk -q "$IMG" <<EOF
label: dos
start=${P1}MiB, size=${P1S}MiB, type=c, bootable
start=${RS}MiB, type=83
EOF
  LB=$(losetup -f --show -o $((P1 * MB)) --sizelimit $((P1S * MB)) "$IMG")
  RSZ=$(( SIZE - RS ))
else
  # Chromebook: iki açılış bölümü (biri yeni çekirdeği denerken diğeri yedek) ve kök bölüm
  RSZ=$(( SIZE - RS - 1 ))
  cgpt create "$IMG"
  cgpt boot -p "$IMG" >/dev/null
  cgpt add -i 1 -t kernel -b $((P1 * 2048)) -s $((P1S * 2048)) -l KERN-A -S 1 -T 2 -P 10 "$IMG"
  cgpt add -i 2 -t kernel -b $(((P1 + P1S) * 2048)) -s $((P1S * 2048)) -l KERN-B -S 0 -T 0 -P 0 "$IMG"
  cgpt add -i 3 -t data -b $((RS * 2048)) -s $((RSZ * 2048)) -l HamaOS "$IMG"
fi
LR=$(losetup -f --show -o $((RS * MB)) --sizelimit $((RSZ * MB)) "$IMG")
mkfs.ext4 -F -q -L HamaOS -E lazy_itable_init=0,lazy_journal_init=0 "$LR"
RUUID=$(blkid -p -s UUID -o value "$LR")
mount "$LR" "$T"

log "Sistem kopyalanıyor"
tar -C "$BASE" --one-file-system --numeric-owner --xattrs --exclude='./var/cache/apt/archives/*.deb' -cf - . | tar -C "$T" --numeric-owner --xattrs -xf -
mount --bind /dev "$T/dev"; mount --bind /dev/pts "$T/dev/pts"
mount -t proc proc "$T/proc"; mount -t sysfs sysfs "$T/sys"; mount -t tmpfs tmpfs "$T/run"
rm -f "$T/etc/resolv.conf"; cp -L /etc/resolv.conf "$T/etc/resolv.conf"
printf '#!/bin/sh\nexit 101\n' > "$T/usr/sbin/policy-rc.d"; chmod +x "$T/usr/sbin/policy-rc.d"
echo force-unsafe-io > "$T/etc/dpkg/dpkg.cfg.d/hama-build"
# piboot-try chroot'ta olduğunu bununla anlar ve açılış bölümüne dokunmaz; öykünme altında gerçek komut "izin yok" diyebiliyor
printf '#!/bin/sh\nexit 0\n' > "$T/usr/local/bin/systemd-detect-virt"; chmod +x "$T/usr/local/bin/systemd-detect-virt"
echo 'DPkg::Path "/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin";' > "$T/etc/apt/apt.conf.d/99hama-build"
in_t() { chroot "$T" /usr/bin/env -i HOME=/root PATH=/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin DEBIAN_FRONTEND=noninteractive LANG=C.UTF-8 \
  FLASH_KERNEL_SKIP=true INITRD=No http_proxy="${http_proxy:-}" https_proxy="${https_proxy:-}" "$@"; }

# --- Cihaza göre paketler ---
log "Paketler ($NAME)"
echo "$BOARD" > "$T/etc/hama/board"
{ echo "# Hama OS"; echo "UUID=$RUUID / ext4 errors=remount-ro,noatime 0 1"; } > "$T/etc/fstab"
in_t apt-get update -q
# initrd paketler kurulurken her seferinde yeniden üretilmesin; aşağıda bir kez yapılır
UIC=$T/etc/initramfs-tools/update-initramfs.conf
sed -i 's/^update_initramfs=.*/update_initramfs=no/' "$UIC"
# Bu cihazlarda GRUB, canlı açılış ve Snapdragon parçaları kullanılmaz
in_t apt-get purge -y -q casper 'grub-*' grub2-common os-prober efibootmgr ubuntu-x1e-settings ubuntu-x1e-settings-nogrub qcom-firmware-extract
if [ "$BOARD" = pi ]; then
  in_t apt-get install -y -q --no-install-recommends linux-raspi linux-firmware-raspi piboot-try ubuntu-raspi-settings pi-bluetooth rpi-eeprom cloud-guest-utils
  in_t apt-get purge -y -q linux-generic linux-image-generic linux-headers-generic 'linux-image-[0-9].*-generic' 'linux-modules-[0-9].*-generic' 'linux-main-modules-.*-generic' 'linux-headers-[0-9].*-generic'
  find "$T/boot" -maxdepth 1 -name '*-generic' -delete   # paketin arkasında bıraktığı initrd
else
  in_t apt-get install -y -q --no-install-recommends linux-generic depthcharge-tools zstd lz4 cloud-guest-utils firmware-sof-signed linux-firmware-mediatek
fi
in_t apt-get autoremove --purge -y -q
in_t apt-get clean
sed -i 's/^update_initramfs=.*/update_initramfs=yes/' "$UIC"

# --- İlk açılış: hesap yok, disk küçük ---
in_t passwd -l hama >/dev/null
rm -f "$T/etc/casper.conf"
in_t systemctl disable hama-live-password.service >/dev/null 2>&1 || true
in_t systemctl enable hama-grow.service
touch "$T/etc/hama/firstboot" "$T/etc/hama/grow"; chmod 644 "$T/etc/hama/firstboot" "$T/etc/hama/grow"
: > "$T/etc/machine-id"
KV=$(ls -1 "$T/lib/modules" | sort -V | tail -1)

# --- Açılış ---
log "Açılış ($KV)"
if [ "$BOARD" = pi ]; then
  mkfs.vfat -F 32 -n HAMA-BOOT "$LB" >/dev/null
  mkdir -p "$T/boot/firmware"
  echo "LABEL=HAMA-BOOT /boot/firmware vfat defaults,umask=0077 0 1" >> "$T/etc/fstab"
  in_t update-initramfs -c -k "$KV" 2>/dev/null || in_t update-initramfs -u -k "$KV"
  B=$T/boot/firmware; C=$B/current; mkdir -p "$C/overlays"
  DT=$T/usr/lib/firmware/$KV/device-tree
  cp "$T"/usr/lib/linux-firmware-raspi/{bootcode.bin,start*.elf,fixup*.dat} "$B/"
  cp "$T"/usr/lib/linux-firmware-raspi/{bootcode.bin,start*.elf,fixup*.dat} "$C/"
  cp "$DT"/broadcom/bcm27*-rpi-*.dtb "$C/"; cp "$DT"/overlays/* "$C/overlays/"
  cp "$T/boot/vmlinuz-$KV" "$C/vmlinuz"; cp "$T/boot/initrd.img-$KV" "$C/initrd.img"
  echo "root=UUID=$RUUID rootfstype=ext4 rootwait fixrtc quiet splash loglevel=3 plymouth.ignore-serial-consoles vt.global_cursor_default=0" > "$C/cmdline.txt"
  echo good > "$C/state"
  # Ubuntu'nun iki aşamalı açılışı (piboot-try): yeni çekirdek new/ içinde bir kez denenir, açılmazsa current/ ile devam edilir
  printf '[all]\ntryboot_a_b=1\n' > "$B/autoboot.txt"
  cat > "$B/config.txt" <<'EOF'
[all]
os_prefix=current/

[tryboot]
os_prefix=new/

[all]
arm_64bit=1
kernel=vmlinuz
cmdline=cmdline.txt
initramfs initrd.img followkernel
dtparam=audio=on
dtparam=i2c_arm=on
dtparam=spi=on
dtparam=watchdog=on
disable_overscan=1
disable_splash=1
# Ekran: açık kaynak KMS sürücüsü. Çözünürlüğü firmware değil Hama OS seçer
dtoverlay=vc4-kms-v3d
disable_fw_kms_setup=1
max_framebuffers=2
camera_auto_detect=1
display_auto_detect=1

[pi4]
arm_boost=1

[cm4]
dtoverlay=dwc2,dr_mode=host

[cm5]
dtoverlay=dwc2,dr_mode=host

[all]
EOF
  # Dosyalar açılış bölümüne mtools ile yazılır (derleyen bilgisayarın çekirdeğinde FAT desteği olmayabilir)
  MTOOLS_SKIP_CHECK=1 mcopy -i "$LB" -s -Q "$B"/* ::/
  find "$B" -mindepth 1 -delete
else
  echo "root=UUID=$RUUID rootwait rw quiet splash loglevel=3 vt.global_cursor_default=0" > "$T/etc/hama/cmdline"
  # Kök diske ve ekrana ulaşmak için gereken MediaTek/ChromeOS modülleri initrd'ye girsin: çekirdeğin takma adlarından seçilir
  awk '$1=="alias" && $2 ~ /(mediatek,(mt(8183|8186|8188|8192|8195|63[0-9][0-9])|generic)|platform:mt(63|81)|google,cros-ec)/ {print $3}' "$T/lib/modules/$KV/modules.alias" | sort -u > "$WORK/mtk.txt"
  { echo "# Hama OS: Kompanio Chromebook"
    while read -r m; do
      f=$(grep -m1 "/${m//_/[-_]}\.ko" "$T/lib/modules/$KV/modules.dep" | cut -d: -f1) || true
      case "$f" in
        kernel/drivers/clk/*|kernel/drivers/phy/*|kernel/drivers/regulator/*|kernel/drivers/pinctrl/*|kernel/drivers/soc/*|kernel/drivers/pmdomain/*|kernel/drivers/mmc/*|kernel/drivers/usb/*|kernel/drivers/iommu/*|kernel/drivers/memory/*|kernel/drivers/i2c/*|kernel/drivers/spi/*|kernel/drivers/spmi/*|kernel/drivers/ufs/*|kernel/drivers/mfd/*|kernel/drivers/nvmem/*|kernel/drivers/pci/*|kernel/drivers/pwm/*|kernel/drivers/reset/*|kernel/drivers/mailbox/*|kernel/drivers/platform/*|kernel/drivers/input/keyboard/*|kernel/drivers/gpio/*|kernel/drivers/power/*|kernel/drivers/watchdog/*|kernel/drivers/cpufreq/*|kernel/drivers/devfreq/*|kernel/drivers/interconnect/*|kernel/drivers/gpu/drm/mediatek/*|kernel/drivers/dma/*) echo "$m" ;;
      esac
    done < "$WORK/mtk.txt"
    printf '%s\n' fixed gpio_regulator phy_mtk_xsphy pwrseq_simple pwrseq_emmc onboard_usb_dev cros_ec_spi cros_ec_i2c cros_ec_keyb i2c_cros_ec_tunnel cros_ec_regulator xhci_mtk_hcd mtk_sd mtk_scp usb_storage uas hid_generic usbhid \
      panel_edp panel_simple parade_ps8640 anx7625 ite_it6505 pwm_bl pwm_mtk_disp panfrost panthor
  } > "$WORK/mtk-modules.txt"
  cat "$WORK/mtk-modules.txt" >> "$T/etc/initramfs-tools/modules"
  # Paketin kancaları ve servisi depthchargectl'e dayanıyor, o da Python 3.14'te çalışmıyor: çekirdek güncellemesi hata verip
  # kalırdı. Silinen conffile'ı dpkg geri getirmez. Yerlerine zz-hama-depthcharge ve hama-bless.
  rm -f "$T/etc/initramfs/post-update.d/depthcharge-tools" "$T/etc/kernel/postinst.d/zz-depthcharge-tools" "$T/etc/kernel/postrm.d/zz-depthcharge-tools"
  in_t update-initramfs -u -k "$KV"
  mkdir -p "$T/etc/depthcharge-tools/config.d"
  # Açılış imajını hama-depthcharge yapar (Ubuntu çekirdeği önce açılmalı); aracın kendi kancası kapalı.
  # Kompanio 838 (geralt) aracın listesinde henüz yok.
  cat > "$T/etc/depthcharge-tools/config.d/hama.ini" <<'EOF'
[depthcharge-tools]
enable-system-hooks = False

[boards/arm64/mt8188]
codename = chipset-mt8188
dt-compatible = mediatek,mt8188

[boards/arm64/mt8188/geralt]
codename = geralt
dt-compatible = google,geralt
image-max-size = 512 MiB
EOF
  in_t systemctl mask depthcharge-tools.service
  in_t systemctl enable hama-bless.service
  in_t /usr/local/sbin/hama-depthcharge -o /var/tmp/hama.kpart "$KV"
  KS=$(stat -c %s "$T/var/tmp/hama.kpart")
  [ "$KS" -le $((P1S * MB)) ] || { echo "Açılış imajı bölüme sığmıyor: $KS"; exit 1; }
  dd if="$T/var/tmp/hama.kpart" of="$IMG" bs=1M seek="$P1" conv=notrunc status=none
  rm -f "$T/var/tmp/hama.kpart"
fi

# --- Bitir ---
log "Bitiriliyor"
rm -f "$T/usr/sbin/policy-rc.d" "$T/etc/dpkg/dpkg.cfg.d/hama-build" "$T/usr/local/bin/systemd-detect-virt" "$T/etc/apt/apt.conf.d/99hama-build" "$T"/var/log/hama-*.log
rm -f "$T/etc/resolv.conf"; ln -s ../run/systemd/resolve/stub-resolv.conf "$T/etc/resolv.conf"
sync; for m in dev/pts dev proc sys run; do umount -l "$T/$m" 2>/dev/null || true; done
fstrim "$T" 2>/dev/null || true
umount "$T"; e2fsck -fy "$LR" >/dev/null || [ $? -le 1 ]
cleanup
if [ -z "${NOXZ:-}" ]; then
  log "Sıkıştırılıyor"
  xz -T0 -4 -f "$IMG"; IMG=$IMG.xz
fi
ls -lh "$IMG"
log "Hazır: $IMG"
