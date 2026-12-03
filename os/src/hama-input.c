/*
 * Hama OS: touchpad ve fare ayarları (cage'e LD_PRELOAD ile yüklenir).
 * cage/wlroots libinput ayarlarını değiştirmez; bu kütüphane libinput_get_event'i sarar,
 * yeni aygıtlara ve ayar dosyası değişince tüm aygıtlara ayarları uygular.
 * Ayar dosyası: $HAMA_INPUT_CONF (anahtar=değer satırları)
 *   tap=1 natural_tp=1 speed_tp=0.0 dwt=1 clickfinger=1 natural_mouse=0 speed_mouse=0.0 left_handed=0
 * Derleme: gcc -O2 -shared -fPIC -Wl,--version-script=hama-input.map -o libhama-input.so hama-input.c -ldl
 * (wlroots libinput_get_event@LIBINPUT_0.12.0 sürümlü sembolü ister; .map aynı sürümü tanımlar)
 */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <time.h>

struct libinput; struct libinput_event; struct libinput_device;
/* libinput 1.x C ABI (kararlı) */
enum { EV_DEVICE_ADDED = 1, EV_DEVICE_REMOVED = 2 };
enum { CAP_POINTER = 1 };
extern int libinput_event_get_type(struct libinput_event *);
extern struct libinput_device *libinput_event_get_device(struct libinput_event *);
extern struct libinput_device *libinput_device_ref(struct libinput_device *);
extern struct libinput_device *libinput_device_unref(struct libinput_device *);
extern int libinput_device_has_capability(struct libinput_device *, int);
extern int libinput_device_config_tap_get_finger_count(struct libinput_device *);
extern int libinput_device_config_tap_set_enabled(struct libinput_device *, int);
extern int libinput_device_config_scroll_has_natural_scroll(struct libinput_device *);
extern int libinput_device_config_scroll_set_natural_scroll_enabled(struct libinput_device *, int);
extern int libinput_device_config_accel_is_available(struct libinput_device *);
extern int libinput_device_config_accel_set_speed(struct libinput_device *, double);
extern int libinput_device_config_dwt_is_available(struct libinput_device *);
extern int libinput_device_config_dwt_set_enabled(struct libinput_device *, int);
extern int libinput_device_config_left_handed_is_available(struct libinput_device *);
extern int libinput_device_config_left_handed_set(struct libinput_device *, int);
extern unsigned int libinput_device_config_click_get_methods(struct libinput_device *);
extern int libinput_device_config_click_set_method(struct libinput_device *, int);

enum { CLICK_AREAS = 1 << 0, CLICK_FINGER = 1 << 1 };

static struct { int tap, natural_tp, dwt, clickfinger, natural_mouse, left_handed; double speed_tp, speed_mouse; } cfg =
  { 1, 1, 1, -1, 0, 0, 0.0, 0.0 };  /* clickfinger -1: libinput'un varsayılanı */
static time_t cfg_mtime = -1; static long cfg_nsec = -1, cfg_size = -1;
static struct timespec last_check;
#define MAXDEV 64
static struct libinput_device *devs[MAXDEV];

