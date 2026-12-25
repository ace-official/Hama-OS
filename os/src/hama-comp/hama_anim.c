/*
 * hama-comp: kabuğun pencere animasyonları (ekran kartında, ekran yenilenmesine kilitli).
 *
 * Neden: Orbit tek bir Wayland penceresi; içindeki "pencereler" sayfanın parçaları. Bir pencere
 * küçülürken ya da kapanırken Chromium'un her karede sayfayı yeniden çizmesi gerekiyordu, ağır sitelerde
 * kare kaçıyordu. Burada ekran sunucusu, kabuğun son çizdiği görüntünün (tamponun) istenen parçasını
 * kopyalamadan tutar ve onu kendisi taşır/ölçekler/soldurur. Chromium bu sırada hiçbir şey çizmez.
 *
 * Soket: $XDG_RUNTIME_DIR/hama-comp-<WAYLAND_DISPLAY>.sock (HAMA_COMP_SOCK ile kabuğa bildirilir).
 * Yalnızca izin listesindeki programlar bağlanabilir. Her satır: "<istek> <komut>[; <komut>...]".
 * Yanıt: "<istek> ok" ya da "<istek> err <neden>". Komutlar (koordinatlar kabuk penceresine göre piksel):
 *   snap  ID X Y W H          kabuğun şu anki görüntüsünden dikdörtgeni alıp aynı yerde üste koyar
 *                             (W ya da H 0 ise tüm pencere: "dondurma")
 *   set   ID X Y W H A        katmanı hemen bu konum/boyut/saydamlığa getirir
 *   anim  ID X Y W H A MS B1 B2 B3 B4   MS milisaniyede oraya canlandırır (cubic-bezier B1..B4)
 *   wait  ID                  (satırın sonunda) yanıt, ID'nin animasyonu bitince gelir
 *   drop  ID / dropall        katmanı kaldırır
 *   ping
 * Unutulan katmanlar 4 saniye sonra, bağlantı kopunca hemen kaldırılır.
 */

#define _GNU_SOURCE

#include <drm_fourcc.h>
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <time.h>
#include <unistd.h>
#include <wayland-server-core.h>
#include <wlr/render/allocator.h>
#include <wlr/render/pass.h>
#include <wlr/render/swapchain.h>
#include <wlr/render/wlr_renderer.h>
#include <wlr/render/wlr_texture.h>
#include <wlr/types/wlr_buffer.h>
#include <wlr/types/wlr_compositor.h>
#include <wlr/types/wlr_output.h>
#include <wlr/types/wlr_output_layout.h>
#include <wlr/types/wlr_scene.h>
#include <wlr/util/log.h>

#include "hama_anim.h"
#include "hama_wm.h"
#include "server.h"
#include "view.h"

#define HAMA_MAX_PIECES 64
#define HAMA_OVERLAY_TTL_MS 4000

struct hama_piece {
	struct wlr_scene_buffer *node;
	/* Parçanın, katmanın temel dikdörtgenine göre yeri (piksel, ölçek 1) */
	double x, y, w, h;
};

struct hama_overlay {
	struct wl_list link;
	struct hama_client *owner;
	char id[32];
	struct wlr_scene_tree *tree;
	struct hama_piece pieces[HAMA_MAX_PIECES];
	int n;
	double bw, bh;		/* temel dikdörtgen boyutu */
	double x, y, w, h, a;	/* şu anki konum (yerleşim koordinatı), boyut, saydamlık */
	int64_t born;
	/* animasyon */
	bool animating;
	double f[5], t[5];
	int64_t t0, dur;
	double bz[4];
	/* bitince yanıt bekleyen istek */
	struct hama_client *waiter;
	char wait_req[32];
	/* Rivo penceresi animasyonu (sahibi ekran sunucusu): bitince pencere açılır, katman silinir */
	int vkind;
	struct cg_view *view;
};

struct hama_client {
	struct wl_list link;
	struct hama_state *st;
	int fd;
	pid_t pid;
	struct wl_event_source *src;
	char buf[8192];
	size_t len;
	bool events; /* "wlist" dedi: Rivo pencere olaylarını alır */
	/* "mark" / "fresh": kabuk yeni bir kare gönderene kadar bekleme */
	struct wlr_surface *fr_surface;
	struct wl_listener fr_commit;
	struct wl_listener fr_destroy;
	struct wl_event_source *fr_timer;
	unsigned fr_count, fr_want;
	char fr_req[32];
	bool fr_waiting;
	/* "want": köşe pikselinde beklenen renk */
	bool fr_tok;
	int fr_rgb[3];
};

struct hama_state {
	struct cg_server *server;
	int listen_fd;
	char path[PATH_MAX];
	struct wl_event_source *listen_src;
	struct wl_event_source *ttl_timer;
	struct wl_list clients;	 /* hama_client::link */
	struct wl_list overlays; /* hama_overlay::link */
};

static struct hama_state *state;

static void schedule_frames(void);

static int64_t
now_ms(void)
{
	struct timespec ts;
	clock_gettime(CLOCK_MONOTONIC, &ts);
	return (int64_t)ts.tv_sec * 1000 + ts.tv_nsec / 1000000;
}

/* ---------- cubic-bezier (CSS ile aynı) ---------- */
static double
bz_axis(double t, double p1, double p2)
{
	double u = 1 - t;
	return 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t;
}

static double
bz_ease(const double bz[4], double x)
{
	if (x <= 0) {
		return 0;
	}
	if (x >= 1) {
		return 1;
	}
	/* x(t) = x için t'yi bul (ikiye bölme; 24 adım yeterince kesin) */
	double lo = 0, hi = 1, t = x;
	for (int i = 0; i < 24; i++) {
		t = (lo + hi) / 2;
		if (bz_axis(t, bz[0], bz[2]) < x) {
			lo = t;
		} else {
			hi = t;
		}
	}
	return bz_axis(t, bz[1], bz[3]);
}

/* ---------- katmanlar ---------- */
static void
send_line(struct hama_client *c, const char *s)
{
	if (!c || c->fd < 0) {
		return;
	}
	size_t n = strlen(s), off = 0;
	while (off < n) {
		ssize_t w = send(c->fd, s + off, n - off, MSG_NOSIGNAL | MSG_DONTWAIT);
		if (w <= 0) {
			return;
		}
		off += (size_t)w;
	}
}

