# Hama OS: tehlikeli işlemler için şifre onayı (root betikleri kaynak olarak yükler).
# Kullanıcı şifresini hama-auth@<kullanıcı> ile doğrulatınca /run/hama-auth/<kullanıcı> dosyasına zaman yazılır;
# 5 dakika boyunca şifre tekrar sorulmaz. Klasör sadece root'undur; kullanıcı programları bu işareti yazamaz.
HAMA_AUTHD=/run/hama-auth
HAMA_AUTH_SECS=300
# hama_pw_ok KULLANICI ŞİFRE -> şifre doğruysa 0 (şifre ortam değişkeniyle verilir, komut satırında görünmez)
hama_pw_ok() {
  local h; h=$(getent shadow "$1" | cut -d: -f2)
  [ -n "$2" ] && [ -n "$h" ] && PWV="$2" HASH="$h" perl -e 'exit(crypt($ENV{PWV}, $ENV{HASH}) eq $ENV{HASH} ? 0 : 1)'
}
# hama_auth_ok KULLANICI -> son 5 dakikada şifresini doğruladıysa 0
hama_auth_ok() {
  local f="$HAMA_AUTHD/$1" t now
  [[ $1 =~ ^[a-z_][a-z0-9_-]{0,31}$ ]] && [ -f "$f" ] && [ ! -L "$f" ] || return 1
  t=$(head -c 20 "$f" 2>/dev/null); [[ $t =~ ^[0-9]+$ ]] || return 1
  now=$(date +%s); [ "$now" -ge "$t" ] && [ $((now - t)) -lt "$HAMA_AUTH_SECS" ]
}
hama_auth_mark() {
  [[ $1 =~ ^[a-z_][a-z0-9_-]{0,31}$ ]] || return 1
  install -d -m 700 -o root -g root "$HAMA_AUTHD"
  date +%s > "$HAMA_AUTHD/.$1.tmp" && chmod 600 "$HAMA_AUTHD/.$1.tmp" && mv -f "$HAMA_AUTHD/.$1.tmp" "$HAMA_AUTHD/$1"
}
hama_auth_forget() { [[ $1 =~ ^[a-z_][a-z0-9_-]{0,31}$ ]] && rm -f "$HAMA_AUTHD/$1"; }
hama_is_admin() { id -nG "$1" 2>/dev/null | grep -qw sudo; }
