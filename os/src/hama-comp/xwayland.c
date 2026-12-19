/*
 * Cage: A Wayland kiosk.
 *
 * Copyright (C) 2018-2020 Jente Hidskes
 *
 * See the LICENSE file accompanying this file.
 */

#include <stdbool.h>
#include <stdlib.h>
#include <wayland-server-core.h>
#include <wlr/types/wlr_scene.h>
#include <wlr/util/log.h>
#include <wlr/xwayland.h>

#include "server.h"
#include "view.h"
#include "xwayland.h"
#include "hama_wm.h"

struct cg_xwayland_view *
xwayland_view_from_view(struct cg_view *view)
{
	return (struct cg_xwayland_view *) view;
}

bool
xwayland_view_should_manage(struct cg_view *view)
{
	struct cg_xwayland_view *xwayland_view = xwayland_view_from_view(view);
	struct wlr_xwayland_surface *xwayland_surface = xwayland_view->xwayland_surface;
	return !xwayland_surface->override_redirect;
}

static char *
get_title(struct cg_view *view)
{
	struct cg_xwayland_view *xwayland_view = xwayland_view_from_view(view);
	return xwayland_view->xwayland_surface->title;
}

static void
get_geometry(struct cg_view *view, int *width_out, int *height_out)
{
	struct cg_xwayland_view *xwayland_view = xwayland_view_from_view(view);
	struct wlr_xwayland_surface *xsurface = xwayland_view->xwayland_surface;
	if (xsurface->surface == NULL) {
		*width_out = 0;
		*height_out = 0;
		return;
	}

	*width_out = xsurface->surface->current.width;
	*height_out = xsurface->surface->current.height;
}

static bool
is_primary(struct cg_view *view)
{
	struct cg_xwayland_view *xwayland_view = xwayland_view_from_view(view);
	struct wlr_xwayland_surface *parent = xwayland_view->xwayland_surface->parent;
	return parent == NULL;
}

static bool
is_transient_for(struct cg_view *child, struct cg_view *parent)
{
	/* Hama: cage burada XDG türünü soruyordu; ebeveyn X11 penceresi olmalı */
	if (parent->type != CAGE_XWAYLAND_VIEW) {
		return false;
	}
	struct cg_xwayland_view *_child = xwayland_view_from_view(child);
	struct wlr_xwayland_surface *xwayland_surface = _child->xwayland_surface;
	struct cg_xwayland_view *_parent = xwayland_view_from_view(parent);
	struct wlr_xwayland_surface *parent_xwayland_surface = _parent->xwayland_surface;
	while (xwayland_surface) {
		if (xwayland_surface->parent == parent_xwayland_surface) {
			return true;
		}
		xwayland_surface = xwayland_surface->parent;
	}
	return false;
}

static void
activate(struct cg_view *view, bool activate)
{
	struct cg_xwayland_view *xwayland_view = xwayland_view_from_view(view);
	wlr_xwayland_surface_activate(xwayland_view->xwayland_surface, activate);
	/* Hama: X sunucusundaki sıra da güncellensin; yoksa öne gelen pencere X'e göre altta kalır
	   (Steam gibi programlar kendi pencerelerini buna göre yönetir) */
	if (activate && !xwayland_view->xwayland_surface->override_redirect) {
		wlr_xwayland_surface_restack(xwayland_view->xwayland_surface, NULL, XCB_STACK_MODE_ABOVE);
	}
}

static void
maximize(struct cg_view *view, int output_width, int output_height)
{
	struct cg_xwayland_view *xwayland_view = xwayland_view_from_view(view);
	/* Hama: boyutu henüz belli olmayan pencereye 0 boyut gönderilmez; yüzen pencere büyütülmüş sayılmaz */
	if (output_width > 0 && output_height > 0) {
		wlr_xwayland_surface_configure(xwayland_view->xwayland_surface, view->lx, view->ly, output_width,
					       output_height);
	}
	wlr_xwayland_surface_set_maximized(xwayland_view->xwayland_surface, view->maximized, view->maximized);
}

static void
destroy(struct cg_view *view)
{
	struct cg_xwayland_view *xwayland_view = xwayland_view_from_view(view);
	free(xwayland_view);
}

static void
handle_xwayland_surface_request_fullscreen(struct wl_listener *listener, void *data)
{
	struct cg_xwayland_view *xwayland_view = wl_container_of(listener, xwayland_view, request_fullscreen);
	struct wlr_xwayland_surface *xwayland_surface = xwayland_view->xwayland_surface;
	wlr_xwayland_surface_set_fullscreen(xwayland_view->xwayland_surface, xwayland_surface->fullscreen);
	/* Hama: tam ekran rafı da kaplar */
	struct cg_view *view = &xwayland_view->view;
	view->fullscreen = xwayland_surface->fullscreen;
	if (view->wlr_surface && xwayland_view_should_manage(view)) {
		view_position(view);
	}
}

