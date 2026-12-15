/*
 * Hama: panel yüzeyleri (wlr-layer-shell v4).
 *
 * Hama'nın raf programı (hama-bar, Rust) ekranın altına/üstüne yapışan bir panel yüzeyi açar.
 * Kabuk (Electron) tüm ekranı kaplamaya devam eder; raf onun ve Rivo pencerelerinin üstünde,
 * animasyon katmanlarının altında durur. Öndeki Rivo penceresi tam ekransa (oyun) üst katman gizlenir.
 */
#include <string.h>
#include <stdlib.h>

#include <wlr/types/wlr_layer_shell_v1.h>
#include <wlr/types/wlr_output_layout.h>
#include <wlr/types/wlr_scene.h>
#include <wlr/util/log.h>

#include "hama_layer.h"
#include "hama_wm.h"
#include "output.h"
#include "seat.h"
#include "server.h"
#include "view.h"

#define LAYER_SHELL_VERSION 4

struct hama_layer {
	struct cg_server *server;
	struct wlr_layer_surface_v1 *ls;
	struct wlr_scene_layer_surface_v1 *scene;
	struct wl_listener map, unmap, commit, destroy, output_destroy;
	struct wl_list link; /* layers */
};

static struct wlr_layer_shell_v1 *layer_shell;
static struct wlr_scene_tree *below_tree; /* arka plan + alt katman: kabuğun altında */
static struct wlr_scene_tree *above_tree; /* üst + kaplama katmanı: Rivo pencerelerinin üstünde */
static struct wlr_scene_tree *desk_tree; /* masaüstü bileşenleri ("hama-desk"): kabuğun üstünde, Rivo'nun altında */
static struct wl_list layers;
static struct wl_listener new_surface;
static struct cg_view marker;
static bool above_hidden;

struct cg_view *
hama_layer_view_marker(void)
{
	return &marker;
}

static struct wlr_scene_tree *
tree_for(struct wlr_layer_surface_v1 *ls, enum zwlr_layer_shell_v1_layer l)
{
	if (l == ZWLR_LAYER_SHELL_V1_LAYER_BOTTOM && ls->namespace && strcmp(ls->namespace, "hama-desk") == 0) {
		return desk_tree;
	}
	return l >= ZWLR_LAYER_SHELL_V1_LAYER_TOP ? above_tree : below_tree;
}

bool
hama_layer_owns_node(struct cg_server *server, struct wlr_scene_node *node)
{
	(void)server;
	for (; node; node = node->parent ? &node->parent->node : NULL) {
		if (node == &above_tree->node || node == &below_tree->node || node == &desk_tree->node) {
			return true;
		}
	}
	return false;
}

static struct wlr_output *
first_output(struct cg_server *server)
{
	struct cg_output *o;
	wl_list_for_each (o, &server->outputs, link) {
		if (o->wlr_output->enabled) {
			return o->wlr_output;
		}
	}
	return NULL;
}

/* Klavye isteyen panel (ör. başlatıcının arama kutusu) açıkken klavye ona gider; kapanınca odaktaki pencereye döner */
static struct wlr_surface *kb_layer;

static void
update_kb_focus(struct cg_server *server)
{
	struct wlr_seat *seat = server->seat->seat;
	struct wlr_surface *want = NULL;
	for (int l = ZWLR_LAYER_SHELL_V1_LAYER_OVERLAY; l >= 0 && !want; l--) {
		struct hama_layer *h;
		wl_list_for_each (h, &layers, link) {
			struct wlr_layer_surface_v1 *ls = h->ls;
			if (ls->initialized && ls->surface->mapped && (int)ls->current.layer == l &&
			    ls->current.keyboard_interactive != ZWLR_LAYER_SURFACE_V1_KEYBOARD_INTERACTIVITY_NONE) {
				want = ls->surface;
				break;
			}
		}
	}
	if (want == kb_layer) {
		return;
	}
	kb_layer = want;
	struct wlr_keyboard *kb = wlr_seat_get_keyboard(seat);
	struct wlr_surface *s = want;
	if (!s) {
		struct cg_view *v = seat_get_focus(server->seat);
		s = v ? v->wlr_surface : NULL;
	}
	if (!s) {
		wlr_seat_keyboard_clear_focus(seat);
	} else if (kb) {
		wlr_seat_keyboard_notify_enter(seat, s, kb->keycodes, kb->num_keycodes, &kb->modifiers);
	} else {
		wlr_seat_keyboard_notify_enter(seat, s, NULL, 0, NULL);
	}
}

bool
hama_layer_has_kb(void)
{
	return kb_layer != NULL;
}

void
hama_layer_arrange(struct cg_server *server)
{
	struct cg_output *o;
	wl_list_for_each (o, &server->outputs, link) {
		struct wlr_box full;
		wlr_output_layout_get_box(server->output_layout, o->wlr_output, &full);
		if (wlr_box_empty(&full)) {
			continue;
		}
		struct wlr_box usable = full;
		/* Önce dışlayıcı alan isteyenler (üstten alta), sonra diğerleri */
		for (int pass = 0; pass < 2; pass++) {
			for (int l = ZWLR_LAYER_SHELL_V1_LAYER_OVERLAY; l >= 0; l--) {
				struct hama_layer *h;
				wl_list_for_each (h, &layers, link) {
					struct wlr_layer_surface_v1 *ls = h->ls;
					if (ls->output != o->wlr_output || (int)ls->current.layer != l || !ls->initialized) {
						continue;
					}
					bool excl = ls->current.exclusive_zone > 0;
					if ((pass == 0) != excl) {
						continue;
					}
					wlr_scene_layer_surface_v1_configure(h->scene, &full, &usable);
				}
			}
		}
	}
	update_kb_focus(server);
}

