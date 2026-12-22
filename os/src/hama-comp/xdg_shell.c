/*
 * Cage: A Wayland kiosk.
 *
 * Copyright (C) 2018-2019 Jente Hidskes
 *
 * See the LICENSE file accompanying this file.
 */

#include <assert.h>
#include <stdbool.h>
#include <stdlib.h>
#include <wayland-server-core.h>
#include <wlr/types/wlr_scene.h>
#include <wlr/types/wlr_xdg_shell.h>
#include <wlr/util/log.h>

#include "seat.h"
#include "server.h"
#include "view.h"
#include "xdg_shell.h"
#include "hama_wm.h"

static void
xdg_decoration_set_mode(struct cg_xdg_decoration *xdg_decoration)
{
	enum wlr_xdg_toplevel_decoration_v1_mode mode;
	struct wlr_xdg_toplevel *toplevel = xdg_decoration->wlr_decoration->toplevel;
	/* Hama: Rivo programlarının çerçevesini (başlık ve tuşlar) kabuk çizer; kabuk kendisi çerçevesiz */
	bool foreign = toplevel && toplevel->resource &&
		       hama_wm_client_foreign(xdg_decoration->server, wl_resource_get_client(toplevel->resource));
	if (xdg_decoration->server->xdg_decoration || foreign) {
		mode = WLR_XDG_TOPLEVEL_DECORATION_V1_MODE_SERVER_SIDE;
	} else {
		mode = WLR_XDG_TOPLEVEL_DECORATION_V1_MODE_CLIENT_SIDE;
	}
	wlr_xdg_toplevel_decoration_v1_set_mode(xdg_decoration->wlr_decoration, mode);
	struct cg_xdg_shell_view *xv = toplevel && toplevel->base ? toplevel->base->data : NULL;
	if (xv && xv->view.foreign && !xv->view.happ) {
		bool ssd = mode == WLR_XDG_TOPLEVEL_DECORATION_V1_MODE_SERVER_SIDE;
		if (xv->view.ssd != ssd) {
			xv->view.ssd = ssd;
			hama_wm_view_deco(&xv->view);
		}
	}
}

static void
xdg_decoration_handle_destroy(struct wl_listener *listener, void *data)
{
	struct cg_xdg_decoration *xdg_decoration = wl_container_of(listener, xdg_decoration, destroy);

	wl_list_remove(&xdg_decoration->destroy.link);
	wl_list_remove(&xdg_decoration->commit.link);
	wl_list_remove(&xdg_decoration->request_mode.link);
	free(xdg_decoration);
}

static void
xdg_decoration_handle_commit(struct wl_listener *listener, void *data)
{
	struct cg_xdg_decoration *xdg_decoration = wl_container_of(listener, xdg_decoration, commit);

	if (xdg_decoration->wlr_decoration->toplevel->base->initial_commit) {
		xdg_decoration_set_mode(xdg_decoration);
	}
}

static void
xdg_decoration_handle_request_mode(struct wl_listener *listener, void *data)
{
	struct cg_xdg_decoration *xdg_decoration = wl_container_of(listener, xdg_decoration, request_mode);

	if (xdg_decoration->wlr_decoration->toplevel->base->initialized) {
		xdg_decoration_set_mode(xdg_decoration);
	}
}

static struct cg_view *
popup_get_view(struct wlr_xdg_popup *popup)
{
	while (true) {
		if (popup->parent == NULL) {
			return NULL;
		}
		struct wlr_xdg_surface *xdg_surface = wlr_xdg_surface_try_from_wlr_surface(popup->parent);
		if (xdg_surface == NULL) {
			return NULL;
		}
		switch (xdg_surface->role) {
		case WLR_XDG_SURFACE_ROLE_TOPLEVEL:
			return xdg_surface->data;
		case WLR_XDG_SURFACE_ROLE_POPUP:
			popup = xdg_surface->popup;
			break;
		case WLR_XDG_SURFACE_ROLE_NONE:
			return NULL;
		}
	}
}

