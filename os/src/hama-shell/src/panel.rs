//! Açılır paneller (hızlı ayarlar, bildirimler, takvim, güç): genel ayna.
//! Kabuk panelin kutularını, yazılarını, ikonlarını ve kaydırıcılarını konumlarıyla yollar; burada canvas'a
//! çizilir. Basma/sürükleme/bırakma/tekerlek konumla geri gider, kabuk aynı noktadaki öğeye iletir.
//! Böylece her panelin davranışı kabukta kalır; çizim ve akıcılık burada.
use crate::bridge::color;
use iced::mouse;
use iced::widget::canvas::{self, path::Path, Cache, Frame, Geometry, Stroke, Text};
use iced::widget::svg;
use iced::{alignment, border, Color, Font, Point, Rectangle, Renderer, Size, Theme};
use serde_json::Value;
use std::collections::HashMap;
use std::time::Instant;

#[derive(Debug, Clone)]
enum Kind {
    Box { bg: Option<Color>, rad: f32, bc: Option<Color>, bw: f32 },
    Svg(u32),
    Img(u32),
    Input { v: String, ph: String, c: Color, pc: Color, fs: f32, foc: bool },
    Text { t: String, c: Color, fs: f32, fw: u16 },
    Range { v: f32, fill: Color, track: Color, th: Color, ring: Color, rad: f32, tw: f32, thh: f32 },
}

#[derive(Debug, Clone)]
struct Node {
    r: Rectangle,
    o: f32,
    clip: Option<Rectangle>,
    k: Kind,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Dir {
    Up,
    Down,
    Right,
    None,
}

#[derive(Debug)]
pub struct Panel {
    pub open: bool,
    pub x: i32,
    pub b: i32,
    pub w: u32,
    pub h: u32,
    /// Açılışta nereden kayarak gelir
    pub dir: Dir,
    /// Klavyeyi alır (kilit ekranı): üst katman, klavye özel
    pub kb: bool,
    /// Masaüstü bileşeni: kabuğun üstünde, Rivo pencerelerinin altında durur
    pub desk: bool,
    nodes: Vec<Node>,
    hits: Vec<(Rectangle, f32)>,
    hover: Color,
    cache: Cache,
}

impl Default for Panel {
    fn default() -> Self {
        Panel {
            open: false,
            x: 0,
            b: 0,
            w: 1,
            h: 1,
            dir: Dir::Up,
            kb: false,
            desk: false,
            nodes: vec![],
            hits: vec![],
            hover: crate::theme::HOVER,
            cache: Cache::new(),
        }
    }
}

/// Paylaşılan ikon deposu: kabuk her svg'yi bir kez yollar, sonra numarasıyla anar
#[derive(Default)]
pub struct Svgs {
    pub svg: HashMap<u32, svg::Handle>,
    pub img: HashMap<u32, iced::advanced::image::Handle>,
}

fn rect(v: Option<&Value>) -> Option<Rectangle> {
    let a = v?.as_array()?;
    let f = |i: usize| a.get(i).and_then(|x| x.as_f64()).map(|x| x as f32);
    Some(Rectangle::new(Point::new(f(0)?, f(1)?), Size::new(f(2)?.max(0.0), f(3)?.max(0.0))))
}

pub fn defs(svgs: &mut Svgs, v: &Value) {
    // Resimler (duvar kağıdı): base64 JPEG, burada çözülüp ham piksele çevrilir
    if let Some(d) = v.get("imgs").and_then(|d| d.as_object()) {
        use base64::Engine;
        for (k, s) in d {
            let (Ok(i), Some(s)) = (k.parse::<u32>(), s.as_str()) else { continue };
            let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(s) else { continue };
            if let Ok(im) = image::load_from_memory_with_format(&bytes, image::ImageFormat::Jpeg) {
                let im = im.to_rgba8();
                let (w, h) = im.dimensions();
                svgs.img.insert(i, iced::advanced::image::Handle::from_rgba(w, h, im.into_raw()));
            }
        }
        if svgs.img.len() > 8 {
            let keep: Vec<u32> = d.keys().filter_map(|k| k.parse().ok()).collect();
            svgs.img.retain(|k, _| keep.contains(k));
        }
    }
    if let Some(d) = v.get("defs").and_then(|d| d.as_object()) {
        for (k, s) in d {
            if let (Ok(i), Some(s)) = (k.parse::<u32>(), s.as_str()) {
                if s.len() < 600_000 {
                    svgs.svg.insert(i, svg::Handle::from_memory(s.as_bytes().to_vec()));
                }
            }
        }
    }
}

impl Panel {
    pub fn has_img(&self) -> bool {
        self.nodes.iter().any(|n| matches!(n.k, Kind::Img(_)))
    }

