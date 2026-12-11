/*
 * Hama OS: Rivo pencereleri (Flatpak ve X11). Ayrıntılar hama_wm.h içinde.
 */
#define _GNU_SOURCE
#include "config.h"

#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <wayland-server-core.h>
#include <wlr/types/wlr_compositor.h>
#include <wlr/types/wlr_cursor.h>
#include <wlr/types/wlr_output_layout.h>
#include <wlr/types/wlr_pointer_constraints_v1.h>
#include <wlr/types/wlr_scene.h>
#include <wlr/types/wlr_seat.h>
#include <wlr/types/wlr_security_context_v1.h>
#include <wlr/types/wlr_xcursor_manager.h>
#include <wlr/types/wlr_xdg_shell.h>
#include <wlr/util/log.h>
#include <xkbcommon/xkbcommon.h>
#if CAGE_HAS_XWAYLAND
#include <wlr/xwayland.h>
#endif

#include "hama_anim.h"
#include "hama_wm.h"
#include "seat.h"
#include "server.h"
#include "view.h"
#include "xdg_shell.h"
#if CAGE_HAS_XWAYLAND
#include "xwayland.h"
#endif

/* ---------- Kim bağlanabilir, neyi görür ---------- */

enum hama_class {
	HC_DENY,
	HC_SHELL,    /* Hama'nın kendi programları */
	HC_XWAYLAND, /* X11 sunucusu (yalnızca Rivo açıkken başlar) */
	HC_FLATPAK,  /* "flatpak run": yalnızca güvenlik bağlamı oluşturur */
	HC_HELPER,   /* Flatpak'in dosya seçme penceresi gibi yardımcıları: Rivo penceresi sayılır */
};

/* Korumalı (Flatpak) programlara gösterilen arayüzler. Ekranı okuma, sanal klavye/fare, gama, ekran
 * ayarı, boşta bildirimi ve X11 arayüzleri burada yok. */
static const char *const sandbox_ok[] = {
	"wl_compositor",
	"wl_subcompositor",
	"wl_shm",
	"wl_seat",
	"wl_output",
	"wl_data_device_manager",
	"zwp_primary_selection_device_manager_v1",
	"xdg_wm_base",
	"zxdg_decoration_manager_v1",
	"org_kde_kwin_server_decoration_manager",
	"wp_viewporter",
	"wp_fractional_scale_manager_v1",
	"wp_presentation",
	"zwp_linux_dmabuf_v1",
	"wp_linux_drm_syncobj_manager_v1",
	"wp_single_pixel_buffer_manager_v1",
	"zxdg_output_manager_v1",
	"zwp_relative_pointer_manager_v1",
	"zwp_pointer_constraints_v1",
	"zwp_idle_inhibit_manager_v1",
	"zwp_tablet_manager_v2",
	NULL,
};

static const char *const rivo_helpers[] = {
	"/usr/libexec/xdg-desktop-portal-gtk",
	NULL,
};

static bool
in_list(const char *const *list, const char *s)
{
	for (int i = 0; list[i]; i++) {
		if (strcmp(list[i], s) == 0) {
			return true;
		}
	}
	return false;
}

static enum hama_class
client_class(struct cg_server *server, const struct wl_client *client)
{
#if CAGE_HAS_XWAYLAND
	if (server->xwayland && server->xwayland->server && client == server->xwayland->server->client) {
		return HC_XWAYLAND;
	}
#endif
	pid_t pid = 0;
	wl_client_get_credentials((struct wl_client *)client, &pid, NULL, NULL);
	char exe[PATH_MAX];
	if (pid > 0 && pid != getpid() && hama_pid_exe(pid, exe, sizeof(exe))) {
		if (strcmp(exe, "/usr/bin/flatpak") == 0) {
			return HC_FLATPAK;
		}
		if (in_list(rivo_helpers, exe)) {
			return HC_HELPER;
		}
	}
	return hama_pid_allowed(pid, false) ? HC_SHELL : HC_DENY;
}

static const struct wlr_security_context_v1_state *
sandbox_state(struct cg_server *server, const struct wl_client *client)
{
	if (!server->security_context) {
		return NULL;
	}
	return wlr_security_context_manager_v1_lookup_client(server->security_context, (struct wl_client *)client);
}