static void
popup_unconstrain(struct wlr_xdg_popup *popup)
{
	struct cg_view *view = popup_get_view(popup);
	if (view == NULL) {
		return;
	}

	struct cg_server *server = view->server;
	struct wlr_box *popup_box = &popup->current.geometry;

	struct wlr_output_layout *output_layout = server->output_layout;
	struct wlr_output *wlr_output =
		wlr_output_layout_output_at(output_layout, view->lx + popup_box->x, view->ly + popup_box->y);
	struct wlr_box output_box;
	wlr_output_layout_get_box(output_layout, wlr_output, &output_box);

	struct wlr_box output_toplevel_box = {
		.x = output_box.x - view->lx,
		.y = output_box.y - view->ly,
		.width = output_box.width,
		.height = output_box.height,
	};

	wlr_xdg_popup_unconstrain_from_box(popup, &output_toplevel_box);
}

static struct cg_xdg_shell_view *
xdg_shell_view_from_view(struct cg_view *view)
{
	return (struct cg_xdg_shell_view *) view;
}

static char *
get_title(struct cg_view *view)
{
	struct cg_xdg_shell_view *xdg_shell_view = xdg_shell_view_from_view(view);
	return xdg_shell_view->xdg_toplevel->title;
}

static void
get_geometry(struct cg_view *view, int *width_out, int *height_out)
{
	struct cg_xdg_shell_view *xdg_shell_view = xdg_shell_view_from_view(view);
	struct wlr_xdg_surface *xdg_surface = xdg_shell_view->xdg_toplevel->base;

	*width_out = xdg_surface->geometry.width;
	*height_out = xdg_surface->geometry.height;
}

static bool
is_primary(struct cg_view *view)
{
	struct cg_xdg_shell_view *xdg_shell_view = xdg_shell_view_from_view(view);
	struct wlr_xdg_toplevel *parent = xdg_shell_view->xdg_toplevel->parent;

	return parent == NULL;
}

static bool
is_transient_for(struct cg_view *child, struct cg_view *parent)
{
	if (parent->type != CAGE_XDG_SHELL_VIEW) {
		return false;
	}
	struct cg_xdg_shell_view *_child = xdg_shell_view_from_view(child);
	struct wlr_xdg_toplevel *xdg_toplevel = _child->xdg_toplevel;
	struct cg_xdg_shell_view *_parent = xdg_shell_view_from_view(parent);
	while (xdg_toplevel) {
		if (xdg_toplevel->parent == _parent->xdg_toplevel) {
			return true;
		}
		xdg_toplevel = xdg_toplevel->parent;
	}
	return false;
}

static void
activate(struct cg_view *view, bool activate)
{
	struct cg_xdg_shell_view *xdg_shell_view = xdg_shell_view_from_view(view);
	wlr_xdg_toplevel_set_activated(xdg_shell_view->xdg_toplevel, activate);
}

static void
maximize(struct cg_view *view, int output_width, int output_height)
{
	struct cg_xdg_shell_view *xdg_shell_view = xdg_shell_view_from_view(view);
	wlr_xdg_toplevel_set_size(xdg_shell_view->xdg_toplevel, output_width, output_height);
	/* Hama: Rivo penceresi yüzerken büyütülmüş sayılmaz (GTK gölgesini ve köşelerini buna göre çizer) */
	wlr_xdg_toplevel_set_maximized(xdg_shell_view->xdg_toplevel, !view->foreign || view->maximized);
}

static void
destroy(struct cg_view *view)
{
	struct cg_xdg_shell_view *xdg_shell_view = xdg_shell_view_from_view(view);
	free(xdg_shell_view);
}

static void
handle_xdg_toplevel_request_fullscreen(struct wl_listener *listener, void *data)
{
	struct cg_xdg_shell_view *xdg_shell_view = wl_container_of(listener, xdg_shell_view, request_fullscreen);

	/**
	 * Certain clients do not like figuring out their own window geometry if they
	 * display in fullscreen mode, so we set it here.
	 */
	struct cg_view *view = &xdg_shell_view->view;
	bool fs = xdg_shell_view->xdg_toplevel->requested.fullscreen;
	if (view->foreign) {
		/* Hama: Rivo penceresi tam ekranda rafı da kaplar, çıkınca çalışma alanına döner */
		view->fullscreen = fs;
		if (xdg_shell_view->xdg_toplevel->base->initialized) {
			view_position(view);
		}
	} else {
		struct wlr_box layout_box;
		wlr_output_layout_get_box(view->server->output_layout, NULL, &layout_box);
		wlr_xdg_toplevel_set_size(xdg_shell_view->xdg_toplevel, layout_box.width, layout_box.height);
	}

	wlr_xdg_toplevel_set_fullscreen(xdg_shell_view->xdg_toplevel, fs);
}

