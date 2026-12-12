#ifndef HAMA_DECO_H
#define HAMA_DECO_H

/*
 * Hama OS: Rivo pencerelerinin başlık çubuğu (çerçevesini kendisi çizmeyen programlar için).
 *
 * Çubuğu ekran sunucusu çizer (cairo + pango) ve pencereyle aynı sahne ağacında tutar: pencere taşınırken,
 * üst üste binerken çubuk her zaman penceresinin üstünde kalır, gecikmez. Görünüm kabuğun Hama pencere
 * başlığıyla aynıdır (ikon, ad, küçült, büyüt, kapat); renkleri ve yazı tipini kabuk "deco" komutuyla verir.
 */

#include <stdbool.h>

struct wlr_scene_tree;
struct wlr_scene_node;
struct hama_deco;

enum hama_deco_part {
	HD_NONE = 0,
	HD_TITLE,
	HD_MIN,
	HD_MAX,
	HD_CLOSE,
};

/* parent: pencerenin sahne ağacı. Çubuk, (x, y) içerik köşesinin hemen üstüne yerleşir. */
struct hama_deco *hama_deco_create(struct wlr_scene_tree *parent);
void hama_deco_destroy(struct hama_deco *d);

/* x, y: içeriğin sol üstü (parent'a göre); w: içerik genişliği; bar_h: çubuk yüksekliği; content_h: içerik
 * yüksekliği (ince kenar çizgisi için). Değişen bir şey yoksa yeniden çizmez. */
void hama_deco_update(struct hama_deco *d, int x, int y, int w, int bar_h, int content_h, float scale,
		      const char *title, bool active, bool maximized);
void hama_deco_set_hover(struct hama_deco *d, enum hama_deco_part part);
void hama_deco_set_icon(struct hama_deco *d, const char *png_path);
void hama_deco_set_enabled(struct hama_deco *d, bool on);

/* node bu çubuğun tamponu mu; (bx, by) tamponun içindeki konum (mantıksal birim) */
bool hama_deco_owns(struct hama_deco *d, struct wlr_scene_node *node);
enum hama_deco_part hama_deco_part_at(struct hama_deco *d, double bx, double by);

/* Renkler "#rrggbb" ya da "#rrggbbaa"; font: aile adı (boşluk yerine '+'), px: mantıksal piksel.
 * Değiştiyse true (çubuklar yeniden çizilmeli). */
bool hama_deco_theme(const char *bg, const char *fg, const char *hover, const char *font, double px, int weight);

#endif