bool
hama_wm_global_filter(const struct wl_client *client, const struct wl_global *global, void *data)
{
	struct cg_server *server = data;
	const char *name = wl_global_get_interface(global)->name;
	const struct wlr_security_context_v1_state *sc = sandbox_state(server, client);
	if (sc) {
		return server->rivo && sc->sandbox_engine && strcmp(sc->sandbox_engine, "org.flatpak") == 0 &&
		       in_list(sandbox_ok, name);
	}
	switch (client_class(server, client)) {
	case HC_SHELL:
		return strcmp(name, "wp_security_context_manager_v1") != 0 && strcmp(name, "xwayland_shell_v1") != 0;
	case HC_XWAYLAND:
		return true;
	case HC_FLATPAK:
		return server->rivo && strcmp(name, "wp_security_context_manager_v1") == 0;
	case HC_HELPER:
		return server->rivo && in_list(sandbox_ok, name);
	default:
		return false;
	}
}

/* ---------- Pencere yeri ---------- */

bool
hama_wm_client_foreign(struct cg_server *server, const struct wl_client *client)
{
	return client && (sandbox_state(server, client) || client_class(server, client) == HC_HELPER);
}

bool
hama_wm_view_is_foreign(struct cg_view *view, struct wlr_surface *surface)
{
#if CAGE_HAS_XWAYLAND
	if (view->type == CAGE_XWAYLAND_VIEW) {
		return true;
	}
#endif
	if (!surface || !surface->resource) {
		return false;
	}
	struct wl_client *client = wl_resource_get_client(surface->resource);
	return sandbox_state(view->server, client) || client_class(view->server, client) == HC_HELPER;
}

static void
full_box(struct cg_server *server, struct wlr_box *box)
{
	wlr_output_layout_get_box(server->output_layout, NULL, box);
}

/* Başlık çubuğunu kabuk çizer mi: çerçevesini kendisi çizmeyen (sunucu süslemesi isteyen) Wayland programı ya da
 * pencere yöneticisi çerçevesi bekleyen X11 penceresi; tam ekranda hayır */
static bool
view_bar(struct cg_view *v)
{
	if (!v->foreign || v->fullscreen || !view_is_primary(v)) {
		return false;
	}
#if CAGE_HAS_XWAYLAND
	if (v->type == CAGE_XWAYLAND_VIEW) {
		struct cg_xwayland_view *xv = xwayland_view_from_view(v);
		return xv->xwayland_surface && xv->xwayland_surface->decorations == WLR_XWAYLAND_SURFACE_DECORATIONS_ALL &&
		       !xv->xwayland_surface->override_redirect;
	}
#endif
	return v->ssd;
}

void
hama_wm_view_box(struct cg_view *view, struct wlr_box *box)
{
	struct cg_server *server = view->server;
	full_box(server, box);
#if CAGE_HAS_XWAYLAND
	/* Tüm ekran boyutunda açılan X11 penceresi (çoğu oyun) tam ekran sayılır */
	if (!view->placed && view->type == CAGE_XWAYLAND_VIEW && view->wlr_surface) {
		int w = view->wlr_surface->current.width, h = view->wlr_surface->current.height;
		if (w >= box->width && h >= box->height && box->width > 0) {
			view->fullscreen = true;
		}
	}
#endif
	view->placed = true;
	if (view->fullscreen || wlr_box_empty(&server->work)) {
		return;
	}
	struct wlr_box in;
	if (wlr_box_intersection(&in, box, &server->work)) {
		*box = in;
	}
	int th = server->title_h;
	if (th > 0 && th < box->height / 2 && view_bar(view)) {
		box->y += th;
		box->height -= th;
	}
}

static bool
view_listed(struct cg_view *v)
{
	if (!v->foreign || !v->wlr_surface) {
		return false;
	}
#if CAGE_HAS_XWAYLAND
	if (v->type == CAGE_XWAYLAND_VIEW && !xwayland_view_should_manage(v)) {
		return false;
	}
#endif
	return view_is_primary(v);
}

static struct cg_view *
listed_root(struct cg_view *v)
{
	if (!v || !v->foreign) {
		return NULL;
	}
	if (view_listed(v)) {
		return v;
	}
	struct cg_view *u;
	wl_list_for_each (u, &v->server->views, link) {
		if (u != v && view_listed(u) && view_is_transient_for(v, u)) {
			return u;
		}
	}
	return NULL;
}