    /// Dönüş: (açıldı mı, ölçü/konum değişti mi)
    pub fn apply(&mut self, v: &Value) -> (bool, bool) {
        let was = (self.open, self.x, self.b, self.w, self.h);
        self.open = v.get("open").and_then(|o| o.as_bool()).unwrap_or(false);
        if !self.open {
            return (false, false);
        }
        let n = |k: &str| v.get(k).and_then(|x| x.as_f64()).unwrap_or(0.0);
        self.x = n("x").clamp(0.0, 10000.0) as i32;
        self.b = n("b").clamp(0.0, 10000.0) as i32;
        self.w = n("w").clamp(1.0, 4000.0) as u32;
        self.h = n("h").clamp(1.0, 4000.0) as u32;
        self.dir = match v.get("dir").and_then(|d| d.as_str()) {
            Some("down") => Dir::Down,
            Some("right") => Dir::Right,
            Some("none") => Dir::None,
            _ => Dir::Up,
        };
        self.kb = v.get("kb").and_then(|x| x.as_bool()).unwrap_or(false);
        self.desk = v.get("desk").and_then(|x| x.as_bool()).unwrap_or(false);
        if let Some(c) = v.get("hv").and_then(color) {
            self.hover = c;
        }
        let c = |o: &Value, k: &str| o.get(k).and_then(color);
        let f = |o: &Value, k: &str, d: f32| o.get(k).and_then(|x| x.as_f64()).map(|x| x as f32).unwrap_or(d);
        self.nodes = v
            .get("n")
            .and_then(|a| a.as_array())
            .map(|a| {
                a.iter()
                    .filter_map(|o| {
                        let r = rect(o.get("r"))?;
                        let k = if let Some(t) = o.get("t").and_then(|t| t.as_str()) {
                            Kind::Text {
                                t: t.to_string(),
                                c: c(o, "c").unwrap_or(Color::BLACK),
                                fs: f(o, "fs", 14.0).clamp(4.0, 200.0),
                                fw: f(o, "fw", 400.0) as u16,
                            }
                        } else if let Some(i) = o.get("img").and_then(|s| s.as_u64()) {
                            Kind::Img(i as u32)
                        } else if o.get("g").and_then(|g| g.as_str()) == Some("input") {
                            let st = |k: &str| o.get(k).and_then(|x| x.as_str()).unwrap_or("").to_string();
                            Kind::Input {
                                v: st("v"),
                                ph: st("ph"),
                                c: c(o, "c").unwrap_or(Color::BLACK),
                                pc: c(o, "pc").unwrap_or(Color::BLACK),
                                fs: f(o, "fs", 15.0).clamp(4.0, 100.0),
                                foc: o.get("foc").and_then(|x| x.as_bool()).unwrap_or(false),
                            }
                        } else if let Some(s) = o.get("s").and_then(|s| s.as_i64()) {
                            if s < 0 {
                                return None;
                            }
                            Kind::Svg(s as u32)
                        } else if o.get("g").and_then(|g| g.as_str()) == Some("range") {
                            Kind::Range {
                                v: f(o, "v", 0.5).clamp(0.0, 1.0),
                                fill: c(o, "fill").unwrap_or(crate::theme::INK),
                                track: c(o, "track").unwrap_or(crate::theme::SEP),
                                th: c(o, "th").unwrap_or(Color::WHITE),
                                ring: c(o, "ring").unwrap_or(crate::theme::INK),
                                rad: f(o, "rad", 3.0),
                                tw: f(o, "tw", 6.0),
                                thh: f(o, "thh", 26.0),
                            }
                        } else {
                            Kind::Box { bg: c(o, "b"), rad: f(o, "rad", 0.0), bc: c(o, "bc"), bw: f(o, "bw", 0.0) }
                        };
                        Some(Node { r, o: f(o, "o", 1.0).clamp(0.0, 1.0), clip: rect(o.get("k")), k })
                    })
                    .collect()
            })
            .unwrap_or_default();
        self.hits = v
            .get("hit")
            .and_then(|a| a.as_array())
            .map(|a| {
                a.iter()
                    .filter_map(|h| Some((rect(Some(h))?, h.get(4).and_then(|x| x.as_f64()).unwrap_or(0.0) as f32)))
                    .collect()
            })
            .unwrap_or_default();
        self.cache.clear();
        (!was.0, (self.x, self.b, self.w, self.h) != (was.1, was.2, was.3, was.4))
    }