/* Açılış animasyonunda pencerenin görüntüsü, kabuk o pencereyi gerçekten çizip gönderdikten sonra alınmalı.
 * Yoksa (yavaş ekran kartında) görüntü pencerenin arkasındaki alan olur. "mark": sayaç sıfırlanır, kabuğun
 * yüzeyi izlenir; "fresh N MS": mark'tan beri N yeni kare geldiyse hemen "ok", gelince "ok"; MS içinde
 * gelmezse hata ("zaman"). Hata alan kabuk eski görüntüyü canlandırmaz. */
static void
fresh_reply(struct hama_client *c, bool ok)
{
	if (!c->fr_waiting) {
		return;
	}
	c->fr_waiting = false;
	if (c->fr_timer) {
		wl_event_source_timer_update(c->fr_timer, 0);
	}
	char line[64];
	snprintf(line, sizeof(line), ok ? "%s ok\n" : "%s err zaman\n", c->fr_req);
	send_line(c, line);
}

static void
fresh_stop(struct hama_client *c)
{
	if (c->fr_surface) {
		wl_list_remove(&c->fr_commit.link);
		wl_list_remove(&c->fr_destroy.link);
		c->fr_surface = NULL;
	}
}

/* "want R G B MS": kare saymak ekran kartlı makinede güvenilir değil (pencere gösterilmeden önce yola çıkmış kareler
 * de sayılıyor, görüntü pencere çizilmeden alınıyordu). Kabuk değişikliği yaptığı anda köşe pikseline (0,0) her
 * seferinde farklı bir renk koyar; o renk gelen karede görülünce değişiklik de kesin o karededir. Renk okunamazsa
 * (desteklenmeyen biçim) istekten sonraki ilk kare kabul edilir. */
static int
surface_pixel(struct wlr_surface *s, double fx, double fy, int rgb[3])
{
	struct wlr_texture *tex = s ? wlr_surface_get_texture(s) : NULL;
	if (!tex || !tex->width || !tex->height) {
		return -1;
	}
	uint32_t fmt = wlr_texture_preferred_read_format(tex);
	bool bgr = fmt == DRM_FORMAT_ARGB8888 || fmt == DRM_FORMAT_XRGB8888;
	if (!bgr && fmt != DRM_FORMAT_ABGR8888 && fmt != DRM_FORMAT_XBGR8888) {
		return -1;
	}
	uint8_t px[4] = {0};
	struct wlr_texture_read_pixels_options o = {
		.data = px,
		.format = fmt,
		.stride = 4,
		.src_box = {(int)(fx * (tex->width - 1)), (int)(fy * (tex->height - 1)), 1, 1},
	};
	if (!wlr_texture_read_pixels(tex, &o)) {
		return -1;
	}
	rgb[0] = bgr ? px[2] : px[0];
	rgb[1] = px[1];
	rgb[2] = bgr ? px[0] : px[2];
	return 0;
}

static bool
want_match(struct hama_client *c, bool committed)
{
	int rgb[3];
	if (surface_pixel(c->fr_surface, 0, 0, rgb) < 0) {
		return committed;
	}
	for (int i = 0; i < 3; i++) {
		if (abs(rgb[i] - c->fr_rgb[i]) > 3) {
			return false;
		}
	}
	return true;
}

static void
fresh_handle_commit(struct wl_listener *listener, void *data)
{
	(void)data;
	struct hama_client *c = wl_container_of(listener, c, fr_commit);
	if (c->fr_surface && (c->fr_surface->current.committed & WLR_SURFACE_STATE_BUFFER)) {
		c->fr_count++;
		if (c->fr_waiting && (c->fr_tok ? want_match(c, true) : c->fr_count >= c->fr_want)) {
			fresh_reply(c, true);
		}
	}
}

static void
fresh_handle_destroy(struct wl_listener *listener, void *data)
{
	(void)data;
	struct hama_client *c = wl_container_of(listener, c, fr_destroy);
	fresh_stop(c);
	fresh_reply(c, false);
}

static int
fresh_timeout(void *data)
{
	fresh_reply(data, false);
	return 0;
}

static void
overlay_apply(struct hama_overlay *o)
{
	double sx = o->bw > 0 ? o->w / o->bw : 1, sy = o->bh > 0 ? o->h / o->bh : 1;
	/* En fazla 0.999: tam opak katman altındaki kabuğu "görünmez" yapıyordu; wlroots ona ekrandan çıktı
	 * diyor, Chromium da çizmeyi bırakıyordu. Göze fark yok. */
	float a = (float)(o->a < 0 ? 0 : o->a > 0.999 ? 0.999 : o->a);
	for (int i = 0; i < o->n; i++) {
		struct hama_piece *p = &o->pieces[i];
		/* Kenarlar ayrı ayrı yuvarlanır: parçalar arasında boşluk kalmaz */
		int x0 = (int)lround(o->x + p->x * sx), y0 = (int)lround(o->y + p->y * sy);
		int x1 = (int)lround(o->x + (p->x + p->w) * sx), y1 = (int)lround(o->y + (p->y + p->h) * sy);
		int w = x1 - x0, h = y1 - y0;
		bool vis = w > 0 && h > 0 && a > 0.001f;
		wlr_scene_node_set_enabled(&p->node->node, vis);
		if (!vis) {
			continue;
		}
		wlr_scene_node_set_position(&p->node->node, x0, y0);
		wlr_scene_buffer_set_dest_size(p->node, w, h);
		wlr_scene_buffer_set_opacity(p->node, a);
	}
}

static void
overlay_finish_wait(struct hama_overlay *o)
{
	if (o->waiter) {
		char line[64];
		snprintf(line, sizeof(line), "%s ok\n", o->wait_req);
		send_line(o->waiter, line);
		o->waiter = NULL;
	}
}

static void
overlay_destroy(struct hama_overlay *o)
{
	overlay_finish_wait(o);
	wl_list_remove(&o->link);
	wlr_scene_node_destroy(&o->tree->node);
	free(o);
}

static struct hama_overlay *
overlay_find(const char *id)
{
	struct hama_overlay *o;
	wl_list_for_each (o, &state->overlays, link) {
		if (strcmp(o->id, id) == 0) {
			return o;
		}
	}
	return NULL;
}

static bool
reject_input(struct wlr_scene_buffer *buffer, double *sx, double *sy)
{
	(void)buffer;
	(void)sx;
	(void)sy;
	return false;
}

