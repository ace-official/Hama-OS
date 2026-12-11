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

## Hama Rivo pencereleri (`hama_wm.c`)

Rivo (Mağaza'dan yüklenen isteğe bağlı uygulama) Flathub programlarını Flatpak ile kurar.
Bu programların pencerelerini ekran sunucusu yönetir:

- "Yabancı" pencere: X11 (Xwayland) pencereleri, `wp_security_context` ile bağlanan Flatpak
  programları ve `xdg-desktop-portal-gtk`. Kabuğun pencerelerinin üstündeki ayrı bir katmanda durur,
  çalışma alanını (`area`) kaplar; tam ekran isteyen oyun rafı da kaplar.
- Arayüz süzgeci: Flatpak'in kendisi yalnızca güvenlik bağlamı arayüzünü görür (Rivo açıkken);
  kutudaki programlar kısıtlı bir listeyi görür (ekran görüntüsü, giriş yakalama vb. yok).
  Başka kökteki (chroot/kapsayıcı) süreçler reddedilir.
- Komutlar: `area X Y W H [TH]` (TH: kabuğun çizdiği başlık çubuğu yüksekliği), `cover 0|1`
  (menü/kilit açıkken gizle), `wshow ID [X Y W H]`, `wmin ID|all [X Y W H]` (X Y W H: raftaki
  simgenin yeri; animasyon oraya küçülür/oradan büyür), `wclose ID|all`, `rivo 1` (yanıt: X11
  DISPLAY), `wlist` (olaylara abone ol).
- Olaylar (`!` ile başlar): `view ID\tAPPID\tBAŞLIK\tGÖRÜNÜR\tDEKOR`, `title ID\tBAŞLIK`, `gone ID`,
  `focus ID|0`, `minreq ID` (program küçültülmek istedi), `key super` (yabancı pencere odaktayken
  tek başına Super).
- Başlık çubuğu: GTK programları kendi çubuğunu çizer (simge durumuna küçült + kapat, GSettings
  `90_hama-rivo.gschema.override`). Kendi çubuğu olmayan pencereler (xdg-decoration'da sunucu
  tarafı, X11'de `decorations` tam) `DEKOR=1` alır: alan TH kadar aşağı kayar, kabuk üstüne Hama
  çubuğunu koyar.
- Animasyonlar ekran sunucusunda: açılış (doğru boyutta ilk kare beklenir), kapanış, küçültme ve
  geri getirme. Yeni pencere açılınca diğerleri geri çekilir; kapanınca/küçülünce en son geri
  çekilen geri gelir.
- Oyunlar için imleç kilitleme/sınırlama (`pointer-constraints-v1`).

## Derleme (Ubuntu 26.04, wlroots 0.19)

    apt install meson ninja-build pkg-config libwlroots-0.19-dev libxkbcommon-dev wayland-protocols
    meson setup build --buildtype=release && ninja -C build
    strip -o ../../rootfs/usr/local/bin/hama-comp build/hama-comp

## İç içe deneme (X11 içinde, ekran kartı olmadan)

    WLR_BACKENDS=x11 WLR_RENDERER=pixman build/hama-comp -- \
      /opt/hama/electron/electron --ozone-platform=wayland /opt/hama/runtime

Belirli bir çözünürlük ve ölçek denemek için (yalnızca `HAMA_COMP_TEST=1` iken):

    HAMA_COMP_TEST=1 HAMA_COMP_MODE=2880x1800 HAMA_NATIVE_SCALE=1 HAMA_SCALE=1.75 build/hama-comp ...