/* Satır içine konacak metin: sekme ve satır sonu boşluk olur, uzunluk sınırlı */
static void
clean(char *dst, size_t len, const char *src)
{
	size_t i = 0;
	for (; src && *src && i + 1 < len; src++) {
		unsigned char ch = (unsigned char)*src;
		dst[i++] = (ch < 0x20) ? ' ' : (char)ch;
	}
	dst[i] = '\0';
}

static const char *
view_app_id(struct cg_view *v)
{
	if (v->wlr_surface && v->wlr_surface->resource) {
		const struct wlr_security_context_v1_state *sc =
			sandbox_state(v->server, wl_resource_get_client(v->wlr_surface->resource));
		if (sc && sc->app_id) {
			return sc->app_id;
		}
	}
#if CAGE_HAS_XWAYLAND
	if (v->type == CAGE_XWAYLAND_VIEW) {
		struct cg_xwayland_view *xv = xwayland_view_from_view(v);
		return xv->xwayland_surface ? xv->xwayland_surface->class : NULL;
	}
#endif
	struct cg_xdg_shell_view *xv = (struct cg_xdg_shell_view *)v;
	return xv->xdg_toplevel ? xv->xdg_toplevel->app_id : NULL;
}

static void
emit_view(struct cg_view *v)
{
	char app[160], title[256], line[480];
	clean(app, sizeof(app), view_app_id(v));
	clean(title, sizeof(title), v->impl->get_title(v));
	/* son alan: başlık çubuğunu kabuk çizsin mi */
	snprintf(line, sizeof(line), "! view %u\t%s\t%s\t%d\t%d\n", v->id, app, title, v->hidden ? 0 : 1,
		 view_bar(v) ? 1 : 0);
	hama_anim_emit(line);
}

static void set_hidden(struct cg_view *root, bool hidden);

/* Rivo pencereleri hep çalışma alanını kaplar: üstteki görünürken alttakiler gizlenir (başlık çubuğu boşluğundan
 * görünmesinler). Üstteki kapanınca ya da küçülünce en son gizlenen geri gelir. */
static unsigned yield_seq;

static void
yield_others(struct cg_view *top)
{
	struct cg_view *u;
	wl_list_for_each (u, &top->server->views, link) {
		if (u == top || u->hidden || !view_listed(u)) {
			continue;
		}
		hama_anim_view_cancel(u);
		set_hidden(u, true);
		u->yielded = ++yield_seq;
		emit_view(u);
	}
}

static void
reveal_yielded(struct cg_server *server, struct cg_view *except)
{
	struct cg_view *u, *best = NULL;
	wl_list_for_each (u, &server->views, link) {
		if (u != except && u->hidden && u->yielded && view_listed(u) && (!best || u->yielded > best->yielded)) {
			best = u;
		}
	}
	if (!best) {
		return;
	}
	best->yielded = 0;
	set_hidden(best, false);
	emit_view(best);
}

void
hama_wm_view_veil(struct cg_view *root, bool veiled)
{
	if (root->scene_tree) {
		wlr_scene_node_set_enabled(&root->scene_tree->node, !veiled && !root->hidden);
	}
	struct cg_view *v;
	wl_list_for_each (v, &root->server->views, link) {
		if (v != root && v->foreign && v->scene_tree && view_is_transient_for(v, root)) {
			wlr_scene_node_set_enabled(&v->scene_tree->node, !veiled && !v->hidden);
		}
	}
	if (!veiled && root->server->seat) {
		seat_pointer_refresh(root->server->seat);
	}
}

void
hama_wm_view_mapped(struct cg_view *view)
{
	if (!view->foreign) {
		return;
	}
	/* Küçültülmüş pencerenin yeni açılan iletişim kutusu da gizli kalır */
	struct cg_view *root = listed_root(view);
	view->hidden = root && root != view ? root->hidden : false;
	wlr_scene_node_set_enabled(&view->scene_tree->node, !view->hidden);
	if (view_listed(view)) {
		view->yielded = 0;
		yield_others(view);
		emit_view(view);
		if (!view->hidden) {
			hama_anim_view_open(view);
		}
	}
}

void
hama_wm_view_unmapped(struct cg_view *view)
{
	/* Süren animasyon bitirilir (katman bu pencereyi göstermesin); pencere görünürse kapanış animasyonu */
	hama_anim_view_cancel(view);
	if (view_listed(view)) {
		bool vis = !view->hidden;
		if (vis) {
			hama_anim_view_close(view);
		}
		char line[64];
		snprintf(line, sizeof(line), "! gone %u\n", view->id);
		hama_anim_emit(line);
		view->yielded = 0;
		if (vis) {
			reveal_yielded(view->server, view);
		}
	}
}