/* Kabuğun (isteği gönderen programın) ana penceresi */
static struct cg_view *
shell_view(pid_t pid)
{
	struct cg_view *view, *best = NULL;
	int best_area = -1;
	wl_list_for_each (view, &state->server->views, link) {
		if (!view->wlr_surface || !view->scene_tree || !view_is_primary(view)) {
			continue;
		}
		pid_t vp = 0;
		wl_client_get_credentials(wl_resource_get_client(view->wlr_surface->resource), &vp, NULL, NULL);
		if (vp != pid) {
			continue;
		}
		int a = view->wlr_surface->current.width * view->wlr_surface->current.height;
		if (a > best_area) {
			best_area = a;
			best = view;
		}
	}
	return best;
}

/* Bir tamponun (x,y,w,h) bölgesini ekran sunucusunun kendi tamponuna kopyalar; olmazsa NULL */
static struct wlr_buffer *
copy_pixels(struct wlr_buffer *src, int x, int y, int w, int h)
{
	struct cg_server *server = state->server;
	const struct wlr_drm_format *fmt = NULL;
	struct wlr_output_layout_output *lo;
	wl_list_for_each (lo, &server->output_layout->outputs, link) {
		if (lo->output->swapchain) {
			fmt = &lo->output->swapchain->format;
			break;
		}
	}
	if (!fmt || w <= 0 || h <= 0) {
		return NULL;
	}
	struct wlr_texture *tex = NULL;
	bool own = false;
	struct wlr_client_buffer *cb = wlr_client_buffer_get(src);
	if (cb && cb->texture) {
		tex = cb->texture;
	} else {
		tex = wlr_texture_from_buffer(server->renderer, src);
		own = true;
	}
	if (!tex) {
		return NULL;
	}
	struct wlr_buffer *dst = wlr_allocator_create_buffer(server->allocator, w, h, fmt);
	struct wlr_render_pass *pass = dst ? wlr_renderer_begin_buffer_pass(server->renderer, dst, NULL) : NULL;
	bool ok = false;
	if (pass) {
		wlr_render_pass_add_texture(pass, &(struct wlr_render_texture_options){
			.texture = tex,
			.src_box = {x, y, w, h},
			.dst_box = {0, 0, w, h},
			.blend_mode = WLR_RENDER_BLEND_MODE_NONE,
		});
		ok = wlr_render_pass_submit(pass);
	}
	if (own) {
		wlr_texture_destroy(tex);
	}
	if (!ok) {
		if (dst) {
			wlr_buffer_drop(dst);
		}
		wlr_log(WLR_INFO, "hama: görüntü kopyalanamadı, tampon doğrudan kullanılıyor");
		return NULL;
	}
	return dst;
}

struct snap_ctx {
	struct hama_overlay *o;
	double cx, cy, cw, ch; /* kırpma dikdörtgeni (yerleşim koordinatı) */
};

static void
snap_piece(struct wlr_scene_buffer *sb, int sx, int sy, void *data)
{
	struct snap_ctx *ctx = data;
	struct hama_overlay *o = ctx->o;
	if (!sb->buffer || o->n >= HAMA_MAX_PIECES) {
		return;
	}
	int bw = sb->buffer->width, bh = sb->buffer->height;
	bool rot = sb->transform & WL_OUTPUT_TRANSFORM_90;
	double dw = sb->dst_width > 0 ? sb->dst_width : (rot ? bh : bw);
	double dh = sb->dst_height > 0 ? sb->dst_height : (rot ? bw : bh);
	if (dw <= 0 || dh <= 0) {
		return;
	}
	/* Parça ile kırpma dikdörtgeninin kesişimi */
	double ix0 = fmax(sx, ctx->cx), iy0 = fmax(sy, ctx->cy);
	double ix1 = fmin(sx + dw, ctx->cx + ctx->cw), iy1 = fmin(sy + dh, ctx->cy + ctx->ch);
	if (ix1 - ix0 < 0.5 || iy1 - iy0 < 0.5) {
		return;
	}
	struct wlr_fbox src = sb->src_box;
	if (wlr_fbox_empty(&src)) {
		src = (struct wlr_fbox){0, 0, bw, bh};
	}
	bool cropped = ix0 > sx || iy0 > sy || ix1 < sx + dw || iy1 < sy + dh;
	if (cropped && sb->transform != WL_OUTPUT_TRANSFORM_NORMAL) {
		/* Döndürülmüş tamponda kırpma desteklenmiyor: parça atlanır (kabukta olmaz) */
		return;
	}
	/* Görünen bölge (tampon koordinatı) */
	struct wlr_fbox s = src;
	if (cropped) {
		double kx = src.width / dw, ky = src.height / dh;
		s = (struct wlr_fbox){
			.x = src.x + (ix0 - sx) * kx,
			.y = src.y + (iy0 - sy) * ky,
			.width = (ix1 - ix0) * kx,
			.height = (iy1 - iy0) * ky,
		};
	}
	/* Pikseller kopyalanır: programın tamponu kilitli tutulursa (Chromium iki tamponla çalışır) boş tamponu
	 * kalmıyor, katman kalkana kadar yeni kare çizemiyordu. Döndürülmüş tamponda tamamı kopyalanır. */
	struct wlr_buffer *copy = NULL;
	struct wlr_fbox cs = s;
	if (sb->transform == WL_OUTPUT_TRANSFORM_NORMAL) {
		int x0 = (int)floor(s.x), y0 = (int)floor(s.y);
		int x1 = (int)ceil(s.x + s.width), y1 = (int)ceil(s.y + s.height);
		x0 = x0 < 0 ? 0 : x0;
		y0 = y0 < 0 ? 0 : y0;
		x1 = x1 > bw ? bw : x1;
		y1 = y1 > bh ? bh : y1;
		if (x1 > x0 && y1 > y0) {
			copy = copy_pixels(sb->buffer, x0, y0, x1 - x0, y1 - y0);
			cs = (struct wlr_fbox){s.x - x0, s.y - y0, s.width, s.height};
		}
	} else {
		copy = copy_pixels(sb->buffer, 0, 0, bw, bh);
	}
	struct wlr_scene_buffer *nb = wlr_scene_buffer_create(o->tree, copy ? copy : sb->buffer);
	if (copy) {
		wlr_buffer_drop(copy); /* artık sahne düğümü sahip */
	}
	if (!nb) {
		return;
	}
	nb->point_accepts_input = reject_input;
	wlr_scene_buffer_set_transform(nb, sb->transform);
	wlr_scene_buffer_set_filter_mode(nb, WLR_SCALE_FILTER_BILINEAR);
	if (copy) {
		wlr_scene_buffer_set_source_box(nb, &cs);
	} else if (cropped || !wlr_fbox_empty(&sb->src_box)) {
		wlr_scene_buffer_set_source_box(nb, &s);
	}
	o->pieces[o->n++] = (struct hama_piece){
		.node = nb,
		.x = ix0 - ctx->cx,
		.y = iy0 - ctx->cy,
		.w = ix1 - ix0,
		.h = iy1 - iy0,
	};
}

