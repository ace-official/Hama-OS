# Hama OS

HTML masaüstüne sahip, Chrome OS benzeri hafif bir işletim sistemi. Masaüstü (kabuk) tamamen HTML/CSS/JS ile yazılmıştır; altında Ubuntu 24.04 tabanı, Wayland kiosk sunucusu [cage](https://github.com/cage-kiosk/cage) ve Electron çalışır.

**Sürüm 0.1 — ilk çalışan sürüm.** Henüz gerçek donanımda geniş çaplı test edilmedi.

## İçindekiler

| Klasör | Ne var |
|---|---|
| `shell/` | Masaüstü: kilit ekranı, raf (taskbar), başlatıcı, hızlı ayarlar, takvim, bildirimler, pencereler ve yerleşik uygulamalar |
| `runtime/` | Electron kabuğu ve sistem köprüsü (`window.hama`): ses, parlaklık, Wi-Fi, Bluetooth, uçak modu, pil, kapatma, şifre doğrulama |
| `os/` | Canlı ISO derleyici (`build-iso.sh`), paket listesi ve sisteme kopyalanan dosyalar |
| `install.sh` | Hama OS'u kurulu bir Ubuntu 24.04 / Debian 12 sistemine kurar |

## Nasıl çalışır

```
açılış → tty1'de otomatik giriş → /etc/profile.d/hama-session.sh
       → hama-session → cage (Wayland, tam ekran) → Electron → shell/index.html
```

- Kabuk `window.hama` köprüsünü görürse gerçek sistemi kullanır; tarayıcıda açılırsa örnek verilerle çalışır (önizleme modu).
- Web uygulamaları (AceTalk, LinkedIn, X, Instagram, Discord, Tarayıcı) Electron `<webview>` içinde, kendi pencerelerinde açılır. Webview'lar sistem köprüsüne erişemez.
- Sistem komutları `runtime/system.js` içinde sabit argümanlarla çalışır: `wpctl`, `brightnessctl`, `nmcli`, `rfkill`, `bluetoothctl`, `systemctl`, `unix_chkpwd`.

## Canlı ISO derlemek

Ubuntu 24.04 üzerinde:

```bash
sudo apt install debootstrap squashfs-tools xorriso mtools grub-pc-bin grub-efi-amd64-bin grub-common curl unzip
```

```bash
sudo ./os/build-iso.sh
```

Çıktı: `build/hama-os-0.1-amd64.iso` (BIOS + UEFI). USB'ye yazmak için:

```bash
sudo dd if=build/hama-os-0.1-amd64.iso of=/dev/sdX bs=4M status=progress conv=fsync
```

Canlı sistemde kullanıcı **hama**, şifre **hama**.

## Kurulu bir sisteme kurmak

```bash
sudo ./install.sh
```

Yeniden başlatınca 1. konsolda Hama OS açılır. Konsola düşmek için `Ctrl+Alt+F2`.

## Geliştirme

Kabuğu tarayıcıda açmak için `shell/index.html` dosyasını açman yeterli. Electron ile:

```bash
cd runtime && npm install && npm run dev
```

Test ekran görüntüsü: `HAMA_SNAPSHOT=/tmp/ekran.png npx electron .`

## Kısayollar

| Kısayol | İş |
|---|---|
| `Win` ya da `Ctrl+Boşluk` | Başlatıcı |
| `Alt+↑ / Alt+↓` | Ses |
| `Esc` | Açık paneli kapat |
| `Ctrl+Shift+E` | Hata ekranlarını göster (tasarım testi) |

## Bilinen eksikler

- Diske kurulum ISO'nun içinde yok; şimdilik kurulu bir sisteme `install.sh` ile kurulur.
- Sadece x86_64. ARM (Raspberry Pi) sonraki adım.
- Düşük donanım için hafif mod henüz yok.
- Wi-Fi şifreli ağa bağlanma ilk denemede test edilmeli.

## Lisans

MIT. AceTalk ikonu ve duvar kâğıtları [AceTalk](https://github.com/ace-official/AceTalk) projesinden.