static void
handle_xdg_toplevel_request_minimize(struct wl_listener *listener, void *data)
{
	(void)data;
	struct cg_xdg_shell_view *xdg_shell_view = wl_container_of(listener, xdg_shell_view, request_minimize);
	if (xdg_shell_view->view.wlr_surface) {
		hama_wm_view_minreq(&xdg_shell_view->view);
	}
}

static void
handle_xdg_toplevel_request_maximize(struct wl_listener *listener, void *data)
{
	(void)data;
	struct cg_xdg_shell_view *xv = wl_container_of(listener, xv, request_maximize);
	struct wlr_xdg_toplevel *tl = xv->xdg_toplevel;
	if (!tl->base->initialized) {
		/* İlk kare öncesi: yerleşirken uygulanır */
		xv->view.maximized = tl->requested.maximized;
		return;
	}
	if (xv->view.foreign) {
		hama_wm_view_request_max(&xv->view, tl->requested.maximized);
	}
	/* İsteğe her durumda yanıt verilir */
	wlr_xdg_surface_schedule_configure(tl->base);
}

/* Hama: çerçevesini kendisi çizen program (GTK) başlığından sürükleniyor / kenarından boyutlandırılıyor */
static bool
grab_ok(struct cg_xdg_shell_view *xv, struct wlr_seat_client *client, uint32_t serial)
{
	struct cg_server *server = xv->view.server;
	return xv->view.foreign && xv->view.wlr_surface && server->seat && client &&
	       client->seat == server->seat->seat &&
	       wlr_seat_validate_pointer_grab_serial(server->seat->seat, xv->view.wlr_surface, serial);
}

static void
handle_xdg_toplevel_request_move(struct wl_listener *listener, void *data)
{
	struct cg_xdg_shell_view *xv = wl_container_of(listener, xv, request_move);
	struct wlr_xdg_toplevel_move_event *ev = data;
	if (grab_ok(xv, ev->seat, ev->serial)) {
		hama_wm_view_request_grab(&xv->view, 0, true);
	}
}

static void
handle_xdg_toplevel_request_resize(struct wl_listener *listener, void *data)
{
	struct cg_xdg_shell_view *xv = wl_container_of(listener, xv, request_resize);
	struct wlr_xdg_toplevel_resize_event *ev = data;
	if (grab_ok(xv, ev->seat, ev->serial)) {
		hama_wm_view_request_grab(&xv->view, ev->edges, false);
	}
}

static void
handle_xdg_toplevel_unmap(struct wl_listener *listener, void *data)
{
	struct cg_xdg_shell_view *xdg_shell_view = wl_container_of(listener, xdg_shell_view, unmap);
	struct cg_view *view = &xdg_shell_view->view;

	view_unmap(view);
}

static void
handle_xdg_toplevel_map(struct wl_listener *listener, void *data)
{
	struct cg_xdg_shell_view *xdg_shell_view = wl_container_of(listener, xdg_shell_view, map);
	struct cg_view *view = &xdg_shell_view->view;

	view_map(view, xdg_shell_view->xdg_toplevel->base->surface);
}

static void
handle_xdg_toplevel_commit(struct wl_listener *listener, void *data)
{
	struct cg_xdg_shell_view *xdg_shell_view = wl_container_of(listener, xdg_shell_view, commit);

	if (!xdg_shell_view->xdg_toplevel->base->initial_commit) {
		return;
	}

	/* Hama: Rivo programı küçültebilir ve büyütebilir (GTK küçült/büyüt tuşlarını buna göre etkinleştirir).
	 * Dikkat: wlroots bit bayrakları (WLR_...) ister; protokolün sıra numaraları (XDG_...) değil. Eskiden
	 * XDG_ sabitleri gidiyordu, küçültme hiç bildirilmiyordu: Sober'in küçült tuşu çalışmıyordu. */
	hama_wm_view_check_happ(&xdg_shell_view->view);
	bool foreign = xdg_shell_view->view.foreign;
	wlr_xdg_toplevel_set_wm_capabilities(xdg_shell_view->xdg_toplevel,
					     WLR_XDG_TOPLEVEL_WM_CAPABILITIES_FULLSCREEN |
						     (foreign ? WLR_XDG_TOPLEVEL_WM_CAPABILITIES_MINIMIZE |
									WLR_XDG_TOPLEVEL_WM_CAPABILITIES_MAXIMIZE
							      : 0));
	if (foreign && view_is_primary(&xdg_shell_view->view)) {
		xdg_shell_view->view.maximized = xdg_shell_view->xdg_toplevel->requested.maximized;
	}

	/* When an xdg_surface performs an initial commit, the compositor must
	 * reply with a configure so the client can map the surface. */
	view_position(&xdg_shell_view->view);
}

