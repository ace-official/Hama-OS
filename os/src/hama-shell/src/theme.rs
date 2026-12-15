//! Orbit görünümünün varsayılanları (shell/style.css); asıl renkler kabuktan gelir.
use iced::Color;

pub const BAR_H: u32 = 60;

const fn hex(v: u32) -> Color {
    Color::from_rgb(((v >> 16) & 255) as f32 / 255.0, ((v >> 8) & 255) as f32 / 255.0, (v & 255) as f32 / 255.0)
}

/// --btn %10 + #C8D1D9
pub const PANEL: Color = hex(0xBCC0CA);
pub const INK: Color = hex(0x4F3869);
pub const SEP: Color = hex(0x9A8FA9);
pub const HOVER: Color = Color { r: 79.0 / 255.0, g: 56.0 / 255.0, b: 105.0 / 255.0, a: 0.12 };