static void
ttl_arm(void)
{
	if (state->ttl_timer) {
		wl_event_source_timer_update(state->ttl_timer, 1000);
	}
}

static const char *
cmd_snap(struct hama_client *c, const char *id, double x, double y, double w, double h)
{
	struct cg_view *view = shell_view(c->pid);
	if (!view) {
		return "kabuk penceresi yok";
	}
	struct hama_overlay *old = overlay_find(id);
	if (old) {
		overlay_destroy(old);
	}
	struct hama_overlay *o = calloc(1, sizeof(*o));
	if (!o) {
		return "bellek";
	}
	o->tree = wlr_scene_tree_create(state->server->overlay_tree);
	if (!o->tree) {
		free(o);
		return "bellek";
	}
	snprintf(o->id, sizeof(o->id), "%s", id);
	o->owner = c;
	o->born = now_ms();
	wl_list_insert(state->overlays.prev, &o->link);

	bool full = w <= 0 || h <= 0;
	if (full) {
		x = 0;
		y = 0;
		w = view->wlr_surface->current.width;
		h = view->wlr_surface->current.height;
	}
	struct snap_ctx ctx = {.o = o, .cx = view->lx + x, .cy = view->ly + y, .cw = w, .ch = h};
	wlr_scene_node_for_each_buffer(&view->scene_tree->node, snap_piece, &ctx);
	if (full && !state->server->covered) {
		/* Ekran dondurulurken gerçek pencereler de görüntüye girer; yoksa kabuk bir panel ya da pencere açarken
		 * arkadaki uygulama pencereleri animasyon boyunca kayboluyordu */
		wlr_scene_node_for_each_buffer(&state->server->rivo_tree->node, snap_piece, &ctx);
	}
	o->bw = w;
	o->bh = h;
	o->x = ctx.cx;
	o->y = ctx.cy;
	o->w = w;
	o->h = h;
	o->a = 1;
	overlay_apply(o);
	ttl_arm();
	schedule_frames();
	return o->n ? NULL : "görüntü yok";
}

static void view_overlay_end(struct hama_overlay *o);

/* Döner: animasyon sürüyor mu (bittiyse Rivo katmanı silinmiş olabilir, o kullanılmaz) */
static bool
anim_step(struct hama_overlay *o, int64_t now)
{
	double p = o->dur > 0 ? (double)(now - o->t0) / (double)o->dur : 1;
	bool done = p >= 1;
	double e = bz_ease(o->bz, p);
	double v[5];
	for (int i = 0; i < 5; i++) {
		v[i] = o->f[i] + (o->t[i] - o->f[i]) * e;
	}
	o->x = v[0];
	o->y = v[1];
	o->w = v[2];
	o->h = v[3];
	o->a = v[4];
	overlay_apply(o);
	if (done) {
		o->animating = false;
		o->born = now; /* bitince katman 4 sn daha yaşayabilir (kabuk "drop" der) */
		overlay_finish_wait(o);
		if (o->vkind) {
			view_overlay_end(o);
		}
	}
	return !done;
}

void
hama_anim_tick(struct cg_server *server)
{
	(void)server;
	if (!state) {
		return;
	}
	int64_t now = now_ms();
	bool more = false;
	struct hama_overlay *o, *tmp;
	wl_list_for_each_safe (o, tmp, &state->overlays, link) {
		if (o->animating) {
			more |= anim_step(o, now);
		}
	}
	if (more) {
		schedule_frames();
	}
}

/* Katman kabuğun tamamını kapatınca (dondurma) wlroots kabuğu görünmez sayıp ona kare bildirimi göndermiyordu;
 * Chromium da çizmeyi bırakıyor, açılan pencere hazırlanamıyordu. Katman varken bildirim burada gönderilir. */
static void
frame_done_iter(struct wlr_scene_buffer *sb, int sx, int sy, void *data)
{
	(void)sx;
	(void)sy;
	/* wlr_scene_buffer_send_frame_done görünmeyen tamponu atlıyor; yüzeye doğrudan gönderilir */
	struct wlr_scene_surface *ss = wlr_scene_surface_try_from_buffer(sb);
	if (ss && ss->surface) {
		wlr_surface_send_frame_done(ss->surface, data);
	}
}

void
hama_anim_frame_done(struct cg_server *server, const struct timespec *now)
{
	if (!state) {
		return;
	}
	/* Açılışı bekleyen (örtülü) Rivo penceresi de yeni boyutta çizebilsin */
	struct cg_view *v;
	wl_list_for_each (v, &server->views, link) {
		if (v->open_wait && v->wlr_surface) {
			wlr_surface_send_frame_done(v->wlr_surface, now);
		}
	}
	if (wl_list_empty(&state->overlays)) {
		return;
	}
	wlr_scene_node_for_each_buffer(&server->view_tree->node, frame_done_iter, (void *)now);
}

/* Animasyon sürerken her ekran karesi istenir (sahne değişmese bile ilerlesin) */
static void
schedule_frames(void)
{
	struct wlr_output_layout_output *lo;
	wl_list_for_each (lo, &state->server->output_layout->outputs, link) {
		wlr_output_schedule_frame(lo->output);
	}
}

static int
handle_ttl(void *data)
{
	(void)data;
	int64_t now = now_ms();
	bool any = false;
	struct hama_overlay *o, *tmp;
	wl_list_for_each_safe (o, tmp, &state->overlays, link) {
		if (!o->animating && now - o->born > HAMA_OVERLAY_TTL_MS) {
			wlr_log(WLR_INFO, "hama: unutulan katman kaldırıldı (%s)", o->id);
			overlay_destroy(o);
		} else {
			any = true;
		}
	}
	if (any) {
		ttl_arm();
	}
	return 0;
}

/* ---------- Rivo pencereleri ---------- */

