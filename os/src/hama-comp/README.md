# hama-comp

Hama OS'un ekran sunucusu (Wayland compositor). [cage](https://github.com/cage-kiosk/cage) 0.2.1
üzerine kuruludur (MIT, bkz. LICENSE); çizim tableti desteği (eski `os/src/cage-tablet.patch`) içindedir.

Cage'den farkları:
- Yalnızca Hama'nın kendi programları bağlanabilir (`/opt/hama/electron/`, `/usr/bin/grim`).
  İzin listesinde olmayan programa hiçbir Wayland arayüzü gösterilmez. `HAMA_COMP_ALLOW`
  (":" ile ayrılmış yol listesi, "/" ile biten klasör demektir) listeye ekleme yapar.
- XWayland varsayılan olarak kapalı; `-x` ile ya da kabuktan `rivo 1` ile (tembel) açılır.
- Pencere animasyonları ekran sunucusunda çizilir (`hama_anim.c`). Kabuk, `HAMA_COMP_SOCK`
  soketinden satır komutları gönderir: `snap`, `set`, `anim`, `wait`, `drop`, `dropall`, `ping`,
  `want R G B MS`: kabuk bir değişikliği (pencere aç/kapat) yaptığı anda köşe pikseline (0,0) her seferinde farklı bir renk koyar; ekran sunucusu gelen karede o rengi görünce yanıt verir, MS içinde gelmezse `err zaman` (kare saymak ekran kartlı makinede güvenilir değildi, yolda kalmış eski kareler sayılıyordu). Eski `mark` / `fresh N MS` de duruyor.
  `snap` ekranın o anki görüntüsünü kopyalar (programın tamponu kilitlenmez), görüntü kabuğun
  üstünde ayrı bir katmanda büyür/küçülür/solar; kabuk bu sırada arkada rahatça çizer.
  Katmanlar 4 sn sonra kendiliğinden silinir. Yazı ekranına geçiş (`-s`, Ctrl+Alt+F1-F12) açıktır.
- linux-dmabuf sahneye bağlıdır (`wlr_scene_set_linux_dmabuf_v1`): istemci doğrudan ekrana verilebilecek
  tamponlar ayırır, tam ekran kabuk ve video kareleri bir kez daha kopyalanmadan gösterilir (direct scanout).
- Küsuratlı ölçek (`wp_fractional_scale_v1`): oturum `HAMA_NATIVE_SCALE=1` ve `HAMA_SCALE` (ör. 1.75)
  verir, ekran bu ölçekle açılır. Kabuk (Chromium) her şeyi ekranın gerçek pikselinde, doğru ölçekte
  vektörel çizer; sayfa yakınlaştırması ve ekran sunucusunda büyütme/küçültme yoktur. Kabuğun gönderdiği
  koordinatlar mantıksal birimdedir (CSS pikseli). X11 (Xwayland) programları ölçeği bilmez, sahne onları büyütür.

## Yabancı pencereler (`hama_wm.c`)

### 2.0: Hama uygulamaları (gerçek pencereler)

Her Hama uygulaması kendi Electron penceresinde açılır (`runtime/main.js` `hama:winOpen`, sayfa `index.html?win=KİMLİK`).
Başlığı `hama-app:KİMLİK:AD` olan pencereyi ekran sunucusu yabancı pencere gibi yönetir (yüzer, başlık çubuğu, taşıma,
boyutlandırma, küçültme). Önek başlıkta gösterilmez; simge `$XDG_RUNTIME_DIR/hama-icons/KİMLİK.png` dosyasından gelir.

- `occl i çapa X Y W H` / `occl end n`: kabuğun bir bölümünü gerçek pencerelerin üstünde gösterir (menüler, raf, öndeki
  kabuk pencereleri). Çapa 0 en üst demektir. Kapanan parça kabuğun tamponunu bırakır; bırakmazsa kabuk çizemez olur.
- `kfocus shell|top`: klavye odağı kabuğa ya da en üstteki pencereye geçer.
- Yalnız basılan Super her zaman kabuğa bildirilir (`! key super`); uygulama donsa da başlatıcı açılır.
- Ayarlar, Mağaza, Oh My Shell, AceTalk ve Saatler kabuğun içinde çizilmeye devam eder.

### Rivo zamanından kalan bölüm

> Hama Rivo 1.6.4'te kaldırıldı; kabuk artık `rivo 1` göndermez. Aşağısı o zamanki tasarımdır, pencere yönetimi 2.0'da
> Hama uygulamaları için kullanılır.