/* Hama: X11 penceresi boyut/yer isterse: yönetilen ana pencere çalışma alanında kalır, diğerleri istediğini alır */
static void
handle_xwayland_surface_request_configure(struct wl_listener *listener, void *data)
{
	struct cg_xwayland_view *xwayland_view = wl_container_of(listener, xwayland_view, request_configure);
	struct wlr_xwayland_surface_configure_event *ev = data;
	struct cg_view *view = &xwayland_view->view;
	if (view->wlr_surface && xwayland_view_should_manage(view) && view_is_primary(view)) {
		/* Yüzen pencere istediği boyutu alır, yeri bizde kalır */
		if (!hama_wm_view_configure_req(view, ev->width, ev->height)) {
			view_position(view);
		}
		return;
	}
	wlr_xwayland_surface_configure(ev->surface, ev->x, ev->y, ev->width, ev->height);
	if (view->wlr_surface && view->scene_tree && !xwayland_view_should_manage(view)) {
		view->lx = ev->x;
		view->ly = ev->y;
		wlr_scene_node_set_position(&view->scene_tree->node, view->lx, view->ly);
	}
}

static void
handle_xwayland_surface_request_move(struct wl_listener *listener, void *data)
{
	(void)data;
	struct cg_xwayland_view *xwayland_view = wl_container_of(listener, xwayland_view, request_move);
	if (xwayland_view->view.wlr_surface) {
		hama_wm_view_request_grab(&xwayland_view->view, 0, true);
	}
}

static void
handle_xwayland_surface_request_resize(struct wl_listener *listener, void *data)
{
	struct cg_xwayland_view *xwayland_view = wl_container_of(listener, xwayland_view, request_resize);
	struct wlr_xwayland_resize_event *ev = data;
	if (xwayland_view->view.wlr_surface && ev) {
		hama_wm_view_request_grab(&xwayland_view->view, ev->edges, false);
	}
}

static void
handle_xwayland_surface_request_maximize(struct wl_listener *listener, void *data)
{
	(void)data;
	struct cg_xwayland_view *xwayland_view = wl_container_of(listener, xwayland_view, request_maximize);
	struct wlr_xwayland_surface *xs = xwayland_view->xwayland_surface;
	bool want = xs->maximized_vert && xs->maximized_horz;
	struct cg_view *view = &xwayland_view->view;
	if (view->wlr_surface && xwayland_view_should_manage(view)) {
		hama_wm_view_request_max(view, want);
	} else {
		view->maximized = want;
	}
}

static void
handle_xwayland_surface_request_minimize(struct wl_listener *listener, void *data)
{
	struct cg_xwayland_view *xwayland_view = wl_container_of(listener, xwayland_view, request_minimize);
	struct wlr_xwayland_minimize_event *ev = data;
	if (ev && ev->minimize && xwayland_view->view.wlr_surface) {
		hama_wm_view_minreq(&xwayland_view->view);
	}
}

/* Hama: program kendini öne getirmek istiyor (_NET_ACTIVE_WINDOW; açıkken yeniden başlatılan Steam gibi) */
static void
handle_xwayland_surface_request_activate(struct wl_listener *listener, void *data)
{
	(void)data;
	struct cg_xwayland_view *xwayland_view = wl_container_of(listener, xwayland_view, request_activate);
	if (xwayland_view->view.wlr_surface) {
		hama_wm_view_activate(&xwayland_view->view);
	}
}

/* Hama: _MOTIF_WM_HINTS değişti (oyun kendi çerçevesini çizer mi) */
static void
handle_xwayland_surface_set_decorations(struct wl_listener *listener, void *data)
{
	(void)data;
	struct cg_xwayland_view *xwayland_view = wl_container_of(listener, xwayland_view, set_decorations);
	hama_wm_view_deco(&xwayland_view->view);
}

static void
handle_xwayland_surface_set_title(struct wl_listener *listener, void *data)
{
	(void)data;
	struct cg_view *view = wl_container_of(listener, view, set_title);
	hama_wm_view_title(view);
}

static void
handle_xwayland_surface_unmap(struct wl_listener *listener, void *data)
{
	struct cg_xwayland_view *xwayland_view = wl_container_of(listener, xwayland_view, unmap);
	struct cg_view *view = &xwayland_view->view;

	view_unmap(view);
}

static void
handle_xwayland_surface_map(struct wl_listener *listener, void *data)
{
	struct cg_xwayland_view *xwayland_view = wl_container_of(listener, xwayland_view, map);
	struct cg_view *view = &xwayland_view->view;

	if (!xwayland_view_should_manage(view)) {
		view->lx = xwayland_view->xwayland_surface->x;
		view->ly = xwayland_view->xwayland_surface->y;
	}

	view_map(view, xwayland_view->xwayland_surface->surface);
}

