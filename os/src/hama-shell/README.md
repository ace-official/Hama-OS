# hama-shell

Hama OS kabuğunun (Orbit) Rust ile yeniden yazımı. Henüz oturumda çalıştırılmıyor; mevcut
Electron kabuğu yerinde duruyor.

## Plan

1. Raf, başlatıcı, hızlı ayarlar, bildirimler, OSD, kilit ekranı ve masaüstü widgetları Rust'ta.
   Her biri `hama-comp`'ta ayrı bir panel yüzeyi (`wlr-layer-shell`). Görünüm Orbit'in aynısı,
   üstüne widgetlar ve animasyonlar.
2. Uygulamalar ayrı, gerçek pencereler: web uygulamaları ve eski HTML uygulamaları Electron'da
   ama her biri kendi penceresinde; `hama-comp` yönetir.
3. Ayarlar ve sistem ekranları, sonra kendi uygulamalarımız birer birer.

## Kullanılanlar

- [iced](https://iced.rs) 0.14: arayüz (ekran kartıyla `wgpu`, olmazsa `tiny-skia` ile yazılımda çizer)
- [iced_layershell](https://github.com/waycrate/exwlshelleventloop): Wayland panel yüzeyleri

`winit-core`/`winit-common` 0.31.0-beta.2'ye sabit (Cargo.lock): sonraki beta `iced_exdevtools`'u bozuyor.

## Derleme ve deneme

```
cargo build --release
```

İç içe deneme: `hama-comp`'u `HAMA_COMP_TEST=1 WLR_BACKENDS=x11` ile çalıştır,
`HAMA_COMP_ALLOW` ile bu programa panel izni ver, sonra `WAYLAND_DISPLAY` ile başlat.
