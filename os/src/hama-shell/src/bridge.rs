//! Electron kabukla köprü (geçiş dönemi): kabuk modeli standart girişten JSON satırı olarak gönderir,
//! tıklamalar standart çıkışa JSON satırı olarak yazılır. Ayarlar (sabitlenmiş uygulamalar, tema)
//! henüz kabukta durduğu için böyle; zamanla bu programa taşınacak.
use iced::futures::{SinkExt, Stream};
use iced::widget::svg;
use iced::Color;
use serde_json::Value;
use std::io::Write;

#[derive(Debug, Clone)]
pub struct Item {
    pub key: String,
    #[allow(dead_code)]
    pub name: String,
    pub icon: Option<svg::Handle>,
    /// 0: kapalı, 1: açık, 2: önde, 3: başka masaüstünde
    pub run: u8,
    pub badge: bool,
    /// Düğme genişliği ve ikon boyutu (HTML raftaki ölçüler)
    pub w: f32,
    pub s: f32,
}

#[derive(Debug, Clone)]
pub struct Model {
    pub show: bool,
    pub h: f32,
    pub ti: f32,
    pub tis: f32,
    pub center: bool,
    pub clock_px: f32,
    pub tray_gap: f32,
    pub bg: Color,
    pub fg: Color,
    pub fg2: Color,
    pub sep: Color,
    pub hover: Color,
    pub clock: String,
    pub pins: Vec<Item>,
    pub tray: Vec<Item>,
    pub launch: Option<Item>,
}

impl Default for Model {
    fn default() -> Self {
        Model {
            show: false,
            h: 60.0,
            ti: 44.0,
            tis: 28.0,
            center: false,
            clock_px: 19.0,
            tray_gap: 6.0,
            bg: crate::theme::PANEL,
            fg: crate::theme::INK,
            fg2: crate::theme::INK,
            sep: crate::theme::SEP,
            hover: crate::theme::HOVER,
            clock: String::new(),
            pins: vec![],
            tray: vec![],
            launch: None,
        }
    }
}

/// "#rrggbb" ya da "#rrggbbaa"
pub fn color(v: &Value) -> Option<Color> {
    let s = v.as_str()?.strip_prefix('#')?;
    let p = |i: usize| u8::from_str_radix(s.get(i..i + 2)?, 16).ok();
    let a = if s.len() >= 8 { p(6)? } else { 255 };
    Some(Color::from_rgba8(p(0)?, p(2)?, p(4)?, a as f32 / 255.0))
}

fn item(v: &Value) -> Option<Item> {
    let key = v.get("k")?.as_str()?.to_string();
    let icon = v.get("svg").and_then(|s| s.as_str()).filter(|s| !s.is_empty() && s.len() < 400_000);
    Some(Item {
        key,
        name: v.get("n").and_then(|s| s.as_str()).unwrap_or("").to_string(),
        icon: icon.map(|s| svg::Handle::from_memory(s.as_bytes().to_vec())),
        run: v.get("run").and_then(|r| r.as_u64()).unwrap_or(0).min(3) as u8,
        badge: v.get("badge").and_then(|b| b.as_bool()).unwrap_or(false),
        w: v.get("w").and_then(|x| x.as_f64()).unwrap_or(0.0).clamp(0.0, 200.0) as f32,
        s: v.get("s").and_then(|x| x.as_f64()).unwrap_or(0.0).clamp(0.0, 200.0) as f32,
    })
}

fn items(v: Option<&Value>) -> Vec<Item> {
    v.and_then(|a| a.as_array()).map(|a| a.iter().filter_map(item).collect()).unwrap_or_default()
}

/// Gelen satırı modele uygula; ikonlar yalnız değiştiğinde yeniden çözülür (kabuk değişmeyeni boş gönderir)
pub fn apply(m: &mut Model, line: &str) -> bool {
    let Ok(v) = serde_json::from_str::<Value>(line) else { return false };
    if v.get("t").and_then(|t| t.as_str()) != Some("bar") {
        return false;
    }
    m.show = v.get("show").and_then(|s| s.as_bool()).unwrap_or(false);
    if let Some(h) = v.get("h").and_then(|h| h.as_f64()) {
        m.h = (h as f32).clamp(24.0, 160.0);
    }
    let f = |k: &str, lo: f32, hi: f32| v.get(k).and_then(|x| x.as_f64()).map(|x| (x as f32).clamp(lo, hi));
    if let Some(x) = f("ti", 24.0, 120.0) {
        m.ti = x;
    }
    if let Some(x) = f("tis", 12.0, 100.0) {
        m.tis = x;
    }
    if let Some(x) = f("clockPx", 8.0, 60.0) {
        m.clock_px = x;
    }
    if let Some(x) = f("gap", 0.0, 40.0) {
        m.tray_gap = x;
    }
    m.center = v.get("center").and_then(|c| c.as_bool()).unwrap_or(false);
    if let Some(th) = v.get("theme") {
        let set = |dst: &mut Color, k: &str| {
            if let Some(c) = th.get(k).and_then(color) {
                *dst = c;
            }
        };
        set(&mut m.bg, "bg");
        set(&mut m.fg, "fg");
        set(&mut m.fg2, "fg2");
        set(&mut m.sep, "sep");
        set(&mut m.hover, "hover");
    }
    if let Some(c) = v.get("clock").and_then(|c| c.as_str()) {
        m.clock = c.to_string();
    }
    if let Some(l) = v.get("launch").and_then(item) {
        m.launch = Some(l);
    }
    if v.get("pins").is_some() {
        m.pins = keep_icons(&m.pins, items(v.get("pins")));
    }
    if v.get("tray").is_some() {
        m.tray = keep_icons(&m.tray, items(v.get("tray")));
    }
    true
}

/// Kabuk aynı ikonu tekrar göndermez (svg boş gelir): eskisini kullan
fn keep_icons(old: &[Item], mut new: Vec<Item>) -> Vec<Item> {
    for it in new.iter_mut() {
        if it.icon.is_none() {
            it.icon = old.iter().find(|o| o.key == it.key).and_then(|o| o.icon.clone());
        }
    }
    new
}

pub fn send(ev: &Value) {
    let mut o = std::io::stdout().lock();
    let _ = writeln!(o, "{ev}");
    let _ = o.flush();
}

/// Standart girişten satırları okuyan akış
pub fn input() -> impl Stream<Item = String> {
    iced::stream::channel(64, async |mut out| {
        use tokio::io::AsyncBufReadExt;
        let mut lines = tokio::io::BufReader::new(tokio::io::stdin()).lines();
        while let Ok(Some(l)) = lines.next_line().await {
            if l.len() > 4_000_000 {
                continue;
            }
            if out.send(l).await.is_err() {
                break;
            }
        }
        // Kabuk kapandı: biz de kapanalım
        std::process::exit(0);
    })
}
