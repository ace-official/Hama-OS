# Hama OS

Kod adı: **Project 2** · Arayüz: **Orbit**

Televizyon için hafif bir işletim sistemi. Kumanda, oyun kolu, klavye, fare ve dokunmatikle kullanılır; x64 dizüstü ve masaüstü bilgisayarlarda, Intel Mac'lerde de çalışır. Arayüz (kabuk) tamamen HTML/CSS/JS ile yazılmıştır; altında Ubuntu 26.04 tabanı (eski kurulumlar 24.04'te kalır, Ayarlar > Güncellemeler'den isteğe bağlı yükseltilir), Wayland kiosk sunucusu [cage](https://github.com/cage-kiosk/cage) ve Electron çalışır.

**Sürüm 1.0 (Ivy Isle).** İlk kararlı sürüm.

## İçindekiler

| Klasör | Ne var |
|---|---|
| `shell/` | Arayüz: ana ekran ve hızlı menü (`tv.js`), uygulama ikonları (`assets/apps`), ekran koruyucu, bildirimler ve yerleşik uygulamalar |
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
- Bluetooth `runtime/bluez.js` ile doğrudan D-Bus üzerinden yönetilir. Bilgisayar yalnızca Ayarlar'daki Bluetooth sayfası açıkken görünür olur ve eşleşme kabul eder; her yeni aygıt ekrandaki kodla onaylanır.
- Sistem komutları `runtime/system.js` içinde sabit argümanlarla çalışır: `wpctl`, `brightnessctl`, `nmcli`, `rfkill`, `systemctl`, `unix_chkpwd`.

## Kullanım

| | Kumanda / klavye | Oyun kolu |
|---|---|---|
| Gez | Ok tuşları | Yön tuşları ya da sol çubuk |
| Aç, tıkla | Tamam / Enter | A |
| Geri | Geri / Esc | B |
| Ana ekran | Ana ekran / Super | Hama (Xbox, PS) tuşu |
| Hızlı menü | Menü / M, uygulamada Super+A | Menü |
| Bölüm değiştir | Q, E | LB, RB |
| Kanal değiştir (yayın tam ekranken) | Yukarı, Aşağı | Yön tuşları |
| Menü (yayın tam ekranken) | Sol | Sol |
| Kanal numarası, son kanal | 0-9, 0 | |
| Favori kanal | Listede Tamam'a basılı tut | A'ya basılı tut |

Touchpad: yayında iki parmakla yukarı-aşağı kanal değiştirir, yana kaydırmak ya da imleci sol kenara dayamak menüyü açar. Kanal listesinde sağ tık favoriye ekler.

## Canlı ISO derlemek

Ubuntu 24.04 ya da 26.04 üzerinde (ISO, Ubuntu 26.04 "resolute" tabanlı derlenir):

```bash
sudo apt install debootstrap squashfs-tools xorriso mtools grub-pc-bin grub-efi-amd64-bin grub-common curl unzip
```

```bash
sudo ./os/build-iso.sh
```

Çıktı: `build/hama-os-<sürüm>-amd64.iso` (BIOS + UEFI). USB'ye yazmak için:

```bash
sudo dd if=build/hama-os-0.2.0-amd64.iso of=/dev/sdX bs=4M status=progress conv=fsync
```

Canlı sistemde kullanıcı **hama**, şifre **hama**.

## ARM: Snapdragon X, Raspberry Pi, MediaTek Kompanio

| Cihaz | Dosya | Nasıl |
| --- | --- | --- |
| Snapdragon X dizüstüler (X Elite, X Plus) | `hama-os-<sürüm>-arm64.iso` | USB'ye yazılır, x86'daki gibi denenir ve kurulur |
| Raspberry Pi 4, 400, 5, 500 (en az 4 GB RAM) | `hama-os-<sürüm>-raspberry-pi.img.xz` | SD karta ya da USB belleğe yazılır, kurulum yok |
| Kompanio 500, 520, 528, 820, 828, 838, 1200, 1380 Chromebook | `hama-os-<sürüm>-kompanio.img.xz` | USB belleğe ya da SD karta yazılır, kurulum yok |

