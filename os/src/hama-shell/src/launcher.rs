//! Başlatıcı (uygulama ızgarası + arama). İçerik kabuktan gelir: kabuk kendi başlatıcısını
//! hesaplar (klasörler, arama, hesap makinesi, ayarlar, dosyalar) ve sonucu buraya yollar.
//! Burada yalnız çizim, yazı girişi ve tıklama var; tıklama sıra numarasıyla geri gider.
use crate::bridge::color;
use iced::widget::scrollable::{Direction, Scrollbar};
use iced::widget::{button, column, container, row, scrollable, svg, text, text_input, Space, Svg};
use iced::{border, Alignment, Background, Color, Element, Length, Padding};
use serde_json::Value;

const LH: text::LineHeight = text::LineHeight::Relative(1.15);
const MEDIUM: iced::Font = iced::Font { weight: iced::font::Weight::Medium, ..iced::Font::with_name("Ubuntu") };
use std::collections::HashMap;

#[derive(Debug, Clone)]
pub enum Kind {
    App,
    Row { sub: String, sel: bool },
    Head,
    Folder,
}

#[derive(Debug, Clone)]
pub struct Entry {
    pub kind: Kind,
    #[allow(dead_code)]
    pub id: String,
    pub i: i64,
    pub n: String,
    pub icon: Option<svg::Handle>,
}

#[derive(Debug, Clone)]
pub struct Launcher {
    pub open: bool,
    pub x: i32,
    pub b: i32,
    pub w: u32,
    pub h: u32,
    pub r: f32,
    pub cols: usize,
    pub ico: f32,
    pub lbl: f32,
    pub bg: Color,
    pub fg: Color,
    pub fg2: Color,
    pub hover: Color,
    pub fbg: Color,
    pub ffg: Color,
    pub phc: Color,
    pub fh: f32,
    pub gap: f32,
    sicon: Option<svg::Handle>,
    pub q: String,
    pub ph: String,
    pub e: Vec<Entry>,
    icons: HashMap<String, svg::Handle>,
}

impl Default for Launcher {
    fn default() -> Self {
        Launcher {
            open: false,
            x: 12,
            b: 72,
            w: 420,
            h: 520,
            r: 10.0,
            cols: 4,
            ico: 54.0,
            lbl: 12.5,
            bg: crate::theme::PANEL,
            fg: crate::theme::INK,
            fg2: crate::theme::INK,
            hover: crate::theme::HOVER,
            fbg: crate::theme::INK,
            ffg: Color::WHITE,
            phc: Color::WHITE,
            fh: 42.0,
            gap: 18.0,
            sicon: None,
            q: String::new(),
            ph: String::new(),
            e: vec![],
            icons: HashMap::new(),
        }
    }
}

const SEARCH: &[u8] = br##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.5-4.5"/></svg>"##;
pub const QID: &str = "lq";

#[derive(Debug, Clone)]
pub enum LMsg {
    Query(String),
    Submit,
    Click(i64),
}

