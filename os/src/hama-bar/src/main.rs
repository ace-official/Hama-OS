//! hama-bar: Hama OS'un rafı (görev çubuğu).
//!
//! Ekranın altına (ya da üstüne) yapışan bir Wayland panel yüzeyidir (wlr-layer-shell).
//! İkonları, çalışan uygulama çizgilerini ve saati kendisi çizer; fareyi ve dokunmayı
//! kendisi izler. Kabuk (Electron) yalnızca neyin nerede durduğunu söyler, raf o kasarken
//! bile tepki vermeye devam eder.
//!
//! Kabukla konuşma: standart giriş/çıkış üzerinden satır satır JSON.
//!   gelen:  {"t":"model", "show":bool, "bar":[x,y,w,h], "hover":"#rrggbbaa", "rad":8,
//!            "res":"/kabuk/klasörü", "items":[{"k":"anahtar","r":[x,y,w,h],"svg":"<svg…>"}]}
//!           (koordinatlar ekran sunucusunun mantıksal pikseli; svg öğenin kendi boyutunda)
//!           öğede isteğe bağlı "d":[x,y,w,h]: çizim alanı (verilmezse r)
//!   giden:  {"t":"ready"} | {"t":"click","k":"…","b":"l|m|r","x":…,"y":…} | {"t":"wheel","k":"…","d":±1}

use std::collections::HashMap;
use std::io::{Read, Write};
use std::os::fd::AsRawFd;
use std::path::PathBuf;
use std::time::{Duration, Instant};

use resvg::tiny_skia::{self, Color, FillRule, Paint, PathBuilder, Pixmap, PixmapPaint, Rect, Transform};
use resvg::usvg;
use smithay_client_toolkit::{
    compositor::{CompositorHandler, CompositorState, Region},
    delegate_registry,
    dispatch2::Dispatch2,
    output::{OutputHandler, OutputState},
    registry::{ProvidesRegistryState, RegistryState},
    registry_handlers,
    seat::{
        pointer::{PointerEvent, PointerEventKind, PointerHandler, BTN_LEFT, BTN_MIDDLE, BTN_RIGHT},
        touch::TouchHandler,
        Capability, SeatHandler, SeatState,
    },
    shell::{
        wlr_layer::{Anchor, KeyboardInteractivity, Layer, LayerShell, LayerShellHandler, LayerSurface, LayerSurfaceConfigure},
        WaylandSurface,
    },
    shm::{slot::SlotPool, Shm, ShmHandler},
};
use wayland_client::{
    globals::{registry_queue_init, GlobalList},
    protocol::{wl_output, wl_pointer, wl_seat, wl_shm, wl_surface, wl_touch},
    Connection, Proxy, QueueHandle,
};
use wayland_protocols::wp::fractional_scale::v1::client::{
    wp_fractional_scale_manager_v1::WpFractionalScaleManagerV1,
    wp_fractional_scale_v1::{self, WpFractionalScaleV1},
};
use wayland_protocols::wp::viewporter::client::{wp_viewport::WpViewport, wp_viewporter::WpViewporter};

/// Dokunmatikte basılı tutma: sağ tık (menü)
const LONG_PRESS: Duration = Duration::from_millis(500);

struct Item {
    key: String,
    /// Tıklama/üstüne gelme alanı (düğme)
    r: [f64; 4],
    /// Çizim alanı (svg bunu kaplar; düğmenin dışına taşan çizgi/rozet için r'den büyük olabilir)
    d: [f64; 4],
    svg: String,
    /// Çizilmiş hali: (ölçek, resim). Ölçek ya da svg değişince yeniden çizilir.
    cache: Option<(f64, Pixmap)>,
}

#[derive(Default)]
struct Model {
    show: bool,
    bar: [f64; 4],
    hover: Option<Color>,
    rad: f64,
    res: Option<PathBuf>,
    items: Vec<Item>,
}

struct Touch {
    id: i32,
    item: Option<usize>,
    at: Instant,
    pos: (f64, f64),
    fired: bool,
}

struct Bar {
    registry_state: RegistryState,
    seat_state: SeatState,
    output_state: OutputState,
    compositor: CompositorState,
    layer_shell: LayerShell,
    shm: Shm,
    qh: QueueHandle<Bar>,