/* Katmanı bitirir: pencere yeniden görünür (küçültülmüşse kapalı kalır), katman silinir */
static void
view_overlay_end(struct hama_overlay *o)
{
	struct cg_view *v = o->view;
	o->view = NULL;
	o->vkind = 0;
	if (v) {
		v->anim = NULL;
		if (v->scene_tree) {
			hama_wm_view_veil(v, false);
		}
	}
	overlay_destroy(o);
}

static void open_wait_end(struct cg_view *v, bool animate);

void
hama_anim_view_cancel(struct cg_view *view)
{
	if (state && view->open_wait) {
		open_wait_end(view, false);
	}
	if (state && view->anim) {
		view_overlay_end(view->anim);
	}
}

struct bbox_ctx {
	double x0, y0, x1, y1;
	bool any;
};

static void
bbox_iter(struct wlr_scene_buffer *sb, int sx, int sy, void *data)
{
	struct bbox_ctx *b = data;
	if (!sb->buffer) {
		return;
	}
	bool rot = sb->transform & WL_OUTPUT_TRANSFORM_90;
	double dw = sb->dst_width > 0 ? sb->dst_width : (rot ? sb->buffer->height : sb->buffer->width);
	double dh = sb->dst_height > 0 ? sb->dst_height : (rot ? sb->buffer->width : sb->buffer->height);
	if (dw <= 0 || dh <= 0) {
		return;
	}
	if (!b->any) {
		*b = (struct bbox_ctx){sx, sy, sx + dw, sy + dh, true};
		return;
	}
	b->x0 = fmin(b->x0, sx);
	b->y0 = fmin(b->y0, sy);
	b->x1 = fmax(b->x1, sx + dw);
	b->y1 = fmax(b->y1, sy + dh);
}

/* Pencerenin (açılır menüleri dahil) şu anki görüntüsü, ekranla kırpılmış. Görünmüyorsa NULL. */
static struct hama_overlay *
view_snap(struct cg_view *v, int kind)
{
	struct cg_server *server = state ? state->server : NULL;
	if (!server || server->covered || !v->scene_tree || !v->scene_tree->node.enabled) {
		return NULL;
	}
	hama_anim_view_cancel(v);
	struct bbox_ctx b = {0};
	wlr_scene_node_for_each_buffer(&v->scene_tree->node, bbox_iter, &b);
	struct wlr_box full;
	wlr_output_layout_get_box(server->output_layout, NULL, &full);
	if (b.any) {
		b.x0 = fmax(b.x0, full.x);
		b.y0 = fmax(b.y0, full.y);
		b.x1 = fmin(b.x1, full.x + full.width);
		b.y1 = fmin(b.y1, full.y + full.height);
	}
	if (!b.any || b.x1 - b.x0 < 8 || b.y1 - b.y0 < 8) {
		return NULL;
	}
	struct hama_overlay *o = calloc(1, sizeof(*o));
	if (!o) {
		return NULL;
	}
	o->tree = wlr_scene_tree_create(server->overlay_tree);
	if (!o->tree) {
		free(o);
		return NULL;
	}
	snprintf(o->id, sizeof(o->id), "rivo-%u-%d", v->id, kind);
	o->born = now_ms();
	wl_list_insert(state->overlays.prev, &o->link);
	struct snap_ctx ctx = {.o = o, .cx = b.x0, .cy = b.y0, .cw = b.x1 - b.x0, .ch = b.y1 - b.y0};
	wlr_scene_node_for_each_buffer(&v->scene_tree->node, snap_piece, &ctx);
	if (!o->n) {
		overlay_destroy(o);
		return NULL;
	}
	o->bw = o->w = ctx.cw;
	o->bh = o->h = ctx.ch;
	o->x = ctx.cx;
	o->y = ctx.cy;
	o->a = 1;
	o->vkind = kind;
	return o;
}

/* (x,y,w,h) dikdörtgenini merkezi (cx,cy) olacak biçimde k katına küçültür */
static void
shrink(double r[5], double bw, double bh, double k, double cx, double cy)
{
	r[2] = bw * k;
	r[3] = bh * k;
	r[0] = cx - r[2] / 2;
	r[1] = cy - r[3] / 2;
}

static void
overlay_go(struct hama_overlay *o, const double from[5], const double to[5], int ms, const double bz[4])
{
	o->x = from[0];
	o->y = from[1];
	o->w = from[2];
	o->h = from[3];
	o->a = from[4];
	overlay_apply(o);
	memcpy(o->f, from, sizeof(o->f));
	memcpy(o->t, to, sizeof(o->t));
	memcpy(o->bz, bz, sizeof(o->bz));
	o->dur = ms;
	o->t0 = now_ms();
	o->animating = true;
	ttl_arm();
	schedule_frames();
}

static const double EASE_IN_OUT_OPEN[4] = {.16, 1, .3, 1};
static const double EASE_AWAY[4] = {.4, 0, .8, .4};
static const double EASE_CLOSE[4] = {.4, 0, 1, 1};

/* Kabuktaki pencerelerle aynı: açılış 280 ms içten dışa, simgeye 230 ms, kapanış 160 ms solarak */
static void
open_now(struct cg_view *v)
{
	struct hama_overlay *o = view_snap(v, 1);
	if (!o) {
		return;
	}
	double to[5] = {o->x, o->y, o->bw, o->bh, 1}, from[5];
	shrink(from, o->bw, o->bh, .92, o->x + o->bw / 2, o->y + o->bh / 2);
	from[4] = 1;
	o->view = v;
	v->anim = o;
	hama_wm_view_veil(v, true);
	overlay_go(o, from, to, 280, EASE_IN_OUT_OPEN);
}

/* X11 programları ilk karelerini kendi boyutlarında çizip sonra yerleştirildikleri boyuta geçer: açılış
 * animasyonu küçük bir kareyle başlıyordu. Pencere örtülü bekler; doğru boyuttaki kareden sonraki kare gelince
 * (en fazla 250 + 80 ms) animasyon başlar. */
struct open_wait {
	struct cg_view *v;
	bool sized; /* doğru boyuta geçti; içeriğini çizdiği bir sonraki kare beklenir */
	struct wl_listener commit;
	struct wl_event_source *timer;
};

