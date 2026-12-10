# hama-comp

Hama OS'un ekran sunucusu (Wayland compositor). [cage](https://github.com/cage-kiosk/cage) 0.2.1
üzerine kuruludur (MIT, bkz. LICENSE); çizim tableti desteği (eski `os/src/cage-tablet.patch`) içindedir.

Cage'den farkları:
- Yalnızca Hama'nın kendi programları bağlanabilir (`/opt/hama/electron/`, `/usr/bin/grim`).
  İzin listesinde olmayan programa hiçbir Wayland arayüzü gösterilmez. `HAMA_COMP_ALLOW`
  (":" ile ayrılmış yol listesi, "/" ile biten klasör demektir) listeye ekleme yapar.
- XWayland varsayılan olarak kapalı; `-x` ile açılır (ileride Hama Rivo için).
- Pencere animasyonları ekran sunucusunda çizilir (`hama_anim.c`). Kabuk, `HAMA_COMP_SOCK`
  soketinden satır komutları gönderir: `snap`, `set`, `anim`, `wait`, `drop`, `dropall`, `ping`.
  `snap` ekranın o anki görüntüsünü kopyalar (programın tamponu kilitlenmez), görüntü kabuğun
  üstünde ayrı bir katmanda büyür/küçülür/solar; kabuk bu sırada arkada rahatça çizer.
  Katmanlar 4 sn sonra kendiliğinden silinir. Yazı ekranına geçiş (`-s`, Ctrl+Alt+F1-F12) açıktır.

## Derleme (Ubuntu 26.04, wlroots 0.19)

    apt install meson ninja-build pkg-config libwlroots-0.19-dev libxkbcommon-dev wayland-protocols
    meson setup build --buildtype=release && ninja -C build
    strip -o ../../rootfs/usr/local/bin/hama-comp build/hama-comp

## İç içe deneme (X11 içinde, ekran kartı olmadan)

    WLR_BACKENDS=x11 WLR_RENDERER=pixman build/hama-comp -- \
      /opt/hama/electron/electron --ozone-platform=wayland /opt/hama/runtime