void
hama_wm_view_deco(struct cg_view *view)
{
	if (!view->wlr_surface || !view_listed(view)) {
		return;
	}
	view_position(view);
	emit_view(view);
}

void
hama_wm_view_minreq(struct cg_view *view)
{
	struct cg_view *r = listed_root(view);
	if (!r || r->hidden) {
		return;
	}
	char line[64];
	snprintf(line, sizeof(line), "! minreq %u\n", r->id);
	hama_anim_emit(line);
}

void
hama_wm_view_title(struct cg_view *view)
{
	if (!view_listed(view)) {
		return;
	}
	char title[256], line[300];
	clean(title, sizeof(title), view->impl->get_title(view));
	snprintf(line, sizeof(line), "! title %u\t%s\n", view->id, title);
	hama_anim_emit(line);
}

void
hama_wm_list(struct cg_server *server)
{
	struct cg_view *v;
	wl_list_for_each_reverse (v, &server->views, link) {
		if (view_listed(v)) {
			emit_view(v);
		}
	}
	struct cg_view *f = seat_get_focus(server->seat);
	char line[64];
	struct cg_view *r = listed_root(f);
	snprintf(line, sizeof(line), "! focus %u\n", r ? r->id : 0);
	hama_anim_emit(line);
}

/* ---------- Odak ---------- */

bool
hama_wm_can_focus(struct cg_view *view)
{
	if (!view->foreign) {
		return true;
	}
	return !view->server->covered && !view->hidden;
}

static void
emit_focus(unsigned id)
{
	static unsigned last = (unsigned)-1;
	if (id != last) {
		last = id;
		char line[64];
		snprintf(line, sizeof(line), "! focus %u\n", id);
		hama_anim_emit(line);
	}
}

void
hama_wm_focused(struct cg_view *view)
{
	struct cg_view *r = listed_root(view);
	emit_focus(r ? r->id : 0);
	hama_wm_pointer_focus(view->server->seat);
}

static struct cg_view *
top_visible_foreign(struct cg_server *server)
{
	if (server->covered) {
		return NULL;
	}
	struct wlr_scene_node *node;
	wl_list_for_each_reverse (node, &server->rivo_tree->children, link) {
		struct cg_view *v = node->data;
		if (!node->enabled || !v || !v->wlr_surface) {
			continue;
		}
#if CAGE_HAS_XWAYLAND
		if (v->type == CAGE_XWAYLAND_VIEW && !xwayland_view_should_manage(v)) {
			continue;
		}
#endif
		return v;
	}
	return NULL;
}

static struct cg_view *
shell_view_any(struct cg_server *server)
{
	struct cg_view *v;
	wl_list_for_each (v, &server->views, link) {
		if (!v->foreign && v->wlr_surface && view_is_primary(v)) {
			return v;
		}
	}
	return NULL;
}

void
hama_wm_focus_best(struct cg_server *server)
{
	struct cg_view *v = top_visible_foreign(server);
	if (!v) {
		v = shell_view_any(server);
	}
	if (v) {
		seat_set_focus(server->seat, v);
	}
}

/* Rivo penceresi odaktayken yalnız basılıp bırakılan Super tuşu kabuğa bildirilir (başlatıcı açılır) */
void
hama_wm_key(struct cg_seat *seat, uint32_t sym, bool pressed)
{
	static bool down = false, other = false;
	bool super = sym == XKB_KEY_Super_L || sym == XKB_KEY_Super_R;
	if (pressed) {
		if (super) {
			down = true;
			other = false;
		} else {
			other = true;
		}
		return;
	}
	if (!super || !down) {
		return;
	}
	down = false;
	struct cg_view *f = seat_get_focus(seat);
	if (!other && f && f->foreign) {
		hama_anim_emit("! key super\n");
	}
}

/* ---------- İmleç kilidi (oyunlarda fareyle bakış) ---------- */

struct hama_constraint {
	struct wlr_pointer_constraint_v1 *c;
	struct wl_listener destroy;
};

static struct wlr_pointer_constraint_v1 *active_constraint;
static struct cg_server *wm_server;