static bool
open_size_ok(struct cg_view *v)
{
	if (!v->wlr_surface) {
		return true;
	}
	struct wlr_box box;
	hama_wm_view_box(v, &box);
	/* Pencere geometrisi (GTK gölgeleri hariç); X11'de yüzeyin boyutu */
	int w = 0, h = 0;
	v->impl->get_geometry(v, &w, &h);
	return w > 0 && h > 0 && abs(w - box.width) <= 2 && abs(h - box.height) <= 2;
}

/* Hama uygulama penceresi: Chromium ilk karede sayfayı henüz çizmemiş oluyor ve içi simsiyah geliyordu (pencere önce
 * siyah açılıp sonra doluyordu). Bakılan noktaların hepsi tam siyahsa içerik daha gelmemiştir. */
static bool
page_blank(struct cg_view *v)
{
	static const double at[][2] = {{.02, .02}, {.98, .02}, {.5, .5}, {.02, .98}, {.98, .98}, {.3, .2}};
	if (!v->happ || !v->wlr_surface) {
		return false;
	}
	for (size_t i = 0; i < sizeof(at) / sizeof(at[0]); i++) {
		int c[3];
		if (surface_pixel(v->wlr_surface, at[i][0], at[i][1], c) < 0 || c[0] > 2 || c[1] > 2 || c[2] > 2) {
			return false;
		}
	}
	return true;
}

static void
open_wait_end(struct cg_view *v, bool animate)
{
	struct open_wait *w = v->open_wait;
	if (!w) {
		return;
	}
	v->open_wait = NULL;
	wl_list_remove(&w->commit.link);
	if (w->timer) {
		wl_event_source_remove(w->timer);
	}
	free(w);
	hama_wm_view_veil(v, false);
	if (animate) {
		open_now(v);
	}
}

static void
open_wait_commit(struct wl_listener *listener, void *data)
{
	(void)data;
	struct open_wait *w = wl_container_of(listener, w, commit);
	if (w->v->happ) {
		if (open_size_ok(w->v) && !page_blank(w->v)) {
			open_wait_end(w->v, true);
		} else {
			schedule_frames();
		}
	} else if (w->sized) {
		open_wait_end(w->v, true);
	} else if (open_size_ok(w->v)) {
		/* X11 programı yeni boyuttaki ilk karede henüz içeriğini çizmemiş olur */
		w->sized = true;
		if (w->timer) {
			wl_event_source_timer_update(w->timer, 80);
		}
		schedule_frames();
	} else {
		schedule_frames();
	}
}

static int
open_wait_timeout(void *data)
{
	open_wait_end(data, true);
	return 0;
}

void
hama_anim_view_open(struct cg_view *v)
{
	if (!state || !v->wlr_surface || state->server->covered || v->hidden) {
		return;
	}
	hama_anim_view_cancel(v);
	if (open_size_ok(v) && !page_blank(v)) {
		open_now(v);
		return;
	}
	struct open_wait *w = calloc(1, sizeof(*w));
	if (!w) {
		open_now(v);
		return;
	}
	w->v = v;
	w->commit.notify = open_wait_commit;
	wl_signal_add(&v->wlr_surface->events.commit, &w->commit);
	w->timer = wl_event_loop_add_timer(wl_display_get_event_loop(state->server->wl_display), open_wait_timeout, v);
	if (w->timer) {
		wl_event_source_timer_update(w->timer, v->happ ? 700 : 250);
	}
	v->open_wait = w;
	hama_wm_view_veil(v, true);
	schedule_frames();
}

void
hama_anim_view_close(struct cg_view *v)
{
	struct hama_overlay *o = view_snap(v, 2);
	if (!o) {
		return;
	}
	const double k = .94;
	double from[5] = {o->x, o->y, o->bw, o->bh, 1}, to[5];
	shrink(to, o->bw, o->bh, k, o->x + o->bw / 2, o->y + o->bh / 2 + o->bh * .1 * (1 - k) + 8);
	to[4] = 0;
	overlay_go(o, from, to, 160, EASE_CLOSE); /* pencere gidiyor: katman ona bağlanmaz */
}

static void
icon_target(double r[5], struct hama_overlay *o, const struct wlr_box *icon)
{
	double cx, cy;
	if (icon && icon->width > 0 && icon->height > 0) {
		cx = icon->x + icon->width / 2.0;
		cy = icon->y + icon->height / 2.0;
	} else {
		struct wlr_box full;
		wlr_output_layout_get_box(state->server->output_layout, NULL, &full);
		cx = o->x + o->bw / 2;
		cy = full.y + full.height;
	}
	shrink(r, o->bw, o->bh, .08, cx, cy);
	r[4] = 1;
}

void
hama_anim_view_min(struct cg_view *v, const struct wlr_box *icon)
{
	struct hama_overlay *o = view_snap(v, 3);
	if (!o) {
		return;
	}
	double from[5] = {o->x, o->y, o->bw, o->bh, 1}, to[5];
	icon_target(to, o, icon);
	o->view = v; /* geri getirilirse hemen biter */
	v->anim = o;
	overlay_go(o, from, to, 230, EASE_AWAY);
}

void
hama_anim_view_show(struct cg_view *v, const struct wlr_box *icon)
{
	struct hama_overlay *o = view_snap(v, 4);
	if (!o) {
		return;
	}
	double to[5] = {o->x, o->y, o->bw, o->bh, 1}, from[5];
	icon_target(from, o, icon);
	o->view = v;
	v->anim = o;
	hama_wm_view_veil(v, true);
	overlay_go(o, from, to, 280, EASE_IN_OUT_OPEN);
}

/* Hama penceresi öne gelince Rivo penceresi hafifçe küçülüp solarak arkaya geçer, geri çıkarken tersi.
   down: gizlemeden ÖNCE; !down: gösterdikten SONRA */
void
hama_anim_view_under(struct cg_view *v, bool down)
{
	struct hama_overlay *o = view_snap(v, down ? 3 : 4);
	if (!o) {
		return;
	}
	double full[5] = {o->x, o->y, o->bw, o->bh, 1}, back[5];
	shrink(back, o->bw, o->bh, .96, o->x + o->bw / 2, o->y + o->bh / 2);
	back[4] = 0;
	o->view = v;
	v->anim = o;
	if (down) {
		overlay_go(o, full, back, 170, EASE_AWAY);
	} else {
		hama_wm_view_veil(v, true);
		overlay_go(o, back, full, 220, EASE_IN_OUT_OPEN);
	}
}

