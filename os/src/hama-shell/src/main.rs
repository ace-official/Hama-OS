//! Hama OS kabuğu (Orbit), Rust ile.
//! Her parça ayrı bir Wayland panel yüzeyi (wlr-layer-shell). Şimdilik raf; veriler Electron kabuktan
//! gelir (bridge.rs), tıklamalar ona geri gider.

mod bridge;
mod launcher;
mod panel;
mod theme;

use bridge::{Item, Model};
use launcher::{LMsg, Launcher};
use std::collections::HashMap;
use std::time::Instant;
use iced::widget::{button, container, mouse_area, row, stack, svg, text, Space, Svg};
use iced::window::Id;
use iced::{border, Alignment, Background, Color, Element, Length, Padding, Task};
use iced_layershell::build_pattern::daemon;
use iced_layershell::reexport::{Anchor, KeyboardInteractivity, Layer, NewLayerShellSettings};
use iced_layershell::settings::{LayerShellSettings, Settings, StartMode};
use iced_layershell::to_layer_message;
use serde_json::json;

struct Shell {
    m: Model,
    bar_h: u32,
    bar_id: Option<Id>,
    l: Launcher,
    l_id: Option<Id>,
    /// Başlatıcı açılış animasyonunun başladığı an
    l_t0: Option<Instant>,
    /// Açılır paneller: ad → (panel, yüzey); ikonlar ortak
    panels: HashMap<String, (panel::Panel, Option<Id>)>,
    svgs: panel::Svgs,
    p_t0: HashMap<Id, Instant>,
}

#[to_layer_message(multi)]
#[derive(Debug, Clone)]
enum Msg {
    Line(String),
    Press(String, &'static str),
    Opened(Id),
    L(LMsg),
    Tick,
    Esc,
    P(String, panel::PEv),
}

fn main() -> Result<(), iced_layershell::Error> {
    daemon(Shell::boot, || "hama-shell".to_string(), Shell::update, Shell::view)
        .subscription(|s: &Shell| {
            iced::Subscription::batch([
                iced::Subscription::run(bridge::input).map(Msg::Line),
                iced::window::open_events().map(Msg::Opened),
                iced::event::listen_with(|e, _, _| match e {
                    iced::Event::Keyboard(iced::keyboard::Event::KeyPressed {
                        key: iced::keyboard::Key::Named(iced::keyboard::key::Named::Escape),
                        ..
                    }) => Some(Msg::Esc),
                    // Klavye başlatıcıdayken Super kabuğa ulaşmaz: bırakınca başlatıcı kapansın
                    iced::Event::Keyboard(iced::keyboard::Event::KeyReleased {
                        key: iced::keyboard::Key::Named(iced::keyboard::key::Named::Super | iced::keyboard::key::Named::Meta),
                        ..
                    }) => Some(Msg::Esc),
                    _ => None,
                }),
                if s.l_t0.is_some() || !s.p_t0.is_empty() { iced::window::frames().map(|_| Msg::Tick) } else { iced::Subscription::none() },
            ])
        })
        .style(|_, _| iced::theme::Style { background_color: Color::TRANSPARENT, text_color: theme::INK })
        .settings(Settings {
            layer_settings: LayerShellSettings {
                size: Some((0, theme::BAR_H)),
                // Kabuk penceresi küçülmesin: raf, HTML rafın yerini üstten örter
                exclusive_zone: 0,
                anchor: Anchor::Bottom | Anchor::Left | Anchor::Right,
                layer: Layer::Top,
                keyboard_interactivity: KeyboardInteractivity::None,
                start_mode: StartMode::Active,
                ..Default::default()
            },
            default_font: iced::Font::with_name("Ubuntu"),
            default_text_size: 15.into(),
            antialiasing: true,
            ..Default::default()
        })
        .run()
}

impl Shell {
    fn boot() -> (Self, Task<Msg>) {
        bridge::send(&json!({"t":"ready"}));
        (Shell { m: Model::default(), bar_h: theme::BAR_H, bar_id: None, l: Launcher::default(), l_id: None, l_t0: None, panels: HashMap::new(), svgs: panel::Svgs::default(), p_t0: HashMap::new() }, Task::none())
    }