    layer: Option<LayerSurface>,
    pool: Option<SlotPool>,
    viewport: Option<WpViewport>,
    frac: Option<WpFractionalScaleV1>,
    viewporter: Option<WpViewporter>,
    frac_mgr: Option<WpFractionalScaleManagerV1>,
    /// Yüzeyin mantıksal boyutu (yerleşimden)
    size: (u32, u32),
    configured: bool,
    anchored_top: Option<bool>,
    req_h: u32,
    /// Ölçek: 120'de bir (küsuratlı ölçek protokolü) ya da tam sayı ölçek × 120
    scale120: u32,
    int_scale: i32,

    model: Model,
    hover: Option<usize>,
    pressed: Option<usize>,
    pointer: Option<wl_pointer::WlPointer>,
    touch_dev: Option<wl_touch::WlTouch>,
    touch: Option<Touch>,
    input_hidden: Option<bool>,
    dirty: bool,
    ready_sent: bool,

    fonts: usvg::FontdbResolver,
    exit: bool,
}

fn send(v: serde_json::Value) {
    let mut out = std::io::stdout().lock();
    let _ = writeln!(out, "{}", v);
    let _ = out.flush();
}

fn parse_color(s: &str) -> Option<Color> {
    let h = s.strip_prefix('#')?;
    let b = |i: usize| u8::from_str_radix(h.get(i..i + 2)?, 16).ok();
    match h.len() {
        6 => Some(Color::from_rgba8(b(0)?, b(2)?, b(4)?, 255)),
        8 => Some(Color::from_rgba8(b(0)?, b(2)?, b(4)?, b(6)?)),
        _ => None,
    }
}

fn rect4(v: &serde_json::Value) -> Option<[f64; 4]> {
    let a = v.as_array()?;
    if a.len() != 4 {
        return None;
    }
    let mut r = [0.0; 4];
    for (i, x) in a.iter().enumerate() {
        r[i] = x.as_f64()?;
    }
    Some(r)
}

fn rounded_rect(x: f32, y: f32, w: f32, h: f32, r: f32) -> Option<tiny_skia::Path> {
    let r = r.min(w / 2.0).min(h / 2.0).max(0.0);
    if r <= 0.0 {
        return Some(PathBuilder::from_rect(Rect::from_xywh(x, y, w, h)?));
    }
    // Çeyrek daire için kübik eğri katsayısı
    let k = r * 0.552_284_8;
    let mut p = PathBuilder::new();
    p.move_to(x + r, y);
    p.line_to(x + w - r, y);
    p.cubic_to(x + w - r + k, y, x + w, y + r - k, x + w, y + r);
    p.line_to(x + w, y + h - r);
    p.cubic_to(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h);
    p.line_to(x + r, y + h);
    p.cubic_to(x + r - k, y + h, x, y + h - r + k, x, y + h - r);
    p.line_to(x, y + r);
    p.cubic_to(x, y + r - k, x + r - k, y, x + r, y);
    p.close();
    p.finish()
}

impl Bar {
    fn scale(&self) -> f64 {
        self.scale120 as f64 / 120.0
    }

    /// Ekrandaki bir noktadaki öğe (yüzeye göre mantıksal koordinat)
    fn item_at(&self, x: f64, y: f64) -> Option<usize> {
        if !self.model.show {
            return None;
        }
        let (ox, oy) = (self.model.bar[0], self.model.bar[1]);
        self.model.items.iter().position(|it| {
            let (ix, iy) = (it.r[0] - ox, it.r[1] - oy);
            x >= ix && x < ix + it.r[2] && y >= iy && y < iy + it.r[3]
        })
    }

    fn click(&self, idx: usize, b: &str, pos: (f64, f64)) {
        if let Some(it) = self.model.items.get(idx) {
            send(serde_json::json!({
                "t": "click", "k": it.key, "b": b,
                "x": (pos.0 + self.model.bar[0]).round(), "y": (pos.1 + self.model.bar[1]).round()
            }));
        }
    }