/* ---------- komutlar ---------- */
void
hama_anim_emit(const char *line)
{
	if (!state) {
		return;
	}
	struct hama_client *c;
	wl_list_for_each (c, &state->clients, link) {
		if (c->events) {
			send_line(c, line);
		}
	}
}

static const char *
run_cmd(struct hama_client *c, char *cmd, const char *req, bool *deferred, char *out, size_t outlen)
{
	char *save = NULL;
	char *verb = strtok_r(cmd, " \t", &save);
	if (!verb) {
		return NULL;
	}
	char *argv[16];
	int argc = 0;
	char *tok;
	while (argc < 16 && (tok = strtok_r(NULL, " \t", &save))) {
		argv[argc++] = tok;
	}
	double n[16] = {0};
	for (int i = 1; i < argc; i++) {
		n[i] = strtod(argv[i], NULL);
	}
	/* Yalnız test: ekran kartı sıfırlanmış gibi davranır */
	if (strcmp(verb, "gpureset") == 0 && getenv("HAMA_COMP_TEST")) {
		wl_signal_emit_mutable(&state->server->renderer->events.lost, NULL);
		return NULL;
	}
	if (strcmp(verb, "ping") == 0) {
		return NULL;
	}
	if (strcmp(verb, "wlist") == 0) {
		c->events = true;
		hama_wm_list(state->server);
		return NULL;
	}
	{
		const char *werr = NULL;
		if (hama_wm_cmd(state->server, verb, argc, argv, out, outlen, &werr)) {
			return werr;
		}
	}
	if (strcmp(verb, "mark") == 0 || strcmp(verb, "want") == 0) {
		bool want = verb[0] == 'w';
		if (c->fr_waiting) {
			return "bekleniyor";
		}
		if (want && argc < 3) {
			return "eksik";
		}
		fresh_stop(c);
		c->fr_count = 0;
		c->fr_tok = false;
		struct cg_view *v = shell_view(c->pid);
		if (v && v->wlr_surface) {
			c->fr_surface = v->wlr_surface;
			c->fr_commit.notify = fresh_handle_commit;
			wl_signal_add(&v->wlr_surface->events.commit, &c->fr_commit);
			c->fr_destroy.notify = fresh_handle_destroy;
			wl_signal_add(&v->wlr_surface->events.destroy, &c->fr_destroy);
		}
		if (!want) {
			return NULL;
		}
		if (!c->fr_surface) {
			return "kabuk penceresi yok";
		}
		for (int i = 0; i < 3; i++) {
			c->fr_rgb[i] = (int)strtol(argv[i], NULL, 10);
		}
		c->fr_tok = true;
		if (want_match(c, false)) {
			return NULL; /* zaten ekranda */
		}
		long ms = argc > 3 ? strtol(argv[3], NULL, 10) : 500;
		if (ms < 1 || ms > 2000) {
			ms = 500;
		}
		if (!c->fr_timer) {
			c->fr_timer = wl_event_loop_add_timer(wl_display_get_event_loop(state->server->wl_display), fresh_timeout, c);
		}
		if (!c->fr_timer) {
			return NULL;
		}
		c->fr_waiting = true;
		snprintf(c->fr_req, sizeof(c->fr_req), "%s", req);
		wl_event_source_timer_update(c->fr_timer, (int)ms);
		*deferred = true;
		return NULL;
	}
	if (strcmp(verb, "fresh") == 0) {
		unsigned want = argc > 0 ? (unsigned)strtoul(argv[0], NULL, 10) : 1;
		long ms = argc > 1 ? strtol(argv[1], NULL, 10) : 150;
		if (ms < 1 || ms > 1000) {
			ms = 150;
		}
		c->fr_tok = false;
		if (!c->fr_surface || c->fr_count >= want || c->fr_waiting) {
			return NULL;
		}
		if (!c->fr_timer) {
			c->fr_timer = wl_event_loop_add_timer(wl_display_get_event_loop(state->server->wl_display), fresh_timeout, c);
		}
		if (!c->fr_timer) {
			return NULL;
		}
		c->fr_want = want;
		c->fr_waiting = true;
		snprintf(c->fr_req, sizeof(c->fr_req), "%s", req);
		wl_event_source_timer_update(c->fr_timer, (int)ms);
		*deferred = true;
		return NULL;
	}
	if (strcmp(verb, "dropall") == 0) {
		struct hama_overlay *o, *tmp;
		wl_list_for_each_safe (o, tmp, &state->overlays, link) {
			if (o->owner == c) {
				overlay_destroy(o);
			}
		}
		return NULL;
	}
	if (argc < 1) {
		return "eksik";
	}
	const char *id = argv[0];
	if (strcmp(verb, "snap") == 0) {
		if (argc < 5) {
			return "eksik";
		}
		return cmd_snap(c, id, n[1], n[2], n[3], n[4]);
	}
	struct hama_overlay *o = overlay_find(id);
	if (strcmp(verb, "drop") == 0) {
		if (o) {
			overlay_destroy(o);
		}
		return NULL;
	}
	if (!o) {
		return strcmp(verb, "wait") == 0 ? NULL : "katman yok";
	}
	struct cg_view *view = shell_view(c->pid);
	double ox = view ? view->lx : 0, oy = view ? view->ly : 0;
	if (strcmp(verb, "set") == 0) {
		if (argc < 6) {
			return "eksik";
		}
		o->animating = false;
		o->x = ox + n[1];
		o->y = oy + n[2];
		o->w = n[3];
		o->h = n[4];
		o->a = n[5];
		overlay_apply(o);
		return NULL;
	}
	if (strcmp(verb, "anim") == 0) {
		if (argc < 11) {
			return "eksik";
		}
		overlay_finish_wait(o);
		o->f[0] = o->x;
		o->f[1] = o->y;
		o->f[2] = o->w;
		o->f[3] = o->h;
		o->f[4] = o->a;
		o->t[0] = ox + n[1];
		o->t[1] = oy + n[2];
		o->t[2] = n[3];
		o->t[3] = n[4];
		o->t[4] = n[5];
		o->dur = (int64_t)(n[6] < 0 ? 0 : n[6] > 5000 ? 5000 : n[6]);
		for (int i = 0; i < 4; i++) {
			o->bz[i] = n[7 + i];
		}
		o->t0 = now_ms();
		o->animating = true;
		schedule_frames();
		return NULL;
	}
	if (strcmp(verb, "wait") == 0) {
		if (o->animating) {
			overlay_finish_wait(o);
			o->waiter = c;
			snprintf(o->wait_req, sizeof(o->wait_req), "%s", req);
			*deferred = true;
		}
		return NULL;
	}
	return "bilinmeyen komut";
}