    fn update(&mut self, msg: Msg) -> Task<Msg> {
        match msg {
            Msg::Line(l) => {
                let Ok(v) = serde_json::from_str::<serde_json::Value>(&l) else { return Task::none() };
                if v.get("t").and_then(|t| t.as_str()) == Some("launcher") {
                    return self.launcher(&v);
                }
                if v.get("t").and_then(|t| t.as_str()) == Some("panel") {
                    return self.panel(&v);
                }
                if !bridge::apply(&mut self.m, &v) {
                    return Task::none();
                }
                // Gizliyken yüzey 1 piksele iner ve tıklamaları alttaki HTML rafa bırakır
                let h = if self.m.show { self.m.h.round() as u32 } else { 1 };
                if let (true, Some(id)) = (h != self.bar_h, self.bar_id) {
                    self.bar_h = h;
                    return Task::done(Msg::SizeChange { id, size: (0, h) });
                }
                Task::none()
            }
            Msg::Opened(id) if self.panels.values().any(|(_, i)| *i == Some(id)) => {
                self.p_t0.insert(id, Instant::now());
                if let Some(n) = self.panels.iter().find(|(_, (_, i))| *i == Some(id)).map(|(n, _)| n) {
                    bridge::send(&json!({"t":"pshown","p":n}));
                }
                Task::none()
            }
            Msg::P(p, e) => {
                use panel::PEv::*;
                let mut j = match e {
                    Down(x, y) => json!({"t":"pev","p":p,"e":"down","x":x,"y":y}),
                    Move(x, y) => json!({"t":"pev","p":p,"e":"move","x":x,"y":y}),
                    Up(x, y) => json!({"t":"pev","p":p,"e":"up","x":x,"y":y}),
                    Wheel(x, y, dy) => json!({"t":"pev","p":p,"e":"wheel","x":x,"y":y,"dy":dy}),
                    Ctx(x, y) => json!({"t":"pev","p":p,"e":"ctx","x":x,"y":y}),
                    Key(k, t) => json!({"t":"pev","p":p,"e":"key","k":k,"txt":t}),
                };
                // Masaüstü bileşeni sürüklenirken yüzey de kayar: ekrana göre konum da gider (x soldan, ab alttan)
                if let (Some((pp, _)), Some(x), Some(y)) = (self.panels.get(&p), j.get("x").and_then(|v| v.as_f64()), j.get("y").and_then(|v| v.as_f64())) {
                    if pp.dir == panel::Dir::None {
                        j["ax"] = json!(pp.x as f64 + x);
                        j["ab"] = json!((pp.b + pp.h as i32) as f64 - y);
                    }
                }
                bridge::send(&j);
                Task::none()
            }
            Msg::Opened(id) => {
                if Some(id) == self.l_id {
                    self.l_t0 = Some(Instant::now());
                    return iced::widget::operation::focus(launcher::QID);
                }
                self.bar_id.get_or_insert(id);
                Task::none()
            }
            Msg::Tick => {
                if self.slide() >= 1.0 {
                    self.l_t0 = None;
                }
                self.p_t0.retain(|_, t| t.elapsed().as_secs_f32() < 0.25);
                Task::none()
            }
            Msg::Esc => {
                if self.l_id.is_some() {
                    bridge::send(&json!({"t":"lkey","k":"Escape"}));
                }
                Task::none()
            }
            Msg::L(m) => {
                match m {
                    LMsg::Query(q) => {
                        self.l.q = q.clone();
                        bridge::send(&json!({"t":"lq","v":q}));
                    }
                    LMsg::Submit => bridge::send(&json!({"t":"lkey","k":"Enter"})),
                    LMsg::Click(i) => bridge::send(&json!({"t":"lclick","i":i})),
                }
                Task::none()
            }
            Msg::Press(k, b) => {
                bridge::send(&json!({"t":"click","k":k,"b":b}));
                Task::none()
            }
            _ => Task::none(),
        }
    }

    /// Başlatıcı açılış animasyonu: 0..1, yavaşlayarak biter
    fn slide(&self) -> f32 {
        let Some(t0) = self.l_t0 else { return 1.0 };
        let x = (t0.elapsed().as_secs_f32() / 0.22).min(1.0);
        1.0 - (1.0 - x).powi(3)
    }

    fn l_settings(&self) -> NewLayerShellSettings {
        NewLayerShellSettings {
            size: Some((self.l.w, self.l.h + launcher::SLIDE as u32)),
            layer: Layer::Top,
            anchor: Anchor::Bottom | Anchor::Left,
            exclusive_zone: Some(-1),
            margin: Some((0, 0, (self.l.b - launcher::SLIDE as i32).max(0), self.l.x)),
            keyboard_interactivity: KeyboardInteractivity::OnDemand,
            namespace: Some("hama-launcher".into()),
            ..Default::default()
        }
    }