static void
handle_xdg_toplevel_destroy(struct wl_listener *listener, void *data)
{
	struct cg_xdg_shell_view *xdg_shell_view = wl_container_of(listener, xdg_shell_view, destroy);
	struct cg_view *view = &xdg_shell_view->view;

	wl_list_remove(&xdg_shell_view->commit.link);
	wl_list_remove(&xdg_shell_view->map.link);
	wl_list_remove(&xdg_shell_view->unmap.link);
	wl_list_remove(&xdg_shell_view->destroy.link);
	wl_list_remove(&xdg_shell_view->request_fullscreen.link);
	wl_list_remove(&xdg_shell_view->request_minimize.link);
	wl_list_remove(&xdg_shell_view->request_maximize.link);
	wl_list_remove(&xdg_shell_view->request_move.link);
	wl_list_remove(&xdg_shell_view->request_resize.link);
	wl_list_remove(&xdg_shell_view->view.set_title.link);
	xdg_shell_view->xdg_toplevel = NULL;

	view_destroy(view);
}

static void
handle_xdg_toplevel_set_title(struct wl_listener *listener, void *data)
{
	(void)data;
	struct cg_view *view = wl_container_of(listener, view, set_title);
	hama_wm_view_title(view);
}

static const struct cg_view_impl xdg_shell_view_impl = {
	.get_title = get_title,
	.get_geometry = get_geometry,
	.is_primary = is_primary,
	.is_transient_for = is_transient_for,
	.activate = activate,
	.maximize = maximize,
	.destroy = destroy,
};

void
handle_new_xdg_toplevel(struct wl_listener *listener, void *data)
{
	struct cg_server *server = wl_container_of(listener, server, new_xdg_toplevel);
	struct wlr_xdg_toplevel *toplevel = data;

	struct cg_xdg_shell_view *xdg_shell_view = calloc(1, sizeof(struct cg_xdg_shell_view));
	if (!xdg_shell_view) {
		wlr_log(WLR_ERROR, "Failed to allocate XDG Shell view");
		return;
	}

	view_init(&xdg_shell_view->view, server, CAGE_XDG_SHELL_VIEW, &xdg_shell_view_impl);
	xdg_shell_view->xdg_toplevel = toplevel;

	xdg_shell_view->commit.notify = handle_xdg_toplevel_commit;
	wl_signal_add(&toplevel->base->surface->events.commit, &xdg_shell_view->commit);
	xdg_shell_view->map.notify = handle_xdg_toplevel_map;
	wl_signal_add(&toplevel->base->surface->events.map, &xdg_shell_view->map);
	xdg_shell_view->unmap.notify = handle_xdg_toplevel_unmap;
	wl_signal_add(&toplevel->base->surface->events.unmap, &xdg_shell_view->unmap);
	xdg_shell_view->destroy.notify = handle_xdg_toplevel_destroy;
	wl_signal_add(&toplevel->events.destroy, &xdg_shell_view->destroy);
	xdg_shell_view->request_fullscreen.notify = handle_xdg_toplevel_request_fullscreen;
	wl_signal_add(&toplevel->events.request_fullscreen, &xdg_shell_view->request_fullscreen);
	xdg_shell_view->request_minimize.notify = handle_xdg_toplevel_request_minimize;
	wl_signal_add(&toplevel->events.request_minimize, &xdg_shell_view->request_minimize);
	xdg_shell_view->request_maximize.notify = handle_xdg_toplevel_request_maximize;
	wl_signal_add(&toplevel->events.request_maximize, &xdg_shell_view->request_maximize);
	xdg_shell_view->request_move.notify = handle_xdg_toplevel_request_move;
	wl_signal_add(&toplevel->events.request_move, &xdg_shell_view->request_move);
	xdg_shell_view->request_resize.notify = handle_xdg_toplevel_request_resize;
	wl_signal_add(&toplevel->events.request_resize, &xdg_shell_view->request_resize);

	xdg_shell_view->view.set_title.notify = handle_xdg_toplevel_set_title;
	wl_signal_add(&toplevel->events.set_title, &xdg_shell_view->view.set_title);
	/* Hama: Flatpak programının penceresi mi? (güvenlik bağlamından anlaşılır) */
	xdg_shell_view->view.foreign = hama_wm_view_is_foreign(&xdg_shell_view->view, toplevel->base->surface);

	toplevel->base->data = xdg_shell_view;
}