    fn apply_model(&mut self, v: &serde_json::Value) {
        let show = v["show"].as_bool().unwrap_or(true);
        let bar = rect4(&v["bar"]).unwrap_or([0.0, 0.0, 0.0, 0.0]);
        let mut old: HashMap<String, Item> = self.model.items.drain(..).map(|i| (i.key.clone(), i)).collect();
        let mut items = Vec::new();
        if let Some(arr) = v["items"].as_array() {
            for it in arr {
                let (Some(key), Some(r), Some(svg)) = (it["k"].as_str(), rect4(&it["r"]), it["svg"].as_str()) else {
                    continue;
                };
                // Değişmeyen öğenin çizilmiş hali korunur (aynı svg, aynı boyut)
                let d = rect4(&it["d"]).unwrap_or(r);
                let cache = match old.remove(key) {
                    Some(o) if o.svg == svg && o.d[2] == d[2] && o.d[3] == d[3] => o.cache,
                    _ => None,
                };
                items.push(Item { key: key.to_string(), r, d, svg: svg.to_string(), cache });
            }
        }
        self.model = Model {
            show,
            bar,
            hover: v["hover"].as_str().and_then(parse_color),
            rad: v["rad"].as_f64().unwrap_or(8.0),
            res: v["res"].as_str().map(PathBuf::from),
            items,
        };
        // Fare zaten bir öğenin üstündeyse (öğeler kaydıysa) yeniden hesaplanır
        self.hover = None;
        self.pressed = None;
        self.ensure_surface();
        self.dirty = true;
    }

    /// Panel yüzeyini oluştur ya da yükseklik/konum değiştiyse güncelle
    fn ensure_surface(&mut self) {
        let h = self.model.bar[3].round().max(1.0) as u32;
        let top = self.model.bar[1] <= 0.5 && self.model.bar[3] > 0.0;
        if self.layer.is_none() {
            let surface = self.compositor.create_surface(&self.qh);
            if let Some(vp) = &self.viewporter {
                self.viewport = Some(vp.get_viewport(&surface, &self.qh, ()));
            }
            if let (Some(m), Some(_)) = (&self.frac_mgr, &self.viewport) {
                self.frac = Some(m.get_fractional_scale(&surface, &self.qh, FracData));
            }
            let layer = self.layer_shell.create_layer_surface(&self.qh, surface, Layer::Top, Some("hama-bar"), None);
            layer.set_keyboard_interactivity(KeyboardInteractivity::None);
            self.layer = Some(layer);
        }
        let layer = self.layer.as_ref().unwrap();
        if self.anchored_top != Some(top) || self.req_h != h {
            let edge = if top { Anchor::TOP } else { Anchor::BOTTOM };
            layer.set_anchor(edge | Anchor::LEFT | Anchor::RIGHT);
            layer.set_size(0, h);
            // Kabuk alanı zaten ayırıyor: raf pencereleri itmez
            layer.set_exclusive_zone(0);
            self.anchored_top = Some(top);
            self.req_h = h;
            layer.commit();
        }
    }

    fn render_item(&mut self, idx: usize, scale: f64) {
        let res = self.model.res.clone();
        let it = &mut self.model.items[idx];
        if matches!(&it.cache, Some((s, _)) if (*s - scale).abs() < 1e-6) {
            return;
        }
        let pw = (it.d[2] * scale).round().max(1.0) as u32;
        let ph = (it.d[3] * scale).round().max(1.0) as u32;
        let Some(mut pm) = Pixmap::new(pw, ph) else { return };
        let opt = usvg::Options { resources_dir: res, ..Default::default() };
        let resolvers = usvg::Resolvers { font: &self.fonts, ..Default::default() };
        match usvg::Tree::from_str(&it.svg, &opt, &resolvers) {
            Ok(tree) => {
                let sz = tree.size();
                let t = Transform::from_scale(pw as f32 / sz.width(), ph as f32 / sz.height());
                resvg::render(&tree, t, &mut pm.as_mut());
            }
            Err(e) => eprintln!("hama-bar: {} çizilemedi: {}", it.key, e),
        }
        it.cache = Some((scale, pm));
    }