    fn launcher(&mut self, v: &serde_json::Value) -> Task<Msg> {
        let (opened, moved) = self.l.apply(v);
        match (self.l.open, self.l_id) {
            (true, None) => {
                let (id, t) = Msg::layershell_open(self.l_settings());
                self.l_id = Some(id);
                t
            }
            (false, Some(id)) => {
                self.l_id = None;
                self.l_t0 = None;
                Task::done(Msg::RemoveWindow(id))
            }
            (true, Some(id)) if moved || opened => {
                let st = self.l_settings();
                Task::batch([
                    Task::done(Msg::SizeChange { id, size: st.size.unwrap() }),
                    Task::done(Msg::MarginChange { id, margin: st.margin.unwrap() }),
                ])
            }
            _ => Task::none(),
        }
    }

    fn panel(&mut self, v: &serde_json::Value) -> Task<Msg> {
        panel::defs(&mut self.svgs, v);
        let Some(name) = v.get("p").and_then(|p| p.as_str()) else { return Task::none() };
        let (p, wid) = self.panels.entry(name.to_string()).or_insert_with(|| (panel::Panel::default(), None));
        let (opened, moved) = p.apply(v);
        // Yüzey kayma payı kadar büyük: panel animasyonda bu payın içinde kayar
        let sl = launcher::SLIDE as u32;
        let (size, bottom) = match p.dir {
            panel::Dir::Up => ((p.w, p.h + sl), (p.b - sl as i32).max(0)),
            panel::Dir::Down => ((p.w, p.h + sl), p.b),
            panel::Dir::Right => ((p.w + sl, p.h), p.b),
            panel::Dir::None => ((p.w, p.h), p.b),
        };
        // Masaüstü bileşeni: gölge için her yandan pay
        let sp = if p.desk { panel::SHADOW } else { 0 };
        let (size, bottom, left) = ((size.0 + 2 * sp as u32, size.1 + 2 * sp as u32), bottom - sp, p.x - sp);
        let st = NewLayerShellSettings {
            size: Some(size),
            layer: if p.kb {
                Layer::Overlay
            } else if p.desk {
                Layer::Bottom
            } else {
                Layer::Top
            },
            anchor: Anchor::Bottom | Anchor::Left,
            exclusive_zone: Some(-1),
            margin: Some((0, 0, bottom, left)),
            keyboard_interactivity: if p.kb { KeyboardInteractivity::Exclusive } else { KeyboardInteractivity::None },
            namespace: Some(if p.desk { "hama-desk".into() } else { format!("hama-{name}") }),
            ..Default::default()
        };
        match (p.open, *wid) {
            (true, None) => {
                let (id, t) = Msg::layershell_open(st);
                *wid = Some(id);
                t
            }
            (false, Some(id)) => {
                *wid = None;
                self.p_t0.remove(&id);
                Task::done(Msg::RemoveWindow(id))
            }
            (true, Some(id)) if moved || opened => Task::batch([
                Task::done(Msg::SizeChange { id, size: st.size.unwrap() }),
                Task::done(Msg::MarginChange { id, margin: st.margin.unwrap() }),
            ]),
            _ => Task::none(),
        }
    }

