# hama-bar

Hama OS'un rafı (görev çubuğu), Rust ile. Kabuk (Electron) kasarken bile raf anında tepki verir:
fareyi, dokunmayı ve çizimi ayrı bir program yapar.

## Nasıl çalışır

- `hama-comp`'ta bir panel yüzeyi açar (`wlr-layer-shell`, üst katman), ekranın altına ya da üstüne yapışır.
- Kabuk rafın arka planını (renk, cam, gölge) çizmeye devam eder, düğmeleri gizler. Her düğmeyi kendi
  boyutunda bir SVG'ye çevirip gönderir (`shell/index.html`, "Rust raf" bölümü); raf onları
  `resvg` ile çizer, değişmeyenleri yeniden çizmez.
- Üstüne gelme vurgusu ve basma hali rafın kendisinde, kabuğa sormadan çizilir.
- Tıklama (sol/orta/sağ), dokunma (uzun basış = sağ tık) ve tekerlek kabuğa geri gönderilir; kabuk
  onları ilgili düğmeye iletir, yani düğmelerin bütün davranışı aynı kalır.
- Kilit ekranı, tam ekran pencere ya da raf boyutu değişirken raf boş çizer ve tıklamaları alttakine
  bırakır; o sırada HTML raf görünür.
- Küsuratlı ölçek (`wp-fractional-scale-v1` + `wp-viewporter`): ekranın gerçek pikselinde, net çizer.
- Program yoksa, açılamazsa ya da kapanırsa kabuk HTML rafa döner (3 kez yeniden dener).
  Oh my Shell → Raf → "Hızlı raf" ile kapatılabilir.

## Kabukla konuşma (standart giriş/çıkış, satır satır JSON)

```
gelen:  {"t":"model","show":true,"bar":[x,y,w,h],"hover":"#rrggbbaa","rad":8,"res":"/kabuk/",
         "items":[{"k":"app:notes","r":[x,y,w,h],"d":[x,y,w,h],"svg":"<svg …>"}]}
        {"t":"quit"}
giden:  {"t":"ready"}
        {"t":"click","k":"app:notes","b":"l|m|r","x":…,"y":…}
        {"t":"wheel","k":"id:bVol","d":1}
```

Koordinatlar ekran sunucusunun mantıksal pikseli. `r` düğmenin alanı (tıklama/vurgu), `d` çizim alanı
(çalışan uygulama çizgisi gibi düğmeden taşan parçalar için).

## Derleme

```
cargo build --release
cp target/release/hama-bar ../../rootfs/usr/local/bin/hama-bar
```

Bağımlılıklar: smithay-client-toolkit, wayland-client/protocols, resvg, serde_json, libc.
Çalışırken yalnızca libc'ye bağlı.