impl Launcher {
    /// `t:"launcher"` satırını uygula. Dönüş: (açıklık değişti mi, ölçü/konum değişti mi)
    pub fn apply(&mut self, v: &Value) -> (bool, bool) {
        let was = (self.open, self.x, self.b, self.w, self.h);
        self.open = v.get("open").and_then(|o| o.as_bool()).unwrap_or(false);
        if !self.open {
            return (was.0, false);
        }
        let n = |k: &str| v.get(k).and_then(|x| x.as_f64());
        self.x = n("x").unwrap_or(12.0).clamp(0.0, 10000.0) as i32;
        self.b = n("b").unwrap_or(72.0).clamp(0.0, 10000.0) as i32;
        self.w = n("w").unwrap_or(420.0).clamp(160.0, 4000.0) as u32;
        self.h = n("h").unwrap_or(520.0).clamp(160.0, 4000.0) as u32;
        self.r = n("r").unwrap_or(10.0).clamp(0.0, 40.0) as f32;
        self.cols = n("cols").unwrap_or(4.0).clamp(1.0, 12.0) as usize;
        self.ico = n("ico").unwrap_or(54.0).clamp(16.0, 160.0) as f32;
        self.lbl = n("lbl").unwrap_or(12.5).clamp(0.0, 40.0) as f32;
        if let Some(th) = v.get("theme") {
            for (dst, k) in [
                (&mut self.bg, "bg"),
                (&mut self.fg, "fg"),
                (&mut self.fg2, "fg2"),
                (&mut self.hover, "hover"),
                (&mut self.fbg, "fbg"),
                (&mut self.ffg, "ffg"),
                (&mut self.phc, "phc"),
            ] {
                if let Some(c) = th.get(k).and_then(color) {
                    *dst = c;
                }
            }
        }
        self.fh = n("fh").unwrap_or(42.0).clamp(20.0, 120.0) as f32;
        self.gap = n("gap").unwrap_or(18.0).clamp(0.0, 80.0) as f32;
        if let Some(si) = v.get("sicon").and_then(|x| x.as_str()).filter(|x| !x.is_empty()) {
            self.sicon = Some(svg::Handle::from_memory(si.as_bytes().to_vec()));
        }
        if let Some(q) = v.get("q").and_then(|q| q.as_str()) {
            self.q = q.to_string();
        }
        if let Some(p) = v.get("ph").and_then(|q| q.as_str()) {
            self.ph = p.to_string();
        }
        if let Some(a) = v.get("e").and_then(|a| a.as_array()) {
            let s = |e: &Value, k: &str| e.get(k).and_then(|x| x.as_str()).unwrap_or("").to_string();
            self.e = a
                .iter()
                .map(|e| {
                    let id = s(e, "id");
                    let svg = s(e, "svg");
                    // Kabuk aynı ikonu ikinci kez göndermez: önbellekten al
                    let icon = if !svg.is_empty() && svg.len() < 400_000 {
                        let h = svg::Handle::from_memory(svg.into_bytes());
                        if !id.is_empty() {
                            self.icons.insert(id.clone(), h.clone());
                        }
                        Some(h)
                    } else {
                        self.icons.get(&id).cloned()
                    };
                    let kind = match s(e, "k").as_str() {
                        "app" => Kind::App,
                        "h" => Kind::Head,
                        "fhead" => Kind::Folder,
                        _ => Kind::Row { sub: s(e, "sub"), sel: e.get("sel").and_then(|x| x.as_bool()).unwrap_or(false) },
                    };
                    Entry { kind, id, i: e.get("i").and_then(|x| x.as_i64()).unwrap_or(-1), n: s(e, "n"), icon }
                })
                .collect();
            if self.icons.len() > 600 {
                self.icons.clear();
            }
        }
        (!was.0, (self.x, self.b, self.w, self.h) != (was.1, was.2, was.3, was.4))
    }

