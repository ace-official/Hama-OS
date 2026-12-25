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

-- Telefon bağlanınca Hama ona araç kiti (hands-free) gibi görünmesin: telefon görüşme sesini buraya
-- yönlendiriyor, mikrofonu açıyor ve müziği kesiyordu. Telefondan müzik çalmak (A2DP) çalışmaya devam eder.
bluez_monitor.properties["bluez5.roles"] = "[ a2dp_sink a2dp_source bap_sink bap_source hfp_ag ]"
