//! Orbit görünümü: shell/style.css'teki değişkenlerin karşılığı.
use iced::widget::{button, container, svg, Svg};
use iced::{border, Background, Color, Element, Length, Theme};

pub const BAR_H: u32 = 60;

const fn hex(v: u32) -> Color {
    Color::from_rgb(
        ((v >> 16) & 255) as f32 / 255.0,
        ((v >> 8) & 255) as f32 / 255.0,
        (v & 255) as f32 / 255.0,
    )
}

/// --btn %10 + #C8D1D9
pub const PANEL: Color = hex(0xBCC0CA);
/// --btn %12 + #B7C1CB
pub const PANEL2: Color = hex(0xAAB0BD);
pub const INK: Color = hex(0x4F3869);
pub const SEP: Color = hex(0x9A8FA9);
pub const HOVER: Color = Color { r: 79.0 / 255.0, g: 56.0 / 255.0, b: 105.0 / 255.0, a: 0.12 };
pub const RADIUS: f32 = 10.0;

pub const IC_GRID: &str = r#"<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="3" width="8" height="8" rx="2.2"/><rect x="13" y="3" width="8" height="8" rx="2.2"/><circle cx="7" cy="17" r="4"/><rect x="13" y="13" width="8" height="8" rx="2.2"/></svg>"#;
pub const IC_VOL: &str = r#"<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05A4.5 4.5 0 0 0 16.5 12zM14 3.23v2.06a7 7 0 0 1 0 13.42v2.06A9 9 0 0 0 14 3.23z"/></svg>"#;
pub const IC_BELL: &str = r#"<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4a1.5 1.5 0 0 0-3 0v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/></svg>"#;

/// SVG'yi mürekkep rengine boyar (currentColor -> --ink)
pub fn icon<'a, M: 'a>(src: &'static str, size: f32) -> Element<'a, M> {
    let h = svg::Handle::from_memory(src.replace("currentColor", "#4F3869").into_bytes());
    Svg::new(h).width(size).height(size).into()
}

pub fn sep<'a, M: 'a>() -> Element<'a, M> {
    let line = container(iced::widget::Space::new().width(3).height(28)).style(|_| container::Style {
        background: Some(SEP.into()),
        border: border::rounded(2),
        ..Default::default()
    });
    container(line).padding([0, 8]).width(Length::Shrink).into()
}

pub fn tile_btn(_: &Theme, st: button::Status) -> button::Style {
    let bg = match st {
        button::Status::Hovered | button::Status::Pressed => Some(Background::Color(HOVER)),
        _ => None,
    };
    button::Style { background: bg, text_color: INK, border: border::rounded(8), ..Default::default() }
}

pub fn panel(_: &Theme) -> container::Style {
    container::Style {
        background: Some(PANEL.into()),
        text_color: Some(INK),
        border: border::rounded(RADIUS),
        ..Default::default()
    }
}
