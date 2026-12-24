#ifndef HAMA_LAYER_H
#define HAMA_LAYER_H

#include <stdbool.h>
#include <wlr/types/wlr_scene.h>

#include "server.h"
#include "view.h"

/* Hama: panel yüzeyleri (wlr-layer-shell). Hama'nın Rust rafı (hama-bar) bunu kullanır.
 * Üst katmanlar Rivo pencerelerinin üstünde, alt katmanlar kabuğun altında çizilir.
 * Yalnızca kabuk sınıfı programlar (izin listesindekiler) bu arayüzü görür. */

bool hama_layer_init(struct cg_server *server);
void hama_layer_finish(void);

/* Düğüm bir panel yüzeyine mi ait */
bool hama_layer_owns_node(struct cg_server *server, struct wlr_scene_node *node);

/* İmlecin altındaki panel yüzeyi için seat.c'nin döndürdüğü işaret: gerçek bir pencere değildir,
 * odak almaz (paneller klavye istemez) */
struct cg_view *hama_layer_view_marker(void);

/* Her karede: öndeki Rivo penceresi tam ekransa üst paneller gizlenir (oyun) */
void hama_layer_frame_check(struct cg_server *server);

/* Çıkış boyutu değişince yeniden yerleştir */
void hama_layer_arrange(struct cg_server *server);

#endif
