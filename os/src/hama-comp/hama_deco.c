/*
 * Hama OS: Rivo pencerelerinin başlık çubuğu. Ayrıntılar hama_deco.h içinde.
 */
#define _GNU_SOURCE
#include <cairo.h>
#include <drm_fourcc.h>
#include <math.h>
#include <pango/pangocairo.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <wlr/interfaces/wlr_buffer.h>
#include <wlr/types/wlr_scene.h>

#include "hama_deco.h"

/* ---------- cairo yüzeyini wlroots tamponu olarak göster ---------- */

struct deco_buffer {
	struct wlr_buffer base;
	cairo_surface_t *surf;
};

static void
db_destroy(struct wlr_buffer *b)
{
	struct deco_buffer *d = wl_container_of(b, d, base);
	cairo_surface_destroy(d->surf);
	free(d);
}

static bool
db_begin(struct wlr_buffer *b, uint32_t flags, void **data, uint32_t *format, size_t *stride)
{
	struct deco_buffer *d = wl_container_of(b, d, base);
	if (flags & WLR_BUFFER_DATA_PTR_ACCESS_WRITE) {
		return false;
	}
	*data = cairo_image_surface_get_data(d->surf);
	*format = DRM_FORMAT_ARGB8888;
	*stride = (size_t)cairo_image_surface_get_stride(d->surf);
	return true;
}

static void
db_end(struct wlr_buffer *b)
{
	(void)b;
}

static const struct wlr_buffer_impl db_impl = {
	.destroy = db_destroy,
	.begin_data_ptr_access = db_begin,
	.end_data_ptr_access = db_end,
};

/* ---------- Görünüm (kabuk "deco" komutuyla günceller) ---------- */

static struct {
	double bg[4], fg[4], hov[4];
	char font[96];
	double px;
	int weight;
	unsigned gen;
} T = {
	.bg = {0.965, 0.969, 0.976, 1},
	.fg = {0.180, 0.141, 0.251, 1},
	.hov = {0.42, 0.29, 0.64, 0.12},
	.font = "Ubuntu",
	.px = 14,
	.weight = 500,
	.gen = 1,
};

static bool
parse_color(const char *s, double out[4])
{
	if (!s || s[0] != '#') {
		return false;
	}
	size_t n = strlen(s + 1);
	if (n != 6 && n != 8) {
		return false;
	}
	unsigned v[4] = {0, 0, 0, 255};
	for (size_t i = 0; i < n / 2; i++) {
		char h[3] = {s[1 + i * 2], s[2 + i * 2], 0};
		char *end = NULL;
		v[i] = (unsigned)strtoul(h, &end, 16);
		if (!end || *end) {
			return false;
		}
	}
	for (int i = 0; i < 4; i++) {
		out[i] = v[i] / 255.0;
	}
	return true;
}

bool
hama_deco_theme(const char *bg, const char *fg, const char *hover, const char *font, double px, int weight)
{
	double b[4], f[4], h[4];
	if (!parse_color(bg, b) || !parse_color(fg, f) || !parse_color(hover, h)) {
		return false;
	}
	char fam[96] = "Ubuntu";
	if (font && *font) {
		size_t i = 0;
		for (; font[i] && i + 1 < sizeof(fam); i++) {
			char c = font[i];
			/* yalnızca yazı tipi adına uygun karakterler */
			fam[i] = c == '+' ? ' ' : (c >= 0x20 && c != '"' && c != '\'' && c != ',') ? c : ' ';
		}
		fam[i] = '\0';
	}
	px = px < 8 ? 8 : px > 40 ? 40 : px;
	weight = weight < 100 ? 400 : weight > 900 ? 900 : weight;
	if (!memcmp(b, T.bg, sizeof(b)) && !memcmp(f, T.fg, sizeof(f)) && !memcmp(h, T.hov, sizeof(h)) &&
	    !strcmp(fam, T.font) && px == T.px && weight == T.weight) {
		return false;
	}
	memcpy(T.bg, b, sizeof(b));
	memcpy(T.fg, f, sizeof(f));
	memcpy(T.hov, h, sizeof(h));
	snprintf(T.font, sizeof(T.font), "%s", fam);
	T.px = px;
	T.weight = weight;
	T.gen++;
	return true;
}

/* ---------- Çubuk ---------- */

