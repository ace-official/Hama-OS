/*
 * Cage: A Wayland kiosk.
 *
 * Copyright (C) 2018-2021 Jente Hidskes
 *
 * See the LICENSE file accompanying this file.
 */

#define _POSIX_C_SOURCE 200809L

#include <assert.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>
#include <wayland-server-core.h>
#include <wlr/types/wlr_output.h>
#include <wlr/types/wlr_scene.h>

#include "output.h"
#include "seat.h"
#include "server.h"
#include "view.h"
#include "hama_wm.h"
#include "xdg_shell.h"
#if CAGE_HAS_XWAYLAND
#include "xwayland.h"
#endif

char *
view_get_title(struct cg_view *view)
{
	const char *title = view->impl->get_title(view);
	if (!title) {
		return NULL;
	}
	return strndup(title, strlen(title));
}

bool
view_is_primary(struct cg_view *view)
{
	return view->impl->is_primary(view);
}

bool
view_is_transient_for(struct cg_view *child, struct cg_view *parent)
{
	return child->impl->is_transient_for(child, parent);
}

void
view_activate(struct cg_view *view, bool activate)
{
	view->impl->activate(view, activate);
}

static bool
view_extends_output_layout(struct cg_view *view, struct wlr_box *layout_box)
{
	int width, height;
	view->impl->get_geometry(view, &width, &height);

	return (layout_box->height < height || layout_box->width < width);
}

void
view_place_nodes(struct cg_view *view)
{
	if (!view->scene_tree) {
		return;
	}
	wlr_scene_node_set_position(&view->scene_tree->node, view->lx, view->ly);
	/* xdg: pencere geometrisi yüzeyin içinde olabilir (gölge payı); (lx, ly) geometrinin köşesi */
	int ox = 0, oy = 0;
	if (view->type == CAGE_XDG_SHELL_VIEW) {
		struct cg_xdg_shell_view *xv = (struct cg_xdg_shell_view *)view;
		if (xv->xdg_toplevel && xv->xdg_toplevel->base) {
			ox = xv->xdg_toplevel->base->geometry.x;
			oy = xv->xdg_toplevel->base->geometry.y;
		}
	}
	if (view->surface_tree) {
		wlr_scene_node_set_position(&view->surface_tree->node, -ox, -oy);
	}
}

static void
view_maximize(struct cg_view *view, struct wlr_box *layout_box)
{
	view->lx = layout_box->x;
	view->ly = layout_box->y;

	view_place_nodes(view);

	view->impl->maximize(view, layout_box->width, layout_box->height);
}

static void
view_center(struct cg_view *view, struct wlr_box *layout_box)
{
	int width, height;
	view->impl->get_geometry(view, &width, &height);

	view->lx = layout_box->x + (layout_box->width - width) / 2;
	view->ly = layout_box->y + (layout_box->height - height) / 2;

	view_place_nodes(view);
#if CAGE_HAS_XWAYLAND
	if (view->type == CAGE_XWAYLAND_VIEW) {
		struct cg_xwayland_view *xv = xwayland_view_from_view(view);
		if (xv->xwayland_surface && width > 0 && height > 0) {
			wlr_xwayland_surface_configure(xv->xwayland_surface, view->lx, view->ly, width, height);
		}
	}
#endif
}

void
view_position(struct cg_view *view)
{
	struct wlr_box layout_box;
	if (view->foreign) {
		hama_wm_view_box(view, &layout_box);
	} else {
		wlr_output_layout_get_box(view->server->output_layout, NULL, &layout_box);
	}

	if (view_is_primary(view) || view_extends_output_layout(view, &layout_box)) {
		view_maximize(view, &layout_box);
	} else {
		view_center(view, &layout_box);
	}
}

void
view_position_all(struct cg_server *server)
{
	struct cg_view *view;
	wl_list_for_each (view, &server->views, link) {
		view_position(view);
	}
}

void
view_unmap(struct cg_view *view)
{
	struct cg_server *server = view->server;
	bool focused = server->seat && server->seat->seat->keyboard_state.focused_surface == view->wlr_surface;
	hama_wm_view_unmapped(view);

	wl_list_remove(&view->link);
	wl_list_remove(&view->surface_commit.link);

	wlr_scene_node_destroy(&view->scene_tree->node);
	view->scene_tree = NULL;
	view->surface_tree = NULL;

	view->wlr_surface->data = NULL;
	view->wlr_surface = NULL;
	view->placed = false;

	if (focused) {
		wlr_seat_keyboard_notify_clear_focus(server->seat->seat);
		hama_wm_focus_best(server);
	}
}

static void
handle_surface_commit(struct wl_listener *listener, void *data)
{
	(void)data;
	struct cg_view *view = wl_container_of(listener, view, surface_commit);
	hama_wm_view_commit(view);
}

void
view_map(struct cg_view *view, struct wlr_surface *surface)
{
	/* Hama: Rivo pencereleri kabuğun üstündeki ayrı katmanda. Kap pencereyle birlikte taşınır; içinde yüzeyler
	 * ve (gerekirse) ekran sunucusunun çizdiği başlık çubuğu var. */
	view->scene_tree = wlr_scene_tree_create(view->foreign ? view->server->rivo_tree : view->server->view_tree);
	if (!view->scene_tree) {
		wl_resource_post_no_memory(surface->resource);
		return;
	}
	view->surface_tree = wlr_scene_subsurface_tree_create(view->scene_tree, surface);
	if (!view->surface_tree) {
		wlr_scene_node_destroy(&view->scene_tree->node);
		view->scene_tree = NULL;
		wl_resource_post_no_memory(surface->resource);
		return;
	}
	view->scene_tree->node.data = view;
	view->surface_commit.notify = handle_surface_commit;
	wl_signal_add(&surface->events.commit, &view->surface_commit);

	view->wlr_surface = surface;
	surface->data = view;
	view_place_nodes(view);

#if CAGE_HAS_XWAYLAND
	/* We shouldn't position override-redirect windows. They set
	   their own (x,y) coordinates in handle_wayland_surface_map. */
	if (view->type != CAGE_XWAYLAND_VIEW || xwayland_view_should_manage(view))
#endif
	{
		view_position(view);
	}

	wl_list_insert(&view->server->views, &view->link);
	hama_wm_view_mapped(view);
	seat_set_focus(view->server->seat, view);
}

void
view_destroy(struct cg_view *view)
{
	struct cg_server *server = view->server;

	if (view->wlr_surface != NULL) {
		view_unmap(view);
	}

	view->impl->destroy(view);

	/* Hama: odak en üstteki görünür Rivo penceresine, yoksa kabuğa */
	if (!wl_list_empty(&server->views) && !seat_get_focus(server->seat)) {
		hama_wm_focus_best(server);
	}
}

void
view_init(struct cg_view *view, struct cg_server *server, enum cg_view_type type, const struct cg_view_impl *impl)
{
	static unsigned next_id = 0;
	view->server = server;
	view->type = type;
	view->impl = impl;
	view->id = ++next_id;
}

struct cg_view *
view_from_wlr_surface(struct wlr_surface *surface)
{
	assert(surface);
	return surface->data;
}
