# 1. konsolda (tty1) oturum açılınca Hama OS masaüstünü başlat.
# Konsola düşmek için: Ctrl+Alt+F2. Devre dışı bırakmak için: touch ~/.hama-konsol
if [ "$(tty)" = "/dev/tty1" ] && [ -z "$WAYLAND_DISPLAY" ] && [ -z "$HAMA_NOSESSION" ] && [ ! -e "$HOME/.hama-konsol" ]; then
  exec /usr/local/bin/hama-session
fi
