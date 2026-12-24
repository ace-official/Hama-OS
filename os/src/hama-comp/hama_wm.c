/*
 * Hama OS: Rivo pencereleri (Flatpak ve X11). Ayrıntılar hama_wm.h içinde.
 */
#define _GNU_SOURCE
#include "config.h"

#include <ctype.h>
#include <limits.h>
#include <linux/input-event-codes.h>
#include <math.h>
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
#include <wlr/util/edges.h>
#include <wlr/util/log.h>
#include <xkbcommon/xkbcommon.h>
#if CAGE_HAS_XWAYLAND
#include <wlr/xwayland.h>
#endif

#include "hama_anim.h"
#include "hama_deco.h"
#include "hama_layer.h"
#include "hama_wm.h"
#include "output.h"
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

/* 2.0: Hama uygulama penceresi. Kabuk programının (Electron) ek pencereleri "hama-app:KİMLİK:AD" başlığıyla açılır;
 * Rivo pencereleri gibi yönetilir (çalışma alanında yüzer, başlık çubuğunu ekran sunucusu çizer). İlk kare
 * gelmeden (xdg ilk commit) bakılır; başlık sonradan değişse de sınıf değişmez. */
#define HAPP_PREFIX "hama-app:"
bool
hama_wm_view_check_happ(struct cg_view *view)
{
	if (view->foreign || view->happ || view->type != CAGE_XDG_SHELL_VIEW) {
		return view->happ;
	}
	struct cg_xdg_shell_view *xv = (struct cg_xdg_shell_view *)view;
	if (!xv->xdg_toplevel || !xv->xdg_toplevel->resource || !xv->xdg_toplevel->title ||
	    strncmp(xv->xdg_toplevel->title, HAPP_PREFIX, strlen(HAPP_PREFIX)) != 0) {
		return false;
	}
	if (client_class(view->server, wl_resource_get_client(xv->xdg_toplevel->resource)) != HC_SHELL) {
		return false;
	}
	view->foreign = true;
	view->happ = true;
	view->ssd = true;
	return true;
}

/* Hama uygulama penceresinin kimliği (başlıktaki "hama-app:KİMLİK:"), yoksa NULL */
static const char *
happ_id(struct cg_view *v, char *buf, size_t len)
{
	const char *t = v->happ ? v->impl->get_title(v) : NULL;
	if (!t || strncmp(t, HAPP_PREFIX, strlen(HAPP_PREFIX)) != 0) {
		return NULL;
	}
	t += strlen(HAPP_PREFIX);
	size_t i = 0;
	for (; t[i] && t[i] != ':' && i + 1 < len; i++) {
		unsigned char c = (unsigned char)t[i];
		if (!isalnum(c) && c != '-' && c != '_' && c != '.') {
			return NULL;
		}
		buf[i] = (char)c;
	}
	buf[i] = '\0';
	return i > 0 && buf[0] != '.' ? buf : NULL;
}