    fn hit_at(&self, p: Point) -> Option<usize> {
        // En içteki (son eklenen) öğe
        self.hits.iter().rposition(|(r, _)| r.contains(p))
    }

    fn paint(&self, f: &mut Frame, svgs: &Svgs, ns: &[Node]) {
        for n in ns {
            let Some(c) = n.clip else {
                draw(f, n, svgs);
                continue;
            };
            // Kaydırılan alan: kutular kesilir; yazı ve ikon yarıdan fazlası görünüyorsa çizilir
            let Some(i) = n.r.intersection(&c) else { continue };
            match n.k {
                Kind::Box { .. } => draw(f, &Node { r: i, ..n.clone() }, svgs),
                _ if i.height >= n.r.height * 0.5 => draw(f, n, svgs),
                _ => {}
            }
        }
    }
}

fn alpha(c: Color, o: f32) -> Color {
    Color { a: c.a * o, ..c }
}

fn rrect(r: Rectangle, rad: f32) -> Path {
    Path::rounded_rectangle(r.position(), r.size(), border::Radius::from(rad.min(r.width / 2.0).min(r.height / 2.0)))
}

fn draw(f: &mut Frame, n: &Node, svgs: &Svgs) {
    let r = n.r;
    match &n.k {
        Kind::Box { bg, rad, bc, bw } => {
            if let Some(bg) = bg {
                f.fill(&rrect(r, *rad), alpha(*bg, n.o));
            }
            if let (Some(bc), true) = (bc, *bw > 0.0) {
                let h = bw / 2.0;
                let ir = Rectangle::new(Point::new(r.x + h, r.y + h), Size::new(r.width - bw, r.height - bw));
                f.stroke(&rrect(ir, (rad - h).max(0.0)), Stroke::default().with_color(alpha(*bc, n.o)).with_width(*bw));
            }
        }
        Kind::Svg(i) => {
            if let Some(h) = svgs.svg.get(i) {
                f.draw_svg(r, iced::advanced::svg::Svg { opacity: n.o, ..iced::advanced::svg::Svg::new(h.clone()) });
            }
        }
        Kind::Img(i) => {
            if let Some(h) = svgs.img.get(i) {
                f.draw_image(r, iced::advanced::image::Image { opacity: n.o, ..iced::advanced::image::Image::new(h.clone()) });
            }
        }
        Kind::Input { v, ph, c, pc, fs, foc } => {
            let (t, col) = if v.is_empty() { (ph, pc) } else { (v, c) };
            f.fill_text(Text {
                content: t.clone(),
                position: Point::new(r.x, r.y + r.height / 2.0),
                color: alpha(*col, n.o),
                size: (*fs).into(),
                font: Font::with_name("Ubuntu"),
                align_y: alignment::Vertical::Center,
                ..Text::default()
            });
            if *foc {
                // İmleç: yazının sonunda (genişlik yaklaşık: noktalı şifre karakteri ~0.62em)
                let x = r.x + if v.is_empty() { 0.0 } else { v.chars().count() as f32 * (fs * 0.62 + 1.0) };
                f.fill_rectangle(Point::new(x.min(r.x + r.width - 2.0), r.y + r.height / 2.0 - fs * 0.6), Size::new(1.5, fs * 1.2), alpha(*c, n.o));
            }
        }
        Kind::Text { t, c, fs, fw } => {
            let weight = match fw {
                0..=349 => iced::font::Weight::Light,
                350..=449 => iced::font::Weight::Normal,
                450..=549 => iced::font::Weight::Medium,
                550..=649 => iced::font::Weight::Semibold,
                _ => iced::font::Weight::Bold,
            };
            f.fill_text(Text {
                content: t.clone(),
                position: Point::new(r.x, r.y + r.height / 2.0),
                color: alpha(*c, n.o),
                size: (*fs).into(),
                font: Font { weight, ..Font::with_name("Ubuntu") },
                align_y: alignment::Vertical::Center,
                ..Text::default()
            });
        }
        Kind::Range { v, fill, track, th, ring, rad, tw, thh } => {
            let p = rrect(r, *rad);
            f.fill(&p, alpha(*track, n.o));
            let fx = r.width * v;
            if fx > 0.5 {
                f.fill(&rrect(Rectangle::new(r.position(), Size::new(fx, r.height)), *rad), alpha(*fill, n.o));
            }
            // Tutamaç: Chromium'daki gibi ize sığar (sol kenar 0, sağ kenar w-tw)
            let cx = r.x + tw / 2.0 + (r.width - tw) * v;
            let tr = Rectangle::new(Point::new(cx - tw / 2.0, r.y + r.height / 2.0 - thh / 2.0), Size::new(*tw, *thh));
            let ringr = Rectangle::new(Point::new(tr.x - 2.0, tr.y - 2.0), Size::new(tr.width + 4.0, tr.height + 4.0));
            f.fill(&rrect(ringr, 4.0), alpha(*ring, n.o));
            f.fill(&rrect(tr, 2.0), alpha(*th, n.o));
        }
    }
}

/// Canvas'tan çıkan olaylar
/// Masaüstü bileşeni gölgesinin payı (px)
pub const SHADOW: i32 = 22;

/// Bileşen gölgesi (CSS: 0 1px 3px rgba(0,0,0,.12), 0 6px 18px rgba(0,0,0,.14)): katmanlı yarı saydam köşeli kutular
pub struct Shadow<'a>(pub &'a Panel);

