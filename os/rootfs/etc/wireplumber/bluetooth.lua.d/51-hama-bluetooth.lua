-- Hama OS: Bluetooth hoparlör ve kulaklıklarda sesin ara ara kesilmesine karşı (WirePlumber 0.4)
-- Çıkış kısa sessizliklerde uykuya geçmesin: her uyanışta Bluetooth bağlantısı yeniden açılıyor
-- ve sesin başı ya da ortası kayboluyordu.
table.insert(bluez_monitor.rules, {
  matches = {
    {
      { "node.name", "matches", "bluez_output.*" },
    },
  },
  apply_properties = {
    ["session.suspend-timeout-seconds"] = 0,
  },
})