static void
constraint_destroy(struct wl_listener *listener, void *data)
{
	(void)data;
	struct hama_constraint *hc = wl_container_of(listener, hc, destroy);
	if (active_constraint == hc->c) {
		active_constraint = NULL;
	}
	wl_list_remove(&hc->destroy.link);
	free(hc);
}

static void
handle_new_constraint(struct wl_listener *listener, void *data)
{
	(void)listener;
	struct wlr_pointer_constraint_v1 *c = data;
	struct hama_constraint *hc = calloc(1, sizeof(*hc));
	if (!hc) {
		return;
	}
	hc->c = c;
	hc->destroy.notify = constraint_destroy;
	wl_signal_add(&c->events.destroy, &hc->destroy);
	if (wm_server && wm_server->seat) {
		hama_wm_pointer_focus(wm_server->seat);
	}
}

void
hama_wm_pointer_focus(struct cg_seat *seat)
{
	struct cg_server *server = seat->server;
	if (!server->pointer_constraints) {
		return;
	}
	struct wlr_surface *surf = seat->seat->pointer_state.focused_surface;
	struct wlr_pointer_constraint_v1 *c = NULL;
	/* Yalnızca hem imlecin hem klavyenin olduğu yüzey kilitleyebilir */
	if (surf && surf == seat->seat->keyboard_state.focused_surface) {
		c = wlr_pointer_constraints_v1_constraint_for_surface(server->pointer_constraints, surf, seat->seat);
	}
	if (c == active_constraint) {
		return;
	}
	struct wlr_pointer_constraint_v1 *old = active_constraint;
	active_constraint = NULL;
	if (old) {
		wlr_pointer_constraint_v1_send_deactivated(old);
	}
	active_constraint = c;
	if (c) {
		wlr_pointer_constraint_v1_send_activated(c);
	}
}

bool
hama_wm_pointer_locked(struct cg_seat *seat)
{
	(void)seat;
	return active_constraint && active_constraint->type == WLR_POINTER_CONSTRAINT_V1_LOCKED;
}

void
hama_wm_pointer_clamp(struct cg_seat *seat, double *dx, double *dy)
{
	struct wlr_pointer_constraint_v1 *c = active_constraint;
	if (!c || c->type != WLR_POINTER_CONSTRAINT_V1_CONFINED || !c->surface) {
		return;
	}
	struct wlr_surface *root = wlr_surface_get_root_surface(c->surface);
	struct cg_view *v = root ? root->data : NULL;
	if (!v || !v->wlr_surface) {
		return;
	}
	double x0 = v->lx, y0 = v->ly;
	double x1 = x0 + root->current.width - 1, y1 = y0 + root->current.height - 1;
	double nx = seat->cursor->x + *dx, ny = seat->cursor->y + *dy;
	nx = nx < x0 ? x0 : nx > x1 ? x1 : nx;
	ny = ny < y0 ? y0 : ny > y1 ? y1 : ny;
	*dx = nx - seat->cursor->x;
	*dy = ny - seat->cursor->y;
}

/* ---------- Kabuk komutları ---------- */

static struct cg_view *
view_by_id(struct cg_server *server, unsigned id)
{
	struct cg_view *v;
	wl_list_for_each (v, &server->views, link) {
		if (v->id == id && view_listed(v)) {
			return v;
		}
	}
	return NULL;
}

static void
set_hidden(struct cg_view *root, bool hidden)
{
	struct cg_server *server = root->server;
	root->hidden = hidden;
	wlr_scene_node_set_enabled(&root->scene_tree->node, !hidden);
	if (!hidden) {
		wlr_scene_node_raise_to_top(&root->scene_tree->node);
	}
	struct cg_view *v;
	wl_list_for_each (v, &server->views, link) {
		if (v != root && v->foreign && v->scene_tree && view_is_transient_for(v, root)) {
			v->hidden = hidden;
			wlr_scene_node_set_enabled(&v->scene_tree->node, !hidden);
			if (!hidden) {
				wlr_scene_node_raise_to_top(&v->scene_tree->node);
			}
		}
	}
}