static void
handle_map(struct wl_listener *listener, void *data)
{
	(void)data;
	struct hama_layer *h = wl_container_of(listener, h, map);
	hama_layer_arrange(h->server);
}

static void
handle_unmap(struct wl_listener *listener, void *data)
{
	(void)data;
	struct hama_layer *h = wl_container_of(listener, h, unmap);
	hama_layer_arrange(h->server);
}

static void
handle_commit(struct wl_listener *listener, void *data)
{
	(void)data;
	struct hama_layer *h = wl_container_of(listener, h, commit);
	struct wlr_layer_surface_v1 *ls = h->ls;
	if (!ls->initialized) {
		return;
	}
	/* Katman değiştiyse doğru ağaca taşı */
	struct wlr_scene_tree *want = tree_for(ls, ls->current.layer);
	if (h->scene->tree->node.parent != want) {
		wlr_scene_node_reparent(&h->scene->tree->node, want);
	}
	if (ls->initial_commit || ls->current.committed) {
		hama_layer_arrange(h->server);
	}
}

static void
handle_destroy(struct wl_listener *listener, void *data)
{
	(void)data;
	struct hama_layer *h = wl_container_of(listener, h, destroy);
	struct cg_server *server = h->server;
	wl_list_remove(&h->map.link);
	wl_list_remove(&h->unmap.link);
	wl_list_remove(&h->commit.link);
	wl_list_remove(&h->destroy.link);
	wl_list_remove(&h->output_destroy.link);
	wl_list_remove(&h->link);
	free(h);
	hama_layer_arrange(server);
}

static void
handle_output_destroy(struct wl_listener *listener, void *data)
{
	(void)data;
	struct hama_layer *h = wl_container_of(listener, h, output_destroy);
	wl_list_remove(&h->output_destroy.link);
	wl_list_init(&h->output_destroy.link);
	h->ls->output = NULL;
	wlr_layer_surface_v1_destroy(h->ls);
}

static void
handle_new_surface(struct wl_listener *listener, void *data)
{
	(void)listener;
	struct wlr_layer_surface_v1 *ls = data;
	struct cg_server *server = marker.server;
	if (!ls->output) {
		ls->output = first_output(server);
	}
	if (!ls->output) {
		wlr_layer_surface_v1_destroy(ls);
		return;
	}
	struct hama_layer *h = calloc(1, sizeof(*h));
	if (!h) {
		wlr_layer_surface_v1_destroy(ls);
		return;
	}
	h->server = server;
	h->ls = ls;
	h->scene = wlr_scene_layer_surface_v1_create(tree_for(ls, ls->pending.layer), ls);
	if (!h->scene) {
		free(h);
		wlr_layer_surface_v1_destroy(ls);
		return;
	}
	h->map.notify = handle_map;
	wl_signal_add(&ls->surface->events.map, &h->map);
	h->unmap.notify = handle_unmap;
	wl_signal_add(&ls->surface->events.unmap, &h->unmap);
	h->commit.notify = handle_commit;
	wl_signal_add(&ls->surface->events.commit, &h->commit);
	h->destroy.notify = handle_destroy;
	wl_signal_add(&ls->events.destroy, &h->destroy);
	h->output_destroy.notify = handle_output_destroy;
	wl_signal_add(&ls->output->events.destroy, &h->output_destroy);
	wl_list_insert(&layers, &h->link);
}

void
hama_layer_frame_check(struct cg_server *server)
{
	bool hide = hama_wm_fullscreen_on_top(server);
	if (hide != above_hidden) {
		above_hidden = hide;
		wlr_scene_node_set_enabled(&above_tree->node, !hide);
	}
}

bool
hama_layer_init(struct cg_server *server)
{
	wl_list_init(&layers);
	marker.server = server;
	/* Ağaç sırası: [alt paneller] kabuk  [masaüstü bileşenleri]  Rivo  [üst paneller]  animasyonlar */
	below_tree = wlr_scene_tree_create(&server->scene->tree);
	above_tree = wlr_scene_tree_create(&server->scene->tree);
	desk_tree = wlr_scene_tree_create(&server->scene->tree);
	if (!below_tree || !above_tree || !desk_tree) {
		return false;
	}
	wlr_scene_node_lower_to_bottom(&below_tree->node);
	wlr_scene_node_place_above(&above_tree->node, &server->rivo_tree->node);
	wlr_scene_node_place_below(&desk_tree->node, &server->rivo_tree->node);
	layer_shell = wlr_layer_shell_v1_create(server->wl_display, LAYER_SHELL_VERSION);
	if (!layer_shell) {
		return false;
	}
	new_surface.notify = handle_new_surface;
	wl_signal_add(&layer_shell->events.new_surface, &new_surface);
	return true;
}