> [!WARNING]
> **İndirdikten sonra, yazmadan önce oku**
> - Dosyayı yazdığın USB bellek ya da SD karttaki her şey silinir.
> - **Snapdragon X:** Windows'u önceden silme; ses, pil ve ekran kartı dosyaları kurulumda oradan alınır. Windows'ta Aygıt şifrelemesi açıksa önce kapat. Secure Boot kapatılmalı.
> - **Raspberry Pi:** Recovery ve Developer seçenekleri yok.
> - **Kompanio:** Geliştirici moduna geçince Chromebook'taki bütün dosyalar silinir, önce yedek al. Kompanio Ultra desteklenmiyor. Recovery ve Developer seçenekleri yok.
>
> Dosya Hama OS'un tarayıcısıyla ya da Schnell ile indirilince bu uyarılar bildirim olarak da çıkar.

x86 bilgisayarda derlemek için:

```bash
sudo apt install qemu-user-static cgpt fdisk dosfstools mtools e2fsprogs xz-utils
```

```bash
sudo ARCH=arm64 ./os/build-iso.sh
```

```bash
sudo ./os/build-arm-image.sh pi
```

```bash
sudo ./os/build-arm-image.sh kompanio
```

Hazır imajı yazmak için (`/dev/sdX` kart ya da bellek):

```bash
xz -dc build/hama-os-<sürüm>-raspberry-pi.img.xz | sudo dd of=/dev/sdX bs=4M status=progress conv=fsync
```

Hazır imajda dil, saat ve hesap ilk açılışta sorulur; disk ilk açılışta kendiliğinden tam boyuta büyür.

- **Snapdragon X:** Secure Boot kapatılır. Ses, pil ve ekran kartının dosyaları üreticiye özeldir; kurulum bunları bilgisayardaki Windows'tan alır. Windows'ta **Aygıt şifrelemesi** açıksa önce kapat. Tanınan modeller: Ubuntu 26.04 çekirdeğindeki `x1e*` ve `x1p*` cihaz listesi.
- **Kompanio:** Chromebook geliştirici moduna alınır (içindeki dosyalar silinir), ChromeOS'ta `enable_dev_usb_boot` çalıştırılır, açılışta Ctrl+U'ya basılır. Kompanio Ultra (MT8196) çekirdekte henüz yok.
- Pi ve Chromebook'ta GRUB, Hama Recovery ve Developer seçeneği yoktur. İkisi de yeni çekirdeği bir kez dener, açılmazsa eskisine döner.
- ARM programları `os/rootfs-arm64` içindedir (`hama-comp`, `hama-cage`, `libhama-input.so`). Kaynak değişince iki mimari için de derlenir.

## Diske kurmak

Canlı USB'den açınca başlatıcıda **Diske Kur** uygulaması çıkar. Üç seçenek var:

| Seçenek | Ne olur | Açılış |
|---|---|---|
| **Boş alan** | Diskteki ayrılmamış alana yeni bölüm açılır, hiçbir şey silinmez | Mevcut sistemin açılışına dokunulmaz |
| **Bölüm** | Seçilen bölüm silinip Hama OS kurulur | Mevcut sistemin açılışına dokunulmaz |
| **Tüm disk** | Diskteki her şey silinir | Hama OS kendi açılış yöneticisini kurar |

Kullanılan bölümler, açılış (EFI) bölümü ve canlı USB'nin kendisi seçilemez. İçinde veri olan bir bölüm ya da tüm disk için **SİL** yazarak onay istenir.

Yanında başka bir Linux varsa (örneğin Xubuntu), kurulumdan sonra o sistemde şunu çalıştır, açılış menüsüne "Hama OS" eklenir:

```bash
echo GRUB_DISABLE_OS_PROBER=false | sudo tee -a /etc/default/grub
sudo update-grub
```

Boş alan açmak için mevcut bölümü küçültmen gerekiyorsa bunu kurulumdan önce GParted ile yap (kullanımdaki bölüm küçültülemez; GParted'ı başka bir canlı USB'den çalıştır).

## Açılış menüsü: Developer ve Recovery

Açılış menüsü (GRUB) sistem dili ne olursa olsun İngilizcedir. Bilgisayar açılırken birkaç saniye görünür.

**Hama OS Developer** sistemi ayrı bir katmanda açar (`hama.dev=1`). Alt katman normal Hama OS'tur ve değişmez; Developer'da terminalle ya da arayüzle yapılan her değişiklik diskteki `/.hama-dev` katmanına yazılır, normal açılışta görünmez.