struct hama_deco {
	struct wlr_scene_tree *tree;
	struct wlr_scene_buffer *buf;
	struct wlr_scene_rect *edge[4];
	int x, y, w, h, ch;
	float scale;
	char title[256];
	bool active, max, enabled;
	enum hama_deco_part hover;
	cairo_surface_t *icon;
	char icon_path[512];
	unsigned gen;	/* çizildiği görünüm sürümü */
	bool drawn;
};

struct hama_deco *
hama_deco_create(struct wlr_scene_tree *parent)
{
	struct hama_deco *d = calloc(1, sizeof(*d));
	if (!d) {
		return NULL;
	}
	d->tree = wlr_scene_tree_create(parent);
	if (!d->tree) {
		free(d);
		return NULL;
	}
	d->buf = wlr_scene_buffer_create(d->tree, NULL);
	const float line[4] = {0, 0, 0, 0.22f};
	for (int i = 0; i < 4; i++) {
		d->edge[i] = wlr_scene_rect_create(d->tree, 1, 1, line);
	}
	d->enabled = true;
	return d;
}

void
hama_deco_destroy(struct hama_deco *d)
{
	if (!d) {
		return;
	}
	wlr_scene_node_destroy(&d->tree->node);
	if (d->icon) {
		cairo_surface_destroy(d->icon);
	}
	free(d);
}

void
hama_deco_set_enabled(struct hama_deco *d, bool on)
{
	if (d && d->enabled != on) {
		d->enabled = on;
		wlr_scene_node_set_enabled(&d->tree->node, on);
	}
}

bool
hama_deco_owns(struct hama_deco *d, struct wlr_scene_node *node)
{
	return d && d->buf && node == &d->buf->node;
}

/* Tuşların yeri (mantıksal birim): kabuktaki .wt ile aynı ölçüler, çubuk yüksekliğiyle orantılı */
struct layout {
	double k, bw, by, min_x, max_x, close_x, ic_x, ic, text_x;
};

static void
do_layout(const struct hama_deco *d, struct layout *L)
{
	L->k = d->h / 42.0;
	L->bw = 30 * L->k;
	L->by = (d->h - L->bw) / 2;
	double gap = 10 * L->k;
	L->close_x = d->w - 8 * L->k - L->bw;
	L->max_x = L->close_x - gap - L->bw;
	L->min_x = L->max_x - gap - L->bw;
	L->ic = 18 * L->k;
	L->ic_x = 14 * L->k;
	L->text_x = L->ic_x + L->ic + gap;
}

enum hama_deco_part
hama_deco_part_at(struct hama_deco *d, double bx, double by)
{
	if (!d || bx < 0 || by < 0 || bx >= d->w || by >= d->h) {
		return HD_NONE;
	}
	struct layout L;
	do_layout(d, &L);
	/* tuşlar çubuğun tüm yüksekliğinde tıklanır (kenara yakın tıklamalar da tutsun) */
	if (bx >= L.close_x && bx < L.close_x + L.bw) {
		return HD_CLOSE;
	}
	if (bx >= L.max_x && bx < L.max_x + L.bw) {
		return HD_MAX;
	}
	if (bx >= L.min_x && bx < L.min_x + L.bw) {
		return HD_MIN;
	}
	return HD_TITLE;
}

static void
rounded(cairo_t *cr, double x, double y, double w, double h, double r)
{
	cairo_new_sub_path(cr);
	cairo_arc(cr, x + w - r, y + r, r, -M_PI / 2, 0);
	cairo_arc(cr, x + w - r, y + h - r, r, 0, M_PI / 2);
	cairo_arc(cr, x + r, y + h - r, r, M_PI / 2, M_PI);
	cairo_arc(cr, x + r, y + r, r, M_PI, 3 * M_PI / 2);
	cairo_close_path(cr);
}