    fn view(&self, id: Id) -> Element<'_, Msg> {
        if Some(id) == self.l_id {
            return self.l.view(self.slide()).map(Msg::L);
        }
        if let Some((name, (p, _))) = self.panels.iter().find(|(_, (_, i))| *i == Some(id)) {
            let x = self.p_t0.get(&id).map(|t| (t.elapsed().as_secs_f32() / 0.22).min(1.0)).unwrap_or(1.0);
            let e = 1.0 - (1.0 - x).powi(3);
            let name = name.clone();
            let cv = |layer| iced::widget::canvas(panel::View { p, svgs: &self.svgs, layer }).width(p.w as f32).height(p.h as f32);
            let c: Element<'_, panel::PEv> = if p.has_img() {
                iced::widget::stack![cv(Some(true)), cv(Some(false))].into()
            } else {
                cv(None).into()
            };
            let c: Element<'_, panel::PEv> = container(c)
                .padding({
                    let (a, b) = ((1.0 - e) * launcher::SLIDE, e * launcher::SLIDE);
                    match p.dir {
                        panel::Dir::Up => Padding { top: a, bottom: b, ..Padding::ZERO },
                        panel::Dir::Down => Padding { top: b, bottom: a, ..Padding::ZERO },
                        panel::Dir::Right => Padding { left: a, right: b, ..Padding::ZERO },
                        panel::Dir::None => Padding::ZERO,
                    }
                })
                .into();
            let c: Element<'_, panel::PEv> = if p.desk {
                let w = iced::widget::canvas(panel::Shadow(p)).width(iced::Fill).height(iced::Fill);
                iced::widget::stack![w, container(c).padding(panel::SHADOW as f32)].into()
            } else {
                c
            };
            return c.map(move |ev| Msg::P(name.clone(), ev));
        }
        if !self.m.show {
            return Space::new().into();
        }
        let m = &self.m;
        let mut r = row![].spacing(6).align_y(Alignment::Center);
        if let Some(l) = &m.launch {
            r = r.push(self.tile(l));
        }
        r = r.push(sep(m.sep));
        if m.center {
            r = r.push(Space::new().width(Length::Fill));
        }
        for it in &m.pins {
            r = r.push(self.tile(it));
        }
        r = r.push(Space::new().width(Length::Fill)).push(sep(m.sep));
        let mut tray = row![].spacing(m.tray_gap).align_y(Alignment::Center);
        for it in &m.tray {
            tray = tray.push(self.tile(it));
        }
        let clock = button(container(text(m.clock.clone()).size(m.clock_px).color(m.fg)).center_y(Length::Fill))
            .padding([0, 6])
            .height(m.ti)
            .style(self.hover_style())
            .on_press(Msg::Press("id:bClock".into(), "l"));
        tray = tray.push(container(clock).align_y(Alignment::Center).height(m.ti));
        r = r.push(tray);
        let bg = m.bg;
        container(r)
            .padding([0, 18])
            .height(Length::Fill)
            .width(Length::Fill)
            .align_y(Alignment::Center)
            .style(move |_| container::Style { background: Some(bg.into()), ..Default::default() })
            .into()
    }

    fn hover_style(&self) -> impl Fn(&iced::Theme, button::Status) -> button::Style + 'static {
        let (hov, fg) = (self.m.hover, self.m.fg);
        move |_, st| button::Style {
            background: matches!(st, button::Status::Hovered | button::Status::Pressed)
                .then_some(Background::Color(hov)),
            text_color: fg,
            border: border::rounded(8),
            ..Default::default()
        }
    }

    /// Raf düğmesi: 44x44, ikon 24 (uygulama ikonları 28), altta çalışıyor çizgisi, köşede rozet
    fn tile<'a>(&self, it: &'a Item) -> Element<'a, Msg> {
        let is_app = it.key.starts_with("app:") || it.key.starts_with("rv:");
        let t = self.m.ti;
        let sz = if it.s > 0.0 { it.s } else if is_app { self.m.tis } else { 24.0 * t / 44.0 };
        let w = if it.w > 0.0 { it.w } else { t };
        let ic: Element<'a, Msg> = match &it.icon {
            Some(h) => Svg::new(h.clone()).width(sz).height(sz).content_fit(iced::ContentFit::Contain).into(),
            None => Space::new().width(sz).height(sz).into(),
        };
        let b = button(container(ic).center_x(w).center_y(t)).padding(0).width(w).height(t).style(self.hover_style());
        let k = it.key.clone();
        let b = mouse_area(b.on_press(Msg::Press(k.clone(), "l")))
            .on_right_press(Msg::Press(k.clone(), "r"))
            .on_middle_press(Msg::Press(k, "m"));
        let mut s = stack![b].width(w).height(t);
        if it.run > 0 {
            // CSS: .dot 18x4; açık %34, önde tam, başka masaüstünde %18 ve soluk
            let (dw, c) = match it.run {
                2 => (18.0, self.m.fg),
                3 => (3.24, Color { a: 0.4, ..self.m.fg2 }),
                _ => (6.12, Color { a: 0.75, ..self.m.fg2 }),
            };
            let dot = container(Space::new().width(dw).height(4)).style(move |_| container::Style {
                background: Some(c.into()),
                border: border::rounded(2),
                ..Default::default()
            });
            s = s.push(container(dot).center_x(w).height(t + 1.0).align_y(Alignment::End));
        }
        if it.badge {
            let bg = self.m.bg;
            let d = container(Space::new().width(8).height(8)).style(move |_| container::Style {
                background: Some(Color::from_rgb8(0xC2, 0x45, 0x6B).into()),
                border: border::rounded(6).width(2).color(bg),
                ..Default::default()
            });
            s = s.push(container(d).padding(Padding { top: 8.0, right: 6.0, ..Padding::ZERO }).width(w).align_x(Alignment::End));
        }
        s.into()
    }
}

fn sep<'a>(c: Color) -> Element<'a, Msg> {
    let line = container(Space::new().width(3).height(28)).style(move |_| container::Style {
        background: Some(c.into()),
        border: border::rounded(2),
        ..Default::default()
    });
    container(line).padding([0, 8]).into()
}

#[allow(dead_code)]
fn _unused(_: svg::Handle) {}