    fn draw(&mut self) {
        if !self.configured || self.layer.is_none() {
            return;
        }
        self.dirty = false;
        let (w, h) = self.size;
        if w == 0 || h == 0 {
            return;
        }
        let scale = self.scale();
        let bw = (w as f64 * scale).round().max(1.0) as u32;
        let bh = (h as f64 * scale).round().max(1.0) as u32;
        let Some(mut pm) = Pixmap::new(bw, bh) else { return };

        if self.model.show {
            let (ox, oy) = (self.model.bar[0], self.model.bar[1]);
            for i in 0..self.model.items.len() {
                self.render_item(i, scale);
            }
            for (i, it) in self.model.items.iter().enumerate() {
                let x = ((it.r[0] - ox) * scale).round() as f32;
                let y = ((it.r[1] - oy) * scale).round() as f32;
                if self.hover == Some(i) || self.pressed == Some(i) {
                    if let Some(mut c) = self.model.hover {
                        if self.pressed == Some(i) {
                            c.set_alpha((c.alpha() * 1.7).min(1.0));
                        }
                        let mut paint = Paint::default();
                        paint.set_color(c);
                        paint.anti_alias = true;
                        if let Some(p) = rounded_rect(x, y, (it.r[2] * scale) as f32, (it.r[3] * scale) as f32, (self.model.rad * scale) as f32) {
                            pm.fill_path(&p, &paint, FillRule::Winding, Transform::identity(), None);
                        }
                    }
                }
                if let Some((_, img)) = &it.cache {
                    let dx = ((it.d[0] - ox) * scale).round() as i32;
                    let dy = ((it.d[1] - oy) * scale).round() as i32;
                    pm.draw_pixmap(dx, dy, img.as_ref(), &PixmapPaint::default(), Transform::identity(), None);
                }
            }
        }

        // Gizliyken (kilit ekranı, tam ekran pencere) tıklamalar alttakine geçer
        let hidden = !self.model.show;
        if self.input_hidden != Some(hidden) {
            let layer = self.layer.as_ref().unwrap();
            if hidden {
                if let Ok(r) = Region::new(&self.compositor) {
                    layer.wl_surface().set_input_region(Some(r.wl_region()));
                }
            } else {
                layer.wl_surface().set_input_region(None);
            }
            self.input_hidden = Some(hidden);
        }

        let stride = bw as i32 * 4;
        let need = (stride * bh as i32) as usize;
        let pool = match &mut self.pool {
            Some(p) => p,
            None => match SlotPool::new(need.max(4096), &self.shm) {
                Ok(p) => self.pool.insert(p),
                Err(e) => {
                    eprintln!("hama-bar: bellek havuzu açılamadı: {}", e);
                    return;
                }
            },
        };
        let Ok((buffer, canvas)) = pool.create_buffer(bw as i32, bh as i32, stride, wl_shm::Format::Argb8888) else {
            return;
        };
        // tiny-skia: RGBA (önceden çarpılmış) → Wayland ARGB8888 (bellekte B,G,R,A)
        for (dst, src) in canvas.chunks_exact_mut(4).zip(pm.data().chunks_exact(4)) {
            dst[0] = src[2];
            dst[1] = src[1];
            dst[2] = src[0];
            dst[3] = src[3];
        }
        let layer = self.layer.as_ref().unwrap();
        let surf = layer.wl_surface();
        if let Some(vp) = &self.viewport {
            vp.set_destination(w as i32, h as i32);
        } else {
            surf.set_buffer_scale(self.int_scale.max(1));
        }
        surf.damage_buffer(0, 0, bw as i32, bh as i32);
        if buffer.attach_to(surf).is_ok() {
            layer.commit();
        }
        if !self.ready_sent && self.model.show {
            self.ready_sent = true;
            send(serde_json::json!({"t": "ready"}));
        }
    }

    fn set_hover(&mut self, h: Option<usize>) {
        if self.hover != h {
            self.hover = h;
            self.dirty = true;
        }
    }

    fn handle_line(&mut self, line: &str) {
        let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else { return };
        match v["t"].as_str() {
            Some("model") => self.apply_model(&v),
            Some("quit") => self.exit = true,
            _ => {}
        }
    }

    /// Basılı tutulan dokunuş yarım saniyeyi geçtiyse menü
    fn check_long_press(&mut self) {
        let fire = match &self.touch {
            Some(t) if !t.fired && t.item.is_some() && t.at.elapsed() >= LONG_PRESS => Some((t.item.unwrap(), t.pos)),
            _ => None,
        };
        if let Some((i, pos)) = fire {
            self.touch.as_mut().unwrap().fired = true;
            self.pressed = None;
            self.dirty = true;
            self.click(i, "r", pos);
        }
    }

    fn poll_timeout(&self) -> i32 {
        match &self.touch {
            Some(t) if !t.fired && t.item.is_some() => {
                LONG_PRESS.saturating_sub(t.at.elapsed()).as_millis() as i32 + 1
            }
            _ => -1,
        }
    }
}