static void
draw(struct hama_deco *d)
{
	if (d->w <= 0 || d->h <= 0 || d->scale <= 0) {
		return;
	}
	int pw = (int)ceil(d->w * d->scale), ph = (int)ceil(d->h * d->scale);
	cairo_surface_t *s = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, pw, ph);
	if (cairo_surface_status(s) != CAIRO_STATUS_SUCCESS) {
		cairo_surface_destroy(s);
		return;
	}
	cairo_t *cr = cairo_create(s);
	cairo_scale(cr, (double)pw / d->w, (double)ph / d->h);
	struct layout L;
	do_layout(d, &L);

	cairo_set_source_rgba(cr, T.bg[0], T.bg[1], T.bg[2], 1);
	cairo_paint(cr);
	/* altta ince ayırıcı (kabuktaki gölge çizgisi gibi) */
	cairo_set_source_rgba(cr, 0, 0, 0, 0.06);
	cairo_rectangle(cr, 0, d->h - 1, d->w, 1);
	cairo_fill(cr);

	double fa = d->active ? 1 : 0.6;

	/* ikon */
	if (d->icon) {
		int iw = cairo_image_surface_get_width(d->icon), ih = cairo_image_surface_get_height(d->icon);
		if (iw > 0 && ih > 0) {
			double sc = L.ic / (iw > ih ? iw : ih);
			cairo_save(cr);
			cairo_translate(cr, L.ic_x + (L.ic - iw * sc) / 2, (d->h - ih * sc) / 2);
			cairo_scale(cr, sc, sc);
			cairo_set_source_surface(cr, d->icon, 0, 0);
			cairo_pattern_set_filter(cairo_get_source(cr), CAIRO_FILTER_GOOD);
			cairo_paint_with_alpha(cr, d->active ? 1 : 0.75);
			cairo_restore(cr);
		}
	} else {
		/* ikon yoksa: yuvarlak köşeli küçük kare */
		cairo_set_source_rgba(cr, T.fg[0], T.fg[1], T.fg[2], 0.45 * fa);
		rounded(cr, L.ic_x + 2 * L.k, (d->h - 14 * L.k) / 2, 14 * L.k, 14 * L.k, 3.5 * L.k);
		cairo_fill(cr);
	}

	/* başlık */
	double tw = L.min_x - 10 * L.k - L.text_x;
	if (tw > 8 && d->title[0]) {
		PangoLayout *pl = pango_cairo_create_layout(cr);
		PangoFontDescription *fd = pango_font_description_new();
		pango_font_description_set_family(fd, T.font);
		pango_font_description_set_weight(fd, (PangoWeight)T.weight);
		pango_font_description_set_absolute_size(fd, T.px * PANGO_SCALE);
		pango_layout_set_font_description(pl, fd);
		pango_layout_set_text(pl, d->title, -1);
		pango_layout_set_ellipsize(pl, PANGO_ELLIPSIZE_END);
		pango_layout_set_width(pl, (int)(tw * PANGO_SCALE));
		pango_layout_set_single_paragraph_mode(pl, TRUE);
		int lw, lh;
		pango_layout_get_pixel_size(pl, &lw, &lh);
		cairo_set_source_rgba(cr, T.fg[0], T.fg[1], T.fg[2], T.fg[3] * fa);
		cairo_move_to(cr, L.text_x, (d->h - lh) / 2.0);
		pango_cairo_show_layout(cr, pl);
		pango_font_description_free(fd);
		g_object_unref(pl);
	}

	/* tuşlar */
	const enum hama_deco_part parts[3] = {HD_MIN, HD_MAX, HD_CLOSE};
	const double xs[3] = {L.min_x, L.max_x, L.close_x};
	for (int i = 0; i < 3; i++) {
		bool hov = d->hover == parts[i];
		bool close = parts[i] == HD_CLOSE;
		if (hov) {
			if (close) {
				cairo_set_source_rgba(cr, 0xC2 / 255.0, 0x45 / 255.0, 0x6B / 255.0, 1);
			} else {
				cairo_set_source_rgba(cr, T.hov[0], T.hov[1], T.hov[2], T.hov[3]);
			}
			rounded(cr, xs[i], L.by, L.bw, L.bw, 6 * L.k);
			cairo_fill(cr);
		}
		if (hov && close) {
			cairo_set_source_rgba(cr, 1, 1, 1, 1);
		} else {
			cairo_set_source_rgba(cr, T.fg[0], T.fg[1], T.fg[2], T.fg[3] * fa);
		}
		double cx = xs[i] + L.bw / 2, cy = d->h / 2.0;
		double u = 14 * L.k / 24; /* simgeler 24'lük kutuda çizilmiş, 14 px gösterilir */
		cairo_set_line_cap(cr, CAIRO_LINE_CAP_ROUND);
		cairo_set_line_width(cr, 2.4 * u);
		if (parts[i] == HD_MIN) {
			cairo_move_to(cr, cx - 7 * u, cy);
			cairo_line_to(cr, cx + 7 * u, cy);
			cairo_stroke(cr);
		} else if (close) {
			cairo_move_to(cr, cx - 6 * u, cy - 6 * u);
			cairo_line_to(cr, cx + 6 * u, cy + 6 * u);
			cairo_move_to(cr, cx + 6 * u, cy - 6 * u);
			cairo_line_to(cr, cx - 6 * u, cy + 6 * u);
			cairo_stroke(cr);
		} else {
			double m = 13 * L.k / 24; /* büyüt simgesi 13 px */
			cairo_set_line_width(cr, 2 * m);
			cairo_set_line_cap(cr, CAIRO_LINE_CAP_BUTT);
			if (d->max) {
				/* geri al: iki üst üste kare */
				cairo_rectangle(cr, cx - 4 * m, cy - 2 * m, 10 * m, 10 * m);
				cairo_stroke(cr);
				cairo_move_to(cr, cx - 2 * m, cy - 5 * m);
				cairo_line_to(cr, cx + 8 * m, cy - 5 * m);
				cairo_line_to(cr, cx + 8 * m, cy + 5 * m);
				cairo_stroke(cr);
			} else {
				cairo_rectangle(cr, cx - 6 * m, cy - 6 * m, 12 * m, 12 * m);
				cairo_stroke(cr);
			}
		}
	}
	cairo_destroy(cr);
	cairo_surface_flush(s);

	struct deco_buffer *db = calloc(1, sizeof(*db));
	if (!db) {
		cairo_surface_destroy(s);
		return;
	}
	db->surf = s;
	wlr_buffer_init(&db->base, &db_impl, pw, ph);
	wlr_scene_buffer_set_buffer(d->buf, &db->base);
	wlr_scene_buffer_set_dest_size(d->buf, d->w, d->h);
	wlr_buffer_drop(&db->base);
	d->gen = T.gen;
	d->drawn = true;
}

