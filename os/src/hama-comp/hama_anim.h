#ifndef HAMA_ANIM_H
#define HAMA_ANIM_H

#include <stdbool.h>
#include <sys/types.h>

struct cg_server;

/* Hama: kabuğun (Orbit) istediği pencere animasyonları ekran sunucusunda, ekran kartında yapılır.
 * Kabuk bir soketten (HAMA_COMP_SOCK) satır satır komut gönderir; bkz. hama_anim.c başı. */
bool hama_anim_init(struct cg_server *server);
void hama_anim_finish(struct cg_server *server);
/* Her ekran karesinden önce: süren animasyonları ilerletir */
void hama_anim_tick(struct cg_server *server);
/* Kare bitti: katmanların altında kalan (görünmeyen) pencerelere de "yeni kare çiz" denir */
struct timespec;
void hama_anim_frame_done(struct cg_server *server, const struct timespec *now);
/* Rivo pencereleri (hama_wm.c): ekran sunucusunun kendi animasyonları. Pencerenin görüntüsü alınır, pencere
 * örtülür, görüntü oynatılır, bitince pencere açılır. "icon": rafdaki simgenin dikdörtgeni (yoksa NULL). */
struct cg_view;
struct wlr_box;
void hama_anim_view_open(struct cg_view *view);		/* haritalanınca */
void hama_anim_view_close(struct cg_view *view);	/* kapanırken, sahne silinmeden önce */
void hama_anim_view_min(struct cg_view *view, const struct wlr_box *icon);  /* gizlemeden ÖNCE */
void hama_anim_view_show(struct cg_view *view, const struct wlr_box *icon); /* gösterdikten SONRA */
void hama_anim_view_under(struct cg_view *view, bool down); /* Hama penceresinin altına geçer / geri çıkar */
void hama_anim_view_cancel(struct cg_view *view);	/* sürmekte olanı hemen bitir */
/* Program izin listesinde mi (cage.c) */
bool hama_pid_allowed(pid_t pid, bool xwayland);

#endif
