//! Hama OS kabuğu (Orbit), Rust ile.
//! Her parça ayrı bir Wayland panel yüzeyi (wlr-layer-shell). Şimdilik raf; veriler Electron kabuktan
//! gelir (bridge.rs), tıklamalar ona geri gider.

mod bridge;
mod theme;

use bridge::{Item, Model};
use iced::widget::{button, container, mouse_area, row, stack, svg, text, Space, Svg};
use iced::window::Id;
use iced::{border, Alignment, Background, Color, Element, Length, Padding, Task};
use iced_layershell::build_pattern::daemon;
use iced_layershell::reexport::{Anchor, KeyboardInteractivity, Layer};
use iced_layershell::settings::{LayerShellSettings, Settings, StartMode};
use iced_layershell::to_layer_message;
use serde_json::json;

struct Shell {
    m: Model,
    bar_h: u32,
    bar_id: Option<Id>,
}

#[to_layer_message(multi)]
#[derive(Debug, Clone)]
enum Msg {
    Line(String),
    Press(String, &'static str),
    Opened(Id),
}

fn main() -> Result<(), iced_layershell::Error> {
    daemon(Shell::boot, || "hama-shell".to_string(), Shell::update, Shell::view)
        .subscription(|_| {
            iced::Subscription::batch([
                iced::Subscription::run(bridge::input).map(Msg::Line),
                iced::window::open_events().map(Msg::Opened),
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
        (Shell { m: Model::default(), bar_h: theme::BAR_H, bar_id: None }, Task::none())
    }

    fn update(&mut self, msg: Msg) -> Task<Msg> {
        match msg {
            Msg::Line(l) => {
                if !bridge::apply(&mut self.m, &l) {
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
            Msg::Opened(id) => {
                self.bar_id.get_or_insert(id);
                Task::none()
            }
            Msg::Press(k, b) => {
                bridge::send(&json!({"t":"click","k":k,"b":b}));
                Task::none()
            }
            _ => Task::none(),
        }
    }

    fn view(&self, _id: Id) -> Element<'_, Msg> {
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