- Terminal uygulaması yönetici hesabının şifresiyle root olarak açılır.
- `apt`, `dpkg`, `snap`, `flatpak`, `pip`, `npm` gibi kurucular kapalıdır; `/usr` salt okunurdur ve geri kalan her yer `noexec` bağlanır. Uygulama yalnızca mağazadan kurulur: `hama install "uygulama"` (`hama list`, `hama search`, `hama remove`, `hama open`).
- `hama reset` Developer'ı bir sonraki açılışta sıfırlar. Hama OS güncellenince Developer'daki sistem değişiklikleri silinir, kişisel dosyalar kalır.
- Sistemdeki yorumlayıcılarla (`python3`, `bash`) yazılan betikler çalışır; bunlar engellenmez.

**Hama Recovery** internete bağlanıp (Wi-Fi ya da Ethernet) son kararlı sürümü kurar, tarayıcı da içerir. Dosyalar, hesaplar ve ayarlar kalır. Diske kurulumda kendi bölümüne (`HAMA_RECOVERY`, salt okunur) yazılır ve güncellemeler ona dokunmaz. Ayrı bölüm "Tüm disk" ve "Boş alan" kurulumlarında, Hama OS'a en az 20 GB kalıyorsa oluşturulur. Eski kurulumlarda ve bölüme kurulumda Recovery sistemin içinden açılır. Canlı USB'nin menüsünde de vardır.

## Güncellemeler

Diske kurulu sistemde **Ayarlar > Güncellemeler**. Hama OS günde bir kez `VERSION` dosyasına bakar; yeni sürüm varsa bildirim çıkar.

Sürüm numarası `3.N.k`: `N` yeni sürüm, `k` küçük düzeltme.

- **Küçük düzeltme** (`k` artar): `hama-sessiz.timer` arkadan indirir, `/opt/hama/hazir` klasöründe hazırlar. Yalnızca arayüz değiştiyse açık uygulama yokken yerine konur: ekran kilitliyken ya da ana ekranda 1 dakika (yayın açıksa 10 dakika) dokunulmayınca; oturum kapanmaz. Ayarlar > Güncellemeler > Şimdi kur beklemeden kurar. Sistem dosyası ya da motor değiştiyse bir sonraki açılışta (`hama-hazir`).
  Gelince "Küçük güncelleme var, arka planda kurulacak.", kurulunca "Güncelleme Kuruldu" mesajı çıkar.
- **Yeni sürüm** (`N` artar): kullanıcı onaylar, yeniden başlatınca kurulur.
- Yeni arayüz açılmazsa önceki sürüm kendiliğinden geri gelir ve o düzeltme bir daha kendiliğinden kurulmaz.


- Güncelleme: `/etc/hama/update.conf` içindeki depodan (`REPO`, `BRANCH`) kabuk, Electron kabuğu ve sistem betikleri iner.
- Kanal: Ayarlar > Güncellemeler > Güncelleme kanalı. **Kararlı** `BRANCH` dalından (`main`), **Test** `TEST_BRANCH` dalından (`test`) güncellenir. Seçim `/var/lib/hama/channel` dosyasında durur. Test'ten Kararlı'ya dönünce sürüm geri alınmaz; kararlı sürüm kurulu sürümü geçince güncelleme gelir.
- Depo gizliyse `TOKEN` satırına sadece okuma yetkili bir GitHub token yaz.
- Yeni sürüm yayınlamak: değişiklikleri yap, `VERSION` dosyasındaki numarayı artır (küçük düzeltmede son hane, yeni özellikte ortadaki), `main` dalına gönder.
- Güncellemeden sonra masaüstü 30 saniye içinde kapanırsa otomatik olarak önceki sürüme dönülür.
- Alttaki Ubuntu paketleri `apt` ile ayrıca güncellenir.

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

- x86_64 ve ARM (Snapdragon X, Raspberry Pi 4/5, MediaTek Kompanio). Apple Silicon yok.
- Düşük donanım için hafif mod henüz yok.
- Wi-Fi şifreli ağa bağlanma ilk denemede test edilmeli.

## Lisans

MIT. AceTalk ikonu ve duvar kâğıtları [AceTalk](https://github.com/ace-official/AceTalk) projesinden.