static void
popup_handle_destroy(struct wl_listener *listener, void *data)
{
	struct cg_xdg_popup *popup = wl_container_of(listener, popup, destroy);
	wl_list_remove(&popup->destroy.link);
	wl_list_remove(&popup->commit.link);
	wl_list_remove(&popup->reposition.link);
	free(popup);
}

static void
popup_handle_commit(struct wl_listener *listener, void *data)
{
	struct cg_xdg_popup *popup = wl_container_of(listener, popup, commit);

	if (popup->xdg_popup->base->initial_commit) {
		popup_unconstrain(popup->xdg_popup);
	}
}

static void
popup_handle_reposition(struct wl_listener *listener, void *data)
{
	struct cg_xdg_popup *popup = wl_container_of(listener, popup, reposition);

	popup_unconstrain(popup->xdg_popup);
}

void
handle_new_xdg_popup(struct wl_listener *listener, void *data)
{
	struct cg_server *server = wl_container_of(listener, server, new_xdg_popup);
	struct wlr_xdg_popup *wlr_popup = data;

	struct cg_view *view = popup_get_view(wlr_popup);
	if (view == NULL) {
		return;
	}

	struct wlr_scene_tree *parent_scene_tree = NULL;
	struct wlr_xdg_surface *parent = wlr_xdg_surface_try_from_wlr_surface(wlr_popup->parent);
	if (parent == NULL) {
		return;
	}
	switch (parent->role) {
	case WLR_XDG_SURFACE_ROLE_TOPLEVEL:;
		/* Hama: yüzeylerin ağacı (kabın içinde, gölge payı kadar kaydırılmış) */
		parent_scene_tree = view->surface_tree;
		break;
	case WLR_XDG_SURFACE_ROLE_POPUP:
		parent_scene_tree = parent->data;
		break;
	case WLR_XDG_SURFACE_ROLE_NONE:
		break;
	}
	if (parent_scene_tree == NULL) {
		return;
	}

	struct cg_xdg_popup *popup = calloc(1, sizeof(*popup));
	if (popup == NULL) {
		wlr_log(WLR_ERROR, "Failed to allocate popup");
		return;
	}

	popup->xdg_popup = wlr_popup;

	popup->destroy.notify = popup_handle_destroy;
	wl_signal_add(&wlr_popup->events.destroy, &popup->destroy);

	popup->commit.notify = popup_handle_commit;
	wl_signal_add(&wlr_popup->base->surface->events.commit, &popup->commit);

	popup->reposition.notify = popup_handle_reposition;
	wl_signal_add(&wlr_popup->events.reposition, &popup->reposition);

	struct wlr_scene_tree *popup_scene_tree = wlr_scene_xdg_surface_create(parent_scene_tree, wlr_popup->base);
	if (popup_scene_tree == NULL) {
		wlr_log(WLR_ERROR, "Failed to allocate scene-graph node for XDG popup");
		free(popup);
		return;
	}

	wlr_popup->base->data = popup_scene_tree;
}

void
handle_xdg_toplevel_decoration(struct wl_listener *listener, void *data)
{
	struct cg_server *server = wl_container_of(listener, server, xdg_toplevel_decoration);
	struct wlr_xdg_toplevel_decoration_v1 *wlr_decoration = data;

	struct cg_xdg_decoration *xdg_decoration = calloc(1, sizeof(struct cg_xdg_decoration));
	if (!xdg_decoration) {
		return;
	}

	xdg_decoration->wlr_decoration = wlr_decoration;
	xdg_decoration->server = server;

	xdg_decoration->destroy.notify = xdg_decoration_handle_destroy;
	wl_signal_add(&wlr_decoration->events.destroy, &xdg_decoration->destroy);
	xdg_decoration->commit.notify = xdg_decoration_handle_commit;
	wl_signal_add(&wlr_decoration->toplevel->base->surface->events.commit, &xdg_decoration->commit);
	xdg_decoration->request_mode.notify = xdg_decoration_handle_request_mode;
	wl_signal_add(&wlr_decoration->events.request_mode, &xdg_decoration->request_mode);
}
