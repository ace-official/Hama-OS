//! Hama OS kabuğu (Orbit), Rust ile.
//! Her parça ayrı bir Wayland panel yüzeyi (wlr-layer-shell): raf, başlatıcı, hızlı ayarlar...

mod theme;

use iced::widget::{button, column, container, row, text, Space};
use iced::window::Id;
use iced::{Alignment, Color, Element, Length, Task, Theme};
use iced_layershell::build_pattern::daemon;
use iced_layershell::reexport::{Anchor, KeyboardInteractivity, Layer, NewLayerShellSettings};
use iced_layershell::settings::{LayerShellSettings, Settings, StartMode};
use iced_layershell::to_layer_message;
use std::collections::HashMap;
use theme as t;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Surf {
    Launcher,
}

struct Shell {
    now: chrono::DateTime<chrono::Local>,
    surfs: HashMap<Id, Surf>,
}

#[to_layer_message(multi)]
#[derive(Debug, Clone)]
enum Msg {
    Tick,
    ToggleLauncher,
    Closed(Id),
}

fn main() -> Result<(), iced_layershell::Error> {
    daemon(Shell::boot, || "hama-shell".to_string(), Shell::update, Shell::view)
        .subscription(Shell::subscription)
        .style(|_, _| iced::theme::Style { background_color: Color::TRANSPARENT, text_color: t::INK })
        .settings(Settings {
            layer_settings: LayerShellSettings {
                size: Some((0, t::BAR_H)),
                exclusive_zone: t::BAR_H as i32,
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
        (Shell { now: chrono::Local::now(), surfs: HashMap::new() }, Task::none())
    }

    fn subscription(&self) -> iced::Subscription<Msg> {
        iced::Subscription::batch([
            iced::time::every(std::time::Duration::from_secs(1)).map(|_| Msg::Tick),
            iced::window::close_events().map(Msg::Closed),
        ])
    }

    fn find(&self, s: Surf) -> Option<Id> {
        self.surfs.iter().find(|(_, v)| **v == s).map(|(k, _)| *k)
    }

    fn update(&mut self, msg: Msg) -> Task<Msg> {
        match msg {
            Msg::Tick => {
                self.now = chrono::Local::now();
                Task::none()
            }
            Msg::ToggleLauncher => {
                if let Some(id) = self.find(Surf::Launcher) {
                    self.surfs.remove(&id);
                    return iced::window::close(id);
                }
                let id = Id::unique();
                self.surfs.insert(id, Surf::Launcher);
                Task::done(Msg::NewLayerShell {
                    settings: NewLayerShellSettings {
                        size: Some((560, 520)),
                        anchor: Anchor::Bottom | Anchor::Left,
                        layer: Layer::Top,
                        margin: Some((0, 0, 8, 8)),
                        keyboard_interactivity: KeyboardInteractivity::OnDemand,
                        exclusive_zone: None,
                        ..Default::default()
                    },
                    id,
                })
            }
            Msg::Closed(id) => {
                self.surfs.remove(&id);
                Task::none()
            }
            _ => Task::none(),
        }
    }

    fn view(&self, id: Id) -> Element<'_, Msg> {
        match self.surfs.get(&id) {
            Some(Surf::Launcher) => self.launcher(),
            None => self.bar(),
        }
    }

    fn bar(&self) -> Element<'_, Msg> {
        let launch = button(t::icon(t::IC_GRID, 24.0))
            .padding(10)
            .style(t::tile_btn)
            .on_press(Msg::ToggleLauncher);
        let clock = button(text(self.now.format("%H:%M").to_string()).size(19))
            .padding([8, 12])
            .style(t::tile_btn);
        let r = row![
            launch,
            t::sep(),
            Space::new().width(Length::Fill),
            t::sep(),
            t::icon(t::IC_VOL, 22.0),
            t::icon(t::IC_BELL, 22.0),
            clock
        ]
        .spacing(6)
        .align_y(Alignment::Center);
        container(r)
            .padding([0, 18])
            .height(Length::Fill)
            .width(Length::Fill)
            .align_y(Alignment::Center)
            .style(|_| container::Style { background: Some(t::PANEL.into()), ..Default::default() })
            .into()
    }

    fn launcher(&self) -> Element<'_, Msg> {
        container(column![text("Uygulamalar").size(17)].spacing(12))
            .padding(18)
            .width(Length::Fill)
            .height(Length::Fill)
            .style(t::panel)
            .into()
    }
}

#[allow(dead_code)]
fn _theme(_: &Shell) -> Theme {
    Theme::Light
}
