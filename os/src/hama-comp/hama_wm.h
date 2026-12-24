#ifndef HAMA_WM_H
#define HAMA_WM_H

/*
 * Hama Rivo pencereleri (Flatpak programları ve X11 oyunları).
 *
 * Kabuk (Hama'nın Electron arayüzü) her zaman en altta, tüm ekranı kaplar. Rivo pencereleri onun
 * üstünde ayrı bir katmanda, rafın dışında kalan "çalışma alanında" yüzer: taşınır, kenarından
 * boyutlandırılır, büyütülünce alanı kaplar (tam ekran isteyen oyun tüm ekranı kaplar). Çerçevesini kendisi
 * çizmeyen pencerenin başlık çubuğunu ekran sunucusu çizer (hama_deco.c).
 * Kabuk bunları animasyon soketinden yönetir: gösterir, küçültür, kapatır; menü ya da kilit
 * ekranı açıkken tamamen gizler ("cover"). Yeni pencere, başlık ve odak değişiklikleri kabuğa "!" ile
 * başlayan satırlarla bildirilir.
 *
 * Güvenlik: Flatpak programları yalnızca wp_security_context_v1 ile (org.flatpak) gelirse ve Rivo
 * açıksa bağlanabilir; onlara ekranı okuma, sanal klavye, gama, ekran ayarı gibi arayüzler gösterilmez.
 */

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <sys/types.h>
#include <wayland-server-core.h>
#include <wlr/util/box.h>

struct cg_server;
struct cg_view;
struct cg_seat;
struct wlr_surface;

void hama_wm_init(struct cg_server *server);
void hama_wm_finish(struct cg_server *server);
bool hama_wm_global_filter(const struct wl_client *client, const struct wl_global *global, void *data);

/* X11 (Xwayland) sunucusunu başlatır (tembel: ilk X programı bağlanınca çalışır). DISPLAY adı ya da NULL. */
const char *hama_wm_xwayland_start(struct cg_server *server);

/* Pencere yaşam döngüsü (view.c) */
bool hama_wm_view_check_happ(struct cg_view *view);
bool hama_wm_view_is_foreign(struct cg_view *view, struct wlr_surface *surface);
void hama_wm_view_box(struct cg_view *view, struct wlr_box *box);
void hama_wm_view_mapped(struct cg_view *view);
void hama_wm_view_unmapped(struct cg_view *view);
void hama_wm_view_title(struct cg_view *view);
/* Öndeki görünür Rivo penceresi tam ekran mı (üst paneller gizlenir) */
bool hama_wm_fullscreen_on_top(struct cg_server *server);
/* Rivo penceresinin üstündeki Hama penceresi parçası (kabuğun görüntüsünden kesilmiş). İmleç oradaysa kabuğa gider. */
struct wlr_scene_node;
struct wlr_surface;
struct cg_view *hama_wm_occluder_at(struct cg_server *server, struct wlr_scene_node *node, double lx, double ly,
				    struct wlr_surface **surface, double *sx, double *sy);
void hama_wm_focus_best(struct cg_server *server);
void hama_wm_focus_shell(struct cg_server *server);
/* Çerçeve durumu değişti (xdg süsleme kipi, X11 _MOTIF_WM_HINTS) */
void hama_wm_view_deco(struct cg_view *view);
/* Program kendi küçültme tuşuna bastı: kabuk simgesine doğru küçültür */
void hama_wm_view_minreq(struct cg_view *view);
void hama_wm_view_activate(struct cg_view *view);
/* Wayland istemcisi Rivo programı mı (Flatpak ya da yardımcısı) */
bool hama_wm_client_foreign(struct cg_server *server, const struct wl_client *client);
/* Yüzen pencereler: her kare (boyut/çubuk), programın taşıma/boyutlandırma/büyütme istekleri */
void hama_wm_view_commit(struct cg_view *view);
void hama_wm_view_request_grab(struct cg_view *view, uint32_t edges, bool move);
void hama_wm_view_request_max(struct cg_view *view, bool max);
bool hama_wm_view_configure_req(struct cg_view *view, int w, int h);
/* hama_anim.c: animasyon sırasında pencereyi (ve iletişim kutularını) örter/geri açar; küçültülmüş olan kapalı kalır */
void hama_wm_view_veil(struct cg_view *root, bool veiled);

/* Odak (seat.c) */
bool hama_wm_can_focus(struct cg_view *view);
void hama_wm_focused(struct cg_view *view);
void hama_wm_key(struct cg_seat *seat, uint32_t sym, bool pressed);
bool hama_wm_pointer_locked(struct cg_seat *seat);
bool hama_wm_grabbing(void);
/* İmleç hareketi / tuşu: başlık çubuğu, kenardan boyutlandırma, sürükleme. true: pencereye gönderilmez
 * (tuş için: odak değişikliğini biz yaptık) */
bool hama_wm_pointer_motion(struct cg_seat *seat, uint32_t time);
bool hama_wm_pointer_button(struct cg_seat *seat, uint32_t button, bool pressed, uint32_t time);
void hama_wm_pointer_clamp(struct cg_seat *seat, double *dx, double *dy);
void hama_wm_pointer_focus(struct cg_seat *seat);

/* Soket komutları (hama_anim.c): area, cover, wshow, wmin, wmax, wclose, deco, rivo, wlist. İşlendiyse true. */
bool hama_wm_cmd(struct cg_server *server, const char *verb, int argc, char **argv, char *out, size_t outlen,
		 const char **err);
void hama_wm_list(struct cg_server *server);

/* hama_anim.c: olay satırını abone kabuklara gönderir */
void hama_anim_emit(const char *line);

/* cage.c */
bool hama_pid_exe(pid_t pid, char *out, size_t len);
bool hama_pid_allowed(pid_t pid, bool xwayland);

#endif