impl canvas::Program<PEv> for Shadow<'_> {
    type State = ();
    fn draw(&self, _: &(), r: &Renderer, _: &Theme, b: Rectangle, _: mouse::Cursor) -> Vec<Geometry> {
        let p = self.0;
        let rad = p.nodes.first().and_then(|n| if let Kind::Box { rad, .. } = n.k { Some(rad) } else { None }).unwrap_or(0.0);
        let s = SHADOW as f32;
        let base = Rectangle::new(Point::new(s, s), Size::new(p.w as f32, p.h as f32));
        let mut f = Frame::new(r, b.size());
        let lay = |f: &mut Frame, dy: f32, blur: f32, a: f32| {
            let n = 8;
            for i in 0..n {
                let g = blur * (i as f32 + 0.5) / n as f32 - blur / 2.0;
                let q = Rectangle::new(Point::new(base.x - g, base.y + dy - g), Size::new(base.width + 2.0 * g, base.height + 2.0 * g));
                f.fill(&rrect(q, rad + g.max(0.0)), Color::from_rgba(0.0, 0.0, 0.0, a / n as f32 * 1.6));
            }
        };
        lay(&mut f, 6.0, 18.0, 0.14);
        lay(&mut f, 1.0, 3.0, 0.12);
        vec![f.into_geometry()]
    }
}

#[derive(Debug, Clone)]
pub enum PEv {
    Down(f32, f32),
    Move(f32, f32),
    Up(f32, f32),
    Wheel(f32, f32, f32),
    /// Sağ tık (bağlam menüsü)
    Ctx(f32, f32),
    /// Klavye (yalnız kilit ekranı gibi klavye alan panellerde): DOM tuş adı + yazılan metin
    Key(String, String),
}

pub struct View<'a> {
    pub p: &'a Panel,
    pub svgs: &'a Svgs,
    /// None: hepsi, Some(true): yalnız resimler, Some(false): resimler hariç
    pub layer: Option<bool>,
    /// Açılış/kapanış saydamlığı (0..1)
    pub alpha: f32,
}

// Süreler (sn): üzerine gelme belirir/söner, basınca dalga büyür, bırakınca söner
const HOV_IN: f32 = 0.10;
const HOV_OUT: f32 = 0.18;
const RIPPLE: f32 = 0.40;
const RIP_OUT: f32 = 0.30;

fn since(t: Instant) -> f32 {
    t.elapsed().as_secs_f32()
}