void
hama_deco_update(struct hama_deco *d, int x, int y, int w, int bar_h, int content_h, float scale,
		 const char *title, bool active, bool maximized)
{
	if (!d) {
		return;
	}
	char t[256];
	snprintf(t, sizeof(t), "%s", title ? title : "");
	bool redraw = !d->drawn || d->gen != T.gen || w != d->w || bar_h != d->h || scale != d->scale ||
		      active != d->active || maximized != d->max || strcmp(t, d->title) != 0;
	bool moved = x != d->x || y != d->y || content_h != d->ch || w != d->w || bar_h != d->h;
	d->x = x;
	d->y = y;
	d->w = w;
	d->h = bar_h;
	d->ch = content_h;
	d->scale = scale;
	d->active = active;
	d->max = maximized;
	memcpy(d->title, t, sizeof(t));
	if (moved) {
		wlr_scene_node_set_position(&d->buf->node, x, y - bar_h);
		/* kenar çizgisi (ekranı kaplarken yok) */
		bool line = !maximized;
		wlr_scene_rect_set_size(d->edge[0], w + 2, 1);
		wlr_scene_node_set_position(&d->edge[0]->node, x - 1, y - bar_h - 1);
		wlr_scene_rect_set_size(d->edge[1], w + 2, 1);
		wlr_scene_node_set_position(&d->edge[1]->node, x - 1, y + content_h);
		wlr_scene_rect_set_size(d->edge[2], 1, bar_h + content_h);
		wlr_scene_node_set_position(&d->edge[2]->node, x - 1, y - bar_h);
		wlr_scene_rect_set_size(d->edge[3], 1, bar_h + content_h);
		wlr_scene_node_set_position(&d->edge[3]->node, x + w, y - bar_h);
		for (int i = 0; i < 4; i++) {
			wlr_scene_node_set_enabled(&d->edge[i]->node, line);
		}
	}
	if (redraw) {
		draw(d);
	}
}

void
hama_deco_set_hover(struct hama_deco *d, enum hama_deco_part part)
{
	if (!d || d->hover == part) {
		return;
	}
	d->hover = part;
	draw(d);
}

void
hama_deco_set_icon(struct hama_deco *d, const char *png_path)
{
	if (!d || !png_path || !strcmp(png_path, d->icon_path)) {
		return;
	}
	snprintf(d->icon_path, sizeof(d->icon_path), "%s", png_path);
	if (d->icon) {
		cairo_surface_destroy(d->icon);
		d->icon = NULL;
	}
	if (*png_path) {
		cairo_surface_t *s = cairo_image_surface_create_from_png(png_path);
		if (cairo_surface_status(s) == CAIRO_STATUS_SUCCESS) {
			d->icon = s;
		} else {
			cairo_surface_destroy(s);
		}
	}
	if (d->drawn) {
		draw(d);
	}
}