static void
run_line(struct hama_client *c, char *line)
{
	char *save = NULL;
	char *req = strtok_r(line, " \t", &save);
	if (!req) {
		return;
	}
	char *rest = save ? save : (char *)"";
	const char *err = NULL;
	bool deferred = false;
	char msg[128] = "";
	char *csave = NULL;
	for (char *cmd = strtok_r(rest, ";", &csave); cmd; cmd = strtok_r(NULL, ";", &csave)) {
		err = run_cmd(c, cmd, req, &deferred, msg, sizeof(msg));
		if (err) {
			break;
		}
	}
	if (deferred && !err) {
		return;
	}
	char out[160];
	if (err) {
		snprintf(out, sizeof(out), "%s err %s\n", req, err);
	} else if (msg[0]) {
		snprintf(out, sizeof(out), "%s ok %s\n", req, msg);
	} else {
		snprintf(out, sizeof(out), "%s ok\n", req);
	}
	send_line(c, out);
}

static void
client_destroy(struct hama_client *c)
{
	struct hama_overlay *o, *tmp;
	wl_list_for_each_safe (o, tmp, &state->overlays, link) {
		if (o->waiter == c) {
			o->waiter = NULL;
		}
		if (o->owner == c) {
			overlay_destroy(o);
		}
	}
	fresh_stop(c);
	if (c->fr_timer) {
		wl_event_source_remove(c->fr_timer);
	}
	wl_event_source_remove(c->src);
	close(c->fd);
	wl_list_remove(&c->link);
	free(c);
}

static int
handle_client(int fd, uint32_t mask, void *data)
{
	struct hama_client *c = data;
	if (mask & (WL_EVENT_HANGUP | WL_EVENT_ERROR)) {
		client_destroy(c);
		return 0;
	}
	ssize_t r = read(fd, c->buf + c->len, sizeof(c->buf) - 1 - c->len);
	if (r <= 0) {
		if (r < 0 && (errno == EAGAIN || errno == EINTR)) {
			return 0;
		}
		client_destroy(c);
		return 0;
	}
	c->len += (size_t)r;
	c->buf[c->len] = '\0';
	char *start = c->buf, *nl;
	while ((nl = strchr(start, '\n'))) {
		*nl = '\0';
		run_line(c, start);
		start = nl + 1;
	}
	size_t left = c->len - (size_t)(start - c->buf);
	if (left >= sizeof(c->buf) - 1) {
		left = 0; /* çok uzun satır: atılır */
	}
	memmove(c->buf, start, left);
	c->len = left;
	return 0;
}

static int
handle_listen(int fd, uint32_t mask, void *data)
{
	(void)mask;
	(void)data;
	int cfd = accept4(fd, NULL, NULL, SOCK_CLOEXEC | SOCK_NONBLOCK);
	if (cfd < 0) {
		return 0;
	}
	struct ucred cred = {0};
	socklen_t len = sizeof(cred);
	if (getsockopt(cfd, SOL_SOCKET, SO_PEERCRED, &cred, &len) < 0 || !hama_pid_allowed(cred.pid, false)) {
		close(cfd);
		return 0;
	}
	struct hama_client *c = calloc(1, sizeof(*c));
	if (!c) {
		close(cfd);
		return 0;
	}
	c->st = state;
	c->fd = cfd;
	c->pid = cred.pid;
	c->src = wl_event_loop_add_fd(wl_display_get_event_loop(state->server->wl_display), cfd, WL_EVENT_READABLE,
				      handle_client, c);
	wl_list_insert(&state->clients, &c->link);
	return 0;
}

bool
hama_anim_init(struct cg_server *server)
{
	const char *rt = getenv("XDG_RUNTIME_DIR");
	const char *wd = getenv("WAYLAND_DISPLAY");
	if (!rt || !wd) {
		return false;
	}
	state = calloc(1, sizeof(*state));
	if (!state) {
		return false;
	}
	state->server = server;
	wl_list_init(&state->clients);
	wl_list_init(&state->overlays);
	snprintf(state->path, sizeof(state->path), "%s/hama-comp-%s.sock", rt, wd);
	unlink(state->path);
	state->listen_fd = socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC | SOCK_NONBLOCK, 0);
	struct sockaddr_un addr = {.sun_family = AF_UNIX};
	size_t plen = strlen(state->path);
	if (plen >= sizeof(addr.sun_path)) {
		wlr_log(WLR_ERROR, "hama: soket yolu çok uzun");
		close(state->listen_fd);
		free(state);
		state = NULL;
		return false;
	}
	memcpy(addr.sun_path, state->path, plen + 1);
	if (state->listen_fd < 0 || bind(state->listen_fd, (struct sockaddr *)&addr, sizeof(addr)) < 0 ||
	    listen(state->listen_fd, 4) < 0) {
		wlr_log_errno(WLR_ERROR, "hama: animasyon soketi açılamadı");
		if (state->listen_fd >= 0) {
			close(state->listen_fd);
		}
		free(state);
		state = NULL;
		return false;
	}
	chmod(state->path, 0600);
	struct wl_event_loop *loop = wl_display_get_event_loop(server->wl_display);
	state->listen_src = wl_event_loop_add_fd(loop, state->listen_fd, WL_EVENT_READABLE, handle_listen, NULL);
	state->ttl_timer = wl_event_loop_add_timer(loop, handle_ttl, NULL);
	setenv("HAMA_COMP_SOCK", state->path, true);
	wlr_log(WLR_INFO, "hama: animasyon soketi %s", state->path);
	return true;
}

void
hama_anim_finish(struct cg_server *server)
{
	(void)server;
	if (!state) {
		return;
	}
	struct hama_client *c, *ctmp;
	wl_list_for_each_safe (c, ctmp, &state->clients, link) {
		client_destroy(c);
	}
	struct hama_overlay *o, *otmp;
	wl_list_for_each_safe (o, otmp, &state->overlays, link) {
		overlay_destroy(o);
	}
	if (state->ttl_timer) {
		wl_event_source_remove(state->ttl_timer);
	}
	if (state->listen_src) {
		wl_event_source_remove(state->listen_src);
	}
	close(state->listen_fd);
	unlink(state->path);
	free(state);
	state = NULL;
}