fn ease_out(x: f32) -> f32 {
    1.0 - (1.0 - x.clamp(0.0, 1.0)).powi(3)
}

#[derive(Default)]
pub struct State {
    down: bool,
    hover: Option<usize>,
    /// Üzerine gelinen ve az önce bırakılan öğe (yumuşak geçiş için)
    hov_t: Option<Instant>,
    hov_out: Option<(usize, Instant)>,
    /// Basma dalgası: öğe, basılan nokta, başlangıç, bırakma anı
    press: Option<(usize, Point, Instant, Option<Instant>)>,
}

impl State {
    fn set_hover(&mut self, h: Option<usize>) {
        if let Some(o) = self.hover {
            self.hov_out = Some((o, Instant::now()));
        }
        self.hover = h;
        self.hov_t = h.map(|_| Instant::now());
    }

    fn animating(&mut self) -> bool {
        if self.hov_out.is_some_and(|(_, t)| since(t) >= HOV_OUT) {
            self.hov_out = None;
        }
        if self.press.is_some_and(|(_, _, _, r)| r.is_some_and(|r| since(r) >= RIP_OUT)) {
            self.press = None;
        }
        self.hov_t.is_some_and(|t| since(t) < HOV_IN)
            || self.hov_out.is_some()
            || self.press.is_some_and(|(_, _, t, r)| r.is_some() || since(t) < RIPPLE)
    }
}