static double clampd(double v) { return v < -1 ? -1 : v > 1 ? 1 : v; }
static int load_cfg(void) {
  const char *p = getenv("HAMA_INPUT_CONF"); if (!p) return 0;
  struct stat st; if (stat(p, &st) != 0) return 0;
  if (st.st_mtime == cfg_mtime && st.st_mtim.tv_nsec == cfg_nsec && st.st_size == cfg_size) return 0;
  cfg_mtime = st.st_mtime; cfg_nsec = st.st_mtim.tv_nsec; cfg_size = st.st_size;
  FILE *f = fopen(p, "r"); if (!f) return 0;
  char line[128];
  while (fgets(line, sizeof line, f)) {
    char *eq = strchr(line, '='); if (!eq) continue; *eq = 0; const char *k = line, *v = eq + 1;
    int b = v[0] == '1'; double d = clampd(strtod(v, NULL));
    if (!strcmp(k, "tap")) cfg.tap = b; else if (!strcmp(k, "natural_tp")) cfg.natural_tp = b;
    else if (!strcmp(k, "dwt")) cfg.dwt = b; else if (!strcmp(k, "clickfinger")) cfg.clickfinger = v[0] == '1' ? 1 : v[0] == '0' ? 0 : -1;
    else if (!strcmp(k, "natural_mouse")) cfg.natural_mouse = b; else if (!strcmp(k, "left_handed")) cfg.left_handed = b;
    else if (!strcmp(k, "speed_tp")) cfg.speed_tp = d; else if (!strcmp(k, "speed_mouse")) cfg.speed_mouse = d;
  }
  fclose(f); return 1;
}
static void apply(struct libinput_device *d) {
  if (!libinput_device_has_capability(d, CAP_POINTER)) return;
  int touchpad = libinput_device_config_tap_get_finger_count(d) > 0;
  if (touchpad) {
    libinput_device_config_tap_set_enabled(d, cfg.tap);
    if (libinput_device_config_dwt_is_available(d)) libinput_device_config_dwt_set_enabled(d, cfg.dwt);
    unsigned m = libinput_device_config_click_get_methods(d);
    if (cfg.clickfinger == 1 && (m & CLICK_FINGER)) libinput_device_config_click_set_method(d, CLICK_FINGER);
    else if (cfg.clickfinger == 0 && (m & CLICK_AREAS)) libinput_device_config_click_set_method(d, CLICK_AREAS);
  }
  if (libinput_device_config_scroll_has_natural_scroll(d))
    libinput_device_config_scroll_set_natural_scroll_enabled(d, touchpad ? cfg.natural_tp : cfg.natural_mouse);
  if (libinput_device_config_accel_is_available(d)) libinput_device_config_accel_set_speed(d, touchpad ? cfg.speed_tp : cfg.speed_mouse);
  if (libinput_device_config_left_handed_is_available(d)) libinput_device_config_left_handed_set(d, cfg.left_handed);
}

static struct libinput_event *(*real_get_event)(struct libinput *);
struct libinput_event *libinput_get_event(struct libinput *li) {
  if (!real_get_event) real_get_event = dlvsym(RTLD_NEXT, "libinput_get_event", "LIBINPUT_0.12.0");
  if (!real_get_event) real_get_event = dlsym(RTLD_NEXT, "libinput_get_event");
  if (!real_get_event) return NULL;
  struct libinput_event *ev = real_get_event(li);
  /* Ayar dosyası en fazla yarım saniyede bir denetlenir */
  struct timespec now; clock_gettime(CLOCK_MONOTONIC, &now);
  if ((now.tv_sec - last_check.tv_sec) * 1000 + (now.tv_nsec - last_check.tv_nsec) / 1000000 >= 500) {
    last_check = now;
    if (load_cfg()) for (int i = 0; i < MAXDEV; i++) if (devs[i]) apply(devs[i]);
  }
  if (!ev) return ev;
  int t = libinput_event_get_type(ev);
  if (t == EV_DEVICE_ADDED) {
    struct libinput_device *d = libinput_event_get_device(ev);
    if (cfg_mtime == -1) load_cfg();
    for (int i = 0; i < MAXDEV; i++) if (!devs[i]) { devs[i] = libinput_device_ref(d); break; }
    apply(d);
  } else if (t == EV_DEVICE_REMOVED) {
    struct libinput_device *d = libinput_event_get_device(ev);
    for (int i = 0; i < MAXDEV; i++) if (devs[i] == d) { libinput_device_unref(d); devs[i] = NULL; }
  }
  return ev;
}

/* Alt süreçler (Electron) bu kütüphaneyi yüklemesin */
__attribute__((constructor)) static void hama_input_init(void) { unsetenv("LD_PRELOAD"); }