impl CompositorHandler for Bar {
    fn scale_factor_changed(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &wl_surface::WlSurface, f: i32) {
        // Küsuratlı ölçek protokolü yoksa tam sayı ölçek kullanılır
        self.int_scale = f;
        if self.frac.is_none() {
            self.scale120 = (f.max(1) as u32) * 120;
            self.dirty = true;
        }
    }
    fn transform_changed(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &wl_surface::WlSurface, _: wl_output::Transform) {}
    fn frame(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &wl_surface::WlSurface, _: u32) {}
    fn surface_enter(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &wl_surface::WlSurface, _: &wl_output::WlOutput) {}
    fn surface_leave(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &wl_surface::WlSurface, _: &wl_output::WlOutput) {}
}

impl OutputHandler for Bar {
    fn output_state(&mut self) -> &mut OutputState {
        &mut self.output_state
    }
    fn new_output(&mut self, _: &Connection, _: &QueueHandle<Self>, _: wl_output::WlOutput) {}
    fn update_output(&mut self, _: &Connection, _: &QueueHandle<Self>, _: wl_output::WlOutput) {}
    fn output_destroyed(&mut self, _: &Connection, _: &QueueHandle<Self>, _: wl_output::WlOutput) {}
}

impl LayerShellHandler for Bar {
    fn closed(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &LayerSurface) {
        // Ekran sunucusu yüzeyi kapattı (çıkış gitti): yeniden açılır
        self.layer = None;
        self.viewport = None;
        self.frac = None;
        self.configured = false;
        self.anchored_top = None;
        self.input_hidden = None;
        self.ensure_surface();
    }

    fn configure(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &LayerSurface, c: LayerSurfaceConfigure, _: u32) {
        self.size = (c.new_size.0.max(1), c.new_size.1.max(1));
        self.configured = true;
        self.dirty = true;
    }
}

impl SeatHandler for Bar {
    fn seat_state(&mut self) -> &mut SeatState {
        &mut self.seat_state
    }
    fn new_seat(&mut self, _: &Connection, _: &QueueHandle<Self>, _: wl_seat::WlSeat) {}
    fn new_capability(&mut self, _: &Connection, qh: &QueueHandle<Self>, seat: wl_seat::WlSeat, cap: Capability) {
        if cap == Capability::Pointer && self.pointer.is_none() {
            self.pointer = self.seat_state.get_pointer(qh, &seat).ok();
        }
        if cap == Capability::Touch && self.touch_dev.is_none() {
            self.touch_dev = self.seat_state.get_touch(qh, &seat).ok();
        }
    }
    fn remove_capability(&mut self, _: &Connection, _: &QueueHandle<Self>, _: wl_seat::WlSeat, cap: Capability) {
        if cap == Capability::Pointer {
            if let Some(p) = self.pointer.take() {
                p.release();
            }
        }
        if cap == Capability::Touch {
            if let Some(t) = self.touch_dev.take() {
                t.release();
            }
        }
    }
    fn remove_seat(&mut self, _: &Connection, _: &QueueHandle<Self>, _: wl_seat::WlSeat) {}
}

impl PointerHandler for Bar {
    fn pointer_frame(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &wl_pointer::WlPointer, events: &[PointerEvent]) {
        for e in events {
            let ours = self.layer.as_ref().is_some_and(|l| &e.surface == l.wl_surface());
            if !ours {
                continue;
            }
            let (x, y) = e.position;
            match e.kind {
                PointerEventKind::Enter { .. } | PointerEventKind::Motion { .. } => {
                    let h = self.item_at(x, y);
                    self.set_hover(h);
                }
                PointerEventKind::Leave { .. } => {
                    self.set_hover(None);
                    if self.pressed.take().is_some() {
                        self.dirty = true;
                    }
                }
                PointerEventKind::Press { button, .. } => {
                    if button == BTN_LEFT {
                        self.pressed = self.item_at(x, y);
                        self.dirty = true;
                    }
                }
                PointerEventKind::Release { button, .. } => {
                    let at = self.item_at(x, y);
                    match button {
                        BTN_LEFT => {
                            if let (Some(p), Some(a)) = (self.pressed.take(), at) {
                                if p == a {
                                    self.click(a, "l", (x, y));
                                }
                            }
                            self.dirty = true;
                        }
                        BTN_RIGHT => {
                            if let Some(a) = at {
                                self.click(a, "r", (x, y));
                            }
                        }
                        BTN_MIDDLE => {
                            if let Some(a) = at {
                                self.click(a, "m", (x, y));
                            }
                        }
                        _ => {}
                    }
                }
                PointerEventKind::Axis { vertical, .. } => {
                    let v = if vertical.discrete != 0 { vertical.discrete as f64 } else { vertical.absolute };
                    if v != 0.0 {
                        if let Some(it) = self.item_at(x, y).and_then(|i| self.model.items.get(i)) {
                            send(serde_json::json!({ "t": "wheel", "k": it.key, "d": if v > 0.0 { 1 } else { -1 } }));
                        }
                    }
                }
            }
        }
    }
}