static void
handle_xwayland_surface_destroy(struct wl_listener *listener, void *data)
{
	struct cg_xwayland_view *xwayland_view = wl_container_of(listener, xwayland_view, destroy);
	struct cg_view *view = &xwayland_view->view;

	wl_list_remove(&xwayland_view->destroy.link);
	wl_list_remove(&xwayland_view->request_fullscreen.link);
	wl_list_remove(&xwayland_view->request_configure.link);
	wl_list_remove(&xwayland_view->request_minimize.link);
	wl_list_remove(&xwayland_view->set_decorations.link);
	wl_list_remove(&xwayland_view->request_move.link);
	wl_list_remove(&xwayland_view->request_resize.link);
	wl_list_remove(&xwayland_view->request_maximize.link);
	wl_list_remove(&xwayland_view->request_activate.link);
	wl_list_remove(&xwayland_view->view.set_title.link);
	/* Hama: cage bunları bırakmıyordu; wlroots 0.19 pencere kapanınca assert ile çöküyordu */
	wl_list_remove(&xwayland_view->associate.link);
	wl_list_remove(&xwayland_view->dissociate.link);
	xwayland_view->xwayland_surface = NULL;

	view_destroy(view);
}

static const struct cg_view_impl xwayland_view_impl = {
	.get_title = get_title,
	.get_geometry = get_geometry,
	.is_primary = is_primary,
	.is_transient_for = is_transient_for,
	.activate = activate,
	.maximize = maximize,
	.destroy = destroy,
};

void
handle_xwayland_associate(struct wl_listener *listener, void *data)
{
	struct cg_xwayland_view *xwayland_view = wl_container_of(listener, xwayland_view, associate);
	struct wlr_xwayland_surface *xsurface = xwayland_view->xwayland_surface;

	xwayland_view->map.notify = handle_xwayland_surface_map;
	wl_signal_add(&xsurface->surface->events.map, &xwayland_view->map);
	xwayland_view->unmap.notify = handle_xwayland_surface_unmap;
	wl_signal_add(&xsurface->surface->events.unmap, &xwayland_view->unmap);
}

void
handle_xwayland_dissociate(struct wl_listener *listener, void *data)
{
	struct cg_xwayland_view *xwayland_view = wl_container_of(listener, xwayland_view, dissociate);
	wl_list_remove(&xwayland_view->map.link);
	wl_list_remove(&xwayland_view->unmap.link);
}

void
handle_xwayland_surface_new(struct wl_listener *listener, void *data)
{
	struct cg_server *server = wl_container_of(listener, server, new_xwayland_surface);
	struct wlr_xwayland_surface *xwayland_surface = data;

	struct cg_xwayland_view *xwayland_view = calloc(1, sizeof(struct cg_xwayland_view));
	if (!xwayland_view) {
		wlr_log(WLR_ERROR, "Failed to allocate XWayland view");
		return;
	}

	view_init(&xwayland_view->view, server, CAGE_XWAYLAND_VIEW, &xwayland_view_impl);
	xwayland_view->xwayland_surface = xwayland_surface;

	xwayland_view->associate.notify = handle_xwayland_associate;
	wl_signal_add(&xwayland_surface->events.associate, &xwayland_view->associate);
	xwayland_view->dissociate.notify = handle_xwayland_dissociate;
	wl_signal_add(&xwayland_surface->events.dissociate, &xwayland_view->dissociate);
	xwayland_view->destroy.notify = handle_xwayland_surface_destroy;
	wl_signal_add(&xwayland_surface->events.destroy, &xwayland_view->destroy);
	xwayland_view->request_fullscreen.notify = handle_xwayland_surface_request_fullscreen;
	wl_signal_add(&xwayland_surface->events.request_fullscreen, &xwayland_view->request_fullscreen);
	xwayland_view->request_configure.notify = handle_xwayland_surface_request_configure;
	wl_signal_add(&xwayland_surface->events.request_configure, &xwayland_view->request_configure);
	xwayland_view->request_minimize.notify = handle_xwayland_surface_request_minimize;
	wl_signal_add(&xwayland_surface->events.request_minimize, &xwayland_view->request_minimize);
	xwayland_view->request_move.notify = handle_xwayland_surface_request_move;
	wl_signal_add(&xwayland_surface->events.request_move, &xwayland_view->request_move);
	xwayland_view->request_resize.notify = handle_xwayland_surface_request_resize;
	wl_signal_add(&xwayland_surface->events.request_resize, &xwayland_view->request_resize);
	xwayland_view->request_maximize.notify = handle_xwayland_surface_request_maximize;
	wl_signal_add(&xwayland_surface->events.request_maximize, &xwayland_view->request_maximize);
	xwayland_view->request_activate.notify = handle_xwayland_surface_request_activate;
	wl_signal_add(&xwayland_surface->events.request_activate, &xwayland_view->request_activate);
	xwayland_view->set_decorations.notify = handle_xwayland_surface_set_decorations;
	wl_signal_add(&xwayland_surface->events.set_decorations, &xwayland_view->set_decorations);
	xwayland_view->view.set_title.notify = handle_xwayland_surface_set_title;
	wl_signal_add(&xwayland_surface->events.set_title, &xwayland_view->view.set_title);
	/* Hama: X11 pencereleri her zaman Rivo penceresidir */
	xwayland_view->view.foreign = true;
}