static void
set_cover(struct cg_server *server, bool covered)
{
	server->covered = covered;
	wlr_scene_node_set_enabled(&server->rivo_tree->node, !covered);
	struct cg_view *f = seat_get_focus(server->seat);
	if (covered) {
		if (f && f->foreign) {
			struct cg_view *s = shell_view_any(server);
			if (s) {
				seat_set_focus(server->seat, s);
			} else {
				/* Kabuk yoksa gizli pencere de klavyeyi almasın */
				wlr_seat_keyboard_notify_clear_focus(server->seat->seat);
				emit_focus(0);
			}
		}
	} else {
		hama_wm_focus_best(server);
	}
	seat_pointer_refresh(server->seat);
}

static void
reposition_foreign(struct cg_server *server)
{
	struct cg_view *v;
	wl_list_for_each (v, &server->views, link) {
		if (!v->foreign || !v->wlr_surface) {
			continue;
		}
#if CAGE_HAS_XWAYLAND
		if (v->type == CAGE_XWAYLAND_VIEW && !xwayland_view_should_manage(v)) {
			continue;
		}
#endif
		view_position(v);
	}
}

bool
hama_wm_cmd(struct cg_server *server, const char *verb, int argc, char **argv, char *out, size_t outlen,
	    const char **err)
{
	*err = NULL;
	if (strcmp(verb, "area") == 0) {
		if (argc < 4) {
			*err = "eksik";
			return true;
		}
		struct wlr_box b = {
			.x = (int)strtol(argv[0], NULL, 10),
			.y = (int)strtol(argv[1], NULL, 10),
			.width = (int)strtol(argv[2], NULL, 10),
			.height = (int)strtol(argv[3], NULL, 10),
		};
		if (b.width < 100 || b.height < 100) {
			b = (struct wlr_box){0};
		}
		int th = argc > 4 ? (int)strtol(argv[4], NULL, 10) : 0;
		th = th < 0 || th > 200 ? 0 : th;
		if (b.x != server->work.x || b.y != server->work.y || b.width != server->work.width ||
		    b.height != server->work.height || th != server->title_h) {
			server->work = b;
			server->title_h = th;
			reposition_foreign(server);
		}
		return true;
	}
	if (strcmp(verb, "cover") == 0) {
		bool c = argc > 0 && strcmp(argv[0], "0") != 0;
		if (c != server->covered) {
			set_cover(server, c);
		}
		return true;
	}
	if (strcmp(verb, "rivo") == 0) {
		if (argc > 0 && strcmp(argv[0], "1") == 0) {
			if (!server->rivo) {
				wlr_log(WLR_INFO, "hama: Rivo açıldı");
			}
			server->rivo = true;
			const char *d = hama_wm_xwayland_start(server);
			snprintf(out, outlen, "%s", d ? d : "");
		}
		return true;
	}
	if (strcmp(verb, "wmin") == 0 || strcmp(verb, "wshow") == 0 || strcmp(verb, "wclose") == 0) {
		if (argc < 1) {
			*err = "eksik";
			return true;
		}
		bool all = strcmp(argv[0], "all") == 0;
		struct cg_view *v = all ? NULL : view_by_id(server, (unsigned)strtoul(argv[0], NULL, 10));
		if (!all && !v) {
			*err = "pencere yok";
			return true;
		}
		/* İsteğe bağlı: rafdaki simgenin dikdörtgeni (animasyon oraya/oradan) */
		struct wlr_box icon = {0};
		bool has_icon = argc >= 5;
		if (has_icon) {
			icon = (struct wlr_box){(int)strtol(argv[1], NULL, 10), (int)strtol(argv[2], NULL, 10),
						(int)strtol(argv[3], NULL, 10), (int)strtol(argv[4], NULL, 10)};
		}
		if (verb[1] == 'm') {
			if (all) {
				struct cg_view *u;
				wl_list_for_each (u, &server->views, link) {
					if (view_listed(u)) {
						hama_anim_view_cancel(u);
						set_hidden(u, true);
						u->yielded = 0;
					}
				}
			} else if (!v->hidden) {
				hama_anim_view_cancel(v);
				hama_anim_view_min(v, has_icon ? &icon : NULL);
				set_hidden(v, true);
				v->yielded = 0;
				reveal_yielded(server, v);
			}
			struct cg_view *f = seat_get_focus(server->seat);
			if (!f || (f->foreign && f->hidden)) {
				hama_wm_focus_best(server);
				f = seat_get_focus(server->seat);
				if (f && f->foreign && f->hidden) {
					wlr_seat_keyboard_notify_clear_focus(server->seat->seat);
					emit_focus(0);
				}
			}
			seat_pointer_refresh(server->seat);
		} else if (verb[1] == 's') {
			if (all) {
				*err = "pencere yok";
				return true;
			}
			if (server->covered) {
				server->covered = false;
				wlr_scene_node_set_enabled(&server->rivo_tree->node, true);
			}
			bool was = v->hidden;
			hama_anim_view_cancel(v);
			v->yielded = 0;
			set_hidden(v, false);
			yield_others(v);
			if (was) {
				hama_anim_view_show(v, has_icon ? &icon : NULL);
			}
			seat_set_focus(server->seat, v);
			seat_pointer_refresh(server->seat);
		} else {
			struct cg_view *u, *tmp;
			wl_list_for_each_safe (u, tmp, &server->views, link) {
				if (!(all ? view_listed(u) : u == v)) {
					continue;
				}
#if CAGE_HAS_XWAYLAND
				if (u->type == CAGE_XWAYLAND_VIEW) {
					struct cg_xwayland_view *xv = xwayland_view_from_view(u);
					if (xv->xwayland_surface) {
						wlr_xwayland_surface_close(xv->xwayland_surface);
					}
					continue;
				}
#endif
				struct cg_xdg_shell_view *xv = (struct cg_xdg_shell_view *)u;
				if (xv->xdg_toplevel) {
					wlr_xdg_toplevel_send_close(xv->xdg_toplevel);
				}
			}
		}
		return true;
	}
	return false;
}