/* Başlık çubuğunda görünen ad: Hama uygulamasında "hama-app:KİMLİK:" öneki atılır */
static const char *
display_title(struct cg_view *v)
{
	const char *t = v->impl->get_title(v);
	if (v->happ && t && strncmp(t, HAPP_PREFIX, strlen(HAPP_PREFIX)) == 0) {
		const char *c = strchr(t + strlen(HAPP_PREFIX), ':');
		return c ? c + 1 : "";
	}
	return t;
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

/* Rivo'nun ana penceresi mi (iletişim kutusu, açılır menü değil) */
static bool
view_managed_primary(struct cg_view *v)
{
	if (!v->foreign) {
		return false;
	}
#if CAGE_HAS_XWAYLAND
	if (v->type == CAGE_XWAYLAND_VIEW && !xwayland_view_should_manage(v)) {
		return false;
	}
#endif
	return view_is_primary(v);
}

static void
work_box(struct cg_server *server, struct wlr_box *box)
{
	full_box(server, box);
	struct wlr_box in;
	if (!wlr_box_empty(&server->work) && wlr_box_intersection(&in, box, &server->work)) {
		*box = in;
	}
}

/* Pencerenin üstündeki (ekran sunucusunun çizdiği) başlık çubuğunun yüksekliği, yoksa 0 */
static int
bar_h(struct cg_view *v, const struct wlr_box *work)
{
	int th = v->server->title_h;
	return th > 0 && th < work->height / 2 && view_bar(v) ? th : 0;
}

/* Pencere en az bu kadar görünür kalır (başlığından tutulup geri çekilebilsin) */
#define KEEP_X 64
#define KEEP_Y 32

static void
clamp_box(struct wlr_box *b, const struct wlr_box *work, int th)
{
	int minx = work->x - b->width + KEEP_X, maxx = work->x + work->width - KEEP_X;
	int miny = work->y + th, maxy = work->y + work->height - KEEP_Y;
	if (b->x > maxx) {
		b->x = maxx;
	}
	if (b->x < minx) {
		b->x = minx;
	}
	if (b->y > maxy) {
		b->y = maxy;
	}
	if (b->y < miny) {
		b->y = miny;
	}
}

/* Yeni pencere: istediği boyutta, çalışma alanının ortasında; aynı yerde başka pencere varsa çapraz kaydırılır */
static void
place_new(struct cg_view *v, const struct wlr_box *work, int th, int w, int h)
{
	int aw = work->width, ah = work->height - th;
	w = w > aw ? aw : w;
	h = h > ah ? ah : h;
	struct wlr_box b = {work->x + (aw - w) / 2, work->y + th + (ah - h) / 2, w, h};
	for (int i = 0; i < 12; i++) {
		bool clash = false;
		struct cg_view *u;
		wl_list_for_each (u, &v->server->views, link) {
			if (u != v && u->floated && !u->hidden && u->wlr_surface && abs(u->fbox.x - b.x) < 6 &&
			    abs(u->fbox.y - b.y) < 6) {
				clash = true;
				break;
			}
		}
		if (!clash) {
			break;
		}
		b.x += 32;
		b.y += 32;
		if (b.x + b.width > work->x + aw || b.y + b.height > work->y + th + ah) {
			b.x = work->x + 16 * (i + 1);
			b.y = work->y + th + 16 * (i + 1);
		}
	}
	v->fbox = b;
	v->floated = true;
}

void
hama_wm_view_box(struct cg_view *view, struct wlr_box *box)
{
	struct cg_server *server = view->server;
	full_box(server, box);
#if CAGE_HAS_XWAYLAND
	/* Tüm ekran boyutunda açılan çerçevesiz X11 penceresi (çoğu oyun) tam ekran sayılır. Çerçeve isteyen
	 * normal program (son boyutunu ekran boyutu diye hatırlayan Discord, Spotify vb.) tam ekran değil, ekranı
	 * kaplar (aşağıda): yoksa rafın üstüne biner ve kendisi tam ekrandan çıkmayı bilmediği için raf geri gelmez */
	if (!view->placed && view->type == CAGE_XWAYLAND_VIEW && view->wlr_surface) {
		struct cg_xwayland_view *xv = xwayland_view_from_view(view);
		bool framed = xv->xwayland_surface &&
			      xv->xwayland_surface->decorations == WLR_XWAYLAND_SURFACE_DECORATIONS_ALL;
		int w = view->wlr_surface->current.width, h = view->wlr_surface->current.height;
		if (!framed && w >= box->width && h >= box->height && box->width > 0) {
			view->fullscreen = true;
		}
	}
#endif
	view->placed = true;
	if (view->fullscreen) {
		return;
	}
	struct wlr_box work;
	work_box(server, &work);
	*box = work;
	if (!view_managed_primary(view)) {
		return;
	}
	int th = bar_h(view, &work);
	struct wlr_box max = {work.x, work.y + th, work.width, work.height - th};
	/* İlk kez yerleşiyor: programın istediği boyut belli olunca (Wayland: ilk karesi, X11: penceresi) */
	if (!view->floated && view->wlr_surface) {
		int w = 0, h = 0;
		view->impl->get_geometry(view, &w, &h);
		if (w > 0 && h > 0) {
			if (w >= max.width && h >= max.height) {
				/* Alandan büyük istiyor: kaplasın; küçültülünce makul boyuta iner */
				view->maximized = true;
				place_new(view, &work, th, max.width * 2 / 3, max.height * 2 / 3);
			} else {
				place_new(view, &work, th, w, h);
			}
		}
	}
	if (view->maximized) {
		*box = max;
		return;
	}
	if (!view->floated) {
		/* Wayland programı ilk boyutunu kendi seçer */
		*box = (struct wlr_box){max.x, max.y, 0, 0};
		return;
	}
	clamp_box(&view->fbox, &work, th);
	*box = view->fbox;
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

static void emit_geom(struct cg_view *v);
static bool occl_owns(struct wlr_scene_node *node);
static void occl_drop_anchor(unsigned id);
static void occl_shell_commit(struct cg_server *server);
static void occl_restack(struct cg_server *server);
static struct cg_view *view_by_id(struct cg_server *server, unsigned id);

static void
emit_view(struct cg_view *v)
{
	char app[160], title[256], line[480];
	clean(app, sizeof(app), view_app_id(v));
	clean(title, sizeof(title), v->impl->get_title(v));
	/* son alan: başlık çubuğunu kabuk çizsin mi; artık ekran sunucusu çiziyor (hama_deco.c) */
	snprintf(line, sizeof(line), "! view %u\t%s\t%s\t%d\t0\n", v->id, app, title, v->hidden ? 0 : 1);
	hama_anim_emit(line);
	v->geom_sent = (struct wlr_box){0};
	emit_geom(v);
}

static void set_hidden(struct cg_view *root, bool hidden);
static void deco_sync(struct cg_view *v);
static void deco_sync_all(struct cg_server *server);
static void wm_view_gone(struct cg_view *v);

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
		deco_sync(view);
		occl_restack(view->server);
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
	wm_view_gone(view);
	if (view_listed(view)) {
		bool vis = !view->hidden;
		if (vis) {
			hama_anim_view_close(view);
		}
		char line[64];
		snprintf(line, sizeof(line), "! gone %u\n", view->id);
		hama_anim_emit(line);
	}
	/* Kapanış animasyonu çubuğu da aldı; artık kaldırılabilir */
	if (view->deco) {
		hama_deco_destroy(view->deco);
		view->deco = NULL;
	}
}

void
hama_wm_view_deco(struct cg_view *view)
{
	if (!view->wlr_surface || !view_listed(view)) {
		return;
	}
	view_position(view);
	deco_sync(view);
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

/* Program öne gelmek istedi: küçültülmüşse geri gelir, odak ona geçer.
   Kabuk bir şeyle (kilit ekranı, menü) Rivo pencerelerini örtüyorsa dokunulmaz. */
void
hama_wm_view_activate(struct cg_view *view)
{
	struct cg_view *r = listed_root(view);
	if (!r || !r->wlr_surface || !r->scene_tree || r->server->covered) {
		return;
	}
	if (r->hidden) {
		hama_anim_view_cancel(r);
		set_hidden(r, false);
		hama_anim_view_show(r, NULL);
		emit_view(r);
	}
	seat_set_focus(r->server->seat, view);
	seat_pointer_refresh(r->server->seat);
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
	deco_sync(view);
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

static void raise_root(struct cg_view *root);

void
hama_wm_focused(struct cg_view *view)
{
	struct cg_view *r = listed_root(view);
	/* Tıklanan Rivo penceresi (iletişim kutularıyla) öne gelir */
	if (r && !r->hidden) {
		raise_root(r);
	}
	deco_sync_all(view->server);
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

bool
hama_wm_fullscreen_on_top(struct cg_server *server)
{
	struct cg_view *v = top_visible_foreign(server);
	return v && v->fullscreen && !v->hidden;
}

/* Rafa tıklanınca odak kabuğa geçer (eski HTML raftaki gibi: başlatıcıda yazı yazılabilsin) */
void
hama_wm_focus_shell(struct cg_server *server)
{
	struct cg_view *v = shell_view_any(server);
	if (v && seat_get_focus(server->seat) != v) {
		seat_set_focus(server->seat, v);
	}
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
	/* Hama uygulaması penceresi bu tuşu kendisi iletmez: uygulama donsa bile başlatıcı açılır */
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

/* ---------- Yüzen pencereler: başlık çubuğu, taşıma, boyutlandırma ---------- */

/* Pencere içeriğinin boyutu (Wayland: pencere geometrisi, gölgeler hariç; X11: yüzey) */
static void
content_size(struct cg_view *v, int *w, int *h)
{
	*w = *h = 0;
	v->impl->get_geometry(v, w, h);
	if ((*w <= 0 || *h <= 0) && v->wlr_surface) {
		*w = v->wlr_surface->current.width;
		*h = v->wlr_surface->current.height;
	}
}

/* Pencerenin ekrandaki kutusu (başlık çubuğu dahil): kabuk, Hama pencereleriyle çakışıyor mu diye bakar */
static void
emit_geom(struct cg_view *v)
{
	if (!view_listed(v) || !v->wlr_surface) {
		return;
	}
	int w, h;
	content_size(v, &w, &h);
	if (w <= 0 || h <= 0) {
		return;
	}
	struct wlr_box work;
	work_box(v->server, &work);
	int th = v->fullscreen ? 0 : bar_h(v, &work);
	struct wlr_box b = {v->lx, v->ly - th, w, h + th};
	if (wlr_box_equal(&b, &v->geom_sent)) {
		return;
	}
	v->geom_sent = b;
	char line[96];
	snprintf(line, sizeof(line), "! geom %u %d %d %d %d\n", v->id, b.x, b.y, b.width, b.height);
	hama_anim_emit(line);
}

static float
out_scale(struct cg_server *server)
{
	float s = 1;
	struct cg_output *o;
	wl_list_for_each (o, &server->outputs, link) {
		if (o->wlr_output->enabled && o->wlr_output->scale > s) {
			s = o->wlr_output->scale;
		}
	}
	return s;
}

/* Flatpak programının simgesi (dışa aktarılan hicolor PNG) */
static void
deco_icon(struct cg_view *v)
{
	if (v->happ) {
		/* Kabuk, uygulamaların simgelerini PNG olarak buraya yazar */
		char idb[64];
		const char *hid = happ_id(v, idb, sizeof(idb));
		const char *rt = getenv("XDG_RUNTIME_DIR");
		char path[1200];
		if (hid && rt && *rt == '/' && snprintf(path, sizeof(path), "%s/hama-icons/%s.png", rt, hid) < (int)sizeof(path) &&
		    access(path, R_OK) == 0) {
			hama_deco_set_icon(v->deco, path);
		}
		return;
	}
	const char *id = view_app_id(v);
	if (!id || !*id || id[0] == '.' || strlen(id) > 128) {
		return;
	}
	for (const char *p = id; *p; p++) {
		if (!isalnum((unsigned char)*p) && *p != '.' && *p != '-' && *p != '_') {
			return;
		}
	}
	const char *home = getenv("HOME");
	char roots[2][1024];
	snprintf(roots[0], sizeof(roots[0]), "%s/.local/share/flatpak/exports/share/icons/hicolor",
		 home && *home == '/' ? home : "/nonexistent");
	snprintf(roots[1], sizeof(roots[1]), "/var/lib/flatpak/exports/share/icons/hicolor");
	static const char *const sizes[] = {"64x64", "128x128", "48x48", "256x256", "32x32", NULL};
	for (int r = 0; r < 2; r++) {
		for (int i = 0; sizes[i]; i++) {
			char path[1400];
			int n = snprintf(path, sizeof(path), "%s/%s/apps/%s.png", roots[r], sizes[i], id);
			if (n > 0 && (size_t)n < sizeof(path) && access(path, R_OK) == 0) {
				hama_deco_set_icon(v->deco, path);
				return;
			}
		}
	}
}

static bool
view_active(struct cg_view *v)
{
	struct cg_view *f = v->server->seat ? seat_get_focus(v->server->seat) : NULL;
	return f && listed_root(f) == v;
}

static void
deco_sync(struct cg_view *v)
{
	struct wlr_box work;
	work_box(v->server, &work);
	int th = v->wlr_surface && v->scene_tree && view_listed(v) ? bar_h(v, &work) : 0;
	if (th <= 0) {
		if (v->deco) {
			hama_deco_destroy(v->deco);
			v->deco = NULL;
		}
		return;
	}
	if (!v->deco) {
		v->deco = hama_deco_create(v->scene_tree);
		if (!v->deco) {
			return;
		}
		/* Açılır menüler çubuğun üstünde kalsın */
		if (v->surface_tree) {
			wlr_scene_node_raise_to_top(&v->surface_tree->node);
		}
		deco_icon(v);
	}
	int w, h;
	content_size(v, &w, &h);
	if (w <= 0 || h <= 0) {
		return;
	}
	char title[256];
	clean(title, sizeof(title), display_title(v));
	hama_deco_update(v->deco, 0, 0, w, th, h, out_scale(v->server), title, view_active(v), v->maximized);
}

static void
deco_sync_all(struct cg_server *server)
{
	struct cg_view *v;
	wl_list_for_each (v, &server->views, link) {
		if (v->foreign) {
			deco_sync(v);
		}
	}
}

static void
raise_root(struct cg_view *root)
{
	if (!root->scene_tree) {
		return;
	}
	wlr_scene_node_raise_to_top(&root->scene_tree->node);
	/* Öne gelen Rivo penceresi artık Hama pencerelerinin önünde: üstündeki parçalar kalkar (kabuk yenisini yollar) */
	occl_drop_anchor(root->id);
	struct cg_view *v;
	wl_list_for_each_reverse (v, &root->server->views, link) {
		if (v != root && v->foreign && v->scene_tree && view_is_transient_for(v, root)) {
			wlr_scene_node_raise_to_top(&v->scene_tree->node);
		}
	}
	occl_restack(root->server);
}

static void
close_view(struct cg_view *u)
{
#if CAGE_HAS_XWAYLAND
	if (u->type == CAGE_XWAYLAND_VIEW) {
		struct cg_xwayland_view *xv = xwayland_view_from_view(u);
		if (xv->xwayland_surface) {
			wlr_xwayland_surface_close(xv->xwayland_surface);
		}
		return;
	}
#endif
	struct cg_xdg_shell_view *xv = (struct cg_xdg_shell_view *)u;
	if (xv->xdg_toplevel) {
		wlr_xdg_toplevel_send_close(xv->xdg_toplevel);
	}
}

/* Pencereyi yeni yerine taşır (boyut aynı) */
static void
move_to(struct cg_view *v, int x, int y)
{
	v->fbox.x = x;
	v->fbox.y = y;
	v->lx = x;
	v->ly = y;
	view_place_nodes(v);
#if CAGE_HAS_XWAYLAND
	if (v->type == CAGE_XWAYLAND_VIEW) {
		struct cg_xwayland_view *xv = xwayland_view_from_view(v);
		int w, h;
		content_size(v, &w, &h);
		if (xv->xwayland_surface && w > 0 && h > 0) {
			wlr_xwayland_surface_configure(xv->xwayland_surface, x, y, w, h);
		}
	}
#endif
	emit_geom(v);
}

static void
set_max(struct cg_view *v, bool on)
{
	if (!view_listed(v) || v->fullscreen) {
		return;
	}
	if (!on && !v->floated) {
		struct wlr_box work;
		work_box(v->server, &work);
		int th = bar_h(v, &work);
		place_new(v, &work, th, work.width * 2 / 3, (work.height - th) * 2 / 3);
	}
	v->maximized = on;
	view_position(v);
	deco_sync(v);
}

enum grab_kind { G_NONE, G_MOVE, G_RESIZE, G_BUTTON };

static struct {
	enum grab_kind kind;
	struct cg_view *view;
	uint32_t edges;
	double cx, cy;	    /* imlecin başlangıçtaki yeri */
	struct wlr_box box; /* pencerenin başlangıçtaki kutusu */
	enum hama_deco_part part;
	bool moved;
} grab;

bool
hama_wm_grabbing(void)
{
	return grab.kind != G_NONE;
}

static struct cg_view *hover_view;
static const char *cur_shape; /* imleci şu an biz çiziyorsak adı */
static uint32_t last_title_click;
static unsigned last_title_view;

static void
set_shape(struct cg_seat *seat, const char *name)
{
	if (cur_shape != name) {
		cur_shape = name;
		seat_cursor_set_name(seat, name);
	}
}

static const char *
edge_shape(uint32_t e)
{
	switch (e) {
	case WLR_EDGE_TOP:
		return "n-resize";
	case WLR_EDGE_BOTTOM:
		return "s-resize";
	case WLR_EDGE_LEFT:
		return "w-resize";
	case WLR_EDGE_RIGHT:
		return "e-resize";
	case WLR_EDGE_TOP | WLR_EDGE_LEFT:
		return "nw-resize";
	case WLR_EDGE_TOP | WLR_EDGE_RIGHT:
		return "ne-resize";
	case WLR_EDGE_BOTTOM | WLR_EDGE_LEFT:
		return "sw-resize";
	case WLR_EDGE_BOTTOM | WLR_EDGE_RIGHT:
		return "se-resize";
	default:
		return DEFAULT_XCURSOR;
	}
}

static void
set_hover(struct cg_view *v, enum hama_deco_part part)
{
	if (hover_view && (hover_view != v || part == HD_NONE)) {
		if (hover_view->deco) {
			hama_deco_set_hover(hover_view->deco, HD_NONE);
		}
		hover_view = NULL;
	}
	if (v && part != HD_NONE && v->deco) {
		hama_deco_set_hover(v->deco, part);
		hover_view = v;
	}
}

static void
wm_view_gone(struct cg_view *v)
{
	if (grab.view == v) {
		grab.kind = G_NONE;
		grab.view = NULL;
	}
	if (hover_view == v) {
		hover_view = NULL;
	}
}

/* Pencerenin çerçevesi (başlık çubuğu dahil) */
static struct wlr_box
frame_of(struct cg_view *v)
{
	struct wlr_box work;
	work_box(v->server, &work);
	int th = v->deco ? bar_h(v, &work) : 0;
	int w, h;
	content_size(v, &w, &h);
	return (struct wlr_box){v->lx, v->ly - th, w, h + th};
}

#define CORNER 18
#define BORDER 7

static uint32_t
frame_edges(const struct wlr_box *f, double x, double y)
{
	uint32_t e = 0;
	if (x < f->x) {
		e |= WLR_EDGE_LEFT;
	} else if (x >= f->x + f->width) {
		e |= WLR_EDGE_RIGHT;
	}
	if (y < f->y) {
		e |= WLR_EDGE_TOP;
	} else if (y >= f->y + f->height) {
		e |= WLR_EDGE_BOTTOM;
	}
	if (e == WLR_EDGE_LEFT || e == WLR_EDGE_RIGHT) {
		if (y < f->y + CORNER) {
			e |= WLR_EDGE_TOP;
		} else if (y >= f->y + f->height - CORNER) {
			e |= WLR_EDGE_BOTTOM;
		}
	} else if (e == WLR_EDGE_TOP || e == WLR_EDGE_BOTTOM) {
		if (x < f->x + CORNER) {
			e |= WLR_EDGE_LEFT;
		} else if (x >= f->x + f->width - CORNER) {
			e |= WLR_EDGE_RIGHT;
		}
	}
	return e;
}

struct hit {
	struct cg_view *v;
	enum hama_deco_part part;
	uint32_t edges;
};

static struct cg_view *
node_view(struct wlr_scene_node *node)
{
	while (node && !node->data) {
		node = node->parent ? &node->parent->node : NULL;
	}
	return node ? node->data : NULL;
}

static bool
deco_resizable(struct cg_view *v)
{
	return v && v->deco && v->floated && !v->maximized && !v->fullscreen && !v->hidden;
}

/* İmlecin altında başlık çubuğu ya da (çerçevesini bizim çizdiğimiz pencerenin) kenarı var mı */
static struct hit
hit_test(struct cg_server *server, double x, double y)
{
	struct hit h = {0};
	if (server->covered) {
		return h;
	}
	double sx, sy;
	struct wlr_scene_node *node = wlr_scene_node_at(&server->scene->tree.node, x, y, &sx, &sy);
	/* Rafın (panel yüzeyi) ya da Rivo penceresinin önündeki Hama penceresinin üstünde: pencere kenarı yakalanmaz */
	if (node && (hama_layer_owns_node(server, node) || occl_owns(node))) {
		return h;
	}
	struct cg_view *v = node_view(node);
	if (v && v->foreign) {
		if (v->deco && node->type == WLR_SCENE_NODE_BUFFER && hama_deco_owns(v->deco, node)) {
			h.v = v;
			if (deco_resizable(v) && sy < 4) {
				struct wlr_box f = frame_of(v);
				h.edges = WLR_EDGE_TOP;
				if (x < f.x + CORNER) {
					h.edges |= WLR_EDGE_LEFT;
				} else if (x >= f.x + f.width - CORNER) {
					h.edges |= WLR_EDGE_RIGHT;
				}
				return h;
			}
			h.part = hama_deco_part_at(v->deco, sx, sy);
			return h;
		}
		if (node->type == WLR_SCENE_NODE_RECT && deco_resizable(v)) {
			struct wlr_box f = frame_of(v);
			h.v = v;
			h.edges = frame_edges(&f, x, y);
			return h;
		}
		/* Bir Rivo penceresinin üstünde */
		return h;
	}
	/* Pencerelerin hemen dışındaki ince şerit: boyutlandırma */
	struct wlr_scene_node *n;
	wl_list_for_each_reverse (n, &server->rivo_tree->children, link) {
		struct cg_view *u = n->data;
		if (!n->enabled || !u || !u->wlr_surface || !deco_resizable(u)) {
			continue;
		}
		struct wlr_box f = frame_of(u);
		struct wlr_box big = {f.x - BORDER, f.y - BORDER, f.width + 2 * BORDER, f.height + 2 * BORDER};
		if (wlr_box_contains_point(&big, x, y)) {
			h.v = u;
			h.edges = frame_edges(&f, x, y);
			return h;
		}
	}
	return h;
}

static void
begin_grab(struct cg_seat *seat, struct cg_view *v, enum grab_kind kind, uint32_t edges)
{
	grab.kind = kind;
	grab.view = v;
	grab.edges = edges;
	grab.cx = seat->cursor->x;
	grab.cy = seat->cursor->y;
	grab.box = v->fbox;
	grab.moved = false;
	if (kind == G_RESIZE && v->type == CAGE_XDG_SHELL_VIEW) {
		struct cg_xdg_shell_view *xv = (struct cg_xdg_shell_view *)v;
		if (xv->xdg_toplevel && xv->xdg_toplevel->base->initialized) {
			wlr_xdg_toplevel_set_resizing(xv->xdg_toplevel, true);
		}
	}
}

static void
end_grab(struct cg_seat *seat)
{
	struct cg_view *v = grab.view;
	enum grab_kind kind = grab.kind;
	grab.kind = G_NONE;
	grab.view = NULL;
	if (v && kind == G_RESIZE && v->type == CAGE_XDG_SHELL_VIEW) {
		struct cg_xdg_shell_view *xv = (struct cg_xdg_shell_view *)v;
		if (xv->xdg_toplevel && xv->xdg_toplevel->base->initialized) {
			wlr_xdg_toplevel_set_resizing(xv->xdg_toplevel, false);
		}
	}
	seat_pointer_refresh(seat);
}

static void
min_size(struct cg_view *v, int *mw, int *mh)
{
	*mw = 160;
	*mh = 90;
	if (v->type == CAGE_XDG_SHELL_VIEW) {
		struct cg_xdg_shell_view *xv = (struct cg_xdg_shell_view *)v;
		if (xv->xdg_toplevel) {
			*mw = xv->xdg_toplevel->current.min_width > *mw ? xv->xdg_toplevel->current.min_width : *mw;
			*mh = xv->xdg_toplevel->current.min_height > *mh ? xv->xdg_toplevel->current.min_height : *mh;
		}
	}
#if CAGE_HAS_XWAYLAND
	if (v->type == CAGE_XWAYLAND_VIEW) {
		struct cg_xwayland_view *xv = xwayland_view_from_view(v);
		xcb_size_hints_t *hints = xv->xwayland_surface ? xv->xwayland_surface->size_hints : NULL;
		if (hints) {
			*mw = hints->min_width > *mw ? hints->min_width : *mw;
			*mh = hints->min_height > *mh ? hints->min_height : *mh;
		}
	}
#endif
}

static void
grab_motion(struct cg_seat *seat)
{
	struct cg_view *v = grab.view;
	struct cg_server *server = seat->server;
	double cx = seat->cursor->x, cy = seat->cursor->y;
	double dx = cx - grab.cx, dy = cy - grab.cy;
	if (grab.kind == G_BUTTON) {
		struct hit h = hit_test(server, cx, cy);
		set_hover(v, h.v == v && h.part == grab.part ? grab.part : HD_NONE);
		return;
	}
	struct wlr_box work;
	work_box(server, &work);
	int th = bar_h(v, &work);
	if (grab.kind == G_MOVE) {
		if (!grab.moved) {
			if (fabs(dx) < 4 && fabs(dy) < 4) {
				return;
			}
			grab.moved = true;
			if (v->maximized) {
				/* Ekranı kaplayan pencere sürüklenince eski boyutuna döner, imleç başlıkta aynı oranda kalır */
				int w, h;
				content_size(v, &w, &h);
				double fx = w > 0 ? (grab.cx - v->lx) / w : .5;
				double oy = grab.cy - (v->ly - th);
				if (!v->floated) {
					place_new(v, &work, th, work.width * 2 / 3, (work.height - th) * 2 / 3);
				}
				v->fbox.x = (int)(cx - fx * v->fbox.width);
				v->fbox.y = (int)(cy - oy + th);
				clamp_box(&v->fbox, &work, th);
				v->maximized = false;
				view_position(v);
				deco_sync(v);
				grab.box = v->fbox;
				grab.cx = cx;
				grab.cy = cy;
				return;
			}
		}
		struct wlr_box b = grab.box;
		b.x += (int)dx;
		b.y += (int)dy;
		clamp_box(&b, &work, th);
		move_to(v, b.x, b.y);
		return;
	}
	/* Boyutlandırma: karşı kenar yerinde kalır */
	int mw, mh;
	min_size(v, &mw, &mh);
	struct wlr_box b = grab.box;
	if (grab.edges & WLR_EDGE_LEFT) {
		b.width = grab.box.width - (int)dx;
	} else if (grab.edges & WLR_EDGE_RIGHT) {
		b.width = grab.box.width + (int)dx;
	}
	if (grab.edges & WLR_EDGE_TOP) {
		b.height = grab.box.height - (int)dy;
	} else if (grab.edges & WLR_EDGE_BOTTOM) {
		b.height = grab.box.height + (int)dy;
	}
	int maxw = work.width, maxh = work.height - th;
	b.width = b.width < mw ? mw : b.width > maxw ? maxw : b.width;
	b.height = b.height < mh ? mh : b.height > maxh ? maxh : b.height;
	if (grab.edges & WLR_EDGE_TOP) {
		/* Başlık çalışma alanının üstüne taşmasın */
		int top = grab.box.y + grab.box.height - b.height;
		if (top < work.y + th) {
			b.height = grab.box.y + grab.box.height - (work.y + th);
		}
	}
	if (grab.edges & WLR_EDGE_LEFT) {
		b.x = grab.box.x + grab.box.width - b.width;
	}
	if (grab.edges & WLR_EDGE_TOP) {
		b.y = grab.box.y + grab.box.height - b.height;
	}
#if CAGE_HAS_XWAYLAND
	if (v->type == CAGE_XWAYLAND_VIEW) {
		struct cg_xwayland_view *xv = xwayland_view_from_view(v);
		if (xv->xwayland_surface) {
			v->fbox = b;
			v->lx = b.x;
			v->ly = b.y;
			view_place_nodes(v);
			wlr_xwayland_surface_configure(xv->xwayland_surface, b.x, b.y, b.width, b.height);
		}
		return;
	}
#endif
	/* Wayland: program yeni boyutta çizince (commit) yeri sabitlenir */
	struct cg_xdg_shell_view *xv = (struct cg_xdg_shell_view *)v;
	if (xv->xdg_toplevel && xv->xdg_toplevel->base->initialized) {
		wlr_xdg_toplevel_set_size(xv->xdg_toplevel, b.width, b.height);
	}
}

bool
hama_wm_pointer_motion(struct cg_seat *seat, uint32_t time)
{
	(void)time;
	if (grab.kind != G_NONE && grab.view) {
		grab_motion(seat);
		return true;
	}
	struct hit h = hit_test(seat->server, seat->cursor->x, seat->cursor->y);
	set_hover(h.v, h.part);
	if (h.part != HD_NONE || h.edges) {
		wlr_seat_pointer_clear_focus(seat->seat);
		set_shape(seat, h.edges ? edge_shape(h.edges) : DEFAULT_XCURSOR);
		return true;
	}
	/* İmleç bir pencereye geçti: imleci o çizer (girişte bildirir) */
	cur_shape = NULL;
	return false;
}

bool
hama_wm_pointer_button(struct cg_seat *seat, uint32_t button, bool pressed, uint32_t time)
{
	struct cg_server *server = seat->server;
	if (!pressed) {
		if (grab.kind == G_NONE || !grab.view) {
			return false;
		}
		struct cg_view *v = grab.view;
		if (grab.kind == G_BUTTON) {
			struct hit h = hit_test(server, seat->cursor->x, seat->cursor->y);
			enum hama_deco_part part = grab.part;
			grab.kind = G_NONE;
			grab.view = NULL;
			if (h.v == v && h.part == part) {
				if (part == HD_MIN) {
					hama_wm_view_minreq(v);
				} else if (part == HD_MAX) {
					set_max(v, !v->maximized);
				} else if (part == HD_CLOSE) {
					close_view(v);
					/* Kabuk izler: kapanmazsa (Steam gibi arkaya saklananlar) programı kapatır */
					struct cg_view *r = listed_root(v);
					if (r) {
						char line[64];
						snprintf(line, sizeof(line), "! closereq %u\n", r->id);
						hama_anim_emit(line);
					}
				}
			}
			seat_pointer_refresh(seat);
			return true;
		}
		bool top = grab.kind == G_MOVE && grab.moved && !v->maximized && seat->cursor->y <= 1;
		end_grab(seat);
		if (top) {
			/* Ekranın üst kenarına bırakılan pencere ekranı kaplar */
			set_max(v, true);
		}
		return true;
	}
	if (grab.kind != G_NONE) {
		return true;
	}
	struct hit h = hit_test(server, seat->cursor->x, seat->cursor->y);
	if (!h.v || (h.part == HD_NONE && !h.edges)) {
		return false;
	}
	struct cg_view *v = h.v;
	if (seat_get_focus(seat) != v) {
		seat_set_focus(seat, v);
	}
	raise_root(v);
	if (button != BTN_LEFT) {
		return true;
	}
	if (h.edges) {
		begin_grab(seat, v, G_RESIZE, h.edges);
		return true;
	}
	if (h.part == HD_TITLE) {
		if (last_title_view == v->id && time - last_title_click < 400) {
			last_title_view = 0;
			set_max(v, !v->maximized);
			return true;
		}
		last_title_click = time;
		last_title_view = v->id;
		begin_grab(seat, v, G_MOVE, 0);
		return true;
	}
	grab.kind = G_BUTTON;
	grab.view = v;
	grab.part = h.part;
	return true;
}

/* Program kendi başlığından taşımak / kenarından boyutlandırmak istedi (çerçevesini kendisi çizenler) */
void
hama_wm_view_request_grab(struct cg_view *view, uint32_t edges, bool move)
{
	struct cg_server *server = view->server;
	struct cg_seat *seat = server->seat;
	if (!seat || grab.kind != G_NONE || !view_listed(view) || view->fullscreen || view->hidden ||
	    server->covered || seat->seat->pointer_state.button_count == 0) {
		return;
	}
	if (!move && (view->maximized || !view->floated || !edges)) {
		return;
	}
	begin_grab(seat, view, move ? G_MOVE : G_RESIZE, edges);
}

void
hama_wm_view_request_max(struct cg_view *view, bool max)
{
	if (!view->wlr_surface || !view_listed(view)) {
		view->maximized = max;
		return;
	}
	if (view->maximized == max) {
		/* İsteğe her durumda yanıt verilir */
		view_position(view);
		return;
	}
	set_max(view, max);
}

/* X11 penceresi boyut istedi: yüzen pencere istediğini alır (yeri bizde kalır). İşlendiyse true. */
bool
hama_wm_view_configure_req(struct cg_view *view, int w, int h)
{
	if (!view->floated || view->maximized || view->fullscreen || grab.view == view) {
		return false;
	}
	struct wlr_box work;
	work_box(view->server, &work);
	int th = bar_h(view, &work);
	w = w < 1 ? 1 : w > work.width ? work.width : w;
	h = h < 1 ? 1 : h > work.height - th ? work.height - th : h;
	view->fbox.width = w;
	view->fbox.height = h;
	view_position(view);
	return true;
}

/* Her karede: boyutunu program seçer; yeni boyut kutuya ve çubuğa yansır */
void
hama_wm_view_commit(struct cg_view *view)
{
	view_place_nodes(view);
	if (!view->foreign && view->wlr_surface && view_is_primary(view)) {
		occl_shell_commit(view->server);
	}
	if (!view->foreign || !view->wlr_surface || !view_managed_primary(view)) {
		return;
	}
	if (!view->fullscreen && !view->maximized) {
		if (!view->floated) {
			view_position(view);
		} else {
			int w, h;
			content_size(view, &w, &h);
			if (w > 0 && h > 0 && (w != view->fbox.width || h != view->fbox.height)) {
				if (grab.view == view && grab.kind == G_RESIZE) {
					if (grab.edges & WLR_EDGE_LEFT) {
						view->fbox.x = grab.box.x + grab.box.width - w;
					}
					if (grab.edges & WLR_EDGE_TOP) {
						view->fbox.y = grab.box.y + grab.box.height - h;
					}
				}
				view->fbox.width = w;
				view->fbox.height = h;
				if (view->lx != view->fbox.x || view->ly != view->fbox.y) {
					move_to(view, view->fbox.x, view->fbox.y);
				}
			}
		}
	}
	deco_sync(view);
	emit_geom(view);
}

/* ---------- Rivo pencerelerinin önündeki Hama pencereleri ----------
 * Rivo pencereleri kabuğun üstündeki katmanda çizilir. Bir Hama penceresi bir Rivo penceresinin önündeyse
 * kabuğun görüntüsünden o pencerenin kutusu kesilip Rivo penceresinin hemen üstüne konur: Rivo penceresi
 * yerinde kalır, yalnızca Hama penceresinin örttüğü kısmı görünmez. Kabuk her parçayı ve hangi Rivo
 * penceresinin üstünde duracağını söyler ("occl <sıra> <rivo id> x y w h", "occl end <adet>"). */
#define OCCL_MAX 32
static struct {
	struct wlr_scene_buffer *sb;
	struct wlr_box box;
	unsigned anchor;
	bool on;
} occl[OCCL_MAX];

static bool
occl_owns(struct wlr_scene_node *node)
{
	for (int i = 0; i < OCCL_MAX; i++) {
		if (occl[i].sb && &occl[i].sb->node == node) {
			return true;
		}
	}
	return false;
}

struct cg_view *
hama_wm_occluder_at(struct cg_server *server, struct wlr_scene_node *node, double lx, double ly,
		    struct wlr_surface **surface, double *sx, double *sy)
{
	if (!node || node->type != WLR_SCENE_NODE_BUFFER || !occl_owns(node)) {
		return NULL;
	}
	struct cg_view *s = shell_view_any(server);
	if (!s) {
		return NULL;
	}
	*surface = s->wlr_surface;
	*sx = lx - s->lx;
	*sy = ly - s->ly;
	return s;
}

/* Parçanın görüntüsü: kabuğun o anki karesinden kutusu kadarı */
/* Kapanan parça kabuğun tamponunu bırakır. Bırakmazsa kabuk (Chromium) o tamponu yeniden kullanamaz; birkaç
 * parça kapanınca boş tampon kalmaz ve kabuk hiç çizmez olur (2.0 testinde rAF durdu). */
static void
occl_off(int i)
{
	if (occl[i].sb) {
		wlr_scene_node_set_enabled(&occl[i].sb->node, false);
		wlr_scene_buffer_set_buffer(occl[i].sb, NULL);
	}
}

static void
occl_paint(struct cg_server *server, int i, const pixman_region32_t *damage)
{
	struct wlr_scene_buffer *sb = occl[i].sb;
	struct cg_view *s = shell_view_any(server);
	struct wlr_surface *ss = s ? s->wlr_surface : NULL;
	if (!sb || !occl[i].on || !ss || !ss->buffer || ss->current.width <= 0 || ss->current.height <= 0) {
		occl_off(i);
		return;
	}
	struct wlr_box sbox = {s->lx, s->ly, ss->current.width, ss->current.height}, c;
	if (!wlr_box_intersection(&c, &occl[i].box, &sbox)) {
		occl_off(i);
		return;
	}
	double kx = (double)ss->current.buffer_width / ss->current.width;
	double ky = (double)ss->current.buffer_height / ss->current.height;
	struct wlr_fbox src = {(c.x - s->lx) * kx, (c.y - s->ly) * ky, c.width * kx, c.height * ky};
	if (damage) {
		wlr_scene_buffer_set_buffer_with_damage(sb, &ss->buffer->base, damage);
	} else {
		wlr_scene_buffer_set_buffer(sb, &ss->buffer->base);
	}
	wlr_scene_buffer_set_source_box(sb, &src);
	wlr_scene_buffer_set_dest_size(sb, c.width, c.height);
	wlr_scene_node_set_position(&sb->node, c.x, c.y);
	wlr_scene_node_set_enabled(&sb->node, true);
}

/* Kabuk yeni kare verdi: parçalar da güncellenir (yalnız değişen yer) */
static void
occl_shell_commit(struct cg_server *server)
{
	struct cg_view *s = shell_view_any(server);
	const pixman_region32_t *dmg = s && s->wlr_surface ? &s->wlr_surface->buffer_damage : NULL;
	for (int i = 0; i < OCCL_MAX; i++) {
		if (occl[i].sb && occl[i].on) {
			occl_paint(server, i, dmg);
		}
	}
}

/* Parçalar, söylenen Rivo penceresinin hemen üstüne; aynı pencerenin üstündekiler sırayla */
static void
occl_restack(struct cg_server *server)
{
	struct wlr_scene_node *prev_anchor = NULL, *prev = NULL;
	for (int i = 0; i < OCCL_MAX; i++) {
		if (!occl[i].sb || !occl[i].on) {
			continue;
		}
		/* 2.0: kimlik 0 = tüm pencerelerin üstü (kabuğun menüleri, bildirimleri, öndeki kabuk penceresi) */
		if (occl[i].anchor == 0) {
			wlr_scene_node_set_enabled(&occl[i].sb->node, true);
			wlr_scene_node_raise_to_top(&occl[i].sb->node);
			continue;
		}
		struct cg_view *a = view_by_id(server, occl[i].anchor);
		struct wlr_scene_node *an = a && a->scene_tree && a->foreign ? &a->scene_tree->node : NULL;
		if (!an) {
			wlr_scene_node_set_enabled(&occl[i].sb->node, false);
			continue;
		}
		wlr_scene_node_place_above(&occl[i].sb->node, an == prev_anchor && prev ? prev : an);
		prev_anchor = an;
		prev = &occl[i].sb->node;
	}
}

static void
occl_drop_anchor(unsigned id)
{
	for (int i = 0; i < OCCL_MAX; i++) {
		if (occl[i].sb && occl[i].on && occl[i].anchor == id) {
			occl[i].on = false;
			occl_off(i);
		}
	}
}

static void
occl_set(struct cg_server *server, int i, unsigned anchor, struct wlr_box box)
{
	if (i < 0 || i >= OCCL_MAX) {
		return;
	}
	if (!occl[i].sb) {
		occl[i].sb = wlr_scene_buffer_create(server->rivo_tree, NULL);
		if (!occl[i].sb) {
			return;
		}
	}
	occl[i].anchor = anchor;
	occl[i].box = box;
	occl[i].on = box.width > 0 && box.height > 0;
	occl_paint(server, i, NULL);
}

static void
occl_end(struct cg_server *server, int n)
{
	for (int i = n < 0 ? 0 : n; i < OCCL_MAX; i++) {
		if (occl[i].sb) {
			occl[i].on = false;
			occl_off(i);
		}
	}
	occl_restack(server);
	seat_pointer_refresh(server->seat);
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

/* 2.0: küçültülen pencereye "askıda" denir (xdg-shell v6). Chromium/Electron bunu görünce sayfayı gizli sayar,
 * çizimi ve zamanlayıcıları kısar: arkadaki uygulamalar pil harcamaz. Desteklemeyen istemci yok sayar. */
static void
set_suspended(struct cg_view *v, bool on)
{
	if (v->type != CAGE_XDG_SHELL_VIEW || !v->wlr_surface) {
		return;
	}
	struct cg_xdg_shell_view *x = wl_container_of(v, x, view);
	/* Eski xdg-shell sürümünde wlroots bu çağrıda assert ile çöker: önce sürüme bakılır */
	if (x->xdg_toplevel && x->xdg_toplevel->base && x->xdg_toplevel->base->initialized &&
	    wl_resource_get_version(x->xdg_toplevel->resource) >= XDG_TOPLEVEL_STATE_SUSPENDED_SINCE_VERSION) {
		wlr_xdg_toplevel_set_suspended(x->xdg_toplevel, on);
	}
}

static void
set_hidden_ex(struct cg_view *root, bool hidden, bool raise)
{
	struct cg_server *server = root->server;
	root->hidden = hidden;
	set_suspended(root, hidden);
	wlr_scene_node_set_enabled(&root->scene_tree->node, !hidden);
	if (!hidden && raise) {
		wlr_scene_node_raise_to_top(&root->scene_tree->node);
	}
	struct cg_view *v;
	wl_list_for_each (v, &server->views, link) {
		if (v != root && v->foreign && v->scene_tree && view_is_transient_for(v, root)) {
			v->hidden = hidden;
			wlr_scene_node_set_enabled(&v->scene_tree->node, !hidden);
			if (!hidden && raise) {
				wlr_scene_node_raise_to_top(&v->scene_tree->node);
			}
		}
	}
}

static void
set_hidden(struct cg_view *root, bool hidden)
{
	set_hidden_ex(root, hidden, true);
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
		deco_sync(v);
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
		/* Kabuk yeniden boyutlanırken (ekran değişimi, uykudan dönüş) bir an 0 boy gelebilir: eski alan kalır.
		 * Alan silinirse pencereler tüm ekranı kaplar ve rafın üstüne biner. */
		if (b.width < 100 || b.height < 100) {
			return true;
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
	if (strcmp(verb, "wmax") == 0) {
		/* wmax id [0|1]: ekranı kapla / eski boyutuna dön (değer yoksa değiştir) */
		struct cg_view *v = argc > 0 ? view_by_id(server, (unsigned)strtoul(argv[0], NULL, 10)) : NULL;
		if (!v) {
			*err = "pencere yok";
			return true;
		}
		set_max(v, argc > 1 ? strcmp(argv[1], "0") != 0 : !v->maximized);
		return true;
	}
	if (strcmp(verb, "deco") == 0) {
		/* deco arka-plan yazı üzerine-gelme yazı-tipi px kalınlık: başlık çubuklarının görünümü */
		if (argc < 6) {
			*err = "eksik";
			return true;
		}
		if (hama_deco_theme(argv[0], argv[1], argv[2], argv[3], strtod(argv[4], NULL),
				    (int)strtol(argv[5], NULL, 10))) {
			deco_sync_all(server);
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
	/* cursor hide: oyun kolu ya da HDMI kumandası kullanılıyor; cursor: yalnızca bu komut var mı diye sorar */
	if (strcmp(verb, "cursor") == 0) {
		if (argc >= 1 && strcmp(argv[0], "hide") == 0) {
			seat_cursor_hide(server->seat, true);
		}
		return true;
	}
	/* 2.0: kfocus shell = klavye kabuğa (başlatıcı, arama kutusu); kfocus top = öndeki pencereye geri */
	if (strcmp(verb, "kfocus") == 0) {
		if (argc >= 1 && strcmp(argv[0], "shell") == 0) {
			hama_wm_focus_shell(server);
		} else {
			hama_wm_focus_best(server);
		}
		return true;
	}
	if (strcmp(verb, "occl") == 0) {
		if (argc >= 2 && strcmp(argv[0], "end") == 0) {
			occl_end(server, (int)strtol(argv[1], NULL, 10));
			return true;
		}
		if (argc < 6) {
			*err = "eksik";
			return true;
		}
		struct wlr_box b = {(int)strtol(argv[2], NULL, 10), (int)strtol(argv[3], NULL, 10),
				    (int)strtol(argv[4], NULL, 10), (int)strtol(argv[5], NULL, 10)};
		occl_set(server, (int)strtol(argv[0], NULL, 10), (unsigned)strtoul(argv[1], NULL, 10), b);
		return true;
	}
	/* wunder <id> 1: Hama penceresi öne geldi, Rivo penceresi arkasına geçer (rafa küçülmez, odak kabukta kalır)
	   wunder <id> 0: önündeki Hama penceresi gitti, yerinde geri belirir (odak ve sıra değişmez) */
	if (strcmp(verb, "wunder") == 0) {
		if (argc < 2) {
			*err = "eksik";
			return true;
		}
		struct cg_view *v = view_by_id(server, (unsigned)strtoul(argv[0], NULL, 10));
		if (!v || !view_listed(v)) {
			*err = "pencere yok";
			return true;
		}
		bool down = strcmp(argv[1], "1") == 0;
		if (down && !v->hidden) {
			hama_anim_view_cancel(v);
			hama_anim_view_under(v, true);
			set_hidden(v, true);
			struct cg_view *f = seat_get_focus(server->seat);
			if (f && f->foreign && f->hidden) {
				hama_wm_focus_shell(server);
			}
			seat_pointer_refresh(server->seat);
		} else if (!down && v->hidden) {
			hama_anim_view_cancel(v);
			set_hidden_ex(v, false, false);
			if (!server->covered) {
				hama_anim_view_under(v, false);
			}
			seat_pointer_refresh(server->seat);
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
					}
				}
			} else if (!v->hidden) {
				hama_anim_view_cancel(v);
				hama_anim_view_min(v, has_icon ? &icon : NULL);
				set_hidden(v, true);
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
			set_hidden(v, false);
			if (was) {
				hama_anim_view_show(v, has_icon ? &icon : NULL);
			}
			seat_set_focus(server->seat, v);
			seat_pointer_refresh(server->seat);
		} else {
			struct cg_view *u, *tmp;
			wl_list_for_each_safe (u, tmp, &server->views, link) {
				if (all ? view_listed(u) : u == v) {
					close_view(u);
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