Rivo (Mağaza'dan yüklenen isteğe bağlı uygulama) Flathub programlarını Flatpak ile kurardı.
Bu programların pencerelerini ekran sunucusu yönetir:

- "Yabancı" pencere: X11 (Xwayland) pencereleri, `wp_security_context` ile bağlanan Flatpak
  programları ve `xdg-desktop-portal-gtk`. Kabuğun pencerelerinin üstündeki ayrı bir katmanda,
  çalışma alanında (`area`) yüzer: programın istediği boyutta ortada açılır (aynı yerde başka pencere
  varsa çapraz kayar), alandan büyük isteyen büyütülmüş açılır; tam ekran isteyen oyun rafı da kaplar.
  Birden çok pencere aynı anda görünür; tıklanan öne gelir.
- Taşıma/boyutlandırma: çerçevesini kendisi çizen programlar (GTK, Sober) `xdg_toplevel.move/resize`
  ister (X11'de `_NET_WM_MOVERESIZE`); bizim çizdiğimiz çubukta başlıktan sürükle, kenarın 7 px
  dışından ya da çubuğun üst kenarından boyutlandır. Büyütülmüş pencere sürüklenince eski boyutuna
  döner (imleç başlıkta aynı oranda kalır); ekranın üst kenarına bırakılan pencere büyür; başlığa çift
  tıklama büyütür/geri alır. Pencere alanın dışına kaçamaz (başlığından tutulabilecek kadar kalır).
- `wm_capabilities`: wlroots bit bayraklarıyla (`WLR_XDG_TOPLEVEL_WM_CAPABILITIES_*`) küçült, büyüt
  ve tam ekran bildirilir. 1.3.7'ye kadar protokol sıra numaraları gidiyordu; küçültme hiç
  bildirilmediği için GTK'nın küçült tuşu pasifti.
- Arayüz süzgeci: Flatpak'in kendisi yalnızca güvenlik bağlamı arayüzünü görür (Rivo açıkken);
  kutudaki programlar kısıtlı bir listeyi görür (ekran görüntüsü, giriş yakalama vb. yok).
  Başka kökteki (chroot/kapsayıcı) süreçler reddedilir.
- Komutlar: `area X Y W H [TH]` (TH: başlık çubuğu yüksekliği, kabuğun pencere başlığıyla aynı), `cover 0|1`
  (menü/kilit açıkken gizle), `wshow ID [X Y W H]`, `wmin ID|all [X Y W H]` (X Y W H: raftaki
  simgenin yeri; animasyon oraya küçülür/oradan büyür), `wclose ID|all`, `rivo 1` (yanıt: X11
  DISPLAY), `wlist` (olaylara abone ol), `wmax ID [0|1]` (büyüt/geri al), `deco ARKA YAZI ÜZERİNE
  YAZI-TİPİ PX KALINLIK` (başlık çubuğunun görünümü: renkler `#rrggbbaa`, yazı tipinde boşluk yerine `+`).
- İmleç (`seat.c`): açılışta gizlidir; fare, dokunmatik yüzey ya da kalem gerçekten oynayınca görünür, 4 sn dokunulmazsa ya da
  ok/OK/Geri tuşuna basılınca gizlenir. `cursor` komutu bu özelliğin varlığını sorar, `cursor hide` hemen gizler.
- Olaylar (`!` ile başlar): `view ID\tAPPID\tBAŞLIK\tGÖRÜNÜR\t0` (son alan eskiden kabuğun çubuk
  çizip çizmeyeceğiydi, artık hep 0), `title ID\tBAŞLIK`, `gone ID`,
  `focus ID|0`, `minreq ID` (program küçültülmek istedi), `key super` (yabancı pencere odaktayken
  tek başına Super).
- Başlık çubuğu: GTK programları kendi çubuğunu çizer (küçült + büyüt + kapat, GSettings
  `90_hama-rivo.gschema.override`). Kendi çubuğu olmayan pencerelerin (xdg-decoration'da sunucu
  tarafı, X11'de `decorations` tam) çubuğunu ekran sunucusu çizer (`hama_deco.c`, cairo + pango):
  pencerenin sahne ağacında, içeriğin hemen üstünde, onunla birlikte taşınır ve üst üste binmede
  doğru sırada kalır. Görünüm kabuğun pencere başlığıyla aynı (ikon, ad, küçült/büyüt/kapat, kapat
  üzerine gelince #C2456B); renk ve yazı tipini kabuk `deco` ile verir, ekran ölçeğinde net çizilir.
  Simge: Flatpak'in dışa aktardığı hicolor PNG (`app_id` doğrulanır).
- Animasyonlar ekran sunucusunda: açılış (doğru boyutta ilk kare beklenir), kapanış, küçültme ve
  geri getirme.
- Oyunlar için imleç kilitleme/sınırlama (`pointer-constraints-v1`).

## Paneller (`hama_layer.c`)

`wlr-layer-shell-unstable-v1` (sürüm 4) desteği: ekranın kenarına yapışan panel yüzeyleri. Şu an bunu
kullanan bir Hama programı yok (deneysel Rust raf 1.3.8.2'de kaldırıldı).

- Yalnızca izin listesindeki programlar panel açabilir.
- Arka plan/alt katman tüm pencerelerin altında, üst/kaplama katmanı Rivo pencerelerinin üstünde,
  animasyonların altında durur.
- Öndeki Rivo penceresi tam ekransa üst katman gizlenir.
- Panele tıklamak klavye odağını kabuğa verir.
- Panel ayrılmış alan (exclusive zone) isterse pencereler ona göre küçülür.
- `protocols/wlr-layer-shell-unstable-v1.xml`: wlr-protocols'tan (MIT).

## Derleme (Ubuntu 26.04, wlroots 0.19)

    apt install meson ninja-build pkg-config libwlroots-0.19-dev libxkbcommon-dev wayland-protocols libpango1.0-dev libcairo2-dev
    meson setup build --buildtype=release && ninja -C build
    strip -o ../../rootfs/usr/local/bin/hama-comp build/hama-comp

## İç içe deneme (X11 içinde, ekran kartı olmadan)

    WLR_BACKENDS=x11 WLR_RENDERER=pixman build/hama-comp -- \
      /opt/hama/electron/electron --ozone-platform=wayland /opt/hama/runtime

Belirli bir çözünürlük ve ölçek denemek için (yalnızca `HAMA_COMP_TEST=1` iken):

    HAMA_COMP_TEST=1 HAMA_COMP_MODE=2880x1800 HAMA_NATIVE_SCALE=1 HAMA_SCALE=1.75 build/hama-comp ...