impl TouchHandler for Bar {
    fn down(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &wl_touch::WlTouch, _: u32, _: u32, s: wl_surface::WlSurface, id: i32, pos: (f64, f64)) {
        if self.touch.is_some() || !self.layer.as_ref().is_some_and(|l| &s == l.wl_surface()) {
            return;
        }
        let item = self.item_at(pos.0, pos.1);
        self.pressed = item;
        self.dirty = true;
        self.touch = Some(Touch { id, item, at: Instant::now(), pos, fired: false });
    }
    fn up(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &wl_touch::WlTouch, _: u32, _: u32, id: i32) {
        let Some(t) = self.touch.take_if(|t| t.id == id) else { return };
        self.pressed = None;
        self.dirty = true;
        if !t.fired {
            if let (Some(i), Some(a)) = (t.item, self.item_at(t.pos.0, t.pos.1)) {
                if i == a {
                    self.click(i, "l", t.pos);
                }
            }
        }
    }
    fn motion(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &wl_touch::WlTouch, _: u32, id: i32, pos: (f64, f64)) {
        let at = self.item_at(pos.0, pos.1);
        if let Some(t) = self.touch.as_mut().filter(|t| t.id == id) {
            t.pos = pos;
            // Parmak öğeden çıktıysa tıklama sayılmaz
            if at != t.item {
                t.item = None;
                self.pressed = None;
                self.dirty = true;
            }
        }
    }
    fn shape(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &wl_touch::WlTouch, _: i32, _: f64, _: f64) {}
    fn orientation(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &wl_touch::WlTouch, _: i32, _: f64) {}
    fn cancel(&mut self, _: &Connection, _: &QueueHandle<Self>, _: &wl_touch::WlTouch) {
        self.touch = None;
        self.pressed = None;
        self.dirty = true;
    }
}

impl ShmHandler for Bar {
    fn shm_state(&mut self) -> &mut Shm {
        &mut self.shm
    }
}

delegate_registry!(Bar);

impl ProvidesRegistryState for Bar {
    fn registry(&mut self) -> &mut RegistryState {
        &mut self.registry_state
    }
    registry_handlers![OutputState, SeatState];
}

smithay_client_toolkit::delegate_dispatch2!(Bar);

/// Olay göndermeyen nesneler (yönetici ve görüntü alanı)
struct Noop;
impl Dispatch2<WpFractionalScaleManagerV1, Bar> for Noop {
    fn event(&self, _: &mut Bar, _: &WpFractionalScaleManagerV1, _: <WpFractionalScaleManagerV1 as Proxy>::Event, _: &Connection, _: &QueueHandle<Bar>) {}
}
impl Dispatch2<WpViewporter, Bar> for Noop {
    fn event(&self, _: &mut Bar, _: &WpViewporter, _: <WpViewporter as Proxy>::Event, _: &Connection, _: &QueueHandle<Bar>) {}
}
impl Dispatch2<WpViewport, Bar> for () {
    fn event(&self, _: &mut Bar, _: &WpViewport, _: <WpViewport as Proxy>::Event, _: &Connection, _: &QueueHandle<Bar>) {}
}

/// Küsuratlı ölçek (ör. 1,75): ekran sunucusu yüzeyin hangi ölçekte çizilmesini istediğini söyler
struct FracData;
impl Dispatch2<WpFractionalScaleV1, Bar> for FracData {
    fn event(&self, bar: &mut Bar, _: &WpFractionalScaleV1, ev: wp_fractional_scale_v1::Event, _: &Connection, _: &QueueHandle<Bar>) {
        if let wp_fractional_scale_v1::Event::PreferredScale { scale } = ev {
            if scale != bar.scale120 && scale > 0 {
                bar.scale120 = scale;
                bar.dirty = true;
            }
        }
    }
}

fn bind_opt<I: Proxy + 'static, U: Send + Sync + 'static>(g: &GlobalList, qh: &QueueHandle<Bar>, u: U) -> Option<I>
where
    Bar: wayland_client::Dispatch<I, U>,
{
    g.bind::<I, Bar, U>(qh, 1..=1, u).ok()
}