    fn hover(&self, sel: bool) -> impl Fn(&iced::Theme, button::Status) -> button::Style + 'static {
        let (hov, fg) = (self.hover, self.fg);
        move |_, st| button::Style {
            background: (sel || matches!(st, button::Status::Hovered | button::Status::Pressed))
                .then_some(Background::Color(hov)),
            text_color: fg,
            border: border::rounded(8),
            ..Default::default()
        }
    }

    fn icon<'a>(e: &'a Entry, s: f32) -> Element<'a, LMsg> {
        match &e.icon {
            Some(h) => Svg::new(h.clone()).width(s).height(s).into(),
            None => Space::new().width(s).height(s).into(),
        }
    }

    fn app<'a>(&'a self, e: &'a Entry) -> Element<'a, LMsg> {
        let mut c = column![Self::icon(e, self.ico)].spacing(7).align_x(Alignment::Center).width(Length::Fill);
        if self.lbl > 0.0 {
            c = c.push(
                text(e.n.as_str())
                    .size(self.lbl)
                    .line_height(LH)
                    .color(self.fg)
                    .wrapping(text::Wrapping::None)
                    .align_x(Alignment::Center)
                    .width(Length::Fill),
            );
        }
        button(c).padding([8, 2]).width(Length::Fill).style(self.hover(false)).on_press(LMsg::Click(e.i)).into()
    }

    fn flush<'a>(&self, body: iced::widget::Column<'a, LMsg>, grid: &mut Vec<Element<'a, LMsg>>) -> iced::widget::Column<'a, LMsg> {
            if grid.is_empty() {
                return body;
            }
            let mut g = column![].spacing(16);
            let mut it = std::mem::take(grid).into_iter();
            loop {
                let mut r = row![].spacing(6);
                let mut n = 0;
                for c in it.by_ref().take(self.cols) {
                    r = r.push(c);
                    n += 1;
                }
                if n == 0 {
                    break;
                }
                for _ in n..self.cols {
                    r = r.push(Space::new().width(Length::Fill));
                }
                g = g.push(r);
            }
            body.push(g)
    }

    pub fn view(&self, slide: f32) -> Element<'_, LMsg> {
        let field = container(
            row![
                Svg::new(self.sicon.clone().unwrap_or_else(|| svg::Handle::from_memory(SEARCH))).width(16).height(16),
                text_input(&self.ph, &self.q)
                    .id(QID)
                    .on_input(LMsg::Query)
                    .on_submit(LMsg::Submit)
                    .size(14)
                    .padding(0)
                    .style({
                        let (fg, ph) = (self.ffg, self.phc);
                        move |_, _| text_input::Style {
                            background: Background::Color(Color::TRANSPARENT),
                            border: border::rounded(0),
                            icon: fg,
                            placeholder: ph,
                            value: fg,
                            selection: Color { a: 0.3, ..fg },
                        }
                    }),
            ]
            .spacing(10)
            .align_y(Alignment::Center),
        )
        .padding([0, 14])
        .height(self.fh)
        .center_y(self.fh)
        .style({
            let bg = self.fbg;
            move |_| container::Style { background: Some(bg.into()), border: border::rounded(6), ..Default::default() }
        });

        let mut body = column![].spacing(2);
        let mut grid: Vec<Element<'_, LMsg>> = vec![];
        for e in &self.e {
            if matches!(e.kind, Kind::App) {
                grid.push(self.app(e));
                continue;
            }
            body = self.flush(body, &mut grid);
            let el: Element<'_, LMsg> = match &e.kind {
                Kind::Head => container(text(e.n.as_str()).size(12).line_height(LH).color(self.fg2))
                    .padding(Padding { top: 14.0, right: 6.0, bottom: 4.0, left: 6.0 })
                    .into(),
                Kind::Folder => {
                    let back = button(Self::icon(e, 20.0)).padding(6).style(self.hover(false)).on_press(LMsg::Click(e.i));
                    container(row![back, text(e.n.as_str()).size(15).font(MEDIUM).line_height(LH).color(self.fg)].spacing(10).align_y(Alignment::Center))
                        .padding(Padding { bottom: 14.0, ..Padding::ZERO })
                        .into()
                }
                Kind::Row { sub, sel } => {
                    let mut t = column![text(e.n.as_str()).size(14).font(MEDIUM).line_height(LH).color(self.fg).wrapping(text::Wrapping::None)];
                    if !sub.is_empty() {
                        t = t.push(text(sub.as_str()).size(12).line_height(LH).color(self.fg2).wrapping(text::Wrapping::None));
                    }
                    button(row![Self::icon(e, 38.0), t].spacing(12).align_y(Alignment::Center))
                        .padding([10, 12])
                        .width(Length::Fill)
                        .style(self.hover(*sel))
                        .on_press(LMsg::Click(e.i))
                        .into()
                }
                Kind::App => unreachable!(),
            };
            body = body.push(el);
        }
        body = self.flush(body, &mut grid);
        let list = scrollable(container(body).padding(2))
            .direction(Direction::Vertical(Scrollbar::new().width(0).scroller_width(0)))
            .height(Length::Fill);

        let (bg, r) = (self.bg, self.r);
        let panel = container(column![field, Space::new().height(self.gap), list])
            .padding(Padding { top: 22.0, right: 20.0, bottom: 18.0, left: 20.0 })
            .width(Length::Fill)
            .height(Length::Fill)
            .style(move |_| container::Style {
                background: Some(bg.into()),
                border: border::rounded(r),
                ..Default::default()
            });
        // Açılış: panel aşağıdan kayarak gelir (yüzey kayma payı kadar uzun)
        container(panel)
            .padding(Padding { top: (1.0 - slide) * SLIDE, bottom: slide * SLIDE, ..Padding::ZERO })
            .into()
    }
}

/// Açılışta kayma payı (piksel)
pub const SLIDE: f32 = 14.0;
