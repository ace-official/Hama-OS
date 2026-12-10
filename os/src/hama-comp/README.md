# hama-comp

Hama OS'un ekran sunucusu (Wayland compositor). [cage](https://github.com/cage-kiosk/cage) 0.2.1
üzerine kuruludur (MIT, bkz. LICENSE); çizim tableti desteği (eski `os/src/cage-tablet.patch`) içindedir.

Cage'den farkları:
- Yalnızca Hama'nın kendi programları bağlanabilir (`/opt/hama/electron/`, `/usr/bin/grim`).
  İzin listesinde olmayan programa hiçbir Wayland arayüzü gösterilmez. `HAMA_COMP_ALLOW`
  (":" ile ayrılmış yol listesi, "/" ile biten klasör demektir) listeye ekleme yapar.
- Yazı ekranına (tty) geçiş yok; `-s` yok sayılır.
- XWayland varsayılan olarak kapalı; `-x` ile açılır (ileride Hama Rivo için).

## Derleme (Ubuntu 26.04, wlroots 0.19)

    apt install meson ninja-build pkg-config libwlroots-0.19-dev libxkbcommon-dev wayland-protocols
    meson setup build --buildtype=release && ninja -C build
    strip -o ../../rootfs/usr/local/bin/hama-comp build/hama-comp

## İç içe deneme (X11 içinde, ekran kartı olmadan)

    WLR_BACKENDS=x11 WLR_RENDERER=pixman build/hama-comp -- \
      /opt/hama/electron/electron --ozone-platform=wayland /opt/hama/runtime