impl canvas::Program<PEv> for View<'_> {
    type State = State;

    fn update(&self, st: &mut State, ev: &iced::Event, b: Rectangle, cur: mouse::Cursor) -> Option<canvas::Action<PEv>> {
        if self.layer == Some(true) {
            return None;
        }
        if let iced::Event::Keyboard(iced::keyboard::Event::KeyPressed { key, text, modifiers, .. }) = ev {
            if !self.p.kb {
                return None;
            }
            use iced::keyboard::Key;
            let k = match key {
                Key::Named(n) => format!("{n:?}"),
                Key::Character(c) => c.to_string(),
                _ => return None,
            };
            let t = if modifiers.control() || modifiers.alt() || modifiers.logo() {
                String::new()
            } else {
                text.as_ref().map(|t| t.to_string()).filter(|t| !t.chars().any(|c| c.is_control())).unwrap_or_default()
            };
            return Some(canvas::Action::publish(PEv::Key(k, t)).and_capture());
        }
        if let iced::Event::Window(iced::window::Event::RedrawRequested(_)) = ev {
            return st.animating().then(canvas::Action::request_redraw);
        }
        let iced::Event::Mouse(m) = ev else { return None };
        let pos = cur.position_in(b);
        match m {
            mouse::Event::CursorMoved { .. } => {
                let h = pos.and_then(|p| self.p.hit_at(p));
                // Basılıyken yüzeyin dışına taşsa da (sürükleme) hareket gider
                let mv = match (st.down, cur.position()) {
                    (true, Some(q)) => Some(canvas::Action::publish(PEv::Move(q.x - b.x, q.y - b.y))),
                    _ => None,
                };
                if h != st.hover {
                    st.set_hover(h);
                    return Some(mv.unwrap_or_else(canvas::Action::request_redraw));
                }
                mv
            }
            mouse::Event::CursorLeft => {
                st.set_hover(None);
                Some(canvas::Action::request_redraw())
            }
            mouse::Event::ButtonPressed(mouse::Button::Left) => {
                let p = pos?;
                st.down = true;
                st.press = self.p.hit_at(p).map(|i| (i, p, Instant::now(), None));
                Some(canvas::Action::publish(PEv::Down(p.x, p.y)).and_capture())
            }
            mouse::Event::ButtonPressed(mouse::Button::Right) => {
                let p = pos?;
                Some(canvas::Action::publish(PEv::Ctx(p.x, p.y)).and_capture())
            }
            mouse::Event::ButtonReleased(mouse::Button::Left) if st.down => {
                st.down = false;
                if let Some((_, _, _, r)) = st.press.as_mut() {
                    r.get_or_insert_with(Instant::now);
                }
                let p = cur.position().map(|q| Point::new(q.x - b.x, q.y - b.y))?;
                Some(canvas::Action::publish(PEv::Up(p.x, p.y)))
            }
            mouse::Event::WheelScrolled { delta } => {
                let p = pos?;
                let dy = match delta {
                    mouse::ScrollDelta::Lines { y, .. } => -y * 48.0,
                    mouse::ScrollDelta::Pixels { y, .. } => -y,
                };
                Some(canvas::Action::publish(PEv::Wheel(p.x, p.y, dy)).and_capture())
            }
            _ => None,
        }
    }

    fn draw(&self, st: &State, r: &Renderer, _: &Theme, b: Rectangle, _: mouse::Cursor) -> Vec<Geometry> {
        let ns = &self.p.nodes;
        let cut = ns.iter().rposition(|n| matches!(n.k, Kind::Img(_))).map_or(0, |i| i + 1);
        let mut out = match self.layer {
            // Resim aynı karede sonraki kutuların üstüne çıkıyor: son resme kadar alt katmanda
            Some(true) => {
                let mut f = Frame::new(r, b.size());
                let faded: Vec<Node> = ns[..cut].iter().map(|n| Node { o: n.o * self.alpha, ..n.clone() }).collect();
                self.p.paint(&mut f, self.svgs, &faded);
                return vec![f.into_geometry()];
            }
            // Açılıp kapanırken saydamlık değiştiği için önbellek kullanılmaz
            _ if self.alpha < 0.999 => {
                let mut f = Frame::new(r, b.size());
                let ns = if self.layer == Some(false) { &ns[cut..] } else { &ns[..] };
                let faded: Vec<Node> = ns.iter().map(|n| Node { o: n.o * self.alpha, ..n.clone() }).collect();
                self.p.paint(&mut f, self.svgs, &faded);
                vec![f.into_geometry()]
            }
            Some(false) => vec![self.p.cache.draw(r, b.size(), |f| self.p.paint(f, self.svgs, &ns[cut..]))],
            None => vec![self.p.cache.draw(r, b.size(), |f| self.p.paint(f, self.svgs, ns))],
        };
        let hv = self.p.hover;
        let col = |k: f32| Color { a: hv.a * k * self.alpha, ..hv };
        let mut f = Frame::new(r, b.size());
        let mut any = false;
        let mut hl = |f: &mut Frame, i: usize, k: f32| {
            if let (Some((hr, rad)), true) = (self.p.hits.get(i), k > 0.01) {
                f.fill(&rrect(*hr, *rad), col(k));
                any = true;
            }
        };
        if let Some((i, t)) = st.hov_out.filter(|(i, _)| Some(*i) != st.hover) {
            hl(&mut f, i, 1.0 - since(t) / HOV_OUT);
        }
        if let Some(i) = st.hover {
            hl(&mut f, i, st.hov_t.map_or(1.0, |t| (since(t) / HOV_IN).min(1.0)));
        }
        // Basma dalgası: basılan noktadan öğeyi dolduracak kadar büyüyen, öğenin içinde kalan yuvarlak
        if let Some((i, pt, t0, rel)) = st.press {
            if let Some((hr, rad)) = self.p.hits.get(i) {
                let far = [hr.x, hr.x + hr.width]
                    .iter()
                    .flat_map(|x| [hr.y, hr.y + hr.height].map(|y| ((x - pt.x).powi(2) + (y - pt.y).powi(2)).sqrt()))
                    .fold(0.0f32, f32::max);
                let rr = (far * ease_out(since(t0) / RIPPLE)).max(6.0);
                let sq = Rectangle::new(Point::new(pt.x - rr, pt.y - rr), Size::new(2.0 * rr, 2.0 * rr));
                if let Some(q) = sq.intersection(hr) {
                    let inside = q == sq;
                    let k = 1.6 * rel.map_or(1.0, |t| (1.0 - since(t) / RIP_OUT).max(0.0));
                    f.fill(&rrect(q, if inside { rr } else { *rad }), col(k));
                    any = true;
                }
            }
        }
        if any {
            out.push(f.into_geometry());
        }
        out
    }

    fn mouse_interaction(&self, st: &State, _: Rectangle, _: mouse::Cursor) -> mouse::Interaction {
        if st.hover.is_some() {
            mouse::Interaction::Pointer
        } else {
            mouse::Interaction::default()
        }
    }
}