fn main() {
    let conn = match Connection::connect_to_env() {
        Ok(c) => c,
        Err(e) => {
            eprintln!("hama-bar: ekran sunucusuna bağlanılamadı: {}", e);
            std::process::exit(1);
        }
    };
    let (globals, mut queue) = registry_queue_init(&conn).expect("kayıt");
    let qh = queue.handle();
    let compositor = CompositorState::bind(&globals, &qh).expect("wl_compositor yok");
    let layer_shell = match LayerShell::bind(&globals, &qh) {
        Ok(l) => l,
        Err(_) => {
            eprintln!("hama-bar: ekran sunucusunda panel desteği yok");
            std::process::exit(2);
        }
    };
    let shm = Shm::bind(&globals, &qh).expect("wl_shm yok");
    let viewporter: Option<WpViewporter> = bind_opt(&globals, &qh, Noop);
    let frac_mgr: Option<WpFractionalScaleManagerV1> = bind_opt(&globals, &qh, Noop);

    let mut bar = Bar {
        registry_state: RegistryState::new(&globals),
        seat_state: SeatState::new(&globals, &qh),
        output_state: OutputState::new(&globals, &qh),
        compositor,
        layer_shell,
        shm,
        qh: qh.clone(),
        layer: None,
        pool: None,
        viewport: None,
        frac: None,
        viewporter,
        frac_mgr,
        size: (0, 0),
        configured: false,
        anchored_top: None,
        req_h: 0,
        scale120: 120,
        int_scale: 1,
        model: Model::default(),
        hover: None,
        pressed: None,
        pointer: None,
        touch_dev: None,
        touch: None,
        input_hidden: None,
        dirty: false,
        ready_sent: false,
        fonts: usvg::FontdbResolver::system(),
        exit: false,
    };

    // Standart giriş engellemesiz okunur (kabuk modeli gönderir)
    let stdin_fd = std::io::stdin().as_raw_fd();
    unsafe {
        let fl = libc::fcntl(stdin_fd, libc::F_GETFL);
        libc::fcntl(stdin_fd, libc::F_SETFL, fl | libc::O_NONBLOCK);
    }
    let mut inbuf: Vec<u8> = Vec::new();
    let mut chunk = [0u8; 65536];

    while !bar.exit {
        if queue.dispatch_pending(&mut bar).is_err() {
            break;
        }
        bar.check_long_press();
        if bar.dirty {
            bar.draw();
        }
        if conn.flush().is_err() {
            break;
        }
        let Some(guard) = queue.prepare_read() else { continue };
        let wl_fd = guard.connection_fd().as_raw_fd();
        let mut fds = [
            libc::pollfd { fd: wl_fd, events: libc::POLLIN, revents: 0 },
            libc::pollfd { fd: stdin_fd, events: libc::POLLIN, revents: 0 },
        ];
        let n = unsafe { libc::poll(fds.as_mut_ptr(), 2, bar.poll_timeout()) };
        if n < 0 {
            drop(guard);
            if std::io::Error::last_os_error().kind() == std::io::ErrorKind::Interrupted {
                continue;
            }
            break;
        }
        if fds[0].revents & libc::POLLIN != 0 {
            if guard.read().is_err() {
                break;
            }
        } else {
            drop(guard);
            if fds[0].revents & (libc::POLLERR | libc::POLLHUP) != 0 {
                break;
            }
        }
        if fds[1].revents & (libc::POLLIN | libc::POLLHUP) != 0 {
            loop {
                match std::io::stdin().lock().read(&mut chunk) {
                    // Kabuk kapandı: raf da kapanır
                    Ok(0) => {
                        bar.exit = true;
                        break;
                    }
                    Ok(k) => inbuf.extend_from_slice(&chunk[..k]),
                    Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => break,
                    Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
                    Err(_) => {
                        bar.exit = true;
                        break;
                    }
                }
            }
            while let Some(p) = inbuf.iter().position(|&b| b == b'\n') {
                let line: Vec<u8> = inbuf.drain(..=p).collect();
                if let Ok(s) = std::str::from_utf8(&line) {
                    bar.handle_line(s.trim_end());
                }
            }
            // Çok büyük yarım satır: bozuk veri, at
            if inbuf.len() > 16 << 20 {
                inbuf.clear();
            }
        }
    }
}