/* ---------- X11 ---------- */

const char *
hama_wm_xwayland_start(struct cg_server *server)
{
#if CAGE_HAS_XWAYLAND
	if (server->xwayland) {
		return server->xwayland->display_name;
	}
	server->xwayland = wlr_xwayland_create(server->wl_display, server->compositor, true);
	if (!server->xwayland) {
		wlr_log(WLR_ERROR, "X11 (XWayland) başlatılamadı");
		return NULL;
	}
	server->new_xwayland_surface.notify = handle_xwayland_surface_new;
	wl_signal_add(&server->xwayland->events.new_surface, &server->new_xwayland_surface);
	server->xcursor_manager = wlr_xcursor_manager_create(DEFAULT_XCURSOR, XCURSOR_SIZE);
	if (server->xcursor_manager && wlr_xcursor_manager_load(server->xcursor_manager, 1)) {
		struct wlr_xcursor *xcursor =
			wlr_xcursor_manager_get_xcursor(server->xcursor_manager, DEFAULT_XCURSOR, 1);
		if (xcursor) {
			struct wlr_xcursor_image *image = xcursor->images[0];
			wlr_xwayland_set_cursor(server->xwayland, image->buffer, image->width * 4, image->width,
						image->height, image->hotspot_x, image->hotspot_y);
		}
	}
	if (server->seat) {
		wlr_xwayland_set_seat(server->xwayland, server->seat->seat);
	}
	setenv("DISPLAY", server->xwayland->display_name, true);
	wlr_log(WLR_INFO, "hama: X11 hazır (%s)", server->xwayland->display_name);
	return server->xwayland->display_name;
#else
	(void)server;
	return NULL;
#endif
}

/* ---------- Başlat / bitir ---------- */

void
hama_wm_init(struct cg_server *server)
{
	wm_server = server;
	server->security_context = wlr_security_context_manager_v1_create(server->wl_display);
	if (!server->security_context) {
		wlr_log(WLR_ERROR, "Güvenlik bağlamı oluşturulamadı: Rivo programları bağlanamaz");
	}
	server->pointer_constraints = wlr_pointer_constraints_v1_create(server->wl_display);
	if (server->pointer_constraints) {
		server->new_pointer_constraint.notify = handle_new_constraint;
		wl_signal_add(&server->pointer_constraints->events.new_constraint, &server->new_pointer_constraint);
	}
}

void
hama_wm_finish(struct cg_server *server)
{
	if (server->pointer_constraints) {
		wl_list_remove(&server->new_pointer_constraint.link);
	}
#if CAGE_HAS_XWAYLAND
	if (server->xwayland) {
		wl_list_remove(&server->new_xwayland_surface.link);
		wlr_xwayland_destroy(server->xwayland);
		server->xwayland = NULL;
	}
	if (server->xcursor_manager) {
		wlr_xcursor_manager_destroy(server->xcursor_manager);
		server->xcursor_manager = NULL;
	}
#endif
	wm_server = NULL;
}
