/*
 * bolt — a small, fast, quiet web browser.
 *
 * The design follows Search (github.com/driceroland/Search), a macOS browser:
 * tabs down the left (or across the top), one field for addresses and
 * searches, everything on a key. Pinned tabs, spaces, split view, a floating
 * video window, passwords in the system keyring, reading mode, click-to-hide,
 * bookmarks, history and downloads panels, themes, per-site ad blocking.
 *
 * Ads and trackers are blocked by WebKit's content-blocker engine before any
 * network activity. The block list is built into the binary. Tabs are lazy:
 * a page engine is only created when a tab is first shown, and tabs unused
 * for a while are unloaded, so many tabs cost almost nothing.
 *
 * Settings live in ~/.local/share/bolt/settings.ini (Ctrl+, edits them).
 * Environment variables override them: BOLT_RULES (another block list: hosts
 * file, domain list or WebKit JSON), BOLT_CPU, BOLT_NICE, BOLT_MEM_MB,
 * BOLT_LIVE_TABS, BOLT_WEBGL.
 */
#define _GNU_SOURCE
#include <gtk/gtk.h>
#include <webkit/webkit.h>
#include <libsecret/secret.h>
#include <glib/gstdio.h>
#include <dlfcn.h>
#include <lzma.h>
#include <malloc.h>
static void trim_soon(void);
#if defined(HAVE_X11) && defined(GDK_WINDOWING_X11)
#include <gdk/x11/gdkx.h>
#endif
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <sys/resource.h>
#include <sys/syscall.h>
#include <unistd.h>

#ifndef BOLT_LIST
#define BOLT_LIST "rules/domains.z"
#endif

static const char HELP[] =
    "usage: bolt [options] [URL or search]\n"
    "  --private        private window: nothing is kept after you close it\n"
    "  --profile NAME   a separate profile: its own tabs, cookies, history and settings\n"
    "  --no-adblock     turn off ad blocking\n"
    "  --prepare        set up the ad blocker now (else the first launch does it), then exit\n"
    "  --update         update bolt from its source folder now\n"
    "  --bench          print ms from launch to page loaded, then exit\n"
    "If bolt is already running, the address opens as a tab in its window.\n"
    "\n"
    "Ctrl+L address        Ctrl+K switch tab       Ctrl+T new tab        Ctrl+W close\n"
    "Ctrl+Shift+T reopen   Ctrl+Shift+N private    Ctrl+D duplicate      Ctrl+1..9 jump\n"
    "Ctrl+Tab, Ctrl+Shift+[ ] next/previous tab    Alt+Left/Right, Ctrl+[ ] back/forward\n"
    "Ctrl+R reload         Ctrl+Alt+R from origin  Ctrl+S fold tabs      Ctrl+Shift+S left/top\n"
    "Ctrl+Alt+P pin tab    Alt+1..9 space          Alt+Shift+1..9 move tab to space\n"
    "Ctrl+Alt+N split      Ctrl+Alt+Left/Right other side of the split\n"
    "Ctrl+Shift+R reading  Ctrl+Shift+H hide       Ctrl+Shift+U what is hidden here\n"
    "Ctrl+Shift+P float the video                  Shift+click a link: peek at it\n"
    "Ctrl+Shift+B bookmark Ctrl+B bookmarks        Ctrl+Y history        Ctrl+Shift+J downloads\n"
    "Ctrl+Alt+L passwords  Ctrl+, settings         Ctrl+I this site      Ctrl+F find\n"
    "Shift+Enter search with the second engine     Alt+click a link: split  Ctrl+Shift+I inspector\n"
    "Ctrl+Shift+C copy address   Ctrl+Shift+V paste and go   Ctrl+Q quit   Esc closes things\n";

/* Search engines: id, name, address with %s for the words. */
static const char *const ENGINES[][3] = {
    { "duckduckgo-lite", "DuckDuckGo (light)", "https://duckduckgo.com/html/?q=%s" },
    { "duckduckgo", "DuckDuckGo", "https://duckduckgo.com/?q=%s" },
    { "google", "Google", "https://www.google.com/search?q=%s" },
    { "bing", "Bing", "https://www.bing.com/search?q=%s" },
    { "brave", "Brave Search", "https://search.brave.com/search?q=%s" },
    { "startpage", "Startpage", "https://www.startpage.com/do/search?q=%s" },
    { "ecosia", "Ecosia", "https://www.ecosia.org/search?q=%s" },
    { "kagi", "Kagi", "https://kagi.com/search?q=%s" },
};

typedef struct Tab Tab;
struct Tab {
    char      *uri, *title, *fallback;   /* fallback: the http address, while https is tried */
    WebKitWebView *view;        /* NULL until first shown; we hold a reference */
    GtkWidget *btn, *lbl, *mark; /* we hold a reference to btn */
    Tab       *partner;         /* the other page of a split */
    GtkWidget *paned;           /* holds both pages of a split (shared, referenced) */
    GtkWindow *floating;        /* the video window, while floating */
    int        space, split_pos;
    gboolean   priv, pinned, noblock, left, hist_pending, unloaded;
    gint64     used, crashed;            /* last time shown, for unloading */
};

typedef struct {
    WebKitDownload *d;
    char *path, *uri;
    double progress;
    int state;                  /* 0 running, 1 done, 2 failed */
} Dl;

static struct {
    GtkApplication *app;
    GtkWindow     *win;
    GtkWidget     *root, *side, *spacelbl, *pins, *tabbox, *tabscroll, *stack, *find, *status;
    GtkWidget     *content, *loadline, *wall, *away, *overlay, *sheet, *sheet_title, *sheet_tab, *bar, *bar_lbl, *bar_yes, *bar_no, *newtab;
    GtkEntry      *url;
    GtkCssProvider *wallcss;
    GPtrArray     *tabs;        /* Tab*; pins are drawn first */
    Tab           *cur;
    GPtrArray     *closed;      /* char* uris, for Ctrl+Shift+T */
    GPtrArray     *dls;         /* Dl*, this session's downloads */
    WebKitSettings *settings;
    WebKitWebsitePolicies *pol;
    WebKitPermissionRequest *perm;   /* waiting for an answer in the bar */
    GHashTable    *http_ok;     /* hosts that had no https this session */
    WebKitWebContext *ctx;
    WebKitNetworkSession *ns, *ns_priv;
    WebKitUserContentManager *ucm, *ucm_nb, *ucm_panel;   /* blocking, not blocking, panels */
    WebKitUserContentFilter *filter;
    WebKitWebView *sheet_view;  /* panel or peek, over the page */
    GKeyFile      *kf;
    char          *datadir, *syncdir, *profile, *rules_path, *start_url, *filter_text;
    char           filter_id[64];
    GMainLoop     *loop;        /* --prepare */
    int            pending, space;
    gboolean       folded, narrow, egl_hidden, bench, private_mode, no_adblock, cpu, ready, top, switching, completing, filter_on, sheet_peek;
    guint          save_id, status_id, max_live;
    long           typed_len;
    GPtrArray     *hist;        /* hosts, most recent first; loaded on first keystroke */
    void         (*bar_cb)(int);
    gint64         t0, panel_t;
} B;

/* A sign-in seen being submitted, offered for saving once it has worked. */
static struct { Tab *tab; char *host, *user, *pass, *uri; gint64 t; } PW;

static void tab_select(Tab *t);
static void status(const char *msg);
static Tab *tab_new(const char *uri, const char *title, gboolean priv, gboolean after_cur);
static void tabs_sync(void);
static void tab_label(Tab *t);
static void url_sync(void);
static void focus_url(void);
static void sheet_open(const char *uri, gboolean peek);
static void sheet_close(void);
static void panel_refresh(const char *name);
static void save_soon(void);
static void split_with(Tab *a, Tab *b);
static void ensure_view(Tab *t);
static WebKitNetworkSession *net(void);

/* ----------------------------------------------------------------- helpers */

/* Focus sits on a text widget inside the entry, not on the entry itself. */
static gboolean url_focused(void) {
    GtkWidget *f = B.win ? gtk_root_get_focus(GTK_ROOT(B.win)) : NULL;
    return f && (f == GTK_WIDGET(B.url) || gtk_widget_is_ancestor(f, GTK_WIDGET(B.url)));
}

/* Tabs, pins, spaces, bookmarks and hidden elements go to the sync folder, if set. */
static char *data_file(const char *name) {
    gboolean synced = B.syncdir && (!strcmp(name, "session") || !strcmp(name, "bookmarks") ||
                                    !strcmp(name, "hidden"));
    return g_build_filename(synced ? B.syncdir : B.datadir, name, NULL);
}
static gboolean keep_data(void) { return !B.private_mode && !B.bench; }

static gboolean tab_alive(Tab *t) {
    for (guint i = 0; t && i < B.tabs->len; i++) if (B.tabs->pdata[i] == t) return TRUE;
    return FALSE;
}

static char *host_of(const char *uri) {
    GUri *u = uri && *uri ? g_uri_parse(uri, G_URI_FLAGS_NONE, NULL) : NULL;
    char *h = u && g_uri_get_host(u) && *g_uri_get_host(u) ? g_strdup(g_uri_get_host(u)) : NULL;
    if (u) g_uri_unref(u);
    return h;
}

static gboolean contains_ci(const char *hay, const char *needle) {
    if (!hay) return FALSE;
    char *a = g_utf8_casefold(hay, -1), *b = g_utf8_casefold(needle, -1);
    gboolean r = strstr(a, b) != NULL;
    g_free(a); g_free(b);
    return r;
}

/* A JavaScript string literal, safe inside <script> too. */
static void jstr(GString *s, const char *v) {
    g_string_append_c(s, '"');
    for (const unsigned char *p = (const unsigned char *)(v ? v : ""); *p; p++) {
        if (*p == '"' || *p == '\\') { g_string_append_c(s, '\\'); g_string_append_c(s, (char)*p); }
        else if (*p < 0x20 || *p == '<' || *p == '>' || *p == '&') g_string_append_printf(s, "\\u%04x", *p);
        else if (*p == 0xe2 && p[1] == 0x80 && (p[2] == 0xa8 || p[2] == 0xa9)) {
            g_string_append_printf(s, "\\u%04x", p[2] == 0xa8 ? 0x2028 : 0x2029);
            p += 2;
        } else g_string_append_c(s, (char)*p);
    }
    g_string_append_c(s, '"');
}

static void clean_line(char *s) { if (s) g_strdelimit(s, "\t\n\r", ' '); }

/* --------------------------------------------------------------- settings */

static char *cfg_get(const char *k, const char *def) {
    char *v = g_key_file_get_string(B.kf, "bolt", k, NULL);
    return v ? v : g_strdup(def);
}
static gboolean cfg_on(const char *k, gboolean def) {
    char *v = g_key_file_get_string(B.kf, "bolt", k, NULL);
    gboolean r = v ? !strcmp(v, "true") : def;
    g_free(v);
    return r;
}
static int cfg_int(const char *k, int def) {
    char *v = g_key_file_get_string(B.kf, "bolt", k, NULL);
    int r = v && atoi(v) > 0 ? atoi(v) : def;
    g_free(v);
    return r;
}
static void cfg_put(const char *k, const char *v) {
    g_key_file_set_string(B.kf, "bolt", k, v);
    if (B.bench) return;
    char *f = g_build_filename(B.datadir, "settings.ini", NULL);
    g_key_file_save_to_file(B.kf, f, NULL);
    g_free(f);
}
/* Lists of hosts are kept as "a;b;c". */
static gboolean cfg_has(const char *k, const char *item) {
    if (!item) return FALSE;
    char *v = cfg_get(k, ""), **l = g_strsplit(v, ";", -1);
    gboolean r = g_strv_contains((const char *const *)l, item);
    g_strfreev(l); g_free(v);
    return r;
}
static void cfg_set_has(const char *k, const char *item, gboolean on) {
    if (!item || cfg_has(k, item) == on) return;
    char *v = cfg_get(k, ""), **l = g_strsplit(v, ";", -1);
    GString *s = g_string_new(NULL);
    for (char **i = l; *i; i++)
        if (**i && strcmp(*i, item)) g_string_append_printf(s, "%s%s", s->len ? ";" : "", *i);
    if (on) g_string_append_printf(s, "%s%s", s->len ? ";" : "", item);
    cfg_put(k, s->str);
    g_string_free(s, TRUE); g_strfreev(l); g_free(v);
}

/* ------------------------------------------------------------------- URLs */

/* Site shortcuts: "w otters" searches Wikipedia. Yours come first. */
static const char *const SHORTCUTS[][2] = {
    { "w", "https://en.wikipedia.org/w/index.php?search=%s" },
    { "yt", "https://www.youtube.com/results?search_query=%s" },
    { "gh", "https://github.com/search?q=%s" },
    { "r", "https://www.reddit.com/search/?q=%s" },
    { "m", "https://www.openstreetmap.org/search?query=%s" },
    { "so", "https://stackoverflow.com/search?q=%s" },
    { "amz", "https://www.amazon.com/s?k=%s" },
    { "g", "https://www.google.com/search?q=%s" },
    { "d", "https://duckduckgo.com/?q=%s" },
};

/* key: "engine" (Return) or "engine2" (Shift+Return). */
static char *engine_tpl(const char *key) {
    gboolean main = !strcmp(key, "engine");
    char *id = cfg_get(key, main ? "duckduckgo-lite" : "google");
    char *tpl = NULL;
    if (main && !strcmp(id, "custom")) {
        tpl = cfg_get("engine_url", "");
        if (!strstr(tpl, "%s") || !strstr(tpl, "://")) { g_free(tpl); tpl = NULL; }
    }
    for (guint i = 0; !tpl && i < G_N_ELEMENTS(ENGINES); i++)
        if (!strcmp(id, ENGINES[i][0])) tpl = g_strdup(ENGINES[i][2]);
    g_free(id);
    return tpl ? tpl : g_strdup(ENGINES[0][2]);
}

static char *fill(const char *tpl, const char *words) {
    char *q = g_uri_escape_string(words, NULL, FALSE), **parts = g_strsplit(tpl, "%s", -1);
    char *r = g_strjoinv(q, parts);
    g_strfreev(parts); g_free(q);
    return r;
}

static char *search_with(const char *key, const char *words) {
    char *tpl = engine_tpl(key), *r = fill(tpl, words);
    g_free(tpl);
    return r;
}
static char *search_url(const char *words) { return search_with("engine", words); }

/* "yt cats": the shortcut's address for the words, or NULL. */
static char *shortcut(const char *in) {
    const char *sp = strchr(in, ' ');
    if (!sp || !sp[1] || !cfg_on("shortcuts", TRUE)) return NULL;
    char *key = g_strndup(in, (gsize)(sp - in)), *mine = cfg_get("my_shortcuts", ""), **l = g_strsplit(mine, ",", -1);
    char *r = NULL;
    for (char **i = l; *i && !r; i++) {
        char *eq = strchr(*i, '=');
        if (!eq) continue;
        *eq = 0;
        if (!strcmp(g_strstrip(*i), key) && strstr(eq + 1, "%s")) r = fill(g_strstrip(eq + 1), sp + 1);
    }
    for (guint i = 0; !r && i < G_N_ELEMENTS(SHORTCUTS); i++)
        if (!strcmp(key, SHORTCUTS[i][0])) r = fill(SHORTCUTS[i][1], sp + 1);
    g_strfreev(l); g_free(mine); g_free(key);
    return r;
}

static char *to_uri(const char *in) {
    while (*in == ' ') in++;
    if (!*in) return g_strdup("");
    if (strstr(in, "://") || g_str_has_prefix(in, "about:") || g_str_has_prefix(in, "bolt:") ||
        g_str_has_prefix(in, "file:") || g_str_has_prefix(in, "data:"))
        return g_strdup(in);
    if (in[0] == '/') return g_strconcat("file://", in, NULL);
    if (!strchr(in, ' ') && (strchr(in, '.') || g_str_has_prefix(in, "localhost")))
        return g_strconcat("https://", in, NULL);
    char *s = shortcut(in);
    return s ? s : search_url(in);
}

/* Click trackers: query parameters that only tell a site where you came
 * from. Returns the address without them, or NULL if it had none. */
static char *strip_trackers(const char *uri) {
    static const char *const bad[] = { "utm_", "gclid=", "dclid=", "gbraid=", "wbraid=", "fbclid=", "msclkid=",
        "mc_eid=", "igshid=", "yclid=", "twclid=", "ttclid=", "_hsenc=", "_hsmi=", "mkt_tok=", "oly_", "vero_", NULL };
    const char *q = strchr(uri, '?'), *hash = q ? strchr(q, '#') : NULL;
    if (!q) return NULL;
    char *query = g_strndup(q + 1, hash ? (gsize)(hash - q - 1) : strlen(q + 1)), **p = g_strsplit(query, "&", -1);
    GString *s = g_string_new_len(uri, q - uri);
    gboolean cut = FALSE;
    int n = 0;
    for (char **i = p; *i; i++) {
        gboolean drop = FALSE;
        for (const char *const *b = bad; *b && !drop; b++) drop = g_str_has_prefix(*i, *b);
        if (drop) { cut = TRUE; continue; }
        g_string_append_c(s, n++ ? '&' : '?');
        g_string_append(s, *i);
    }
    if (hash) g_string_append(s, hash);
    g_strfreev(p); g_free(query);
    if (cut) return g_string_free(s, FALSE);
    g_string_free(s, TRUE);
    return NULL;
}

/* ------------------------------------------------------- status and bar */

static gboolean status_clear(gpointer d) {
    (void)d;
    gtk_widget_set_visible(B.status, FALSE);
    B.status_id = 0;
    return G_SOURCE_REMOVE;
}

static void status(const char *msg) {
    if (!B.status) return;
    gtk_label_set_text(GTK_LABEL(B.status), msg);
    gtk_widget_set_visible(B.status, TRUE);
    if (B.status_id) g_source_remove(B.status_id);
    B.status_id = g_timeout_add_seconds(5, status_clear, NULL);
}

/* A question above the page: two answers and a close button. */
static void bar_answer(int choice) {
    gtk_widget_set_visible(B.bar, FALSE);
    void (*cb)(int) = B.bar_cb;
    B.bar_cb = NULL;
    if (cb) cb(choice);
}
static void on_bar_yes(GtkButton *b, gpointer d) { (void)b; (void)d; bar_answer(1); }
static void on_bar_no(GtkButton *b, gpointer d) { (void)b; (void)d; bar_answer(2); }
static void on_bar_x(GtkButton *b, gpointer d) { (void)b; (void)d; bar_answer(0); }

static void bar_show(const char *text, const char *yes, const char *no, void (*cb)(int)) {
    if (B.bar_cb) bar_answer(0);
    gtk_label_set_text(GTK_LABEL(B.bar_lbl), text);
    gtk_button_set_label(GTK_BUTTON(B.bar_yes), yes);
    gtk_button_set_label(GTK_BUTTON(B.bar_no), no ? no : "");
    gtk_widget_set_visible(B.bar_no, no != NULL);
    B.bar_cb = cb;
    gtk_widget_set_visible(B.bar, TRUE);
}

/* --------------------------------------------------------------- session */

static gboolean saved(Tab *t) { return !t->priv && t->uri && *t->uri && !g_str_has_prefix(t->uri, "bolt:"); }

static gboolean save_now(gpointer d) {
    (void)d;
    if (B.save_id) { g_source_remove(B.save_id); B.save_id = 0; }
    if (!keep_data() || !B.win) return G_SOURCE_REMOVE;
    GString *s = g_string_new(NULL);
    int *idx = g_new(int, B.tabs->len + 1), n = 0, cur = 0;
    for (guint i = 0; i < B.tabs->len; i++) {
        Tab *t = B.tabs->pdata[i];
        idx[i] = saved(t) ? n++ : -1;
        if (t == B.cur && idx[i] >= 0) cur = idx[i];
    }
    g_string_append_printf(s, "bolt-session 2 %d %d %d %d\n", B.top, !gtk_widget_get_visible(B.side), cur, B.space);
    for (guint i = 0; i < B.tabs->len; i++) {
        Tab *t = B.tabs->pdata[i];
        if (idx[i] < 0) continue;
        int partner = -1;
        guint k;
        if (t->partner && g_ptr_array_find(B.tabs, t->partner, &k)) partner = idx[k];
        int pos = t->paned && t->left ? gtk_paned_get_position(GTK_PANED(t->paned)) : t->split_pos;
        char *title = g_strdup(t->title ? t->title : "");
        clean_line(title);
        g_string_append_printf(s, "%s\t%s\t%s%s\t%d\t%d\t%d\n", t->uri, title, t->pinned ? "p" : "-",
                               t->left ? "l" : "", t->space, partner, pos);
        g_free(title);
    }
    g_free(idx);
    char *f = data_file("session");
    g_file_set_contents(f, s->str, (gssize)s->len, NULL);
    g_free(f);
    g_string_free(s, TRUE);
    return G_SOURCE_REMOVE;
}

static gboolean save_tick(gpointer d) { B.save_id = 0; return save_now(d); }

static void save_soon(void) {
    if (keep_data() && !B.save_id) B.save_id = g_timeout_add_seconds(1, save_tick, NULL);
}

/* Confirm before quitting, if set and more than one tab is open. */
static gboolean quitting;
static void on_quit_answer(int c) {
    if (c != 1) return;
    quitting = TRUE;
    save_now(NULL);
    g_application_quit(G_APPLICATION(B.app));
}
static gboolean quit_asks(void) {
    if (quitting || !cfg_on("confirm_quit", FALSE) || B.tabs->len < 2) return FALSE;
    char *q = g_strdup_printf("Quit bolt? Its %u tabs open again next time.", B.tabs->len);
    bar_show(q, "Quit", "Cancel", on_quit_answer);
    g_free(q);
    return TRUE;
}
/* Returns the index of the tab to select, or -1. */
static int restore_session(void) {
    char *f = data_file("session"), *txt = NULL;
    gboolean ok = g_file_get_contents(f, &txt, NULL, NULL);
    g_free(f);
    if (!ok) return -1;
    char **lines = g_strsplit(txt, "\n", -1);
    int ver = 0, top = 0, folded = 0, cur = -1, space = 0;
    if (!lines[0] || sscanf(lines[0], "bolt-session %d %d %d %d %d", &ver, &top, &folded, &cur, &space) < 4) {
        g_strfreev(lines); g_free(txt); return -1;
    }
    guint first = B.tabs->len;
    GArray *partners = g_array_new(FALSE, FALSE, sizeof(int));
    for (int i = 1; lines[i]; i++) {
        if (!*lines[i]) continue;
        char **p = g_strsplit(lines[i], "\t", 6);
        Tab *t = tab_new(p[0], p[1], FALSE, FALSE);
        int partner = -1;
        if (ver >= 2 && p[1] && p[2] && p[3] && p[4] && p[5]) {
            t->pinned = p[2][0] == 'p';
            t->left = p[2][0] && p[2][1] == 'l';
            t->space = CLAMP(atoi(p[3]), 0, 8);
            partner = atoi(p[4]);
            t->split_pos = atoi(p[5]);
            tab_label(t);
        }
        g_array_append_val(partners, partner);
        g_strfreev(p);
    }
    for (guint i = 0; i < partners->len; i++) {
        int k = g_array_index(partners, int, i);
        if (k < 0 || (guint)k >= partners->len || (guint)k == i) continue;
        Tab *a = B.tabs->pdata[first + i], *b = B.tabs->pdata[first + k];
        if (!a->partner && !b->partner) { a->partner = b; b->partner = a; if (!a->left && !b->left) a->left = TRUE; }
    }
    g_array_free(partners, TRUE);
    B.top = top;
    B.space = CLAMP(space, 0, 8);
    B.folded = folded;                  /* applied once the window is built */
    g_strfreev(lines);
    g_free(txt);
    return cur < 0 ? -1 : (int)first + cur;
}

/* ---------------------------------------------------------------- history */

/* history: "seconds\turi\ttitle" per visit, oldest first. */
static void history_add(Tab *t) {
    if (!keep_data() || t->priv || !t->uri || !g_str_has_prefix(t->uri, "http")) return;
    char *f = data_file("history"), *title = g_strdup(t->title ? t->title : "");
    clean_line(title);
    FILE *fp = fopen(f, "a");
    if (fp) { fprintf(fp, "%lld\t%s\t%s\n", (long long)(g_get_real_time() / G_USEC_PER_SEC), t->uri, title); fclose(fp); }
    g_free(f); g_free(title);
    if (B.hist) {                              /* keep the in-memory list current */
        char *h = host_of(t->uri);
        if (h) g_ptr_array_insert(B.hist, 0, h);
    }
}

/* The address in a history line (older versions wrote just the address). */
static const char *hist_uri(char **fields) { return fields[1] ? fields[1] : fields[0]; }

static void history_load(void) {
    B.hist = g_ptr_array_new_with_free_func(g_free);
    char *f = data_file("history"), *txt = NULL;
    gsize len = 0;
    if (g_file_get_contents(f, &txt, &len, NULL)) {
        char **lines = g_strsplit(txt, "\n", -1);
        guint n = g_strv_length(lines);
        GHashTable *seen = g_hash_table_new(g_str_hash, g_str_equal);
        for (guint i = n; i-- > 0 && B.hist->len < 5000;) {
            char **p = g_strsplit(lines[i], "\t", 3);
            char *h = p[0] ? host_of(hist_uri(p)) : NULL;
            g_strfreev(p);
            if (h && !g_hash_table_contains(seen, h)) {
                g_hash_table_add(seen, h);
                g_ptr_array_add(B.hist, h);
            } else g_free(h);
        }
        g_hash_table_destroy(seen);
        if (len > (1 << 20)) {                 /* keep the file small: drop the older half */
            GString *s = g_string_new(NULL);
            for (guint i = n / 2; i < n; i++) if (*lines[i]) g_string_append_printf(s, "%s\n", lines[i]);
            g_file_set_contents(f, s->str, (gssize)s->len, NULL);
            g_string_free(s, TRUE);
        }
        g_strfreev(lines);
        g_free(txt);
    }
    g_free(f);
}

/* Rewrites a data file, keeping the lines keep() accepts. */
static void file_filter(const char *name, gboolean (*keep)(char **fields, const char *arg), const char *arg) {
    char *f = data_file(name), *txt = NULL;
    if (g_file_get_contents(f, &txt, NULL, NULL)) {
        GString *s = g_string_new(NULL);
        char **lines = g_strsplit(txt, "\n", -1);
        for (int i = 0; lines[i]; i++) {
            if (!*lines[i]) continue;
            char **p = g_strsplit(lines[i], "\t", 4);
            if (keep(p, arg)) g_string_append_printf(s, "%s\n", lines[i]);
            g_strfreev(p);
        }
        g_file_set_contents(f, s->str, (gssize)s->len, NULL);
        g_string_free(s, TRUE); g_strfreev(lines); g_free(txt);
    }
    g_free(f);
}
static gboolean keep_not_hist(char **p, const char *uri) { return strcmp(hist_uri(p), uri) != 0; }
static gboolean keep_not_first(char **p, const char *v) { return strcmp(p[0], v) != 0; }
static gboolean keep_not_hidden(char **p, const char *hs) {    /* hs = "host\tselector" or "host" */
    const char *tab = strchr(hs, '\t');
    if (!p[1]) return FALSE;
    if (!tab) return strcmp(p[0], hs) != 0;
    return strncmp(p[0], hs, (size_t)(tab - hs)) || p[0][tab - hs] || strcmp(p[1], tab + 1);
}

/* Inline completion: "git" -> "git|hub.com", the completed part selected.
 * Runs from idle: GTK is still finishing the keystroke during "changed". */
/* Complete a site name from history once typing pauses: completing between
 * fast keystrokes (or a paste) mixed the two up. */
static guint complete_id;
static gboolean complete_idle(gpointer data) {
    char *typed = data;
    complete_id = 0;
    if (!B.hist) history_load();
    if (strcmp(typed, gtk_editable_get_text(GTK_EDITABLE(B.url)))) return G_SOURCE_REMOVE;
    size_t n = strlen(typed);
    if (n < 2 || strpbrk(typed, " /:")) return G_SOURCE_REMOVE;
    char *low = g_ascii_strdown(typed, -1);
    for (guint i = 0; i < B.hist->len; i++) {
        const char *h = B.hist->pdata[i];
        const char *c = g_str_has_prefix(h, "www.") && !g_str_has_prefix(low, "www.") ? h + 4 : h;
        if (g_str_has_prefix(c, low) && strlen(c) > n) {
            char *full = g_strconcat(typed, c + n, NULL);
            B.completing = TRUE;
            gtk_editable_set_text(GTK_EDITABLE(B.url), full);
            gtk_editable_select_region(GTK_EDITABLE(B.url), (int)g_utf8_strlen(typed, -1), -1);
            B.completing = FALSE;
            webkit_network_session_prefetch_dns(net(), c);
            g_free(full);
            break;
        }
    }
    g_free(low);
    return G_SOURCE_REMOVE;
}

/* -------------------------------------------------------------- bookmarks */

static gboolean bookmarked(const char *uri) {
    char *f = data_file("bookmarks"), *txt = NULL;
    gboolean r = FALSE;
    if (uri && g_file_get_contents(f, &txt, NULL, NULL)) {
        char **lines = g_strsplit(txt, "\n", -1);
        for (int i = 0; lines[i] && !r; i++) {
            char *tab = strchr(lines[i], '\t');
            if (tab) *tab = 0;
            r = !strcmp(lines[i], uri);
        }
        g_strfreev(lines); g_free(txt);
    }
    g_free(f);
    return r;
}

static void bookmark_toggle(void) {
    Tab *t = B.cur;
    if (!t || !t->uri || !*t->uri || B.private_mode) return;
    if (bookmarked(t->uri)) {
        file_filter("bookmarks", keep_not_first, t->uri);
        status("Bookmark removed");
    } else {
        char *f = data_file("bookmarks"), *title = g_strdup(t->title ? t->title : t->uri);
        clean_line(title);
        FILE *fp = fopen(f, "a");
        if (fp) { fprintf(fp, "%s\t%s\n", t->uri, title); fclose(fp); }
        g_free(f); g_free(title);
        status("Bookmarked. Ctrl+B shows your bookmarks");
    }
    save_soon();
}

/* --------------------------------------------------------- hidden elements */

static void add_hide_sheet(const char *host, const char *sel) {
    char *css = g_strdup_printf("%s{display:none!important}", sel);
    char *a = g_strdup_printf("*://%s/*", host);
    const char *allow[] = { a, NULL };
    WebKitUserStyleSheet *s = webkit_user_style_sheet_new(css, WEBKIT_USER_CONTENT_INJECT_ALL_FRAMES,
                                                          WEBKIT_USER_STYLE_LEVEL_USER, allow, NULL);
    webkit_user_content_manager_add_style_sheet(B.ucm, s);
    webkit_user_content_manager_add_style_sheet(B.ucm_nb, s);
    webkit_user_style_sheet_unref(s);
    g_free(css); g_free(a);
}

/* hidden: "host\tselector" per line. Re-reads it into style sheets. */
static void hidden_reload(void) {
    webkit_user_content_manager_remove_all_style_sheets(B.ucm);
    webkit_user_content_manager_remove_all_style_sheets(B.ucm_nb);
    char *f = data_file("hidden"), *txt = NULL;
    if (g_file_get_contents(f, &txt, NULL, NULL)) {
        char **lines = g_strsplit(txt, "\n", -1);
        for (int i = 0; lines[i]; i++) {
            char **p = g_strsplit(lines[i], "\t", 2);
            if (p[0] && p[1]) add_hide_sheet(p[0], p[1]);
            g_strfreev(p);
        }
        g_strfreev(lines);
        g_free(txt);
    }
    g_free(f);
}

static void unhide(const char *host, const char *sel) {
    char *hs = sel ? g_strdup_printf("%s\t%s", host, sel) : g_strdup(host);
    file_filter("hidden", keep_not_hidden, hs);
    g_free(hs);
    hidden_reload();
    if (B.cur && B.cur->view) webkit_web_view_reload(B.cur->view);
}

static void on_hide_msg(WebKitUserContentManager *m, JSCValue *v, gpointer d) {
    (void)m; (void)d;
    if (!B.cur || !jsc_value_is_string(v)) return;
    char *sel = jsc_value_to_string(v), *host = host_of(B.cur->uri);
    if (host && *sel && !strpbrk(sel, "\t\n{}")) {
        add_hide_sheet(host, sel);
        if (!B.cur->priv && keep_data()) {
            char *f = data_file("hidden");
            FILE *fp = fopen(f, "a");
            if (fp) { fprintf(fp, "%s\t%s\n", host, sel); fclose(fp); }
            g_free(f);
        }
        status("Hidden on this site. Ctrl+Shift+U to see or undo");
    }
    g_free(sel); g_free(host);
}

/* Click-to-hide picker: outlines what is under the mouse, Esc cancels. */
static const char PICKER_JS[] =
    "(()=>{if(window.__bp)return;window.__bp=1;let l;"
    "const o=e=>{if(l)l.style.outline=l.__o||'';l=e.target;l.__o=l.style.outline;l.style.outline='2px solid #e33'};"
    "const s=el=>{const p=[];while(el&&el.nodeType==1&&el!==document.body&&p.length<6){"
    "if(el.id&&/^[A-Za-z][\\w-]*$/.test(el.id)){p.unshift('#'+el.id);return p.join('>')}"
    "let i=1,x=el;while(x=x.previousElementSibling)if(x.localName==el.localName)i++;"
    "p.unshift(el.localName+':nth-of-type('+i+')');el=el.parentElement}return 'body>'+p.join('>')};"
    "const d=()=>{removeEventListener('mouseover',o,true);removeEventListener('click',c,true);"
    "removeEventListener('keydown',k,true);if(l)l.style.outline=l.__o||'';window.__bp=0};"
    "const c=e=>{e.preventDefault();e.stopPropagation();if(e.target==document.body||e.target==document.documentElement)return;const q=s(e.target);d();"
    "e.target.style.setProperty('display','none','important');webkit.messageHandlers.bolthide.postMessage(q)};"
    "const k=e=>{if(e.key=='Escape')d()};"
    "addEventListener('mouseover',o,true);addEventListener('click',c,true);addEventListener('keydown',k,true)})()";

/* Reading mode: keep the main text, drop everything else. Again to undo. */
static const char READER_JS[] =
    "(()=>{if(document.body&&document.body.id=='bolt-reader')return location.reload();"
    "let c=document.querySelector('article')||document.querySelector('main')||document.body,b=c,n=0;"
    "c.querySelectorAll('div,section').forEach(e=>{const k=e.querySelectorAll(':scope>p').length;if(k>n){n=k;b=e}});"
    "if(n>2)c=b;const t=document.title,h=c.cloneNode(true);"
    "h.querySelectorAll('script,style,iframe,nav,aside,form,button,footer,header,noscript,[role=complementary]').forEach(e=>e.remove());"
    "const f=h.querySelector('h1');if(f&&f.textContent.trim()==t.trim())f.remove();"
    "document.documentElement.innerHTML='<head><meta name=viewport content=\"width=device-width\"><title></title><style>"
    "body{max-width:38em;margin:3em auto;padding:0 1em;font:19px/1.65 Georgia,serif;color:#222;background:#fbfaf7}"
    "img,video{max-width:100%;height:auto}a{color:inherit}pre{overflow:auto}"
    "@media(prefers-color-scheme:dark){body{background:#1b1b1b;color:#ddd}}</style></head><body id=bolt-reader><h1></h1></body>';"
    "document.title=t;document.querySelector('h1').textContent=t;document.body.append(...h.childNodes)})()";

/* Float the video: the biggest one fills the floating window. */
static const char FLOAT_JS[] =
    "(()=>{const v=[...document.querySelectorAll('video')].sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];"
    "if(!v)return;v.setAttribute('data-bolt-float','');const s=document.createElement('style');s.id='bolt-float';"
    "s.textContent='[data-bolt-float]{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;"
    "max-width:none!important;max-height:none!important;z-index:2147483647!important;background:#000!important;"
    "object-fit:contain!important;transform:none!important;margin:0!important}html,body{overflow:hidden!important}';"
    "document.documentElement.append(s);if(v.paused)v.play().catch(()=>0)})()";
static const char UNFLOAT_JS[] =
    "(()=>{if(document.webkitFullscreenElement)document.webkitExitFullscreen();"
    "const s=document.getElementById('bolt-float');if(s)s.remove();"
    "document.querySelectorAll('[data-bolt-float]').forEach(v=>v.removeAttribute('data-bolt-float'))})()";

/* Optional page scripts (Settings). GPC runs in the page, so sites see it;
 * the others in bolt's own script world. */
static const char GPC_JS[] =
    "Object.defineProperty(Navigator.prototype,'globalPrivacyControl',{get:()=>true,configurable:true})";
static const char BACK_JS[] =
    "addEventListener('keydown',e=>{if(e.key!='Backspace'||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey)return;"
    "const t=e.composedPath()[0];if(!(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))history.back()})";
/* Dark mode: a page that stays light is inverted, its pictures and video put back. */
static const char DARK_JS[] =
    "(()=>{if(!matchMedia('(prefers-color-scheme:dark)').matches)return;const d=document.documentElement,"
    "c=[document.body,d].map(e=>e&&getComputedStyle(e).backgroundColor).find(c=>c&&!/^rgba\\(.*, 0\\)$/.test(c))||'rgb(255,255,255)',"
    "v=c.match(/[\\d.]+/g).map(Number);if(v[0]*.3+v[1]*.59+v[2]*.11<160)return;const s=document.createElement('style');"
    "s.textContent='html{filter:invert(.9) hue-rotate(180deg)!important;background:#fff!important}"
    "img,video,picture,canvas,iframe,embed,object{filter:invert(1) hue-rotate(180deg)!important}';d.append(s)})()";

static void add_script(WebKitUserContentManager *m, const char *js, const char *world, gboolean start, gboolean all) {
    WebKitUserContentInjectedFrames f = all ? WEBKIT_USER_CONTENT_INJECT_ALL_FRAMES : WEBKIT_USER_CONTENT_INJECT_TOP_FRAME;
    WebKitUserScriptInjectionTime w = start ? WEBKIT_USER_SCRIPT_INJECT_AT_DOCUMENT_START : WEBKIT_USER_SCRIPT_INJECT_AT_DOCUMENT_END;
    WebKitUserScript *s = world ? webkit_user_script_new_for_world(js, f, w, world, NULL, NULL)
                                : webkit_user_script_new(js, f, w, NULL, NULL);
    webkit_user_content_manager_add_script(m, s);
    webkit_user_script_unref(s);
}

static void run_js_in(WebKitWebView *v, const char *js, const char *world) {
    if (v) webkit_web_view_evaluate_javascript(v, js, -1, world, NULL, NULL, NULL, NULL);
}
static void run_js(const char *js) { run_js_in(B.cur ? B.cur->view : NULL, js, NULL); }

/* -------------------------------------------------------------- passwords */

/* Stored in the system keyring (GNOME Keyring, KWallet, ...) as items
 * tagged bolt.Password, like Search keeps them in the macOS keychain. */
static const SecretSchema PW_SCHEMA = {
    "bolt.Password", SECRET_SCHEMA_NONE,
    { { "host", SECRET_SCHEMA_ATTRIBUTE_STRING }, { "user", SECRET_SCHEMA_ATTRIBUTE_STRING }, { NULL, 0 } },
    0, 0, 0, 0, 0, 0, 0, 0
};

/* Runs in its own script world: the page can't see these functions, call
 * the message handler, or read the list of accounts. Offers saved accounts
 * under the field when it is clicked; never fills on its own. Reports a
 * sign-in when a form with a password is sent. */
static const char PW_JS[] =
    "(()=>{if(window.__bolt)return;window.__bolt=1;const P=m=>webkit.messageHandlers.boltpw.postMessage(m);let F,H;"
    "const pw=r=>r.querySelector('input[type=password]'),"
    "us=r=>r.querySelector('input[autocomplete~=username],input[type=email],input[name*=user i],input[name*=login i],"
    "input[name*=mail i],input[id*=user i],input[id*=login i],input[type=text],input:not([type])'),"
    "root=i=>i.form||(i.closest&&i.closest('form'))||document,hide=()=>{if(H){H.remove();H=null}};"
    "addEventListener('focusin',e=>{const i=e.target;if(!(i instanceof HTMLInputElement))return;const r=root(i);"
    "if(i.type=='password'||(pw(r)&&us(r)==i)){F=i;P('ask')}else hide()},true);"
    "window.__boltShow=L=>{hide();if(!F||!L.length)return;H=document.createElement('div');"
    "const s=H.attachShadow({mode:'closed'}),b=F.getBoundingClientRect();"
    "H.style.cssText='all:initial;position:absolute;z-index:2147483647;left:'+(b.left+scrollX)+'px;top:'+(b.bottom+scrollY+3)+'px';"
    "s.innerHTML='<style>div{font:14px system-ui,sans-serif;background:#fff;color:#111;border:1px solid #bbb;"
    "border-radius:8px;box-shadow:0 4px 18px #0003;min-width:220px;overflow:hidden}button{display:block;width:100%;"
    "text-align:left;font:inherit;padding:8px 12px;border:0;background:none;color:inherit;cursor:pointer}"
    "button:hover{background:#0001}small{display:block;padding:6px 12px 2px;opacity:.6}</style><div><small>Saved sign-ins</small></div>';"
    "const d=s.querySelector('div');L.forEach(u=>{const x=document.createElement('button');x.textContent=u||'(no user name)';"
    "x.onmousedown=e=>{e.preventDefault();if(e.isTrusted)P('fill\\t'+u)};d.append(x)});document.documentElement.append(H)};"
    "const set=(i,v)=>{if(!i)return;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,v);"
    "i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))};"
    "window.__boltFill=(u,p)=>{hide();if(!F)return;const r=root(F),pi=pw(r),ui=us(r);if(ui&&ui!=pi&&u)set(ui,u);set(pi||F,p)};"
    "const grab=r=>{const p=pw(r);if(!p||!p.value)return;const u=us(r);P('saw\\t'+(u&&u!=p?u.value:'')+'\\t'+p.value)};"
    "addEventListener('submit',e=>grab(e.target),true);"
    "addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('button,input[type=submit],[role=button]');if(b)grab(root(b))},true);"
    "addEventListener('keydown',e=>{if(e.key=='Enter'&&e.target.type=='password')grab(root(e.target));if(e.key=='Escape')hide()},true);"
    "addEventListener('scroll',hide,true)})()";

static void scripts_apply(void) {
    WebKitUserContentManager *ms[] = { B.ucm, B.ucm_nb };
    for (int i = 0; i < 2; i++) {
        WebKitUserContentManager *m = ms[i];
        webkit_user_content_manager_remove_all_scripts(m);
        add_script(m, PW_JS, "bolt", FALSE, FALSE);
        if (cfg_on("gpc", TRUE)) add_script(m, GPC_JS, NULL, TRUE, TRUE);
        if (cfg_on("backspace_back", FALSE)) add_script(m, BACK_JS, "bolt", TRUE, FALSE);
        if (cfg_on("darken", FALSE)) add_script(m, DARK_JS, "bolt", FALSE, FALSE);
    }
}

static void pw_forget(void) {
    if (PW.pass) memset(PW.pass, 0, strlen(PW.pass));
    g_free(PW.host); g_free(PW.user); g_free(PW.pass); g_free(PW.uri);
    memset(&PW, 0, sizeof PW);
}

static void on_pw_stored(GObject *s, GAsyncResult *r, gpointer d) {
    (void)s;
    GError *e = NULL;
    if (secret_password_store_finish(r, &e)) { if (d) panel_refresh("passwords"); else status("Password saved"); }
    else { status("Couldn't save: no system keyring found"); g_clear_error(&e); }
}

static void pw_store(const char *host, const char *user, const char *pass, gboolean quiet) {
    char *label = g_strdup_printf("%s%s%s (bolt)", user && *user ? user : "", user && *user ? " at " : "", host);
    secret_password_store(&PW_SCHEMA, SECRET_COLLECTION_DEFAULT, label, pass, NULL, on_pw_stored, GINT_TO_POINTER(quiet),
                          "host", host, "user", user ? user : "", NULL);
    g_free(label);
}

static void on_save_answer(int choice) {
    if (choice == 1 && PW.host) pw_store(PW.host, PW.user, PW.pass, FALSE);
    if (choice == 2 && PW.host) cfg_set_has("never_save", PW.host, TRUE);
    pw_forget();
}

static void on_pw_existing(GObject *s, GAsyncResult *r, gpointer d) {
    (void)s; (void)d;
    char *old = secret_password_lookup_finish(r, NULL);
    if (PW.host && !(old && !strcmp(old, PW.pass))) {
        char *q = g_strdup_printf(old ? "Update the saved password for %s%s%s?" : "Save the password for %s%s%s?",
                                  PW.user && *PW.user ? PW.user : "", PW.user && *PW.user ? " on " : "", PW.host);
        bar_show(q, old ? "Update" : "Save", "Never for this site", on_save_answer);
        g_free(q);
    } else pw_forget();
    if (old) secret_password_free(old);
}

/* The page moved on after a sign-in was sent: it probably worked. */
static void pw_maybe_offer(Tab *t) {
    if (!PW.host || PW.tab != t || !t->uri || !strcmp(t->uri, PW.uri)) return;
    if (g_get_monotonic_time() - PW.t > 60 * G_USEC_PER_SEC) { pw_forget(); return; }
    PW.tab = NULL;
    secret_password_lookup(&PW_SCHEMA, NULL, on_pw_existing, NULL, "host", PW.host, "user", PW.user, NULL);
}

static void on_pw_list(GObject *s, GAsyncResult *r, gpointer d) {
    (void)s;
    Tab *t = d;
    GList *items = secret_password_search_finish(r, NULL);
    if (items && tab_alive(t) && t->view) {
        GString *js = g_string_new("window.__boltShow([");
        for (GList *l = items; l; l = l->next) {
            GHashTable *a = secret_retrievable_get_attributes(l->data);
            jstr(js, g_hash_table_lookup(a, "user"));
            g_string_append_c(js, ',');
            g_hash_table_unref(a);
        }
        g_string_append(js, "])");
        run_js_in(t->view, js->str, "bolt");
        g_string_free(js, TRUE);
    }
    g_list_free_full(items, g_object_unref);
}

static void on_pw_fill(GObject *s, GAsyncResult *r, gpointer d) {
    (void)s;
    char **ctx = d;                             /* tab pointer as string, user */
    Tab *t = NULL;
    sscanf(ctx[0], "%p", (void **)&t);
    char *pass = secret_password_lookup_finish(r, NULL);
    if (pass && tab_alive(t) && t->view) {
        GString *js = g_string_new("window.__boltFill(");
        jstr(js, ctx[1]);
        g_string_append_c(js, ',');
        jstr(js, pass);
        g_string_append(js, ")");
        run_js_in(t->view, js->str, "bolt");
        memset(js->str, 0, js->len);
        g_string_free(js, TRUE);
    }
    if (pass) secret_password_free(pass);
    g_strfreev(ctx);
}

static void on_pw_msg(WebKitUserContentManager *m, JSCValue *v, gpointer d) {
    (void)m; (void)d;
    Tab *t = B.cur;
    if (!t || !t->view || !jsc_value_is_string(v)) return;
    char *msg = jsc_value_to_string(v), *host = host_of(t->uri);
    char **a = g_strsplit(msg, "\t", 3);
    if (!a[0]) { g_strfreev(a); g_free(msg); g_free(host); return; }
    if (host && !strcmp(a[0], "ask") && cfg_on("pw_fill", TRUE))
        secret_password_search(&PW_SCHEMA, SECRET_SEARCH_ALL, NULL, on_pw_list, t, "host", host, NULL);
    else if (host && !strcmp(a[0], "fill") && a[1]) {
        char **ctx = g_new0(char *, 3);
        ctx[0] = g_strdup_printf("%p", (void *)t);
        ctx[1] = g_strdup(a[1]);
        secret_password_lookup(&PW_SCHEMA, NULL, on_pw_fill, ctx, "host", host, "user", a[1], NULL);
    } else if (host && !strcmp(a[0], "saw") && a[1] && a[2] && *a[2] && !t->priv && keep_data() &&
               !cfg_has("never_save", host) && cfg_on("pw_offer", TRUE)) {
        pw_forget();
        PW.tab = t; PW.host = g_strdup(host); PW.user = g_strdup(a[1]); PW.pass = g_strdup(a[2]);
        PW.uri = g_strdup(t->uri); PW.t = g_get_monotonic_time();
    }
    if (a[0] && a[1] && a[2]) memset(a[2], 0, strlen(a[2]));
    memset(msg, 0, strlen(msg));
    g_strfreev(a); g_free(msg); g_free(host);
}

static gboolean clip_clear(gpointer d) {
    (void)d;
    GdkClipboard *c = gtk_widget_get_clipboard(GTK_WIDGET(B.win));
    if (gdk_clipboard_is_local(c)) gdk_clipboard_set_text(c, "");
    return G_SOURCE_REMOVE;
}

static void on_pw_copy(GObject *s, GAsyncResult *r, gpointer d) {
    (void)s; (void)d;
    char *pass = secret_password_lookup_finish(r, NULL);
    if (pass) {
        gdk_clipboard_set_text(gtk_widget_get_clipboard(GTK_WIDGET(B.win)), pass);
        secret_password_free(pass);
        status("Password copied. The clipboard is cleared in 30 s");
        g_timeout_add_seconds(30, clip_clear, NULL);
    } else status("Couldn't read the password from the keyring");
}

static void on_pw_cleared(GObject *s, GAsyncResult *r, gpointer d) {
    (void)s; (void)d;
    secret_password_clear_finish(r, NULL);
}

/* One CSV record; NULL at the end. Handles quotes and "" inside them. */
static GPtrArray *csv_record(const char **pp) {
    const char *p = *pp;
    while (*p == '\r' || *p == '\n') p++;
    if (!*p) return NULL;
    GPtrArray *f = g_ptr_array_new_with_free_func(g_free);
    GString *c = g_string_new(NULL);
    gboolean q = FALSE;
    for (;; p++) {
        if (q) {
            if (!*p) break;
            if (*p == '"' && p[1] == '"') { g_string_append_c(c, '"'); p++; }
            else if (*p == '"') q = FALSE;
            else g_string_append_c(c, *p);
        } else if (*p == '"') q = TRUE;
        else if (*p == ',') { g_ptr_array_add(f, g_string_free(c, FALSE)); c = g_string_new(NULL); }
        else if (!*p || *p == '\n' || *p == '\r') break;
        else g_string_append_c(c, *p);
    }
    g_ptr_array_add(f, g_string_free(c, FALSE));
    *pp = p;
    return f;
}

/* Passwords exported as CSV from Chrome, Brave, Edge, Firefox or Bitwarden. */
static void import_csv(GFile *file) {
    char *txt = NULL;
    if (!g_file_load_contents(file, NULL, &txt, NULL, NULL, NULL)) { status("Couldn't read that file"); return; }
    const char *p = txt;
    GPtrArray *head = csv_record(&p), *r;
    int cu = -1, cn = -1, cp = -1, n = 0;
    for (guint i = 0; head && i < head->len; i++) {
        char *h = g_ascii_strdown(head->pdata[i], -1);
        if (cu < 0 && (!strcmp(h, "url") || !strcmp(h, "origin") || !strcmp(h, "login_uri") || !strcmp(h, "website"))) cu = (int)i;
        if (cn < 0 && (!strcmp(h, "username") || !strcmp(h, "login") || !strcmp(h, "login_username") || !strcmp(h, "user"))) cn = (int)i;
        if (cp < 0 && (!strcmp(h, "password") || !strcmp(h, "login_password"))) cp = (int)i;
        g_free(h);
    }
    while (cu >= 0 && cp >= 0 && (r = csv_record(&p))) {
        if ((int)r->len > MAX(cu, cp) && *(char *)r->pdata[cp]) {
            const char *url = r->pdata[cu];
            char *host = strstr(url, "://") ? host_of(url) : g_strdup(url);
            if (host && *host) { pw_store(host, cn >= 0 && (int)r->len > cn ? r->pdata[cn] : "", r->pdata[cp], TRUE); n++; }
            g_free(host);
        }
        for (guint i = 0; i < r->len; i++) memset(r->pdata[i], 0, strlen(r->pdata[i]));
        g_ptr_array_unref(r);
    }
    if (head) g_ptr_array_unref(head);
    memset(txt, 0, strlen(txt));
    g_free(txt);
    char *m = cu < 0 || cp < 0 ? g_strdup("That isn't a password export (it needs url and password columns)")
                               : g_strdup_printf("Imported %d passwords. You can delete the CSV file now", n);
    status(m);
    g_free(m);
    panel_refresh("passwords");
}

/* -------------------------------------------------------------- ad block */

/* The built-in list: ad and tracker domains with their labels reversed
 * ("com.example.ads"), sorted, each starting with a byte of 128 + how many
 * characters it shares with the one before, then LZMA2-compressed. About
 * 220 KB for 43,000 domains. tools/gen-rules.py makes it. */
__asm__(".section .rodata.bolt_list,\"a\"\n"
        "bolt_list: .incbin \"" BOLT_LIST "\"\n"
        "bolt_list_end:\n"
        ".previous\n");
extern const unsigned char bolt_list[] __attribute__((visibility("hidden")));
extern const unsigned char bolt_list_end[] __attribute__((visibility("hidden")));

/* Hide ad slots that are left empty once their requests are blocked. */
static const char COSMETIC[] =
    "{\"trigger\":{\"url-filter\":\".*\"},\"action\":{\"type\":\"css-display-none\",\"selector\":\""
    "ins.adsbygoogle,.adsbygoogle,[id^='div-gpt-ad'],[id^='google_ads_'],[data-ad-slot],"
    ".ad-banner,.ad-container,iframe[src*='doubleclick.net'],iframe[src*='googlesyndication.com'],"
    "iframe[src*='adnxs.com'],iframe[src*='criteo.com'],iframe[src*='taboola.com'],"
    "iframe[src*='outbrain.com'],iframe[src*='rubiconproject.com'],iframe[src*='pubmatic.com'],"
    "iframe[src*='openx.net'],iframe[src*='casalemedia.com'],iframe[src*='adsrvr.org'],"
    "iframe[src*='amazon-adsystem.com'],iframe[src*='krxd.net'],iframe[src*='moatads.com']\"}}";

static void quit_when_done(void) {
    if (B.loop && B.pending == 0) g_main_loop_quit(B.loop);
}

static void on_removed(GObject *src, GAsyncResult *res, gpointer d) {
    (void)d;
    webkit_user_content_filter_store_remove_finish(WEBKIT_USER_CONTENT_FILTER_STORE(src), res, NULL);
    B.pending--;
    quit_when_done();
}

/* After a recompile, delete the compiled copies of older lists (~10 MB each). */
static void on_ids(GObject *src, GAsyncResult *res, gpointer d) {
    (void)d;
    WebKitUserContentFilterStore *store = WEBKIT_USER_CONTENT_FILTER_STORE(src);
    char **ids = webkit_user_content_filter_store_fetch_identifiers_finish(store, res);
    for (char **i = ids; i && *i; i++)
        if (strcmp(*i, B.filter_id)) {
            B.pending++;
            webkit_user_content_filter_store_remove(store, *i, NULL, on_removed, NULL);
        }
    g_strfreev(ids);
    B.pending--;
    quit_when_done();
}

/* Ad blocking on or off for every tab (Ctrl+, can switch it). */
static void apply_adblock(void) {
    gboolean on = B.filter && cfg_on("adblock", TRUE);
    if (on == B.filter_on) return;
    if (on) webkit_user_content_manager_add_filter(B.ucm, B.filter);
    else webkit_user_content_manager_remove_filter(B.ucm, B.filter);
    B.filter_on = on;
}

static void filter_ready(WebKitUserContentFilter *f) {
    if (B.loop) {                   /* --prepare: compiled and cached, done */
        if (f) webkit_user_content_filter_unref(f);
        else B.pending = -1000;     /* failed: exit code 1 */
        if (B.pending < 0) g_main_loop_quit(B.loop); else quit_when_done();
        return;
    }
    B.filter = f;
    apply_adblock();
    B.ready = TRUE;
    if (B.cur) tab_select(B.cur);   /* now pages may load */
}

static gboolean filter_none(gpointer d) { (void)d; filter_ready(NULL); return G_SOURCE_REMOVE; }

static void on_filter_saved(GObject *src, GAsyncResult *res, gpointer d) {
    (void)d;
    GError *err = NULL;
    WebKitUserContentFilterStore *store = WEBKIT_USER_CONTENT_FILTER_STORE(src);
    WebKitUserContentFilter *f = webkit_user_content_filter_store_save_finish(store, res, &err);
    if (err) { g_printerr("bolt: ad blocking off: %s\n", err->message); g_error_free(err); }
    if (f) { B.pending++; webkit_user_content_filter_store_fetch_identifiers(store, NULL, on_ids, NULL); }
    if (f && !B.loop) status("Ad blocker ready");
    filter_ready(f);
}

/* One blocking rule for a domain and all its subdomains. The domain is
 * checked first, so nothing from a list can break the JSON or the regex. */
static void add_rule(GString *j, const char *d, gsize n) {
    if (n < 3 || n > 253 || !memchr(d, '.', n)) return;
    for (gsize i = 0; i < n; i++)
        if (!g_ascii_isalnum(d[i]) && d[i] != '.' && d[i] != '-' && d[i] != '_') return;
    /* "[./]example\.com[:/]": the domain or any subdomain, where the host
     * ends. Without a group it compiles a fifth smaller than
     * "://([^/:]*\.)?example\.com[:/]" (7.8 MB, not 9.9). */
    g_string_append(j, "{\"trigger\":{\"url-filter\":\"[./]");
    for (gsize i = 0; i < n; i++)
        if (d[i] == '.') g_string_append(j, "\\\\.");
        else g_string_append_c(j, g_ascii_tolower(d[i]));
    g_string_append(j, "[:/]\"},\"action\":{\"type\":\"block\"}},");
}

/* Hosts file ("0.0.0.0 ads.example.com") or plain list of domains. */
static void add_hosts(GString *j, char *txt) {
    for (char *line = strtok(txt, "\n"); line; line = strtok(NULL, "\n")) {
        char *hash = strchr(line, '#');
        if (hash) *hash = 0;
        char **w = g_strsplit_set(line, " \t\r", -1);
        for (char **x = w; *x; x++) {
            if (!**x || strspn(*x, "0123456789.:") == strlen(*x) ||
                g_str_has_prefix(*x, "localhost") || !strcmp(*x, "broadcasthost")) continue;
            add_rule(j, *x, strlen(*x));
        }
        g_strfreev(w);
    }
}

/* tools/gen-rules.py made it: 4 bytes of size, then raw LZMA2. */
static GBytes *inflate_list(void) {
    const guint8 *in = bolt_list;
    size_t n = (size_t)(bolt_list_end - bolt_list), ip = 4, op = 0;
    if (n < 4) return NULL;
    size_t size = in[0] | in[1] << 8 | in[2] << 16 | (size_t)in[3] << 24;
    lzma_options_lzma o = { .dict_size = 1u << 19, .lc = 4, .pb = 0 };
    lzma_filter f[] = { { LZMA_FILTER_LZMA2, &o }, { LZMA_VLI_UNKNOWN, NULL } };
    guint8 *out = g_malloc(size);
    if (lzma_raw_buffer_decode(f, NULL, in, &ip, n, out, &op, size) != LZMA_OK || op != size) { g_free(out); return NULL; }
    return g_bytes_new_take(out, size);
}

/* Decode the built-in list (see above) into rules. */
static void add_builtin(GString *j) {
    GBytes *b = inflate_list();
    if (!b) return;
    gsize n;
    const char *p = g_bytes_get_data(b, &n), *end = p + n;
    char rev[256], dom[256];
    gsize len = 0;
    while (p < end) {                   /* entry: 128 + characters kept, then the rest */
        gsize keep = (unsigned char)*p++ - 128;
        const char *nl = p;
        while (nl < end && (signed char)*nl >= 0) nl++;
        if (keep > len || keep + (nl - p) > 253) break;
        memcpy(rev + keep, p, nl - p);
        len = keep + (nl - p);
        p = nl;
        gsize o = 0, e = len;           /* "com.example.ads" -> "ads.example.com" */
        while (e > 0) {
            gsize s0 = e;
            while (s0 > 0 && rev[s0 - 1] != '.') s0--;
            if (o) dom[o++] = '.';
            memcpy(dom + o, rev + s0, e - s0);
            o += e - s0;
            e = s0 ? s0 - 1 : 0;
        }
        add_rule(j, dom, o);
    }
    g_bytes_unref(b);
}

static GBytes *build_rules(void) {
    GString *j = g_string_sized_new(4400000);
    g_string_append_c(j, '[');
    if (B.rules_path) {
        char *txt = NULL; gsize len = 0;
        if (!g_file_get_contents(B.rules_path, &txt, &len, NULL)) {
            g_string_free(j, TRUE);
            return NULL;
        }
        if (*g_strchug(txt) == '[') {   /* already WebKit JSON: use as is */
            g_string_free(j, TRUE);
            return g_bytes_new_take(txt, strlen(txt));
        }
        add_hosts(j, txt);
        g_free(txt);
    } else add_builtin(j);
    g_string_append(j, COSMETIC);
    g_string_append_c(j, ']');
    return g_string_free_to_bytes(j);
}

static void on_filter_loaded(GObject *src, GAsyncResult *res, gpointer d) {
    (void)d;
    WebKitUserContentFilterStore *store = WEBKIT_USER_CONTENT_FILTER_STORE(src);
    WebKitUserContentFilter *f = webkit_user_content_filter_store_load_finish(store, res, NULL);
    if (f) { filter_ready(f); return; }          /* cache hit: precompiled bytecode */
    GBytes *bytes = build_rules();               /* cache miss: compile once */
    if (!bytes) { g_printerr("bolt: can't read %s, ad blocking is off\n", B.rules_path); filter_ready(NULL); return; }
    if (!B.loop) status("Setting up the ad blocker (first launch only)…");
    webkit_user_content_filter_store_save(store, B.filter_id, bytes, NULL, on_filter_saved, NULL);
    g_bytes_unref(bytes);
}

static void setup_adblock(void) {
    if (B.no_adblock) {
        g_idle_add_full(G_PRIORITY_HIGH, filter_none, NULL, NULL);
        return;
    }
    const char *env = g_getenv("BOLT_RULES");
    GStatBuf st;
    if (env && *env) {
        B.rules_path = g_strdup(env);
        if (g_stat(env, &st) != 0) st.st_mtime = st.st_size = 0;
        g_snprintf(B.filter_id, sizeof B.filter_id, "b2-file-%lld-%lld",
                   (long long)st.st_mtime, (long long)st.st_size);
    } else {    /* the built-in list: its checksum names the compiled copy */
        char *sum = g_compute_checksum_for_data(G_CHECKSUM_MD5, bolt_list, bolt_list_end - bolt_list);
        g_snprintf(B.filter_id, sizeof B.filter_id, "b2-%.16s", sum);   /* b2: rule form */
        g_free(sum);
    }
    char *dir = g_build_filename(g_get_user_cache_dir(), "bolt", "filters", NULL);
    WebKitUserContentFilterStore *store = webkit_user_content_filter_store_new(dir);
    g_free(dir);
    webkit_user_content_filter_store_load(store, B.filter_id, NULL, on_filter_loaded, NULL);
    g_object_unref(store);
}

/* -------------------------------------------------------------- downloads */

static void dl_started(Dl *x) {
    char *base = g_path_get_basename(x->path);
    char *m = g_strdup_printf("Downloading %s. Ctrl+Shift+J shows downloads", base);
    status(m);
    g_free(m); g_free(base);
    panel_refresh("downloads");
}

static char *dl_dir(void) {
    char *d = cfg_get("dl_dir", "");
    if (*d && g_file_test(d, G_FILE_TEST_IS_DIR)) return d;
    g_free(d);
    const char *x = g_get_user_special_dir(G_USER_DIRECTORY_DOWNLOAD);
    return g_strdup(x ? x : g_get_home_dir());
}

static void on_dl_chosen(GObject *src, GAsyncResult *r, gpointer p) {
    Dl *x = p;
    GFile *f = gtk_file_dialog_save_finish(GTK_FILE_DIALOG(src), r, NULL);
    if (f && x->d) {
        x->path = g_file_get_path(f);
        webkit_download_set_allow_overwrite(x->d, TRUE);   /* the dialog asked already */
        webkit_download_set_destination(x->d, x->path);
        dl_started(x);
    } else if (x->d) webkit_download_cancel(x->d);
    if (f) g_object_unref(f);
}

static gboolean on_dl_dest(WebKitDownload *d, const char *name, Dl *x) {
    char *dir = dl_dir(), *base = g_path_get_basename(name && *name ? name : "download");
    if (cfg_on("dl_ask", FALSE)) {          /* where to save it: ask (the download waits) */
        GtkFileDialog *fd = gtk_file_dialog_new();
        GFile *df = g_file_new_for_path(dir);
        gtk_file_dialog_set_initial_folder(fd, df);
        gtk_file_dialog_set_initial_name(fd, base);
        gtk_file_dialog_save(fd, B.win, NULL, on_dl_chosen, x);
        g_object_unref(df); g_object_unref(fd); g_free(dir); g_free(base);
        return TRUE;
    }
    char *path = g_build_filename(dir, base, NULL);
    for (int i = 1; g_file_test(path, G_FILE_TEST_EXISTS) && i < 1000; i++) {
        g_free(path);
        char *n = g_strdup_printf("%d-%s", i, base);
        path = g_build_filename(dir, n, NULL);
        g_free(n);
    }
    webkit_download_set_destination(d, path);
    x->path = path;
    dl_started(x);
    g_free(base); g_free(dir);
    return TRUE;
}

static void on_dl_progress(WebKitDownload *d, GParamSpec *ps, Dl *x) {
    (void)ps;
    x->progress = webkit_download_get_estimated_progress(d);
    panel_refresh("downloads");
}

static void on_dl_failed(WebKitDownload *d, GError *e, Dl *x) { (void)d; (void)e; x->state = 2; }

static void on_dl_done(WebKitDownload *d, Dl *x) {
    (void)d;
    if (x->state == 0) x->state = 1;
    char *b = x->path ? g_path_get_basename(x->path) : g_strdup("file");
    char *m = g_strdup_printf(x->state == 1 ? "Downloaded %s" : "Download of %s stopped", b);
    status(m);
    g_free(m); g_free(b);
    if (x->state == 1 && x->path && keep_data()) {
        char *f = data_file("downloads");
        FILE *fp = fopen(f, "a");
        if (fp) { fprintf(fp, "%lld\t%s\t%s\n", (long long)(g_get_real_time() / G_USEC_PER_SEC), x->path, x->uri); fclose(fp); }
        g_free(f);
    }
    g_clear_object(&x->d);
    panel_refresh("downloads");
}

static void on_download(WebKitNetworkSession *s, WebKitDownload *d, gpointer u) {
    (void)s; (void)u;
    Dl *x = g_new0(Dl, 1);
    x->d = g_object_ref(d);
    x->uri = g_strdup(webkit_uri_request_get_uri(webkit_download_get_request(d)));
    clean_line(x->uri);
    g_ptr_array_add(B.dls, x);
    g_signal_connect(d, "decide-destination", G_CALLBACK(on_dl_dest), x);
    g_signal_connect(d, "notify::estimated-progress", G_CALLBACK(on_dl_progress), x);
    g_signal_connect(d, "failed", G_CALLBACK(on_dl_failed), x);
    g_signal_connect(d, "finished", G_CALLBACK(on_dl_done), x);
}

/* ------------------------------------------------------------- web views */

/* Takes a widget out of whatever holds it (we keep our own reference). */
static void detach(GtkWidget *w) {
    GtkWidget *p = w ? gtk_widget_get_parent(w) : NULL;
    if (!p) return;
    if (GTK_IS_STACK(p)) gtk_stack_remove(GTK_STACK(p), w);
    else if (GTK_IS_PANED(p)) {
        if (gtk_paned_get_start_child(GTK_PANED(p)) == w) gtk_paned_set_start_child(GTK_PANED(p), NULL);
        else gtk_paned_set_end_child(GTK_PANED(p), NULL);
    } else if (GTK_IS_WINDOW(p)) gtk_window_set_child(GTK_WINDOW(p), NULL);
    else if (GTK_IS_BOX(p)) gtk_box_remove(GTK_BOX(p), w);
    else if (GTK_IS_GRID(p)) gtk_grid_remove(GTK_GRID(p), w);
}

/* "Otters - Wikipedia" → "Otters": the site's name after the last dash or bar. */
static char *tidy(const char *s) {
    static const char *const seps[] = { " - ", " | ", " \xe2\x80\x94 ", " \xc2\xb7 ", " \xe2\x80\x93 ", NULL };
    const char *cut = NULL;
    for (const char *const *p = seps; *p; p++)
        for (const char *x = strstr(s, *p); x; x = strstr(x + 1, *p)) if (x > cut) cut = x;
    return cut && cut - s >= 6 && strlen(cut) <= 40 ? g_strndup(s, (gsize)(cut - s)) : NULL;
}

/* Sleeping tabs (unloaded) look fainter. */
static void tab_dim(Tab *t) {
    if (!t->view && t->uri && *t->uri && cfg_on("dim_sleeping", TRUE)) gtk_widget_add_css_class(t->btn, "asleep");
    else gtk_widget_remove_css_class(t->btn, "asleep");
}

static void tab_label(Tab *t) {
    const char *s = t->title && *t->title ? t->title : t->uri && *t->uri ? t->uri : "New tab";
    char *tidied = t->title && cfg_on("tidy_titles", FALSE) ? tidy(t->title) : NULL;
    /* The site's letter: the whole of a pin, the mark before a tab's title. */
    char *h = host_of(t->uri);
    const char *src = h ? h : s;
    if (h && !g_hostname_is_ip_address(h)) {    /* the site's name: wikipedia in en.wikipedia.org, bbc in bbc.co.uk */
        char **l = g_strsplit(h, ".", -1);
        int n = (int)g_strv_length(l), k = n - 2;
        if (n >= 3 && strlen(l[n - 1]) == 2 && strlen(l[n - 2]) <= 3) k = n - 3;
        for (int i = 0; i < k; i++) src += strlen(l[i]) + 1;
        g_strfreev(l);
    }
    char letter[8] = { 0 };
    g_unichar_to_utf8(g_unichar_toupper(g_utf8_get_char_validated(src, -1) > 0 ? g_utf8_get_char(src) : '?'), letter);
    gtk_label_set_text(GTK_LABEL(t->mark), letter);
    gtk_widget_set_visible(t->mark, !t->pinned && (h || B.narrow));
    gtk_widget_set_visible(t->lbl, t->pinned || !B.narrow);
    g_free(h);
    gtk_label_set_text(GTK_LABEL(t->lbl), t->pinned ? letter : tidied ? tidied : s);
    gtk_widget_set_tooltip_text(t->btn, t->priv ? "Private tab" : s);
    g_free(tidied);
}

static void on_uri(WebKitWebView *v, GParamSpec *ps, Tab *t) {
    if (t->unloaded) return;            /* the empty page that starts the engine */
    (void)ps;
    g_free(t->uri);
    t->uri = g_strdup(webkit_web_view_get_uri(v));
    if (t == B.cur && !url_focused())
        gtk_editable_set_text(GTK_EDITABLE(B.url), t->uri ? t->uri : "");
    tab_label(t);
    pw_maybe_offer(t);
    save_soon();
}

static void on_title(WebKitWebView *v, GParamSpec *ps, Tab *t) {
    if (t->unloaded) return;            /* the empty page that starts the engine */
    (void)ps;
    g_free(t->title);
    t->title = g_strdup(webkit_web_view_get_title(v));
    tab_label(t);
    if (t->hist_pending && t->title && *t->title) { t->hist_pending = FALSE; history_add(t); }
    if (t == B.cur) gtk_window_set_title(B.win, t->title && *t->title ? t->title : "bolt");
    save_soon();
}

static void on_progress(WebKitWebView *v, GParamSpec *ps, Tab *t) {
    (void)ps;
    if (t->unloaded) return;
    double p = webkit_web_view_get_estimated_load_progress(v);
    if (p < 1.0) gtk_widget_add_css_class(t->btn, "loading"); else gtk_widget_remove_css_class(t->btn, "loading");
    if (t != B.cur) return;
    gtk_entry_set_progress_fraction(B.url, p >= 1.0 ? 0.0 : p);
    if (B.loadline) {
        gtk_widget_set_visible(B.loadline, p < 1.0);
        gtk_progress_bar_set_fraction(GTK_PROGRESS_BAR(B.loadline), p);
    }
}

static WebKitWebView *view_new(Tab *t, WebKitWebView *related);
static void view_drop(Tab *t);

/* The page engine for an allowed (ad blocking off) site differs from the
 * normal one; on crossing between them, switch engines and load again. */
static gboolean view_swap(gpointer d) {
    Tab *t = d;
    if (!tab_alive(t) || t->floating) return G_SOURCE_REMOVE;
    view_drop(t);
    if (t == B.cur || (B.cur && t == B.cur->partner)) tab_select(B.cur);
    return G_SOURCE_REMOVE;
}

static void on_load(WebKitWebView *v, WebKitLoadEvent ev, Tab *t) {
    if (t->unloaded) return;            /* the empty page that starts the engine */
    if (ev == WEBKIT_LOAD_STARTED) {
        if (t->hist_pending) { t->hist_pending = FALSE; history_add(t); }
        char *h = host_of(webkit_web_view_get_uri(v));
        if (h && cfg_has("noblock_sites", h) != t->noblock) {
            g_free(t->uri);
            t->uri = g_strdup(webkit_web_view_get_uri(v));
            webkit_web_view_stop_loading(v);
            g_idle_add(view_swap, t);
        }
        g_free(h);
        return;
    }
    if (ev == WEBKIT_LOAD_COMMITTED) g_clear_pointer(&t->fallback, g_free);   /* https worked */
    if (ev != WEBKIT_LOAD_FINISHED) return;
    trim_soon();
    if (B.bench) { g_print("%.1f\n", (double)(g_get_monotonic_time() - B.t0) / 1000.0); exit(0); }
    const char *title = webkit_web_view_get_title(v);
    if (title && *title) history_add(t);
    else t->hist_pending = TRUE;                /* the title often comes just after */
}

/* Give memory freed while a page was drawn back to the system, once the
 * page has settled, instead of keeping it in malloc's free lists: 4-11 MB.
 * (Tuning malloc at startup saved the same but slowed launch by ~20 ms.) */
static guint trim_id;
static gboolean trim_now(gpointer d) { (void)d; trim_id = 0; malloc_trim(0); return G_SOURCE_REMOVE; }
static void trim_soon(void) { if (!trim_id) trim_id = g_timeout_add_seconds(3, trim_now, NULL); }

/* target=_blank and window.open (after a click): a new tab next to this one. */
static GtkWidget *on_create(WebKitWebView *v, WebKitNavigationAction *a, Tab *t) {
    (void)a;
    Tab *n = tab_new("", NULL, t->priv, TRUE);
    view_new(n, v);
    tab_select(n);
    return GTK_WIDGET(n->view);
}

/* https didn't answer: go back to the plain address, and remember the site. */
static gboolean on_fail(WebKitWebView *v, WebKitLoadEvent ev, const char *uri, GError *e, Tab *t) {
    (void)ev; (void)uri;
    if (!t->fallback || g_error_matches(e, WEBKIT_NETWORK_ERROR, WEBKIT_NETWORK_ERROR_CANCELLED)) return FALSE;
    char *f = t->fallback;
    t->fallback = NULL;
    char *h = host_of(f);
    if (h) g_hash_table_add(B.http_ok, h);
    webkit_web_view_load_uri(v, f);
    g_free(f);
    return TRUE;
}

/* An http link: try https first (Search does too), unless the site had none. */
static char *https_first(const char *uri) {
    if (!g_str_has_prefix(uri, "http://") || !cfg_on("https_first", TRUE)) return NULL;
    char *h = host_of(uri);
    gboolean local = !h || !strchr(h, '.') || g_hostname_is_ip_address(h) || g_str_has_suffix(h, ".local") ||
                     g_str_has_suffix(h, ".test") || g_str_has_suffix(h, ".localhost") || g_hash_table_contains(B.http_ok, h);
    g_free(h);
    return local ? NULL : g_strconcat("https://", uri + 7, NULL);
}

static gboolean same_site(const char *a, const char *b) {
    char *x = host_of(a), *y = host_of(b);
    gboolean r = x && y && !strcmp(x, y);
    g_free(x); g_free(y);
    return r;
}

static void load_tab(Tab *t, const char *uri) {
    g_free(t->uri);
    t->uri = g_strdup(uri);
    if (!t->view) tab_select(t);
    else webkit_web_view_load_uri(t->view, uri);
}

/* Links. Middle-click or Ctrl+click: a background tab. Shift+click: peek.
 * Alt+click: beside this page, in split view. Click trackers are dropped. */
static gboolean on_policy(WebKitWebView *v, WebKitPolicyDecision *d, WebKitPolicyDecisionType type, Tab *t) {
    if (type != WEBKIT_POLICY_DECISION_TYPE_NAVIGATION_ACTION) return FALSE;
    WebKitNavigationAction *a = webkit_navigation_policy_decision_get_navigation_action(
        WEBKIT_NAVIGATION_POLICY_DECISION(d));
    WebKitNavigationType nt = webkit_navigation_action_get_navigation_type(a);
    const char *uri = webkit_uri_request_get_uri(webkit_navigation_action_get_request(a));
    char *clean = nt == WEBKIT_NAVIGATION_TYPE_LINK_CLICKED || nt == WEBKIT_NAVIGATION_TYPE_OTHER
                  ? (cfg_on("strip_trackers", TRUE) ? strip_trackers(uri) : NULL) : NULL;
    if (clean) uri = clean;
    if (nt != WEBKIT_NAVIGATION_TYPE_LINK_CLICKED) {
        if (clean) { webkit_policy_decision_ignore(d); load_tab(t, clean); g_free(clean); return TRUE; }
        return FALSE;
    }
    guint mods = webkit_navigation_action_get_modifiers(a), button = webkit_navigation_action_get_mouse_button(a);
    char *peek = cfg_get("peek", "shift");
    guint pm = !strcmp(peek, "alt") ? GDK_ALT_MASK : !strcmp(peek, "shift") ? GDK_SHIFT_MASK : 0;
    g_free(peek);
    gboolean handled = TRUE;
    if (pm && (mods & pm) && !(mods & GDK_CONTROL_MASK) && button == 1) {
        B.sheet_peek = TRUE;
        sheet_open(uri, TRUE);
    } else if (pm != GDK_ALT_MASK && (mods & GDK_ALT_MASK) && !(mods & GDK_CONTROL_MASK) && button == 1 &&
               cfg_on("alt_split", TRUE)) {
        Tab *n = tab_new(uri, NULL, t->priv, TRUE);
        split_with(t, n);
    } else if (button == 2 || (mods & GDK_CONTROL_MASK)) {
        Tab *n = tab_new(uri, NULL, t->priv, TRUE);
        if (!cfg_on("lazy_bg", TRUE)) ensure_view(n);   /* else it loads when you go to it */
        tabs_sync();
        save_soon();
    } else if (t->pinned && cfg_on("pin_links_tab", FALSE) && !same_site(uri, t->uri)) {
        Tab *n = tab_new(uri, NULL, t->priv, TRUE);     /* a pin keeps its own page */
        tabs_sync();
        tab_select(n);
    } else {
        char *up = https_first(uri);
        handled = up || clean;
        if (handled) {
            webkit_policy_decision_ignore(d);
            if (up) { g_free(t->fallback); t->fallback = g_strdup(uri); }
            webkit_web_view_load_uri(v, up ? up : uri);
        }
        g_free(up); g_free(clean);
        return handled;
    }
    webkit_policy_decision_ignore(d);
    g_free(clean);
    return TRUE;
}

/* Sites asking for notifications, location, camera or microphone. */
static void on_perm_answer(int c) {
    if (!B.perm) return;
    if (c == 1) webkit_permission_request_allow(B.perm); else webkit_permission_request_deny(B.perm);
    g_clear_object(&B.perm);
}
static gboolean on_permission(WebKitWebView *v, WebKitPermissionRequest *r, Tab *t) {
    (void)v;
    gboolean note = WEBKIT_IS_NOTIFICATION_PERMISSION_REQUEST(r);
    const char *what = note ? "send you notifications"
        : WEBKIT_IS_GEOLOCATION_PERMISSION_REQUEST(r) ? "know your location"
        : WEBKIT_IS_USER_MEDIA_PERMISSION_REQUEST(r) ? "use your camera or microphone" : NULL;
    char *mode = cfg_get(note ? "notify" : "perm", note ? "off" : "ask"), *h = host_of(t->uri);
    if (!what || strcmp(mode, "ask") || t != B.cur || !h) webkit_permission_request_deny(r);
    else {
        char *q = g_strdup_printf("%s wants to %s", h, what);
        bar_show(q, "Allow", "Don't allow", on_perm_answer);    /* denies one still waiting */
        B.perm = g_object_ref(r);
        g_free(q);
    }
    g_free(mode); g_free(h);
    return TRUE;
}

/* Pointer on a link: look its site up now, so the click doesn't wait for DNS. */
static void on_hover(WebKitWebView *v, WebKitHitTestResult *h, guint mods, Tab *t) {
    (void)v; (void)mods;
    static char *last;
    if (t->priv || !webkit_hit_test_result_context_is_link(h)) return;
    char *host = host_of(webkit_hit_test_result_get_link_uri(h));
    if (host && g_strcmp0(host, last)) {
        webkit_network_session_prefetch_dns(net(), host);
        g_free(last);
        last = host;
    } else g_free(host);
}

/* A floating video fills its own window instead of the screen. */
static gboolean on_fullscreen(WebKitWebView *v, Tab *t) { (void)v; return t->floating != NULL; }

/* Clicking into the other side of a split makes it the current tab. */
static void on_view_focus(GtkEventControllerFocus *c, Tab *t) {
    (void)c;
    if (t != B.cur && B.cur && B.cur->partner == t) tab_select(t);
}

static WebKitNetworkSession *priv_session(void) {
    if (!B.ns_priv) {
        B.ns_priv = webkit_network_session_new_ephemeral();
        webkit_cookie_manager_set_accept_policy(webkit_network_session_get_cookie_manager(B.ns_priv),
                                                WEBKIT_COOKIE_POLICY_ACCEPT_NO_THIRD_PARTY);
        g_signal_connect(B.ns_priv, "download-started", G_CALLBACK(on_download), NULL);
    }
    return B.ns_priv;
}

/* WebKit starts its network process (~23 MB) as soon as a session exists,
 * so the session is made at the first thing that needs it: a page engine,
 * a panel, or a key typed in the field (as Search does). A blank window is
 * then one process. Cookies and the HTTP cache persist (revisits load from
 * disk, logins survive); private windows and tabs keep nothing. */
static void cookies_apply(void);
static WebKitNetworkSession *net(void) {
    if (B.ns) return B.ns;
    if (keep_data()) {
        char *c = g_build_filename(g_get_user_cache_dir(), "bolt", B.profile ? "profiles" : NULL, B.profile, NULL);
        B.ns = webkit_network_session_new(B.datadir, c);
        g_free(c);
    } else B.ns = webkit_network_session_new_ephemeral();
    cookies_apply();
    /* No tracking-prevention database: third-party cookies are off and tracker
     * domains are blocked outright, and it grows with every site visited. */
    webkit_network_session_set_itp_enabled(B.ns, FALSE);
    g_signal_connect(B.ns, "download-started", G_CALLBACK(on_download), NULL);
    return B.ns;
}

/* See main(): GTK has read GDK_DEBUG; don't pass it on to page processes. */
static void egl_restore(void) {
    if (!B.egl_hidden) return;
    g_unsetenv("GDK_DEBUG");
    B.egl_hidden = FALSE;
}

/* A page process crashed or went over its memory limit: load the page again
 * (WebKit starts a fresh process). Tabs sharing the process all get this. */
static void on_crash(WebKitWebView *v, WebKitWebProcessTerminationReason r, Tab *t) {
    if (r == WEBKIT_WEB_PROCESS_TERMINATED_BY_API) return;
    gint64 now = g_get_monotonic_time();
    if (t->crashed && now - t->crashed < 30 * G_USEC_PER_SEC) {  /* again: don't loop */
        status("This page keeps crashing. Ctrl+R to try again");
        return;
    }
    t->crashed = now;
    status(r == WEBKIT_WEB_PROCESS_EXCEEDED_MEMORY_LIMIT ? "A page used too much memory and was reloaded"
                                                         : "A page stopped working and was reloaded");
    webkit_web_view_reload(v);
}

static WebKitWebView *view_new(Tab *t, WebKitWebView *related) {
    char *h = host_of(t->uri);
    t->noblock = !related && h && cfg_has("noblock_sites", h);
    g_free(h);
    WebKitUserContentManager *m = t->noblock ? B.ucm_nb : B.ucm;
    egl_restore();
    if (related)
        t->view = WEBKIT_WEB_VIEW(g_object_new(WEBKIT_TYPE_WEB_VIEW, "related-view", related,
            "settings", B.settings, "user-content-manager", m, "website-policies", B.pol, NULL));
    else
        t->view = WEBKIT_WEB_VIEW(g_object_new(WEBKIT_TYPE_WEB_VIEW, "settings", B.settings,
            "user-content-manager", m, "website-policies", B.pol, "web-context", B.ctx,
            "network-session", t->priv && !B.private_mode ? priv_session() : net(), NULL));
    g_object_ref_sink(t->view);
    gtk_widget_set_vexpand(GTK_WIDGET(t->view), TRUE);
    gtk_widget_set_hexpand(GTK_WIDGET(t->view), TRUE);
    g_signal_connect(t->view, "notify::uri", G_CALLBACK(on_uri), t);
    g_signal_connect(t->view, "notify::title", G_CALLBACK(on_title), t);
    g_signal_connect(t->view, "notify::estimated-load-progress", G_CALLBACK(on_progress), t);
    g_signal_connect(t->view, "load-changed", G_CALLBACK(on_load), t);
    g_signal_connect(t->view, "create", G_CALLBACK(on_create), t);
    g_signal_connect(t->view, "decide-policy", G_CALLBACK(on_policy), t);
    g_signal_connect(t->view, "enter-fullscreen", G_CALLBACK(on_fullscreen), t);
    g_signal_connect(t->view, "web-process-terminated", G_CALLBACK(on_crash), t);
    g_signal_connect(t->view, "load-failed", G_CALLBACK(on_fail), t);
    g_signal_connect(t->view, "mouse-target-changed", G_CALLBACK(on_hover), t);
    g_signal_connect(t->view, "permission-request", G_CALLBACK(on_permission), t);
    int zoom = cfg_int("zoom", 100);
    if (zoom != 100) webkit_web_view_set_zoom_level(t->view, zoom / 100.0);
    tab_dim(t);
    GtkEventController *fc = gtk_event_controller_focus_new();
    g_signal_connect(fc, "enter", G_CALLBACK(on_view_focus), t);
    gtk_widget_add_controller(GTK_WIDGET(t->view), fc);
    return t->view;
}

/* Unload a page engine; the tab stays, and reloads when shown. */
static void view_drop(Tab *t) {
    if (!t->view) return;
    detach(GTK_WIDGET(t->view));
    g_clear_object(&t->view);
    tab_dim(t);
    trim_soon();
}

/* ------------------------------------------------------------------ tabs */

static void tab_close(Tab *t);
static void pin_toggle(Tab *t);
/* Ctrl+T and "+ New tab": at the end or next to this one, private if so set. */
static void new_tab(gboolean priv) {
    char *pos = cfg_get("newtab_pos", "end");
    Tab *t = tab_new("", NULL, priv || cfg_on("newtab_private", FALSE), !strcmp(pos, "next"));
    g_free(pos);
    tabs_sync();
    tab_select(t);
    focus_url();
}
static void on_newtab_click(GtkButton *b, gpointer d) { (void)b; (void)d; new_tab(FALSE); }
static void on_tab_click(GtkButton *b, Tab *t) {
    (void)b;
    if (t == B.cur && !B.top && cfg_on("click_edit", TRUE)) { focus_url(); return; }   /* as in Search: the row becomes the field */
    tab_select(t);
}
static void on_tab_middle(GtkGestureClick *g, int n, double x, double y, Tab *t) {
    (void)g; (void)n; (void)x; (void)y;
    tab_close(t);
}
static void on_tab_right(GtkGestureClick *g, int n, double x, double y, Tab *t) {
    (void)g; (void)n; (void)x; (void)y;
    pin_toggle(t);
}

/* Drag a tab onto the page to see both side by side. */
static GdkContentProvider *on_tab_drag(GtkDragSource *s, double x, double y, Tab *t) {
    (void)s; (void)x; (void)y;
    char buf[40];
    g_snprintf(buf, sizeof buf, "bolt-tab:%p", (void *)t);
    return gdk_content_provider_new_typed(G_TYPE_STRING, buf);
}

static guint tab_index(Tab *t) {
    guint i = 0;
    while (i < B.tabs->len && B.tabs->pdata[i] != t) i++;
    return i;
}

static Tab *tab_new(const char *uri, const char *title, gboolean priv, gboolean after_cur) {
    Tab *t = g_new0(Tab, 1);
    t->uri = g_strdup(uri ? uri : "");
    t->title = title && *title ? g_strdup(title) : NULL;
    t->priv = priv || B.private_mode;
    t->space = B.space;
    t->lbl = gtk_label_new(NULL);
    gtk_label_set_ellipsize(GTK_LABEL(t->lbl), PANGO_ELLIPSIZE_END);
    gtk_label_set_xalign(GTK_LABEL(t->lbl), 0);
    gtk_label_set_width_chars(GTK_LABEL(t->lbl), 1);
    gtk_label_set_max_width_chars(GTK_LABEL(t->lbl), 24);
    t->mark = gtk_label_new(NULL);
    gtk_widget_add_css_class(t->mark, "mark");
    gtk_widget_set_valign(t->mark, GTK_ALIGN_CENTER);
    GtkWidget *row = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 8);
    gtk_box_append(GTK_BOX(row), t->mark);
    gtk_box_append(GTK_BOX(row), t->lbl);
    gtk_widget_set_halign(t->lbl, GTK_ALIGN_START);
    t->btn = g_object_ref_sink(gtk_button_new());
    gtk_button_set_child(GTK_BUTTON(t->btn), row);
    gtk_widget_add_css_class(t->btn, "tab");
    gtk_widget_set_focusable(t->btn, FALSE);
    if (priv && !B.private_mode) gtk_widget_add_css_class(t->btn, "private");
    g_signal_connect(t->btn, "clicked", G_CALLBACK(on_tab_click), t);
    GtkGesture *mid = gtk_gesture_click_new();
    gtk_gesture_single_set_button(GTK_GESTURE_SINGLE(mid), 2);
    g_signal_connect(mid, "released", G_CALLBACK(on_tab_middle), t);
    gtk_widget_add_controller(t->btn, GTK_EVENT_CONTROLLER(mid));
    GtkGesture *right = gtk_gesture_click_new();
    gtk_gesture_single_set_button(GTK_GESTURE_SINGLE(right), 3);
    g_signal_connect(right, "released", G_CALLBACK(on_tab_right), t);
    gtk_widget_add_controller(t->btn, GTK_EVENT_CONTROLLER(right));
    GtkDragSource *drag = gtk_drag_source_new();
    g_signal_connect(drag, "prepare", G_CALLBACK(on_tab_drag), t);
    gtk_widget_add_controller(t->btn, GTK_EVENT_CONTROLLER(drag));
    tab_label(t);

    guint at = B.tabs->len;
    if (after_cur && B.cur) {
        at = tab_index(B.cur) + 1;
        /* tabs opened from one page stay in the order they were opened */
        while (at < B.tabs->len && ((Tab *)B.tabs->pdata[at])->used == 0) at++;
    }
    g_ptr_array_insert(B.tabs, (int)at, t);
    return t;
}

static gboolean tab_shown(Tab *t) {
    return t->space == B.space && (!B.switching || !B.filter_text || !*B.filter_text ||
                                   contains_ci(t->title, B.filter_text) || contains_ci(t->uri, B.filter_text));
}

/* Tabs of this space in the order they are drawn: pins first. */
static GPtrArray *tabs_drawn(void) {
    GPtrArray *a = g_ptr_array_new();
    for (int pass = 0; pass < 2; pass++)
        for (guint i = 0; i < B.tabs->len; i++) {
            Tab *t = B.tabs->pdata[i];
            if (t->pinned == !pass && tab_shown(t)) g_ptr_array_add(a, t);
        }
    return a;
}

static void space_label(void) {
    char *names = cfg_get("space_names", ""), **n = g_strsplit(names, ",", 9);
    gboolean other = B.space != 0 || *names;
    for (guint i = 0; i < B.tabs->len && !other; i++) other = ((Tab *)B.tabs->pdata[i])->space != 0;
    guint k = g_strv_length(n);
    char *name = (guint)B.space < k && *g_strstrip(n[B.space]) ? g_strdup(n[B.space])
                                                               : g_strdup_printf("Space %d", B.space + 1);
    char *s = B.profile ? g_strdup_printf("%s · %s", B.profile, name) : g_strdup(name);
    gtk_label_set_text(GTK_LABEL(B.spacelbl), s);
    gtk_widget_set_visible(B.spacelbl, other || B.profile);
    g_free(s); g_free(name); g_strfreev(n); g_free(names);
}

/* Put every tab button where it belongs: pins in the grid, the rest in the
 * list, only this space's tabs visible. */
static void tabs_sync(void) {
    if (!B.tabbox) return;
    /* Only buttons out of place move: with hundreds of tabs, taking them all
     * out and putting them back cost ~50 ms a new tab; this is ~1 ms. */
    int np = 0, per_row = B.top ? 100 : B.narrow ? 1 : 4;
    GtkWidget *prev = NULL;                     /* the last button placed in the list */
    for (guint i = 0; i < B.tabs->len; i++) {
        Tab *t = B.tabs->pdata[i];
        gboolean show = tab_shown(t);
        GtkWidget *bt = t->btn, *p = gtk_widget_get_parent(bt);
        if (t->pinned && show) {
            int c = np % per_row, r = np / per_row, oc = -1, orow = -1;
            np++;
            if (p == B.pins) gtk_grid_query_child(GTK_GRID(B.pins), bt, &oc, &orow, NULL, NULL);
            if (oc != c || orow != r) { detach(bt); gtk_grid_attach(GTK_GRID(B.pins), bt, c, r, 1, 1); }
        } else if (t->pinned) detach(bt);
        else {
            if (p != B.tabbox) { detach(bt); gtk_box_insert_child_after(GTK_BOX(B.tabbox), bt, prev); }
            else if (gtk_widget_get_prev_sibling(bt) != prev) gtk_box_reorder_child_after(GTK_BOX(B.tabbox), bt, prev);
            prev = bt;
        }
        gtk_widget_set_visible(bt, show);
        if (t->partner) gtk_widget_add_css_class(t->btn, "split");
        else gtk_widget_remove_css_class(t->btn, "split");
        if (t->pinned) gtk_widget_add_css_class(t->btn, "pin");
        else gtk_widget_remove_css_class(t->btn, "pin");
        gtk_widget_set_halign(gtk_widget_get_parent(t->lbl), t->pinned || B.narrow ? GTK_ALIGN_CENTER : GTK_ALIGN_FILL);
        tab_dim(t);
    }
    if (gtk_widget_get_parent(B.newtab) != B.tabbox) gtk_box_insert_child_after(GTK_BOX(B.tabbox), B.newtab, prev);
    else if (gtk_widget_get_prev_sibling(B.newtab) != prev)       /* "+ New tab" ends the list */
        gtk_box_reorder_child_after(GTK_BOX(B.tabbox), B.newtab, prev);
    gtk_widget_set_visible(B.pins, np > 0);
    space_label();
}

/* Unload the least recently used page engines beyond the limit. */
static void unload_old(void) {
    guint live = 0;
    for (guint i = 0; i < B.tabs->len; i++) if (((Tab *)B.tabs->pdata[i])->view) live++;
    while (live > B.max_live) {
        Tab *old = NULL;
        for (guint i = 0; i < B.tabs->len; i++) {
            Tab *t = B.tabs->pdata[i];
            if (!t->view || t == B.cur || t->floating || (B.cur && t == B.cur->partner)) continue;
            char *h = host_of(t->uri);
            gboolean awake = h && cfg_has("awake_sites", h);
            g_free(h);
            if (!awake && (!old || t->used < old->used)) old = t;
        }
        if (!old) break;
        view_drop(old);
        live--;
    }
}

/* Put tabs to sleep (unload them) once unseen for a while, as Search does.
 * Not the tabs on screen, a floating video, one playing sound or a site kept
 * awake. They reload when you go back to them. Checked once a minute. */
static gboolean sleep_tick(gpointer d) {
    (void)d;
    char *v = cfg_get("sleep_after", "10");
    gint64 now = g_get_monotonic_time(), min = atoi(v), hours = cfg_int("close_after", 0);
    g_free(v);
    gint64 cut = min > 0 ? now - min * 60 * G_USEC_PER_SEC : 0;
    gint64 gone = hours > 0 ? now - hours * 3600 * G_USEC_PER_SEC : 0;
    for (guint i = B.tabs->len; i-- > 0;) {
        Tab *t = B.tabs->pdata[i];
        gint64 used = t->used ? t->used : B.t0;        /* not shown since launch */
        if (used > MAX(cut, gone) || t == B.cur || t->floating || (B.cur && t == B.cur->partner) ||
            (t->view && webkit_web_view_is_playing_audio(t->view))) continue;
        char *h = host_of(t->uri);
        gboolean awake = h && cfg_has("awake_sites", h);
        g_free(h);
        if (awake) continue;
        if (gone && used < gone && !t->pinned && !t->partner) tab_close(t);    /* left alone: closed */
        else if (cut && used < cut) view_drop(t);
    }
    return G_SOURCE_CONTINUE;
}

static void ensure_view(Tab *t) {
    if (!t->view) {
        view_new(t, NULL);
        t->unloaded = TRUE;
        /* Waiting for the block list: an empty page starts the page process
         * meanwhile (no network, nothing to block), and the real page then
         * loads in the process that is already up. */
        if (!B.ready) webkit_web_view_load_uri(t->view, "about:blank");
    }
    if (!t->unloaded || !B.ready) return;
    t->unloaded = FALSE;
    if (t->uri && *t->uri && !g_str_has_prefix(t->uri, "bolt:")) webkit_web_view_load_uri(t->view, t->uri);
}

static void stack_show(GtkWidget *w) {
    if (gtk_widget_get_parent(w) != B.stack) { detach(w); gtk_stack_add_child(GTK_STACK(B.stack), w); }
    gtk_stack_set_visible_child(GTK_STACK(B.stack), w);
}

static void show_page(Tab *t) {
    Tab *o = t->partner;
    if (t->floating) {                          /* the other side of a split stays */
        if (o && o->view && !o->floating) stack_show(GTK_WIDGET(o->view)); else stack_show(B.away);
        return;
    }
    if (o && !o->floating) {                    /* split view: both pages, side by side */
        ensure_view(t);
        ensure_view(o);
        Tab *l = t->left ? t : o, *r = t->left ? o : t;
        if (!t->paned) {
            t->paned = o->paned = g_object_ref_sink(gtk_paned_new(GTK_ORIENTATION_HORIZONTAL));
            gtk_paned_set_wide_handle(GTK_PANED(t->paned), TRUE);
            gtk_paned_set_shrink_start_child(GTK_PANED(t->paned), FALSE);
            gtk_paned_set_shrink_end_child(GTK_PANED(t->paned), FALSE);
            int half = gtk_widget_get_width(B.stack) / 2;
            if (l->split_pos > 0 || half > 0) gtk_paned_set_position(GTK_PANED(t->paned), l->split_pos > 0 ? l->split_pos : half);
        }
        GtkPaned *p = GTK_PANED(t->paned);
        if (gtk_paned_get_start_child(p) != GTK_WIDGET(l->view)) { detach(GTK_WIDGET(l->view)); gtk_paned_set_start_child(p, GTK_WIDGET(l->view)); }
        if (gtk_paned_get_end_child(p) != GTK_WIDGET(r->view)) { detach(GTK_WIDGET(r->view)); gtk_paned_set_end_child(p, GTK_WIDGET(r->view)); }
        gtk_widget_add_css_class(GTK_WIDGET(t->view), "focused");
        gtk_widget_remove_css_class(GTK_WIDGET(o->view), "focused");
        stack_show(t->paned);
        return;
    }
    if (!t->view && (!t->uri || !*t->uri)) { stack_show(B.wall); return; }   /* blank tab: no engine */
    ensure_view(t);
    gtk_widget_remove_css_class(GTK_WIDGET(t->view), "focused");
    stack_show(GTK_WIDGET(t->view));
}

static void tab_select(Tab *t) {
    if (!t) return;
    if (t->space != B.space) { B.space = t->space; tabs_sync(); }
    if (B.cur && B.cur != t) gtk_widget_remove_css_class(B.cur->btn, "current");
    B.cur = t;
    gtk_widget_add_css_class(t->btn, "current");
    t->used = g_get_monotonic_time();
    gtk_editable_set_text(GTK_EDITABLE(B.url), t->uri ? t->uri : "");
    gtk_entry_set_progress_fraction(B.url, 0);
    gtk_window_set_title(B.win, t->title && *t->title ? t->title : "bolt");
    if (!B.ready) {         /* block list not in yet: start the page engine now, load once it is */
        if (t->uri && *t->uri && !t->partner && !t->floating) ensure_view(t);
        return;
    }
    show_page(t);
    if (t->view && t->uri && *t->uri && !t->floating) {
        if (!gtk_widget_has_focus(GTK_WIDGET(t->view))) gtk_widget_grab_focus(GTK_WIDGET(t->view));
    } else focus_url();
    url_sync();
    unload_old();
    save_soon();
}

static void unsplit(Tab *t) {
    Tab *o = t->partner;
    if (!o) return;
    GtkWidget *p = t->paned;
    t->partner = o->partner = NULL;
    t->paned = o->paned = NULL;
    t->left = o->left = FALSE;
    if (t->view) detach(GTK_WIDGET(t->view));
    if (o->view) detach(GTK_WIDGET(o->view));
    if (p) { detach(p); g_object_unref(p); }
    tabs_sync();
    if (B.cur == t || B.cur == o) tab_select(B.cur);
}

static void split_with(Tab *a, Tab *b) {
    if (!a || !b || a == b) return;
    unsplit(a);
    unsplit(b);
    b->space = a->space;
    a->partner = b; b->partner = a;
    a->left = TRUE; b->left = FALSE;
    tabs_sync();
    tab_select(b);
}

/* Ctrl+Alt+N: split this page with a new one, or take a split apart. */
static void split_toggle(void) {
    if (!B.cur) return;
    if (B.cur->partner) { unsplit(B.cur); status("Split taken apart: both tabs stay open"); return; }
    Tab *a = B.cur, *n = tab_new("", NULL, a->priv, TRUE);
    split_with(a, n);
    focus_url();
}

static void tab_close(Tab *t) {
    guint i = tab_index(t);
    if (i == B.tabs->len) return;
    Tab *prefer = t->partner;
    if (t->partner) unsplit(t);
    if (t->floating) { GtkWindow *w = t->floating; t->floating = NULL; detach(GTK_WIDGET(t->view)); gtk_window_destroy(w); }
    if (PW.tab == t) PW.tab = NULL;
    if (saved(t)) g_ptr_array_add(B.closed, g_strdup(t->uri));
    view_drop(t);
    detach(t->btn);
    g_clear_object(&t->btn);
    g_ptr_array_remove_index(B.tabs, i);
    if (B.cur == t) {                           /* back to the tab used before it */
        B.cur = NULL;
        Tab *next = prefer;                     /* the other side of its split, else */
        if (!next && !cfg_on("close_back", TRUE)) {     /* the one below it, or above */
            for (guint k = i; !next && k < B.tabs->len; k++)
                if (((Tab *)B.tabs->pdata[k])->space == t->space) next = B.tabs->pdata[k];
            for (guint k = i; !next && k-- > 0;)
                if (((Tab *)B.tabs->pdata[k])->space == t->space) next = B.tabs->pdata[k];
        }
        gboolean pick = !next;
        for (guint k = 0; pick && k < B.tabs->len; k++) {     /* the most recent in the space */
            Tab *x = B.tabs->pdata[k];
            if (x->space == t->space && (!next || x->used > next->used)) next = x;
        }
        if (!next && !B.tabs->len && cfg_on("last_close_quits", FALSE)) {
            g_free(t->uri); g_free(t->title); g_free(t->fallback); g_free(t);
            save_now(NULL);
            g_application_quit(G_APPLICATION(B.app));
            return;
        }
        if (!next) next = tab_new("", NULL, FALSE, FALSE);
        tabs_sync();
        tab_select(next);
    } else tabs_sync();
    g_free(t->uri); g_free(t->title); g_free(t->fallback); g_free(t);
    save_soon();
}

static void tab_step(int d) {
    GPtrArray *a = tabs_drawn();
    if (a->len) {
        guint i = 0;
        g_ptr_array_find(a, B.cur, &i);
        int n = (int)a->len;
        tab_select(a->pdata[(((int)i + d) % n + n) % n]);
    }
    g_ptr_array_free(a, TRUE);
}

static void pin_toggle(Tab *t) {
    if (!t) return;
    t->pinned = !t->pinned;
    tab_label(t);
    tabs_sync();
    status(t->pinned ? "Pinned. Right-click or Ctrl+Alt+P to unpin" : "Unpinned");
    save_soon();
}

/* Spaces: separate sets of tabs, Alt+1..9 (Search: Control+1..9). */
static void space_go(int n) {
    if (n == B.space) return;
    B.space = n;
    B.switching = FALSE;
    Tab *best = NULL;
    for (guint i = 0; i < B.tabs->len; i++) {
        Tab *t = B.tabs->pdata[i];
        if (t->space == n && (!best || t->used > best->used)) best = t;
    }
    if (!best) best = tab_new("", NULL, FALSE, FALSE);
    tabs_sync();
    tab_select(best);
    save_soon();
}

static void space_move(int n) {
    if (!B.cur || B.cur->space == n) return;
    B.cur->space = n;
    if (B.cur->partner) B.cur->partner->space = n;
    Tab *t = B.cur;
    tabs_sync();
    tab_select(t);
}

#if defined(HAVE_X11) && defined(GDK_WINDOWING_X11)
/* X11: ask the window manager to keep the video window above all others. */
static void keep_above(GtkWidget *w, gpointer d) {
    (void)d;
    GdkSurface *s = gtk_native_get_surface(GTK_NATIVE(w));
    if (!GDK_IS_X11_SURFACE(s)) return;
    Display *dpy = gdk_x11_display_get_xdisplay(gdk_surface_get_display(s));
    XEvent e;
    memset(&e, 0, sizeof e);
    e.xclient.type = ClientMessage;
    e.xclient.window = gdk_x11_surface_get_xid(s);
    e.xclient.message_type = XInternAtom(dpy, "_NET_WM_STATE", False);
    e.xclient.format = 32;
    e.xclient.data.l[0] = 1;
    e.xclient.data.l[1] = (long)XInternAtom(dpy, "_NET_WM_STATE_ABOVE", False);
    e.xclient.data.l[3] = 1;
    XSendEvent(dpy, DefaultRootWindow(dpy), False, SubstructureRedirectMask | SubstructureNotifyMask, &e);
    XFlush(dpy);
}
#endif

static void unfloat(Tab *t) {
    if (!t->floating) return;
    GtkWindow *w = t->floating;
    t->floating = NULL;
    run_js_in(t->view, UNFLOAT_JS, NULL);
    detach(GTK_WIDGET(t->view));
    gtk_window_destroy(w);
    if (t == B.cur || (B.cur && B.cur->partner == t)) tab_select(B.cur);
}

static gboolean on_float_key(GtkEventControllerKey *c, guint key, guint code, GdkModifierType m, Tab *t) {
    (void)c; (void)code;
    key = gdk_keyval_to_lower(key);
    if (!(m & GDK_CONTROL_MASK) || !(key == GDK_KEY_w || ((m & GDK_SHIFT_MASK) && key == GDK_KEY_p))) return FALSE;
    if (tab_alive(t)) unfloat(t);
    return TRUE;
}

static gboolean on_float_close(GtkWindow *w, Tab *t) {
    (void)w;
    if (tab_alive(t)) unfloat(t);
    return TRUE;
}

/* Ctrl+Shift+P: lift the video out into a small window that stays on top. */
static void float_toggle(void) {
    Tab *t = B.cur;
    if (!t || !t->view) return;
    if (t->floating) { unfloat(t); return; }
    GtkWindow *w = GTK_WINDOW(gtk_window_new());
    gtk_window_set_title(w, t->title && *t->title ? t->title : "bolt");
    gtk_window_set_default_size(w, 480, 270);
#if defined(HAVE_X11) && defined(GDK_WINDOWING_X11)
    g_signal_connect(w, "map", G_CALLBACK(keep_above), NULL);
#endif
    g_signal_connect(w, "close-request", G_CALLBACK(on_float_close), t);
    GtkEventController *keys = gtk_event_controller_key_new();
    g_signal_connect(keys, "key-pressed", G_CALLBACK(on_float_key), t);
    gtk_widget_add_controller(GTK_WIDGET(w), keys);
    t->floating = w;
    detach(GTK_WIDGET(t->view));
    gtk_window_set_child(w, GTK_WIDGET(t->view));
    gtk_window_present(w);
    run_js_in(t->view, FLOAT_JS, NULL);
    show_page(t);
}

static void win_class(const char *c, gboolean on) {
    if (!B.win) return;
    if (on) gtk_widget_add_css_class(GTK_WIDGET(B.win), c); else gtk_widget_remove_css_class(GTK_WIDGET(B.win), c);
}

static void loadline_apply(void) {
    gboolean on = cfg_on("loadline", FALSE);
    if (on && !B.loadline) {
        B.loadline = gtk_progress_bar_new();
        gtk_widget_add_css_class(B.loadline, "loadline");
        gtk_widget_set_valign(B.loadline, GTK_ALIGN_START);
        gtk_widget_set_can_target(B.loadline, FALSE);
        gtk_widget_set_visible(B.loadline, FALSE);
        gtk_overlay_add_overlay(GTK_OVERLAY(B.overlay), B.loadline);
    } else if (!on && B.loadline) {
        gtk_overlay_remove_overlay(GTK_OVERLAY(B.overlay), B.loadline);
        B.loadline = NULL;
    }
}

/* Appearance settings are classes on the window (see CSS). */
static void layout(void);
static void look_apply(void) {
    static const char *const k[][2] = { { "card", "card" }, { "roomy", "roomy" }, { "contrast", "contrast" },
                                        { "short_bar", "short" }, { "calm", "calm" } };
    for (guint i = 0; i < G_N_ELEMENTS(k); i++) win_class(k[i][1], cfg_on(k[i][0], FALSE));
    g_object_set(gtk_settings_get_default(), "gtk-enable-animations", !cfg_on("calm", FALSE), NULL);
    gboolean n = cfg_on("narrow", FALSE);
    win_class("narrow", n);
    if (n != B.narrow) {
        B.narrow = n;
        for (guint i = 0; i < B.tabs->len; i++) tab_label(B.tabs->pdata[i]);
        gtk_label_set_text(GTK_LABEL(gtk_widget_get_last_child(gtk_button_get_child(GTK_BUTTON(B.newtab)))),
                           B.top || n ? "" : "New tab");
        layout();
    }
    loadline_apply();
}

static void layout(void) {
    GtkOrientation o = B.top ? GTK_ORIENTATION_HORIZONTAL : GTK_ORIENTATION_VERTICAL;
    gtk_orientable_set_orientation(GTK_ORIENTABLE(B.root),
        B.top ? GTK_ORIENTATION_VERTICAL : GTK_ORIENTATION_HORIZONTAL);
    gtk_orientable_set_orientation(GTK_ORIENTABLE(B.side), o);
    gtk_orientable_set_orientation(GTK_ORIENTABLE(B.tabbox), o);
    /* Scrolls with the wheel, without a scrollbar over the tabs (as Search). */
    gtk_scrolled_window_set_policy(GTK_SCROLLED_WINDOW(B.tabscroll),
        B.top ? GTK_POLICY_EXTERNAL : GTK_POLICY_NEVER, B.top ? GTK_POLICY_NEVER : GTK_POLICY_EXTERNAL);
    if (B.top) gtk_widget_add_css_class(B.side, "top"); else gtk_widget_remove_css_class(B.side, "top");
    win_class("tops", B.top);
    gtk_widget_set_visible(B.newtab, TRUE);
    gtk_label_set_text(GTK_LABEL(gtk_widget_get_last_child(gtk_button_get_child(GTK_BUTTON(B.newtab)))), B.top || B.narrow ? "" : "New tab");
    url_sync();
    gtk_widget_set_size_request(GTK_WIDGET(B.url), B.top ? 360 : -1, -1);
    gtk_widget_set_hexpand(B.tabscroll, B.top);
    gtk_widget_set_vexpand(B.tabscroll, !B.top);
    tabs_sync();
}

/* ------------------------------------------------------- theme and wall */

static GSettings *gnome_iface;

static gboolean system_dark(void) {
    if (!gnome_iface) {
        GSettingsSchemaSource *src = g_settings_schema_source_get_default();
        GSettingsSchema *sc = src ? g_settings_schema_source_lookup(src, "org.gnome.desktop.interface", TRUE) : NULL;
        if (sc && g_settings_schema_has_key(sc, "color-scheme")) gnome_iface = g_settings_new("org.gnome.desktop.interface");
        if (sc) g_settings_schema_unref(sc);
        if (!gnome_iface) return FALSE;
    }
    char *v = g_settings_get_string(gnome_iface, "color-scheme");
    gboolean dark = !strcmp(v, "prefer-dark");
    g_free(v);
    return dark;
}

/* Light, dark, or the system's. The frame and the pages follow. */
static void apply_theme(void) {
    char *t = cfg_get("theme", "system");
    gboolean dark = !strcmp(t, "dark") || (!strcmp(t, "system") && system_dark()), was;
    GtkSettings *gs = gtk_settings_get_default();
    g_object_get(gs, "gtk-application-prefer-dark-theme", &was, NULL);
    if (dark != was) g_object_set(gs, "gtk-application-prefer-dark-theme", dark, NULL);   /* reloads the theme: ~13 ms */
    if (B.win) { if (dark) gtk_widget_add_css_class(GTK_WIDGET(B.win), "dark"); else gtk_widget_remove_css_class(GTK_WIDGET(B.win), "dark"); }
    g_free(t);
}
static void on_scheme_changed(GSettings *s, char *k, gpointer d) { (void)s; (void)k; (void)d; apply_theme(); }

/* The wall behind a blank tab: a colour, a gradient or a picture. */
static void apply_wall(void) {
    char *w = cfg_get("wall", "none"), *c1 = cfg_get("wall_color", "#2b5876"),
         *c2 = cfg_get("wall_color2", "#4e4376"), *pic = cfg_get("wall_picture", "");
    GdkRGBA a, b;
    GString *css = g_string_new(".wall{");
    gboolean ok1 = gdk_rgba_parse(&a, c1), ok2 = gdk_rgba_parse(&b, c2);
    if (!strcmp(w, "color") && ok1) {
        char *s = gdk_rgba_to_string(&a);
        g_string_append_printf(css, "background:%s;", s);
        g_free(s);
    } else if (!strcmp(w, "gradient") && ok1 && ok2) {
        char *s1 = gdk_rgba_to_string(&a), *s2 = gdk_rgba_to_string(&b);
        g_string_append_printf(css, "background-image:linear-gradient(135deg,%s,%s);", s1, s2);
        g_free(s1); g_free(s2);
    } else if (!strcmp(w, "picture") && *pic && g_file_test(pic, G_FILE_TEST_IS_REGULAR)) {
        char *u = g_filename_to_uri(pic, NULL, NULL);
        if (u) g_string_append_printf(css, "background:url(\"%s\") center/cover no-repeat;", u);
        g_free(u);
    }
    g_string_append(css, "}");
    gtk_css_provider_load_from_string(B.wallcss, css->str);
    g_string_free(css, TRUE);
    g_free(w); g_free(c1); g_free(c2); g_free(pic);
}

/* ------------------------------------------------------- panels and peek */

/* Panels are small local pages (bolt://name) with their own page engine and
 * message channel, shown over the page and closed with Esc. Websites can't
 * load them: the scheme only answers panel views. */
static const char PANEL_CSS[] =
    ":root{color-scheme:light dark;--ink:#171717;--mut:#8c8c8c;--line:#e8e8e8;--wash:#efefef;--hov:#f6f6f6;"
    "font:13px/1.5 system-ui,sans-serif;color:var(--ink);background:#fff}"
    "@media(prefers-color-scheme:dark){:root{--ink:#ededed;--mut:#949494;--line:#333;--wash:#2d2d2d;--hov:#262626;background:#1c1c1c}}"
    "body{margin:0;padding:22px 28px}h1{font-size:17px;font-weight:600;margin:0 0 16px}"
    "h2{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--mut);margin:26px 0 4px}"
    "button{font:inherit;font-size:12px;padding:4px 11px;margin-left:6px;border-radius:7px;border:0;background:var(--wash);color:inherit;cursor:pointer}"
    "button:hover{background:var(--line)}.acts{margin-bottom:14px}.acts button{margin:0 6px 6px 0}"
    ".f{display:flex;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid var(--line)}.f>span{flex:0 0 15em}"
    ".f small{color:var(--mut)}.f input:not([type=checkbox]),.f select{font:inherit;padding:4px 8px;min-width:16em;"
    "border-radius:7px;border:1px solid var(--line);background:none;color:inherit}"
    ".q{width:100%;box-sizing:border-box;font:inherit;padding:7px 11px;margin-bottom:10px;border-radius:9px;border:0;"
    "background:var(--wash);color:inherit;outline:none}"
    ".row{display:flex;align-items:center;padding:6px 8px;border-radius:9px}.row:hover{background:var(--hov)}.m{flex:1;min-width:0}"
    ".go{cursor:pointer}.t,.s{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"
    ".s{color:var(--mut);font-size:12px}.empty{color:var(--mut)}";

static const char PANEL_JS[] =
    "const P=m=>webkit.messageHandlers.bolt.postMessage(m),E=(t,c,x)=>{const e=document.createElement(t);"
    "if(c)e.className=c;if(x!=null)e.textContent=x;return e},b=document.body;document.title=D.t;b.append(E('h1',0,D.t));"
    "if(D.a){const a=E('div','acts');D.a.forEach(([l,m])=>{const x=E('button',0,l);x.onclick=()=>P(m);a.append(x)});b.append(a)}"
    "const G=[];let g;(D.f||[]).forEach(f=>{if(f.g){g={h:E('h2',0,f.g),i:[]};G.push(g);b.append(g.h);return}"
    "const w=E('label','f');w.append(E('span',0,f.l));let i;"
    "if(f.o){i=E('select');f.o.forEach(([v,l])=>{const o=E('option',0,l);o.value=v;i.append(o)});i.value=f.v;"
    "i.onchange=()=>P('set\\t'+f.k+'\\t'+i.value)}"
    "else if(f.c!=null){i=E('input');i.type='checkbox';i.checked=f.c;i.onchange=()=>P('set\\t'+f.k+'\\t'+i.checked)}"
    "else if(f.b){i=E('button',0,f.v||'Choose…');i.onclick=e=>{e.preventDefault();P(f.b)}}"
    "else{i=E('input');i.value=f.v||'';i.placeholder=f.p||'';i.onchange=()=>P('set\\t'+f.k+'\\t'+i.value)}"
    "w.append(i);if(f.h)w.append(E('small',0,f.h));if(g)g.i.push([w,(g.h.textContent+' '+f.l+' '+(f.h||'')).toLowerCase()]);b.append(w)});"
    "if(G.length>3){const q=E('input','q');q.placeholder='Find a setting';b.insertBefore(q,G[0].h);q.oninput=()=>{"
    "const s=q.value.toLowerCase();G.forEach(g=>{let n=0;g.i.forEach(([w,t])=>{const o=!s||t.includes(s);w.style.display=o?'':'none';n+=o});"
    "g.h.style.display=n?'':'none'})};q.focus()}"
    "if(D.r){let q;if(D.r.length>6){q=E('input','q');q.placeholder='Search';b.append(q)}const l=E('div');b.append(l);"
    "const R=()=>{l.textContent='';const s=q?q.value.toLowerCase():'';let n=0;for(const r of D.r){"
    "if(s&&!(r.t+' '+(r.s||'')).toLowerCase().includes(s))continue;if(++n>800)break;"
    "const e=E('div','row'),m=E('div','m');m.append(E('div','t',r.t));if(r.s)m.append(E('div','s',r.s));"
    "if(r.o){m.classList.add('go');m.onclick=()=>P(r.o)}e.append(m);"
    "(r.a||[]).forEach(([lb,ms,rm])=>{const x=E('button',0,lb);x.onclick=()=>{P(ms);if(rm){e.remove();D.r.splice(D.r.indexOf(r),1)}};e.append(x)});"
    "l.append(e)}if(!n)l.append(E('p','empty',D.e||'Nothing here yet.'))};if(q){q.oninput=R;q.focus()}R()}";

/* Building blocks for the D object a panel page renders. */
static void p_begin(GString *s, const char *title) {
    g_string_append(s, "D={t:");
    jstr(s, title);
}
static void p_act(GString *s, const char *label, const char *msg) {
    g_string_append_c(s, '[');
    jstr(s, label);
    g_string_append_c(s, ',');
    jstr(s, msg);
    g_string_append(s, "],");
}
static void p_row(GString *s, const char *t, const char *sub, const char *open) {
    g_string_append(s, "{t:");
    jstr(s, t);
    if (sub) { g_string_append(s, ",s:"); jstr(s, sub); }
    if (open) { g_string_append(s, ",o:"); jstr(s, open); }
    g_string_append(s, ",a:[");
}
static void p_ract(GString *s, const char *label, const char *msg, gboolean removes) {
    g_string_append_c(s, '[');
    jstr(s, label);
    g_string_append_c(s, ',');
    jstr(s, msg);
    g_string_append(s, removes ? ",1]," : "],");
}
static void p_endrow(GString *s) { g_string_append(s, "]},"); }
static void p_field(GString *s, const char *kind, const char *label, const char *key, const char *val, const char *help) {
    g_string_append(s, "{l:");
    jstr(s, label);
    g_string_append(s, ",k:");
    jstr(s, key);
    if (!strcmp(kind, "check")) g_string_append_printf(s, ",c:%s", val && !strcmp(val, "true") ? "true" : "false");
    else if (!strcmp(kind, "button")) { g_string_append(s, ",b:"); jstr(s, key); g_string_append(s, ",v:"); jstr(s, val); }
    else { g_string_append(s, ",v:"); jstr(s, val); }
    if (help) { g_string_append(s, ",h:"); jstr(s, help); }
    if (!strcmp(kind, "select")) g_string_append(s, ",o:[");
    else g_string_append(s, "},");
}
static void p_opt(GString *s, const char *val, const char *label) { p_act(s, val, label); }
static void p_endsel(GString *s) { g_string_append(s, "]},"); }
static void p_group(GString *s, const char *name) { g_string_append(s, "{g:"); jstr(s, name); g_string_append(s, "},"); }
static void p_select(GString *s, const char *label, const char *key, const char *def, const char *const *opts) {
    char *v = cfg_get(key, def);
    p_field(s, "select", label, key, v, NULL);
    for (const char *const *o = opts; *o; o += 2) p_opt(s, o[0], o[1]);
    p_endsel(s);
    g_free(v);
}
static void p_check(GString *s, const char *label, const char *key, gboolean def, const char *help) {
    p_field(s, "check", label, key, cfg_on(key, def) ? "true" : "false", help);
}
static void p_text(GString *s, const char *label, const char *key, const char *def, const char *help) {
    char *v = cfg_get(key, def);
    p_field(s, "text", label, key, v, help);
    g_free(v);
}

static char *when(gint64 secs) {
    GDateTime *d = g_date_time_new_from_unix_local(secs);
    char *r = d ? g_date_time_format(d, "%e %b %Y, %H:%M") : g_strdup("");
    if (d) g_date_time_unref(d);
    return r;
}

static void p_button(GString *s, const char *label, const char *msg, const char *text, const char *help) {
    p_field(s, "button", label, msg, text, help);
}

/* Grouped as Search's settings are: General, Appearance, Tabs, Browsing,
 * Spaces, Passwords, Privacy, Keyboard and mouse, About. */
static void panel_settings(GString *s) {
    p_begin(s, "Settings");
    g_string_append(s, ",a:[");
    p_act(s, "Passwords", "panel\tpasswords");
    p_act(s, "Bookmarks", "panel\tbookmarks");
    p_act(s, "History", "panel\thistory");
    p_act(s, "Downloads", "panel\tdownloads");
    g_string_append(s, "],f:[");

    p_group(s, "General");
    p_check(s, "Confirm before quitting", "confirm_quit", FALSE, "when more than one tab is open");
    char *dl = dl_dir(), *dlb = g_path_get_basename(dl);
    p_button(s, "Save downloads to", "pickdl", dlb, NULL);
    g_free(dlb); g_free(dl);
    p_check(s, "Ask where to save each file", "dl_ask", FALSE, NULL);
    p_text(s, "Sync through a folder", "sync_dir", "", "one Syncthing, Nextcloud or Dropbox keeps in step: tabs, pins, spaces, bookmarks, hidden elements; next start");
    p_button(s, "Bookmarks", "exportbm", "Export…", "as an HTML file other browsers import");

    p_group(s, "Appearance");
    static const char *const theme[] = { "system", "Same as the system", "light", "Light", "dark", "Dark", NULL };
    p_select(s, "Appearance", "theme", "system", theme);
    p_check(s, "Darken pages that stay light", "darken", FALSE, "in dark mode");
    static const char *const tabs[] = { "left", "In a column on the left", "top", "Across the top", NULL };
    p_field(s, "select", "Tabs", "tabs", B.top ? "top" : "left", NULL);
    for (const char *const *o = tabs; *o; o += 2) p_opt(s, o[0], o[1]);
    p_endsel(s);
    p_check(s, "The page as a card", "card", FALSE, "inset, with rounded corners");
    p_check(s, "Loading line along the page's top", "loadline", FALSE, NULL);
    p_check(s, "Always show the address bar", "show_url", FALSE, "else Ctrl+L or a click on the tab you're on");
    p_check(s, "Shorter tab bar", "short_bar", FALSE, "with tabs across the top");
    p_check(s, "Roomier tabs", "roomy", FALSE, NULL);
    p_check(s, "Narrow the column to icons", "narrow", FALSE, NULL);
    p_check(s, "High contrast text", "contrast", FALSE, NULL);
    p_check(s, "Dim sleeping tabs", "dim_sleeping", TRUE, NULL);
    p_check(s, "Reduce animations", "calm", FALSE, NULL);

    p_group(s, "Home background");
    static const char *const wall[] = { "none", "None", "color", "A colour", "gradient", "A gradient", "picture", "A picture", NULL };
    p_select(s, "Behind a new tab", "wall", "none", wall);
    p_text(s, "Colour", "wall_color", "#2b5876", "a colour name or #rrggbb");
    p_text(s, "Second colour", "wall_color2", "#4e4376", "for the gradient");
    char *pic = cfg_get("wall_picture", ""), *base = *pic ? g_path_get_basename(pic) : g_strdup("Choose…");
    p_button(s, "Picture", "pickwall", base, NULL);
    g_free(base); g_free(pic);

    p_group(s, "Tabs");
    static const char *const pos[] = { "end", "At the end", "next", "After the tab you're on", NULL };
    p_select(s, "New tab position", "newtab_pos", "end", pos);
    p_check(s, "New tabs are private", "newtab_private", FALSE, NULL);
    p_check(s, "Load background tabs when you go to them", "lazy_bg", TRUE, "a link opened behind waits until you look");
    p_check(s, "Closing a tab goes back to the one before", "close_back", TRUE, "else to the tab below it");
    p_check(s, "Close the window with its last tab", "last_close_quits", FALSE, "else a new tab is left");
    p_check(s, "Clicking the tab you're on edits its address", "click_edit", TRUE, NULL);
    p_check(s, "Tidy tab titles", "tidy_titles", FALSE, "“Otters - Wikipedia” shows as “Otters”");

    p_group(s, "Memory");
    static const char *const sl[] = { "10", "Sooner (after 10 minutes)", "30", "Normal (after 30 minutes)",
                                      "120", "Later (after 2 hours)", "0", "Never", NULL };
    p_select(s, "Sleep tabs you aren't using", "sleep_after", "10", sl);
    static const char *const ca[] = { "0", "Never", "12", "After 12 hours", "24", "After a day", "168", "After a week", NULL };
    p_select(s, "Close tabs you leave alone", "close_after", "0", ca);
    p_text(s, "Tabs kept loaded", "live_tabs", "5", "at most; Ctrl+I keeps a site awake");
    p_text(s, "Memory budget (MB)", "mem_mb", "1024", "caches are dropped beyond it; next start");
    p_check(s, "Run at low priority", "low_priority", TRUE, "your other programs come first; next start");

    p_group(s, "Browsing");
    char *eng = cfg_get("engine", "duckduckgo-lite");
    p_field(s, "select", "Search with", "engine", eng, NULL);
    for (guint i = 0; i < G_N_ELEMENTS(ENGINES); i++) p_opt(s, ENGINES[i][0], ENGINES[i][1]);
    p_opt(s, "custom", "Custom");
    p_endsel(s);
    g_free(eng);
    p_text(s, "Custom search address", "engine_url", "", "with %s where the words go");
    eng = cfg_get("engine2", "google");
    p_field(s, "select", "Shift+Return searches with", "engine2", eng, NULL);
    for (guint i = 0; i < G_N_ELEMENTS(ENGINES); i++) p_opt(s, ENGINES[i][0], ENGINES[i][1]);
    p_endsel(s);
    g_free(eng);
    p_check(s, "Site shortcuts", "shortcuts", TRUE, "“w otters” searches Wikipedia; also yt, gh, r, m, so, amz, g, d");
    p_text(s, "Your shortcuts", "my_shortcuts", "", "e.g. mdn=https://developer.mozilla.org/search?q=%s, comma-separated");
    static const char *const ap[] = { "deny", "Wait for a click", "muted", "Play without sound", "allow", "Play", NULL };
    p_select(s, "Videos", "autoplay", "deny", ap);
    static const char *const zm[] = { "80", "80%", "90", "90%", "100", "100%", "110", "110%", "125", "125%", "150", "150%", NULL };
    p_select(s, "Page zoom", "zoom", "100", zm);
    p_check(s, "Correct spelling as you type", "spell", FALSE, NULL);
    p_check(s, "WebGL", "webgl", FALSE, "few sites need it");

    p_group(s, "Spaces");
    static const char *const sk[] = { "alt", "Alt+1…9", "ctrl+alt", "Ctrl+Alt+1…9", NULL };
    p_select(s, "Switch spaces with", "space_key", "alt", sk);
    p_text(s, "Space names", "space_names", "", "separated by commas, e.g. Personal, Work");
    p_check(s, "Links from pinned tabs open in a new tab", "pin_links_tab", FALSE, "links to other sites; the pin keeps its page");

    p_group(s, "Passwords");
    p_check(s, "Offer to save passwords", "pw_offer", TRUE, "kept in the system keyring");
    p_check(s, "Fill in sign-ins", "pw_fill", TRUE, "saved accounts are offered under the field");

    p_group(s, "Privacy");
    p_check(s, "Block ads and trackers", "adblock", TRUE, "turn it off for one site with Ctrl+I");
    p_check(s, "Stop trackers following you between sites", "no_3p", TRUE, "no third-party cookies");
    p_check(s, "Remove click trackers from links", "strip_trackers", TRUE, "utm_, fbclid, gclid and the like");
    p_check(s, "Tell sites not to sell or share your data", "gpc", TRUE, "Global Privacy Control");
    p_check(s, "Try HTTPS first", "https_first", TRUE, "plain http only when a site has nothing else");
    static const char *const nt[] = { "off", "Don't let sites ask", "ask", "Let sites ask", NULL };
    p_select(s, "Notifications", "notify", "off", nt);
    static const char *const pm[] = { "ask", "Ask", "off", "Never allow", NULL };
    p_select(s, "Camera, microphone and location", "perm", "ask", pm);
    p_button(s, "History", "clearhist", "Clear", NULL);
    p_button(s, "Cookies and sign-ins", "clear\tcookies", "Clear", "you'll be signed out of sites");
    p_button(s, "Cache", "clear\tcache", "Clear", NULL);

    p_group(s, "Keyboard and mouse");
    static const char *const peek[] = { "shift", "Shift+click", "alt", "Alt+click", "off", "Off", NULL };
    p_select(s, "Peek at a link", "peek", "shift", peek);
    p_check(s, "Alt+click a link opens it in split view", "alt_split", TRUE, "unless Alt+click peeks");
    p_check(s, "Backspace goes back", "backspace_back", FALSE, NULL);
    p_check(s, "Escape stops a page that is loading", "esc_stop", TRUE, NULL);
    p_check(s, "Tab highlights each item on a page", "tab_links", TRUE, "links and buttons too, not only fields");
    p_check(s, "Smooth scrolling with a mouse wheel", "smooth", FALSE, NULL);

    p_group(s, "About");
    p_check(s, "Install updates on its own", "auto_update", TRUE, "once a day, from the folder bolt was installed from");
    p_check(s, "Developer tools", "devtools", FALSE, "Ctrl+Shift+I opens the Web Inspector");
    g_string_append(s, "]");
}

static void panel_history(GString *s) {
    p_begin(s, "History");
    g_string_append(s, ",a:[");
    p_act(s, "Clear history", "clearhist");
    g_string_append(s, "],e:\"No history yet.\",r:[");
    char *f = data_file("history"), *txt = NULL;
    if (g_file_get_contents(f, &txt, NULL, NULL)) {
        char **lines = g_strsplit(txt, "\n", -1);
        GHashTable *seen = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL);
        guint n = g_strv_length(lines), shown = 0;
        for (guint i = n; i-- > 0 && shown < 3000;) {
            char **p = g_strsplit(lines[i], "\t", 3);
            const char *u = p[0] ? hist_uri(p) : NULL;
            if (u && *u && !g_hash_table_contains(seen, u)) {
                g_hash_table_add(seen, g_strdup(u));
                char *w = p[1] ? when(g_ascii_strtoll(p[0], NULL, 10)) : g_strdup("");
                char *sub = g_strdup_printf("%s%s%s", w, *w ? " · " : "", u);
                char *open = g_strconcat("open\t", u, NULL), *del = g_strconcat("delhist\t", u, NULL);
                p_row(s, p[1] && p[2] && *p[2] ? p[2] : u, sub, open);
                p_ract(s, "Remove", del, TRUE);
                p_endrow(s);
                g_free(w); g_free(sub); g_free(open); g_free(del);
                shown++;
            }
            g_strfreev(p);
        }
        g_hash_table_destroy(seen);
        g_strfreev(lines); g_free(txt);
    }
    g_free(f);
    g_string_append(s, "]");
}

static void panel_bookmarks(GString *s) {
    p_begin(s, "Bookmarks");
    g_string_append(s, ",e:\"No bookmarks yet. Ctrl+Shift+B bookmarks the page you are on.\",r:[");
    char *f = data_file("bookmarks"), *txt = NULL;
    if (g_file_get_contents(f, &txt, NULL, NULL)) {
        char **lines = g_strsplit(txt, "\n", -1);
        for (int i = 0; lines[i]; i++) {
            char **p = g_strsplit(lines[i], "\t", 2);
            if (p[0] && *p[0]) {
                char *open = g_strconcat("open\t", p[0], NULL), *del = g_strconcat("delbm\t", p[0], NULL);
                p_row(s, p[1] && *p[1] ? p[1] : p[0], p[0], open);
                p_ract(s, "Remove", del, TRUE);
                p_endrow(s);
                g_free(open); g_free(del);
            }
            g_strfreev(p);
        }
        g_strfreev(lines); g_free(txt);
    }
    g_free(f);
    g_string_append(s, "]");
}

static void dl_row(GString *s, const char *path, const char *state, gboolean done) {
    char *base = g_path_get_basename(path), *dir = g_path_get_dirname(path);
    char *sub = g_strdup_printf("%s · %s", state, dir);
    char *open = g_strconcat("dlopen\t", path, NULL), *folder = g_strconcat("dlfolder\t", path, NULL);
    p_row(s, base, sub, done ? open : NULL);
    if (done) p_ract(s, "Show in folder", folder, FALSE);
    else if (strchr(state, '%')) {
        char *c = g_strconcat("dlcancel\t", path, NULL);
        p_ract(s, "Cancel", c, FALSE);
        g_free(c);
    }
    p_endrow(s);
    g_free(base); g_free(dir); g_free(sub); g_free(open); g_free(folder);
}

static void panel_downloads(GString *s) {
    p_begin(s, "Downloads");
    g_string_append(s, ",a:[");
    p_act(s, "Clear the list", "dlclear");
    g_string_append(s, "],e:\"Nothing downloaded yet.\",r:[");
    GHashTable *seen = g_hash_table_new(g_str_hash, g_str_equal);
    for (guint i = B.dls->len; i-- > 0;) {
        Dl *x = B.dls->pdata[i];
        if (!x->path) continue;
        g_hash_table_add(seen, x->path);
        char *st = x->state == 1 ? g_strdup("Done") : x->state == 2 ? g_strdup("Failed")
                                                                    : g_strdup_printf("%d%%", (int)(x->progress * 100));
        dl_row(s, x->path, st, x->state == 1);
        g_free(st);
    }
    char *f = data_file("downloads"), *txt = NULL;
    if (g_file_get_contents(f, &txt, NULL, NULL)) {
        char **lines = g_strsplit(txt, "\n", -1);
        for (guint i = g_strv_length(lines); i-- > 0;) {
            char **p = g_strsplit(lines[i], "\t", 3);
            if (p[0] && p[1] && !g_hash_table_contains(seen, p[1])) {
                gboolean there = g_file_test(p[1], G_FILE_TEST_EXISTS);
                char *w = when(g_ascii_strtoll(p[0], NULL, 10)), *st = g_strdup_printf("%s%s", w, there ? "" : " · deleted");
                dl_row(s, p[1], st, there);
                g_free(w); g_free(st);
            }
            g_strfreev(p);
        }
        g_strfreev(lines); g_free(txt);
    }
    g_free(f);
    g_hash_table_destroy(seen);
    g_string_append(s, "]");
}

/* Ctrl+I / Ctrl+Shift+U: this site's ad blocking, keep-awake, hidden things. */
static void panel_site(GString *s, const char *host) {
    char *title = g_strdup_printf("%s", host);
    p_begin(s, title);
    g_free(title);
    g_string_append(s, ",a:[");
    char *all = g_strconcat("unhideall\t", host, NULL);
    p_act(s, "Show everything hidden again", all);
    p_act(s, "Hide something…", "pick");
    g_free(all);
    g_string_append(s, "],f:[");
    char *k1 = g_strconcat("block:", host, NULL), *k2 = g_strconcat("awake:", host, NULL);
    p_field(s, "check", "Block ads and trackers here", k1, cfg_has("noblock_sites", host) ? "false" : "true",
            "turn off if something on this site breaks");
    p_field(s, "check", "Keep this site awake", k2, cfg_has("awake_sites", host) ? "true" : "false",
            "never unloaded, even when tabs pile up; costs memory");
    g_free(k1); g_free(k2);
    g_string_append(s, "],e:\"Nothing hidden here. Ctrl+Shift+H, then click what you want gone.\",r:[");
    char *f = data_file("hidden"), *txt = NULL;
    if (g_file_get_contents(f, &txt, NULL, NULL)) {
        char **lines = g_strsplit(txt, "\n", -1);
        for (int i = 0; lines[i]; i++) {
            char **p = g_strsplit(lines[i], "\t", 2);
            if (p[0] && p[1] && !strcmp(p[0], host)) {
                char *m = g_strdup_printf("unhide\t%s\t%s", host, p[1]);
                p_row(s, p[1], "hidden", NULL);
                p_ract(s, "Show again", m, TRUE);
                p_endrow(s);
                g_free(m);
            }
            g_strfreev(p);
        }
        g_strfreev(lines); g_free(txt);
    }
    g_free(f);
    g_string_append(s, "]");
}

static void panel_finish(WebKitURISchemeRequest *r, GString *data) {
    GString *h = g_string_new("<!doctype html><meta charset=utf-8><title></title><style>");
    g_string_append(h, PANEL_CSS);
    g_string_append(h, "</style><body><script>");
    g_string_append_len(h, data->str, (gssize)data->len);
    g_string_append(h, "};");
    g_string_append(h, PANEL_JS);
    g_string_append(h, "</script>");
    gsize len = h->len;
    GBytes *b = g_string_free_to_bytes(h);
    GInputStream *in = g_memory_input_stream_new_from_bytes(b);
    webkit_uri_scheme_request_finish(r, in, (gint64)len, "text/html");
    g_object_unref(in);
    g_bytes_unref(b);
}

static void on_pw_all(GObject *src, GAsyncResult *res, gpointer d) {
    (void)src;
    WebKitURISchemeRequest *r = d;
    GError *e = NULL;
    GList *items = secret_password_search_finish(res, &e);
    GString *s = g_string_new(NULL);
    p_begin(s, "Passwords");
    g_string_append(s, ",a:[");
    p_act(s, "Import from Chrome, Brave, Edge or Firefox…", "importpw");
    g_string_append_printf(s, "],e:%s,r:[", e ? "\"Couldn't reach the system keyring (GNOME Keyring or KWallet).\""
                                             : "\"No saved passwords. bolt offers to save one after you sign in.\"");
    for (GList *l = items; l; l = l->next) {
        GHashTable *a = secret_retrievable_get_attributes(l->data);
        const char *host = g_hash_table_lookup(a, "host"), *user = g_hash_table_lookup(a, "user");
        if (host) {
            char *cp = g_strdup_printf("copypw\t%s\t%s", host, user ? user : "");
            char *del = g_strdup_printf("delpw\t%s\t%s", host, user ? user : "");
            p_row(s, host, user && *user ? user : "(no user name)", NULL);
            p_ract(s, "Copy password", cp, FALSE);
            p_ract(s, "Delete", del, TRUE);
            p_endrow(s);
            g_free(cp); g_free(del);
        }
        g_hash_table_unref(a);
    }
    g_string_append(s, "]");
    panel_finish(r, s);
    g_string_free(s, TRUE);
    g_list_free_full(items, g_object_unref);
    g_clear_error(&e);
    g_object_unref(r);
}

static void on_bolt_scheme(WebKitURISchemeRequest *r, gpointer d) {
    (void)d;
    WebKitWebView *v = webkit_uri_scheme_request_get_web_view(r);
    if (!v || webkit_web_view_get_user_content_manager(v) != B.ucm_panel) {
        GError *e = g_error_new_literal(G_IO_ERROR, G_IO_ERROR_PERMISSION_DENIED, "Not available here");
        webkit_uri_scheme_request_finish_error(r, e);
        g_error_free(e);
        return;
    }
    const char *uri = webkit_uri_scheme_request_get_uri(r);
    const char *name = uri + strlen("bolt:");
    while (*name == '/') name++;
    GString *s = g_string_new(NULL);
    if (g_str_has_prefix(name, "site/")) {
        char *host = g_uri_unescape_string(name + 5, NULL);
        panel_site(s, host ? host : "");
        g_free(host);
    } else if (!strcmp(name, "history")) panel_history(s);
    else if (!strcmp(name, "bookmarks")) panel_bookmarks(s);
    else if (!strcmp(name, "downloads")) panel_downloads(s);
    else if (!strcmp(name, "passwords")) {
        secret_password_search(&PW_SCHEMA, SECRET_SEARCH_ALL, NULL, on_pw_all, g_object_ref(r), NULL);
        g_string_free(s, TRUE);
        return;
    } else panel_settings(s);
    panel_finish(r, s);
    g_string_free(s, TRUE);
}

static void on_sheet_title(WebKitWebView *v, GParamSpec *ps, gpointer d) {
    (void)ps; (void)d;
    const char *t = webkit_web_view_get_title(v);
    gtk_label_set_text(GTK_LABEL(B.sheet_title), t && *t ? t : webkit_web_view_get_uri(v));
}

static void sheet_close(void) {
    if (!B.sheet_view) return;
    detach(GTK_WIDGET(B.sheet_view));
    g_clear_object(&B.sheet_view);
    gtk_widget_set_visible(B.sheet, FALSE);
    if (B.cur && B.cur->view) gtk_widget_grab_focus(GTK_WIDGET(B.cur->view));
}

static void sheet_open(const char *uri, gboolean peek) {
    sheet_close();
    B.sheet_peek = peek;
    egl_restore();
    if (peek)
        B.sheet_view = WEBKIT_WEB_VIEW(g_object_new(WEBKIT_TYPE_WEB_VIEW, "settings", B.settings,
            "user-content-manager", B.ucm, "website-policies", B.pol, "web-context", B.ctx,
            "network-session", B.cur && B.cur->priv && !B.private_mode ? priv_session() : net(), NULL));
    else
        B.sheet_view = WEBKIT_WEB_VIEW(g_object_new(WEBKIT_TYPE_WEB_VIEW, "user-content-manager", B.ucm_panel,
            "web-context", B.ctx, "network-session", net(), NULL));
    g_object_ref_sink(B.sheet_view);
    gtk_widget_set_vexpand(GTK_WIDGET(B.sheet_view), TRUE);
    g_signal_connect(B.sheet_view, "notify::title", G_CALLBACK(on_sheet_title), NULL);
    gtk_box_append(GTK_BOX(B.sheet), GTK_WIDGET(B.sheet_view));
    gtk_widget_set_visible(B.sheet_tab, peek);
    gtk_label_set_text(GTK_LABEL(B.sheet_title), peek ? uri : "");
    gtk_widget_set_visible(B.sheet, TRUE);
    webkit_web_view_load_uri(B.sheet_view, uri);
    gtk_widget_grab_focus(GTK_WIDGET(B.sheet_view));
    B.panel_t = 0;
}

static void panel_open(const char *name) {
    char *u = g_strconcat("bolt://", name, NULL);
    sheet_open(u, FALSE);
    g_free(u);
}

/* Keep an open panel current (downloads progress, imports). At most 1/s. */
static void panel_refresh(const char *name) {
    if (!B.sheet_view || B.sheet_peek) return;
    const char *u = webkit_web_view_get_uri(B.sheet_view);
    char *want = g_strconcat("bolt://", name, NULL);
    gint64 now = g_get_monotonic_time();
    if (u && !strcmp(u, want) && now - B.panel_t > G_USEC_PER_SEC) {
        B.panel_t = now;
        webkit_web_view_reload(B.sheet_view);
    }
    g_free(want);
}

static void peek_to_tab(void) {
    if (!B.sheet_view || !B.sheet_peek) return;
    char *u = g_strdup(webkit_web_view_get_uri(B.sheet_view));
    sheet_close();
    if (u) { Tab *t = tab_new(u, NULL, B.cur && B.cur->priv, TRUE); tabs_sync(); tab_select(t); }
    g_free(u);
}
static void on_sheet_tab(GtkButton *b, gpointer d) { (void)b; (void)d; peek_to_tab(); }
static void on_sheet_x(GtkButton *b, gpointer d) { (void)b; (void)d; sheet_close(); }

static void on_file_picked(GObject *src, GAsyncResult *res, gpointer d) {
    int what = GPOINTER_TO_INT(d);
    GFile *f = what == 3 ? gtk_file_dialog_select_folder_finish(GTK_FILE_DIALOG(src), res, NULL)
                         : gtk_file_dialog_open_finish(GTK_FILE_DIALOG(src), res, NULL);
    if (!f) return;
    if (what == 1) import_csv(f);
    else if (what == 3) {
        char *path = g_file_get_path(f);
        if (path) { cfg_put("dl_dir", path); panel_refresh("settings"); }
        g_free(path);
    }
    else {
        char *path = g_file_get_path(f);
        if (path) { cfg_put("wall_picture", path); cfg_put("wall", "picture"); apply_wall(); panel_refresh("settings"); }
        g_free(path);
    }
    g_object_unref(f);
}

static void pick_file(const char *title, int what) {
    GtkFileDialog *fd = gtk_file_dialog_new();
    gtk_file_dialog_set_title(fd, title);
    if (what == 3) gtk_file_dialog_select_folder(fd, B.win, NULL, on_file_picked, GINT_TO_POINTER(what));
    else gtk_file_dialog_open(fd, B.win, NULL, on_file_picked, GINT_TO_POINTER(what));
    g_object_unref(fd);
}

static void launch(const char *path, gboolean folder) {
    GFile *f = g_file_new_for_path(path);
    GtkFileLauncher *l = gtk_file_launcher_new(f);
    if (folder) gtk_file_launcher_open_containing_folder(l, B.win, NULL, NULL, NULL);
    else gtk_file_launcher_launch(l, B.win, NULL, NULL, NULL);
    g_object_unref(l); g_object_unref(f);
}

static void spell_apply(void) {
    gboolean on = cfg_on("spell", FALSE);
    webkit_web_context_set_spell_checking_enabled(B.ctx, on);
    if (!on) return;
    char *lang = g_strdup(g_get_language_names()[0]);
    lang[strcspn(lang, ".@")] = 0;
    const char *const l[] = { strcmp(lang, "C") && strcmp(lang, "POSIX") ? lang : "en_US", NULL };
    webkit_web_context_set_spell_checking_languages(B.ctx, l);
    g_free(lang);
}

static void cookies_apply(void) {
    webkit_cookie_manager_set_accept_policy(webkit_network_session_get_cookie_manager(net()),
        cfg_on("no_3p", TRUE) ? WEBKIT_COOKIE_POLICY_ACCEPT_NO_THIRD_PARTY : WEBKIT_COOKIE_POLICY_ACCEPT_ALWAYS);
}

/* Videos: wait for a click (the default), play muted, or play. */
static void media_apply(void) {
    char *a = cfg_get("autoplay", "deny");
    if (B.pol) g_object_unref(B.pol);
    B.pol = webkit_website_policies_new_with_policies("autoplay", !strcmp(a, "allow") ? WEBKIT_AUTOPLAY_ALLOW
        : !strcmp(a, "muted") ? WEBKIT_AUTOPLAY_ALLOW_WITHOUT_SOUND : WEBKIT_AUTOPLAY_DENY, NULL);
    webkit_settings_set_media_playback_requires_user_gesture(B.settings, !strcmp(a, "deny"));
    g_free(a);
}

static void on_cleared(GObject *m, GAsyncResult *r, gpointer d) {
    if (webkit_website_data_manager_clear_finish(WEBKIT_WEBSITE_DATA_MANAGER(m), r, NULL)) status(d);
}

/* Bookmarks as the HTML file every browser imports, in the downloads folder. */
static void export_bookmarks(void) {
    char *f = data_file("bookmarks"), *txt = NULL, *dir = dl_dir(), *out = g_build_filename(dir, "bolt-bookmarks.html", NULL);
    GString *s = g_string_new("<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV=\"Content-Type\" CONTENT=\"text/html; charset=UTF-8\">\n"
                              "<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n");
    if (g_file_get_contents(f, &txt, NULL, NULL)) {
        char **lines = g_strsplit(txt, "\n", -1);
        for (int i = 0; lines[i]; i++) {
            char **p = g_strsplit(lines[i], "\t", 2);
            if (p[0] && *p[0]) {
                char *u = g_markup_escape_text(p[0], -1), *t = g_markup_escape_text(p[1] && *p[1] ? p[1] : p[0], -1);
                g_string_append_printf(s, "    <DT><A HREF=\"%s\">%s</A>\n", u, t);
                g_free(u); g_free(t);
            }
            g_strfreev(p);
        }
        g_strfreev(lines);
    }
    g_string_append(s, "</DL><p>\n");
    char *m = g_file_set_contents(out, s->str, (gssize)s->len, NULL)
              ? g_strdup_printf("Bookmarks saved to %s", out) : g_strdup("Couldn't save the bookmarks");
    status(m);
    g_free(m); g_string_free(s, TRUE); g_free(txt); g_free(f); g_free(dir); g_free(out);
}

static gboolean in_list(const char *k, const char *list) {
    char *x = g_strconcat(",", k, ",", NULL);
    gboolean r = strstr(list, x) != NULL;
    g_free(x);
    return r;
}

static void settings_set(const char *k, const char *v) {
    gboolean on = !strcmp(v, "true");
    if (g_str_has_prefix(k, "block:")) {
        cfg_set_has("noblock_sites", k + 6, !on);
        if (B.cur && B.cur->view) webkit_web_view_reload(B.cur->view);
        return;
    }
    if (g_str_has_prefix(k, "awake:")) { cfg_set_has("awake_sites", k + 6, on); return; }
    if (!strcmp(k, "tabs")) { B.top = !strcmp(v, "top"); layout(); save_soon(); return; }
    cfg_put(k, v);
    if (!strcmp(k, "theme")) apply_theme();
    else if (g_str_has_prefix(k, "wall")) apply_wall();
    else if (!strcmp(k, "adblock")) { apply_adblock(); if (B.cur && B.cur->view) webkit_web_view_reload(B.cur->view); }
    else if (!strcmp(k, "live_tabs")) { B.max_live = (guint)cfg_int("live_tabs", 5); unload_old(); }
    else if (!strcmp(k, "webgl")) webkit_settings_set_enable_webgl(B.settings, on);
    else if (in_list(k, ",card,roomy,contrast,short_bar,calm,narrow,loadline,")) look_apply();
    else if (!strcmp(k, "show_url")) url_sync();
    else if (!strcmp(k, "dim_sleeping")) tabs_sync();
    else if (!strcmp(k, "tidy_titles")) for (guint i = 0; i < B.tabs->len; i++) tab_label(B.tabs->pdata[i]);
    else if (!strcmp(k, "gpc") || !strcmp(k, "backspace_back") || !strcmp(k, "darken")) {
        scripts_apply();
        status("Pages pick this up when they next load");
    }
    else if (!strcmp(k, "smooth")) webkit_settings_set_enable_smooth_scrolling(B.settings, on);
    else if (!strcmp(k, "tab_links")) webkit_settings_set_enable_tabs_to_links(B.settings, on);
    else if (!strcmp(k, "devtools")) webkit_settings_set_enable_developer_extras(B.settings, on);
    else if (!strcmp(k, "spell")) spell_apply();
    else if (!strcmp(k, "no_3p")) cookies_apply();
    else if (!strcmp(k, "autoplay")) { media_apply(); status("Pages pick this up when they next open"); }
    else if (!strcmp(k, "zoom"))
        for (guint i = 0; i < B.tabs->len; i++) {
            Tab *t = B.tabs->pdata[i];
            if (t->view) webkit_web_view_set_zoom_level(t->view, cfg_int("zoom", 100) / 100.0);
        }
    else if (!strcmp(k, "space_names")) space_label();
    else if (!strcmp(k, "low_priority") || !strcmp(k, "mem_mb") || !strcmp(k, "sync_dir"))
        status("Takes effect the next time bolt starts");
}

static void on_panel_msg(WebKitUserContentManager *m, JSCValue *v, gpointer d) {
    (void)m; (void)d;
    if (!jsc_value_is_string(v)) return;
    char *msg = jsc_value_to_string(v), **a = g_strsplit(msg, "\t", 3);
    if (!a[0]) { g_strfreev(a); g_free(msg); return; }
    const char *c = a[0], *x = a[1], *y = x ? a[2] : NULL;
    if (!strcmp(c, "open") && x) { sheet_close(); Tab *t = tab_new(x, NULL, FALSE, TRUE); tabs_sync(); tab_select(t); }
    else if (!strcmp(c, "panel") && x) panel_open(x);
    else if (!strcmp(c, "set") && x && y) settings_set(x, y);
    else if (!strcmp(c, "delhist") && x) { file_filter("history", keep_not_hist, x); g_clear_pointer(&B.hist, g_ptr_array_unref); }
    else if (!strcmp(c, "clearhist")) {
        char *f = data_file("history");
        g_file_set_contents(f, "", 0, NULL);
        g_free(f);
        g_clear_pointer(&B.hist, g_ptr_array_unref);
        webkit_web_view_reload(B.sheet_view);
        status("History cleared");
    }
    else if (!strcmp(c, "delbm") && x) file_filter("bookmarks", keep_not_first, x);
    else if (!strcmp(c, "copypw") && x && y)
        secret_password_lookup(&PW_SCHEMA, NULL, on_pw_copy, NULL, "host", x, "user", y, NULL);
    else if (!strcmp(c, "delpw") && x && y)
        secret_password_clear(&PW_SCHEMA, NULL, on_pw_cleared, NULL, "host", x, "user", y, NULL);
    else if (!strcmp(c, "importpw")) pick_file("Choose the passwords file (CSV) you exported", 1);
    else if (!strcmp(c, "pickwall")) pick_file("Choose a picture", 2);
    else if (!strcmp(c, "pickdl")) pick_file("Save downloads to", 3);
    else if (!strcmp(c, "exportbm")) export_bookmarks();
    else if (!strcmp(c, "clear") && x) {
        gboolean ck = !strcmp(x, "cookies");
        webkit_website_data_manager_clear(webkit_network_session_get_website_data_manager(net()),
            ck ? WEBKIT_WEBSITE_DATA_COOKIES | WEBKIT_WEBSITE_DATA_LOCAL_STORAGE | WEBKIT_WEBSITE_DATA_INDEXEDDB_DATABASES |
                 WEBKIT_WEBSITE_DATA_SESSION_STORAGE | WEBKIT_WEBSITE_DATA_SERVICE_WORKER_REGISTRATIONS
               : WEBKIT_WEBSITE_DATA_DISK_CACHE | WEBKIT_WEBSITE_DATA_MEMORY_CACHE,
            0, NULL, on_cleared, ck ? "Cookies and site data cleared" : "Cache cleared");
    }
    else if (!strcmp(c, "unhide") && x && y) unhide(x, y);
    else if (!strcmp(c, "unhideall") && x) { unhide(x, NULL); webkit_web_view_reload(B.sheet_view); }
    else if (!strcmp(c, "pick")) { sheet_close(); run_js(PICKER_JS); }
    else if (!strcmp(c, "dlopen") && x) launch(x, FALSE);
    else if (!strcmp(c, "dlfolder") && x) launch(x, TRUE);
    else if (!strcmp(c, "dlcancel") && x) {
        for (guint i = 0; i < B.dls->len; i++) {
            Dl *dl = B.dls->pdata[i];
            if (dl->d && dl->path && !strcmp(dl->path, x)) webkit_download_cancel(dl->d);
        }
    } else if (!strcmp(c, "dlclear")) {
        char *f = data_file("downloads");
        g_file_set_contents(f, "", 0, NULL);
        g_free(f);
        for (guint i = B.dls->len; i-- > 0;) {
            Dl *dl = B.dls->pdata[i];
            if (dl->state != 0) { g_free(dl->path); g_free(dl->uri); g_free(dl); g_ptr_array_remove_index(B.dls, i); }
        }
        webkit_web_view_reload(B.sheet_view);
    }
    g_strfreev(a);
    g_free(msg);
}

static void site_panel(void) {
    char *h = B.cur ? host_of(B.cur->uri) : NULL;
    if (!h) { status("This page has no site settings"); return; }
    char *e = g_uri_escape_string(h, NULL, FALSE), *u = g_strconcat("site/", e, NULL);
    panel_open(u);
    g_free(u); g_free(e); g_free(h);
}

/* -------------------------------------------------------- address field */

static void switch_mode(gboolean on) {
    B.switching = on;
    g_clear_pointer(&B.filter_text, g_free);
    gtk_entry_set_placeholder_text(B.url, on ? "Switch to tab" : "Search or enter address");
    if (!on) {
        tabs_sync();
        if (B.cur) gtk_editable_set_text(GTK_EDITABLE(B.url), B.cur->uri ? B.cur->uri : "");
    } else gtk_editable_set_text(GTK_EDITABLE(B.url), "");
}

/* bolt://settings and friends open as panels, not pages. */
static gboolean panel_uri(const char *uri) {
    if (!g_str_has_prefix(uri, "bolt:")) return FALSE;
    const char *n = uri + 5;
    while (*n == '/') n++;
    panel_open(n);
    return TRUE;
}

static void go(const char *uri) {
    B.typed_len = 0;
    load_tab(B.cur, uri);
    if (B.cur->view) gtk_widget_grab_focus(GTK_WIDGET(B.cur->view));
}

static void on_go(GtkEntry *e, gpointer d) {
    (void)d;
    const char *text = gtk_editable_get_text(GTK_EDITABLE(e));
    if (B.switching) {
        GPtrArray *a = tabs_drawn();
        Tab *pick = a->len ? a->pdata[0] : NULL;
        g_ptr_array_free(a, TRUE);
        switch_mode(FALSE);
        if (pick) tab_select(pick);
        return;
    }
    if (!B.cur) return;
    char *uri = to_uri(text);
    if (panel_uri(uri)) {
        g_free(uri);
        gtk_editable_set_text(GTK_EDITABLE(B.url), B.cur->uri ? B.cur->uri : "");
        return;
    }
    if (!*uri) { g_free(uri); return; }
    /* "example.com" goes to https; if that fails, to http */
    while (*text == ' ') text++;
    g_free(B.cur->fallback);
    B.cur->fallback = g_str_has_prefix(uri, "https://") && !strcmp(uri + 8, text) && cfg_on("https_first", TRUE)
                      ? g_strconcat("http://", text, NULL) : NULL;
    go(uri);
    g_free(uri);
}

static void on_typing(GtkEditable *e, gpointer d) {
    (void)d;
    if (B.completing || !url_focused()) return;
    net();                      /* a page is coming: have the network ready */
    const char *t = gtk_editable_get_text(e);
    if (B.switching) {
        g_free(B.filter_text);
        B.filter_text = g_strdup(t);
        for (guint i = 0; i < B.tabs->len; i++) {
            Tab *x = B.tabs->pdata[i];
            gtk_widget_set_visible(x->btn, tab_shown(x));
        }
        return;
    }
    long len = (long)strlen(t);
    gboolean grew = len > B.typed_len && gtk_editable_get_position(e) == (int)g_utf8_strlen(t, -1);
    B.typed_len = len;
    if (complete_id) { g_source_remove(complete_id); complete_id = 0; }
    if (grew && keep_data()) complete_id = g_timeout_add_full(G_PRIORITY_DEFAULT, 120, complete_idle, g_strdup(t), g_free);
    /* DNS lookup while typing, so it is done by the time Enter is pressed */
    while (*t == ' ') t++;
    const char *h = strstr(t, "://");
    h = h ? h + 3 : t;
    size_t n = strcspn(h, "/:? ");
    if (h[n] == ' ' || !memchr(h, '.', n)) {
        char *s = search_url("x"), *sh = host_of(s);
        if (sh) webkit_network_session_prefetch_dns(net(), sh);
        g_free(s); g_free(sh);
        return;
    }
    char *host = g_strndup(h, n);
    if (n > 3 && host[n - 1] != '.') webkit_network_session_prefetch_dns(net(), host);
    g_free(host);
}

static void on_url_leave(GtkEventControllerFocus *c, gpointer d) {
    (void)c; (void)d;
    if (B.switching) switch_mode(FALSE);
    else if (B.cur) gtk_editable_set_text(GTK_EDITABLE(B.url), B.cur->uri ? B.cur->uri : "");
    B.typed_len = 0;
    url_sync();
}

/* As in Search, the address field is out of the way until it's wanted:
 * Ctrl+L, Ctrl+K, a click on the tab you're on, or a blank tab. Tabs across
 * the top keep it showing. */
static void url_sync(void) {
    if (!B.url) return;
    gboolean blank = B.cur && !B.cur->view && (!B.cur->uri || !*B.cur->uri);
    gboolean show = B.top || B.switching || blank || url_focused() || cfg_on("show_url", FALSE);
    gtk_widget_set_visible(GTK_WIDGET(B.url), show);
    /* The column: 232 px as in Search; icons only (52) when narrowed, widening for the field */
    gtk_widget_set_size_request(B.side, B.top ? -1 : B.narrow && !show ? 52 : 232, -1);
}

static void focus_url(void) {
    gtk_widget_set_visible(B.side, TRUE);
    gtk_widget_set_visible(GTK_WIDGET(B.url), TRUE);
    gtk_widget_grab_focus(GTK_WIDGET(B.url));
    url_sync();
    gtk_editable_select_region(GTK_EDITABLE(B.url), 0, -1);
    B.typed_len = 0;
}

/* ------------------------------------------------------------------ find */

static void on_find(GtkEditable *e, gpointer d) {
    (void)d;
    if (!B.cur || !B.cur->view) return;
    WebKitFindController *fc = webkit_web_view_get_find_controller(B.cur->view);
    const char *t = gtk_editable_get_text(e);
    if (*t) webkit_find_controller_search(fc, t, WEBKIT_FIND_OPTIONS_CASE_INSENSITIVE |
                                          WEBKIT_FIND_OPTIONS_WRAP_AROUND, G_MAXUINT);
    else webkit_find_controller_search_finish(fc);
}

static void on_find_next(GtkSearchEntry *e, gpointer d) {
    (void)e; (void)d;
    if (B.cur && B.cur->view) webkit_find_controller_search_next(webkit_web_view_get_find_controller(B.cur->view));
}

static void find_close(void) {
    gtk_widget_set_visible(B.find, FALSE);
    if (B.cur && B.cur->view) {
        webkit_find_controller_search_finish(webkit_web_view_get_find_controller(B.cur->view));
        gtk_widget_grab_focus(GTK_WIDGET(B.cur->view));
    }
}

/* ------------------------------------------------------------------- keys */

static void on_paste(GObject *src, GAsyncResult *res, gpointer d) {
    (void)d;
    char *text = gdk_clipboard_read_text_finish(GDK_CLIPBOARD(src), res, NULL);
    if (text && *text) {
        B.switching = FALSE;
        gtk_editable_set_text(GTK_EDITABLE(B.url), text);
        on_go(B.url, NULL);
    }
    g_free(text);
}

static gboolean on_key(GtkEventControllerKey *c, guint keyval, guint code, GdkModifierType mods, gpointer d) {
    (void)d;
    gboolean ctrl = mods & GDK_CONTROL_MASK, alt = mods & GDK_ALT_MASK, shift = mods & GDK_SHIFT_MASK;
    WebKitWebView *v = B.cur ? B.cur->view : NULL;
    /* The key as if no modifier were held: Shift+1 is 1, Shift+[ is [. */
    guint key = 0;
    if (!gdk_display_translate_key(gtk_widget_get_display(GTK_WIDGET(B.win)), code, 0,
                                   (int)gtk_event_controller_key_get_group(c), &key, NULL, NULL, NULL))
        key = keyval;
    key = gdk_keyval_to_lower(key);
    if (key == GDK_KEY_Escape) {
        if (B.sheet_view) { sheet_close(); return TRUE; }
        if (gtk_widget_get_visible(B.find)) { find_close(); return TRUE; }
        if (B.bar_cb) { bar_answer(0); return TRUE; }
        if (url_focused()) {
            if (B.switching) switch_mode(FALSE);
            if (v) gtk_widget_grab_focus(GTK_WIDGET(v));
            return TRUE;
        }
        if (v && webkit_web_view_is_loading(v) && cfg_on("esc_stop", TRUE)) { webkit_web_view_stop_loading(v); return TRUE; }
        return FALSE;                                   /* the page gets it */
    }
    /* Shift+Return in the field: search with the second engine. */
    if (shift && !ctrl && !alt && (key == GDK_KEY_Return || key == GDK_KEY_KP_Enter) && url_focused() && !B.switching && B.cur) {
        const char *t = gtk_editable_get_text(GTK_EDITABLE(B.url));
        if (!*t) return TRUE;
        char *u = search_with("engine2", t);
        go(u);
        g_free(u);
        return TRUE;
    }
    if (B.sheet_view && B.sheet_peek && ctrl && (key == GDK_KEY_Return || key == GDK_KEY_KP_Enter)) {
        peek_to_tab(); return TRUE; }
    /* Spaces: Alt+1..9 (or Ctrl+Alt+1..9), add Shift to move the tab there. */
    char *sk = cfg_get("space_key", "alt");
    gboolean want_ctrl = !strcmp(sk, "ctrl+alt");
    g_free(sk);
    if (alt && ctrl == want_ctrl && key >= GDK_KEY_1 && key <= GDK_KEY_9) {
        if (shift) space_move((int)(key - GDK_KEY_1)); else space_go((int)(key - GDK_KEY_1));
        return TRUE;
    }
    if (ctrl && (key == GDK_KEY_Tab || key == GDK_KEY_ISO_Left_Tab)) {
        tab_step(shift || keyval == GDK_KEY_ISO_Left_Tab ? -1 : 1); return TRUE; }
    if (ctrl && key == GDK_KEY_Page_Down) { tab_step(1); return TRUE; }
    if (ctrl && key == GDK_KEY_Page_Up) { tab_step(-1); return TRUE; }
    if (key == GDK_KEY_F5) { if (v) webkit_web_view_reload(v); return TRUE; }
    if (alt && !ctrl && key == GDK_KEY_Left)  { if (v) webkit_web_view_go_back(v); return TRUE; }
    if (alt && !ctrl && key == GDK_KEY_Right) { if (v) webkit_web_view_go_forward(v); return TRUE; }
    if (!ctrl) return FALSE;
    if (alt && (key == GDK_KEY_Left || key == GDK_KEY_Right)) {     /* the other side of a split */
        if (B.cur && B.cur->partner && (key == GDK_KEY_Left) == !B.cur->left) tab_select(B.cur->partner);
        return TRUE;
    }
    if (key >= GDK_KEY_1 && key <= GDK_KEY_9 && !shift && !alt) {
        GPtrArray *a = tabs_drawn();
        if (a->len) tab_select(a->pdata[key == GDK_KEY_9 ? a->len - 1 : MIN(key - GDK_KEY_1, a->len - 1)]);
        g_ptr_array_free(a, TRUE);
        return TRUE;
    }
    switch (key) {
    case GDK_KEY_l:
        if (alt) { panel_open("passwords"); return TRUE; }
        switch_mode(FALSE); focus_url(); return TRUE;
    case GDK_KEY_k: focus_url(); switch_mode(TRUE); return TRUE;
    case GDK_KEY_t:
        if (shift) {
            if (B.closed->len) {
                char *u = g_ptr_array_steal_index(B.closed, B.closed->len - 1);
                Tab *t = tab_new(u, NULL, FALSE, TRUE);
                tabs_sync();
                tab_select(t);
                g_free(u);
            }
        } else new_tab(FALSE);
        return TRUE;
    case GDK_KEY_n:
        if (alt) { split_toggle(); return TRUE; }
        if (shift) { new_tab(TRUE); return TRUE; }
        return FALSE;
    case GDK_KEY_w: if (B.sheet_view) sheet_close(); else if (B.cur) tab_close(B.cur); return TRUE;
    case GDK_KEY_q: if (!quit_asks()) on_quit_answer(1); return TRUE;
    case GDK_KEY_bracketleft:  if (shift) tab_step(-1); else if (v) webkit_web_view_go_back(v); return TRUE;
    case GDK_KEY_bracketright: if (shift) tab_step(1); else if (v) webkit_web_view_go_forward(v); return TRUE;
    case GDK_KEY_r:
        if (alt) { if (v) webkit_web_view_reload_bypass_cache(v); }
        else if (shift) run_js(READER_JS);
        else if (v) webkit_web_view_reload(v);
        return TRUE;
    case GDK_KEY_s:
        if (shift) { B.top = !B.top; layout(); }
        else gtk_widget_set_visible(B.side, !gtk_widget_get_visible(B.side));
        save_soon();
        return TRUE;
    case GDK_KEY_p:
        if (alt) { pin_toggle(B.cur); return TRUE; }
        if (shift) { float_toggle(); return TRUE; }
        return FALSE;
    case GDK_KEY_f:
        gtk_widget_set_visible(B.find, TRUE);
        gtk_widget_grab_focus(B.find);
        gtk_editable_select_region(GTK_EDITABLE(B.find), 0, -1);
        return TRUE;
    case GDK_KEY_g:
        if (v) {
            WebKitFindController *fc = webkit_web_view_get_find_controller(v);
            if (shift) webkit_find_controller_search_previous(fc);
            else webkit_find_controller_search_next(fc);
        }
        return TRUE;
    case GDK_KEY_h:
        if (shift) { run_js(PICKER_JS); return TRUE; }
        panel_open("history"); return TRUE;
    case GDK_KEY_y: panel_open("history"); return TRUE;
    case GDK_KEY_j: if (shift) { panel_open("downloads"); return TRUE; } return FALSE;
    case GDK_KEY_b: if (shift) bookmark_toggle(); else panel_open("bookmarks"); return TRUE;
    case GDK_KEY_comma: panel_open("settings"); return TRUE;
    case GDK_KEY_i:
        if (shift) {                            /* the Web Inspector, when turned on */
            if (v && cfg_on("devtools", FALSE)) webkit_web_inspector_show(webkit_web_view_get_inspector(v));
            else status("Turn on developer tools in Settings first");
        } else site_panel();
        return TRUE;
    case GDK_KEY_u: if (shift) { site_panel(); return TRUE; } return FALSE;
    case GDK_KEY_d: if (B.cur) { Tab *t = tab_new(B.cur->uri, B.cur->title, B.cur->priv, TRUE); tabs_sync(); tab_select(t); } return TRUE;
    case GDK_KEY_c:
        if (shift && B.cur) {
            gdk_clipboard_set_text(gtk_widget_get_clipboard(GTK_WIDGET(B.win)), B.cur->uri);
            status("Address copied");
            return TRUE;
        }
        return FALSE;
    case GDK_KEY_v:
        if (shift) {
            gdk_clipboard_read_text_async(gtk_widget_get_clipboard(GTK_WIDGET(B.win)), NULL, on_paste, NULL);
            return TRUE;
        }
        return FALSE;
    case GDK_KEY_equal: case GDK_KEY_plus: case GDK_KEY_KP_Add:
        if (v) webkit_web_view_set_zoom_level(v, webkit_web_view_get_zoom_level(v) + 0.1);
        return TRUE;
    case GDK_KEY_minus: case GDK_KEY_KP_Subtract:
        if (v) webkit_web_view_set_zoom_level(v, webkit_web_view_get_zoom_level(v) - 0.1);
        return TRUE;
    case GDK_KEY_0: if (v) webkit_web_view_set_zoom_level(v, 1.0); return TRUE;
    }
    return FALSE;
}

/* Drop a tab on the page: split view. Drop a link from another app: a tab. */
static gboolean on_drop(GtkDropTarget *dt, const GValue *val, double x, double y, gpointer d) {
    (void)dt; (void)x; (void)y; (void)d;
    const char *s = g_value_get_string(val);
    void *p = NULL;
    if (!s) return FALSE;
    if (sscanf(s, "bolt-tab:%p", &p) == 1) {
        if (tab_alive(p) && p != B.cur) split_with(B.cur, p);
        return TRUE;
    }
    char *u = to_uri(s);
    if (*u) { Tab *t = tab_new(u, NULL, FALSE, TRUE); tabs_sync(); tab_select(t); }
    g_free(u);
    return TRUE;
}

/* ---------------------------------------------------------------- updates */

/* bolt updates itself from the git folder install.sh was run in: pull,
 * build, swap the binary in for the next launch. Nothing restarts. */
/* $1 source folder, $2 installed binary, $3 file holding the commit $2 was
 * built from. Compare against that, not the old HEAD, so a failed build is
 * retried next time instead of being skipped as "up to date". */
static const char UPDATE_SH[] =
    "cd \"$1\" || exit 1; git pull -q --ff-only || exit 1; h=$(git rev-parse HEAD) || exit 1; "
    "[ \"$h\" = \"$(cat \"$3\" 2>/dev/null)\" ] && { echo current; exit 0; }; "
    "make -s bolt && install -m755 bolt \"$2.new\" && mv -f \"$2.new\" \"$2\" && echo \"$h\" > \"$3\" && "
    "\"$2\" --prepare && echo updated";

static GSubprocess *update_spawn(GSubprocessFlags flags) {
    char *f = g_build_filename(g_get_user_data_dir(), "bolt", "source", NULL), *src = NULL;
    char *stamp = g_build_filename(g_get_user_data_dir(), "bolt", "built", NULL);
    g_file_get_contents(f, &src, NULL, NULL);
    g_free(f);
    if (src) g_strstrip(src);
    char *exe = g_file_read_link("/proc/self/exe", NULL);
    GSubprocess *p = NULL;
    if (src && *src && exe && g_file_test(src, G_FILE_TEST_IS_DIR))
        p = g_subprocess_new(flags, NULL, "sh", "-c", UPDATE_SH, "sh", src, exe, stamp, NULL);
    g_free(src); g_free(exe); g_free(stamp);
    return p;
}

static void on_updated(GObject *s, GAsyncResult *r, gpointer d) {
    (void)d;
    char *out = NULL;
    if (g_subprocess_communicate_utf8_finish(G_SUBPROCESS(s), r, &out, NULL, NULL) && out && strstr(out, "updated"))
        status("bolt was updated. The new version starts next time");
    g_free(out);
    g_object_unref(s);
}

static gboolean update_check(gpointer d) {
    (void)d;
    char *stamp = g_build_filename(B.datadir, "update-check", NULL);
    GStatBuf st;
    gboolean due = g_stat(stamp, &st) != 0 || g_get_real_time() / G_USEC_PER_SEC - st.st_mtime > 86400;
    if (due) {
        g_file_set_contents(stamp, "", 0, NULL);
        GSubprocess *p = update_spawn(G_SUBPROCESS_FLAGS_STDOUT_PIPE | G_SUBPROCESS_FLAGS_STDERR_SILENCE);
        if (p) g_subprocess_communicate_utf8_async(p, NULL, NULL, on_updated, NULL);
    }
    g_free(stamp);
    return G_SOURCE_REMOVE;
}

/* ---------------------------------------------------------------- window */

/* Search's look (its Design.swift): greys only, the page as the ground, a
 * hairline between the column and the page, 28 px rows with 9 px corners, a
 * letter mark before each title, pins as pale tiles. Light, then dark. */
static const char CSS[] =
    "window.bolt{background:#fff;color:#171717;}"
    ".side{background:#fff;padding:10px 10px 6px;border-right:1px solid #e8e8e8;}"
    ".side.top{border-right:none;border-bottom:1px solid #e8e8e8;padding:6px 10px;}"
    "entry.url{min-height:28px;border-radius:9px;border:none;outline:none;box-shadow:none;background:#efefef;"
    "padding:0 10px;font-size:13px;color:#171717;}"
    "entry.url progress{background:none;border:none;box-shadow:none;}"
    ".space{font-size:11px;font-weight:600;color:#8c8c8c;padding:0 10px 2px;}"
    ".tab{min-height:28px;padding:0 10px;border-radius:9px;border:none;box-shadow:none;outline:none;"
    "background:none;color:#8c8c8c;font-size:13px;font-weight:normal;}"
    ".tab:hover{background:#f6f6f6;}"
    ".tab.current{background:#efefef;color:#171717;}"
    ".mark{min-width:15px;min-height:15px;border-radius:4px;background:alpha(black,.06);font-size:9px;font-weight:600;}"
    ".tab.loading .mark{animation:pulse 1s ease-in-out infinite;}"
    "@keyframes pulse{50%{opacity:.25;}}"
    ".tab.pin{min-height:36px;min-width:49px;padding:0;background:alpha(black,.035);font-weight:500;}"
    ".tab.pin:hover{background:alpha(black,.063);}.tab.pin.current{background:alpha(black,.10);}"
    ".side.top .tab.pin{min-height:28px;min-width:30px;}"
    ".side.top .tab{min-width:150px;}"
    ".tab.newtab,.tab.newtab:hover{color:#c4c4c4;background:none;}.tab.newtab:hover{color:#8c8c8c;}"
    ".tab.newtab .mark{background:none;font-size:15px;font-weight:normal;}"
    ".side.top .tab.newtab{min-width:30px;}"
    ".tab.private label{font-style:italic;}"
    ".tab.split{background:alpha(black,.035);}.tab.split.current{background:#efefef;}"
    ".status{font-size:11px;color:#8c8c8c;padding:4px 10px;}"
    "button.quiet{min-height:24px;padding:0 10px;border-radius:7px;border:none;box-shadow:none;"
    "background:#efefef;color:#171717;font-size:12px;}button.quiet:hover{background:#e6e6e6;}"
    ".bar{padding:6px 12px;background:#fff;border-bottom:1px solid #e8e8e8;font-size:13px;}"
    ".sheet{background:#fff;border-radius:10px;border:1px solid #e8e8e8;box-shadow:0 12px 40px alpha(black,.16);}"
    ".sheet .head{padding:6px 8px 6px 14px;border-bottom:1px solid #e8e8e8;font-size:13px;color:#8c8c8c;}"
    ".find{margin:6px 10px;min-height:28px;border-radius:9px;border:none;box-shadow:none;outline:none;background:#efefef;}"
    "paned>separator{background:#e8e8e8;min-width:1px;min-height:1px;}"
    ".focused{outline:2px solid alpha(#171717,.18);outline-offset:-2px;}"
    ".away{color:#8c8c8c;}"
    /* dark: ground 11%, ink 93%, muted 58%, hairline 20%, live 17.5%, hover 15% */
    "window.bolt.dark{background:#1c1c1c;color:#ededed;}"
    ".dark .side{background:#1c1c1c;border-color:#333;}"
    ".dark entry.url,.dark .find{background:#2d2d2d;color:#ededed;}"
    ".dark .space,.dark .status,.dark .tab,.dark .away,.dark .sheet .head{color:#949494;}"
    ".dark .tab:hover{background:#262626;}.dark .tab.current{background:#2d2d2d;color:#ededed;}"
    ".dark .mark{background:alpha(white,.08);}"
    ".dark .tab.pin{background:alpha(white,.04);}.dark .tab.pin:hover{background:alpha(white,.073);}"
    ".dark .tab.pin.current{background:alpha(white,.112);}"
    ".dark .tab.newtab,.dark .tab.newtab:hover{color:#525252;background:none;}.dark .tab.newtab:hover{color:#949494;}"
    ".dark .tab.split{background:alpha(white,.04);}.dark .tab.split.current{background:#2d2d2d;}"
    ".dark button.quiet{background:#2d2d2d;color:#ededed;}.dark button.quiet:hover{background:#383838;}"
    ".dark .bar,.dark .sheet{background:#1c1c1c;border-color:#333;}.dark .sheet .head{border-color:#333;}"
    ".dark paned>separator{background:#333;}.dark .focused{outline-color:alpha(white,.2);}"
    /* Settings: the page as a card on Search's frame grey, roomier rows, high
     * contrast, a shorter top bar, no pulsing, faint sleeping tabs, the loading line */
    "window.bolt.card,.card .side{background:#f3f3f3;border:none;}"
    ".card .page{margin:8px 8px 8px 0;border-radius:10px;background:#fff;box-shadow:0 0 0 1px alpha(black,.07);}"
    ".card.tops .page{margin:0 8px 8px;}"
    ".card .tab:hover{background:alpha(black,.04);}.card .tab.current,.card entry.url{background:#fff;}"
    ".dark.card .tab:hover{background:alpha(white,.04);}.dark.card .tab.current,.dark.card entry.url{background:#262626;}"
    "window.bolt.dark.card,.dark.card .side{background:#131313;}"
    ".dark.card .page{background:#1c1c1c;box-shadow:0 0 0 1px alpha(white,.07);}"
    ".roomy .tab,.roomy entry.url{min-height:36px;font-size:14.5px;}"
    ".contrast .tab,.contrast .space,.contrast .status{color:#4d4d4d;}"
    ".dark.contrast .tab,.dark.contrast .space,.dark.contrast .status{color:#c4c4c4;}"
    ".contrast .tab.current{color:#000;}.dark.contrast .tab.current{color:#fff;}"
    ".contrast .tab.newtab{color:#8c8c8c;}.dark.contrast .tab.newtab{color:#737373;}"
    ".short .side.top{padding:3px 8px;}.short .side.top .tab,.short .side.top entry.url{min-height:24px;}"
    ".calm .tab.loading .mark{animation:none;}"
    ".narrow .side:not(.top) .tab{padding:0;}.narrow .side:not(.top) .mark{min-width:20px;min-height:20px;font-size:10px;border-radius:5px;}"
    ".tab.asleep>box{opacity:.55;}"
    "progressbar.loadline trough{min-height:2px;background:none;border:none;box-shadow:none;}"
    "progressbar.loadline progress{min-height:2px;border:none;border-radius:0;background:alpha(#171717,.45);}"
    ".dark progressbar.loadline progress{background:alpha(white,.5);}";

static gboolean on_close_request(GtkWindow *w, gpointer d) { (void)w; (void)d; save_now(NULL); return quit_asks(); }

static GtkWidget *flat_button(const char *label, GCallback cb) {
    GtkWidget *b = gtk_button_new_with_label(label);
    gtk_widget_add_css_class(b, "quiet");
    gtk_widget_set_focusable(b, FALSE);
    g_signal_connect(b, "clicked", cb, NULL);
    return b;
}

static WebKitUserContentManager *ucm_new(void) {
    WebKitUserContentManager *m = webkit_user_content_manager_new();
    webkit_user_content_manager_register_script_message_handler(m, "bolthide", NULL);
    g_signal_connect(m, "script-message-received::bolthide", G_CALLBACK(on_hide_msg), NULL);
    webkit_user_content_manager_register_script_message_handler(m, "boltpw", "bolt");
    g_signal_connect(m, "script-message-received::boltpw", G_CALLBACK(on_pw_msg), NULL);
    return m;
}

static void activate(void) {
    /* Load the compiled block list first: it is read off-thread while the
     * window is built. Pages start loading once it is in. */
    B.ucm = ucm_new();
    B.ucm_nb = ucm_new();
    scripts_apply();
    setup_adblock();
    hidden_reload();
    B.ucm_panel = webkit_user_content_manager_new();
    webkit_user_content_manager_register_script_message_handler(B.ucm_panel, "bolt", NULL);
    g_signal_connect(B.ucm_panel, "script-message-received::bolt", G_CALLBACK(on_panel_msg), NULL);

    /* Classic scrollbars: overlay ones fade in and out on every page load,
     * which repaints the whole window for seconds (~0.8 s CPU without a GPU). */
    g_object_set(gtk_settings_get_default(), "gtk-overlay-scrolling", FALSE, NULL);
    apply_theme();
    if (gnome_iface) g_signal_connect(gnome_iface, "changed::color-scheme", G_CALLBACK(on_scheme_changed), NULL);

    B.settings = webkit_settings_new_with_settings(
        "enable-developer-extras", cfg_on("devtools", FALSE),
        "enable-write-console-messages-to-stdout", FALSE,
        "enable-smooth-scrolling", cfg_on("smooth", FALSE),
        "enable-tabs-to-links", cfg_on("tab_links", TRUE),
        "enable-back-forward-navigation-gestures", FALSE,
        "enable-page-cache", TRUE,
        "enable-webgl", g_getenv("BOLT_WEBGL") != NULL || cfg_on("webgl", FALSE),
        "javascript-can-open-windows-automatically", FALSE,
        NULL);
    if (B.cpu)
        webkit_settings_set_hardware_acceleration_policy(B.settings, WEBKIT_HARDWARE_ACCELERATION_POLICY_NEVER);
    media_apply();
    B.http_ok = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL);

    /* Memory: page and network processes start shedding caches at ~1/3 and
     * ~1/2 of the budget, checked every 5 s, instead of growing until the
     * system swaps. */
    WebKitMemoryPressureSettings *mp = webkit_memory_pressure_settings_new();
    const char *mem = g_getenv("BOLT_MEM_MB");
    webkit_memory_pressure_settings_set_memory_limit(mp, mem ? (guint)atoi(mem) : (guint)cfg_int("mem_mb", 1024));
    webkit_memory_pressure_settings_set_poll_interval(mp, 5.0);
    webkit_network_session_set_memory_pressure_settings(mp);
    B.ctx = WEBKIT_WEB_CONTEXT(g_object_new(WEBKIT_TYPE_WEB_CONTEXT, "memory-pressure-settings", mp, NULL));
    webkit_memory_pressure_settings_free(mp);
    /* Smaller memory caches, fewer pages kept for Back, and a disk cache of
     * tens of MB instead of up to a GB. */
    webkit_web_context_set_cache_model(B.ctx, WEBKIT_CACHE_MODEL_DOCUMENT_BROWSER);
    webkit_web_context_register_uri_scheme(B.ctx, "bolt", on_bolt_scheme, NULL, NULL);
    if (cfg_on("spell", FALSE)) spell_apply();

    /* Tabs: the last session, as placeholders (nothing loads until a tab is
     * shown), then the address given on the command line. The page engine
     * for the tab on screen starts now, so its processes boot while the
     * window is built (~40 ms sooner than after it). */
    int cur = keep_data() ? restore_session() : -1;
    char *start = B.start_url ? to_uri(B.start_url) : NULL;
    if (start && !g_str_has_prefix(start, "bolt:")) {
        tab_new(start, NULL, FALSE, FALSE);
        cur = (int)B.tabs->len - 1;
    }
    if (B.tabs->len == 0) { tab_new("", NULL, FALSE, FALSE); cur = 0; }
    if (cur < 0 || cur >= (int)B.tabs->len) cur = (int)B.tabs->len - 1;
    Tab *first = B.tabs->pdata[cur];
    if (first->uri && *first->uri && !g_str_has_prefix(first->uri, "bolt:") && !first->partner) ensure_view(first);


    GtkCssProvider *css = gtk_css_provider_new();
    gtk_css_provider_load_from_string(css, CSS);
    gtk_style_context_add_provider_for_display(gdk_display_get_default(), GTK_STYLE_PROVIDER(css),
                                               GTK_STYLE_PROVIDER_PRIORITY_APPLICATION);
    g_object_unref(css);
    B.wallcss = gtk_css_provider_new();
    gtk_style_context_add_provider_for_display(gdk_display_get_default(), GTK_STYLE_PROVIDER(B.wallcss),
                                               GTK_STYLE_PROVIDER_PRIORITY_APPLICATION);
    apply_wall();

    B.url = GTK_ENTRY(gtk_entry_new());
    gtk_widget_add_css_class(GTK_WIDGET(B.url), "url");
    gtk_entry_set_placeholder_text(B.url, "Search or enter address");
    gtk_entry_set_input_purpose(B.url, GTK_INPUT_PURPOSE_URL);
    g_signal_connect(B.url, "activate", G_CALLBACK(on_go), NULL);
    g_signal_connect(B.url, "changed", G_CALLBACK(on_typing), NULL);
    GtkEventController *fc = gtk_event_controller_focus_new();
    g_signal_connect(fc, "leave", G_CALLBACK(on_url_leave), NULL);
    gtk_widget_add_controller(GTK_WIDGET(B.url), fc);

    B.spacelbl = gtk_label_new(NULL);
    gtk_widget_add_css_class(B.spacelbl, "space");
    gtk_label_set_xalign(GTK_LABEL(B.spacelbl), 0);
    B.pins = gtk_grid_new();
    gtk_widget_set_halign(B.pins, GTK_ALIGN_START);
    gtk_grid_set_row_spacing(GTK_GRID(B.pins), 2);
    gtk_grid_set_column_spacing(GTK_GRID(B.pins), 2);
    B.tabbox = gtk_box_new(GTK_ORIENTATION_VERTICAL, 2);
    {
        GtkWidget *row = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 8), *m = gtk_label_new("+");
        gtk_widget_add_css_class(m, "mark");
        gtk_box_append(GTK_BOX(row), m);
        gtk_box_append(GTK_BOX(row), gtk_label_new("New tab"));
        B.newtab = g_object_ref_sink(gtk_button_new());
        gtk_button_set_child(GTK_BUTTON(B.newtab), row);
        gtk_widget_add_css_class(B.newtab, "tab");
        gtk_widget_add_css_class(B.newtab, "newtab");
        gtk_widget_set_focusable(B.newtab, FALSE);
        g_signal_connect(B.newtab, "clicked", G_CALLBACK(on_newtab_click), NULL);
    }
    B.tabscroll = gtk_scrolled_window_new();
    gtk_scrolled_window_set_child(GTK_SCROLLED_WINDOW(B.tabscroll), B.tabbox);
    B.status = gtk_label_new(NULL);
    gtk_widget_add_css_class(B.status, "status");
    gtk_label_set_wrap(GTK_LABEL(B.status), TRUE);       /* wrap, never widen the sidebar */
    gtk_label_set_wrap_mode(GTK_LABEL(B.status), PANGO_WRAP_WORD_CHAR);
    gtk_label_set_max_width_chars(GTK_LABEL(B.status), 1);
    gtk_label_set_xalign(GTK_LABEL(B.status), 0);
    gtk_widget_set_visible(B.status, FALSE);

    B.side = gtk_box_new(GTK_ORIENTATION_VERTICAL, 6);
    gtk_widget_add_css_class(B.side, "side");
    gtk_box_append(GTK_BOX(B.side), B.spacelbl);
    gtk_box_append(GTK_BOX(B.side), GTK_WIDGET(B.url));
    gtk_box_append(GTK_BOX(B.side), B.pins);
    gtk_box_append(GTK_BOX(B.side), B.tabscroll);
    gtk_box_append(GTK_BOX(B.side), B.status);

    B.stack = gtk_stack_new();
    gtk_widget_set_hexpand(B.stack, TRUE);
    gtk_widget_set_vexpand(B.stack, TRUE);
    B.wall = g_object_ref_sink(gtk_box_new(GTK_ORIENTATION_VERTICAL, 0));
    gtk_widget_add_css_class(B.wall, "wall");
    B.away = g_object_ref_sink(gtk_label_new("This tab is playing in its own window.\nCtrl+Shift+P brings it back."));
    gtk_widget_add_css_class(B.away, "away");
    gtk_label_set_justify(GTK_LABEL(B.away), GTK_JUSTIFY_CENTER);
    B.find = gtk_search_entry_new();
    gtk_widget_add_css_class(B.find, "find");
    gtk_widget_set_visible(B.find, FALSE);
    g_signal_connect(B.find, "search-changed", G_CALLBACK(on_find), NULL);
    g_signal_connect(B.find, "activate", G_CALLBACK(on_find_next), NULL);

    B.bar = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 6);
    gtk_widget_add_css_class(B.bar, "bar");
    B.bar_lbl = gtk_label_new(NULL);
    gtk_label_set_xalign(GTK_LABEL(B.bar_lbl), 0);
    gtk_widget_set_hexpand(B.bar_lbl, TRUE);
    gtk_label_set_ellipsize(GTK_LABEL(B.bar_lbl), PANGO_ELLIPSIZE_END);
    B.bar_yes = flat_button("", G_CALLBACK(on_bar_yes));
    B.bar_no = flat_button("", G_CALLBACK(on_bar_no));
    gtk_box_append(GTK_BOX(B.bar), B.bar_lbl);
    gtk_box_append(GTK_BOX(B.bar), B.bar_yes);
    gtk_box_append(GTK_BOX(B.bar), B.bar_no);
    gtk_box_append(GTK_BOX(B.bar), flat_button("✕", G_CALLBACK(on_bar_x)));
    gtk_widget_set_visible(B.bar, FALSE);

    GtkWidget *content = B.content = gtk_box_new(GTK_ORIENTATION_VERTICAL, 0);
    gtk_box_append(GTK_BOX(content), B.bar);
    gtk_box_append(GTK_BOX(content), B.stack);
    gtk_box_append(GTK_BOX(content), B.find);

    /* Panels and peeks float over the page. */
    B.sheet = gtk_box_new(GTK_ORIENTATION_VERTICAL, 0);
    gtk_widget_add_css_class(B.sheet, "sheet");
    gtk_widget_add_css_class(B.sheet, "background");
    gtk_widget_set_margin_top(B.sheet, 28);
    gtk_widget_set_margin_bottom(B.sheet, 28);
    gtk_widget_set_margin_start(B.sheet, 48);
    gtk_widget_set_margin_end(B.sheet, 48);
    gtk_widget_set_overflow(B.sheet, GTK_OVERFLOW_HIDDEN);
    GtkWidget *head = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 6);
    gtk_widget_add_css_class(head, "head");
    B.sheet_title = gtk_label_new(NULL);
    gtk_label_set_xalign(GTK_LABEL(B.sheet_title), 0);
    gtk_label_set_ellipsize(GTK_LABEL(B.sheet_title), PANGO_ELLIPSIZE_END);
    gtk_widget_set_hexpand(B.sheet_title, TRUE);
    B.sheet_tab = flat_button("Open as tab (Ctrl+Enter)", G_CALLBACK(on_sheet_tab));
    gtk_box_append(GTK_BOX(head), B.sheet_title);
    gtk_box_append(GTK_BOX(head), B.sheet_tab);
    gtk_box_append(GTK_BOX(head), flat_button("✕", G_CALLBACK(on_sheet_x)));
    gtk_box_append(GTK_BOX(B.sheet), head);
    gtk_widget_set_visible(B.sheet, FALSE);
    B.overlay = gtk_overlay_new();
    gtk_overlay_set_child(GTK_OVERLAY(B.overlay), content);
    gtk_widget_add_css_class(B.overlay, "page");
    gtk_widget_set_overflow(B.overlay, GTK_OVERFLOW_HIDDEN);    /* the card's corners */
    gtk_overlay_add_overlay(GTK_OVERLAY(B.overlay), B.sheet);
    GtkDropTarget *drop = gtk_drop_target_new(G_TYPE_STRING, GDK_ACTION_COPY);
    gtk_event_controller_set_propagation_phase(GTK_EVENT_CONTROLLER(drop), GTK_PHASE_CAPTURE);
    g_signal_connect(drop, "drop", G_CALLBACK(on_drop), NULL);
    gtk_widget_add_controller(B.overlay, GTK_EVENT_CONTROLLER(drop));

    B.root = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 0);
    gtk_box_append(GTK_BOX(B.root), B.side);
    gtk_box_append(GTK_BOX(B.root), B.overlay);

    B.win = GTK_WINDOW(gtk_application_window_new(B.app));
    gtk_window_set_title(B.win, "bolt");
    gtk_widget_add_css_class(GTK_WIDGET(B.win), "bolt");
    apply_theme();
    look_apply();
    gtk_window_set_default_size(B.win, 1280, 820);
    gtk_window_set_child(B.win, B.root);
    g_signal_connect(B.win, "close-request", G_CALLBACK(on_close_request), NULL);
    GtkEventController *keys = gtk_event_controller_key_new();
    gtk_event_controller_set_propagation_phase(keys, GTK_PHASE_CAPTURE);
    g_signal_connect(keys, "key-pressed", G_CALLBACK(on_key), NULL);
    gtk_widget_add_controller(GTK_WIDGET(B.win), keys);

    if (B.folded) gtk_widget_set_visible(B.side, FALSE);
    layout();
    tab_select(first);
    trim_soon();                                /* blank window: hand back start-up memory */
    gtk_window_present(B.win);
    if (!B.cur->uri || !*B.cur->uri) focus_url();
    if (start) panel_uri(start);
    g_free(start);
    if (keep_data() && cfg_on("auto_update", TRUE)) g_timeout_add_seconds(60, update_check, NULL);
    g_timeout_add_seconds(60, sleep_tick, NULL);
}

/* Every launch comes here. When bolt is already running, a second launch
 * just hands its address over and exits: the link opens as a tab, quickly. */
static int on_cmdline(GApplication *app, GApplicationCommandLine *cl, gpointer d) {
    (void)app; (void)d;
    int argc;
    char **argv = g_application_command_line_get_arguments(cl, &argc);
    char *words = NULL;
    for (int i = 1; i < argc; i++) {
        if (!strcmp(argv[i], "--profile")) { i++; continue; }
        if (argv[i][0] == '-') continue;
        char *w = words ? g_strjoin(" ", words, argv[i], NULL) : g_strdup(argv[i]);
        g_free(words);
        words = w;
    }
    if (!B.win) {
        B.start_url = words;
        activate();
    } else {
        char *u = words ? to_uri(words) : NULL;
        if (u && !panel_uri(u)) {
            Tab *t = tab_new(u, NULL, FALSE, FALSE);
            tabs_sync();
            tab_select(t);
        }
        g_free(u);
        g_free(words);
        gtk_window_present(B.win);
    }
    g_strfreev(argv);
    return 0;
}

/* No GPU render node means GL would run in software (llvmpipe): ~100 MB of
 * LLVM/Mesa per process for nothing. Use the plain CPU paths instead. */
static gboolean no_gpu(void) {
    GDir *d = g_dir_open("/dev/dri", 0, NULL);
    gboolean found = FALSE;
    const char *n;
    while (d && (n = g_dir_read_name(d)))
        if (g_str_has_prefix(n, "renderD")) found = TRUE;
    if (d) g_dir_close(d);
    return !found || g_getenv("BOLT_CPU");
}

int main(int argc, char **argv) {
    B.t0 = g_get_monotonic_time();
    gboolean update = FALSE;
    for (int i = 1; i < argc; i++) {
        const char *a = argv[i];
        if (!strcmp(a, "--bench")) B.bench = TRUE;
        else if (!strcmp(a, "--private")) B.private_mode = TRUE;
        else if (!strcmp(a, "--no-adblock")) B.no_adblock = TRUE;
        else if (!strcmp(a, "--prepare")) B.loop = g_main_loop_new(NULL, FALSE);
        else if (!strcmp(a, "--update")) update = TRUE;
        else if (!strcmp(a, "--profile") && i + 1 < argc) B.profile = g_strdup(argv[++i]);
        else if (a[0] == '-' && a[1]) {
            gboolean h = !strcmp(a, "-h") || !strcmp(a, "--help");
            fputs(HELP, h ? stdout : stderr);
            return h ? 0 : 2;
        }
    }
    if (update) {
        GSubprocess *p = update_spawn(G_SUBPROCESS_FLAGS_STDOUT_PIPE);
        char *out = NULL;
        if (!p) { fputs("bolt: no source folder known. Run install.sh from a git clone of bolt once.\n", stderr); return 1; }
        g_subprocess_communicate_utf8(p, NULL, NULL, &out, NULL, NULL);
        gboolean ok = g_subprocess_get_successful(p);
        puts(!ok ? "bolt: the update failed (see above)" : out && strstr(out, "updated")
                 ? "bolt: updated. The new version starts next time." : "bolt is up to date.");
        g_free(out);
        g_object_unref(p);
        return !ok;
    }
    if (B.profile && (!*B.profile || strspn(B.profile, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-") != strlen(B.profile))) {
        fputs("bolt: a profile name may only have letters, digits, - and _\n", stderr);
        return 2;
    }
    B.tabs = g_ptr_array_new();
    B.closed = g_ptr_array_new_with_free_func(g_free);
    B.dls = g_ptr_array_new();
    B.datadir = B.profile ? g_build_filename(g_get_user_data_dir(), "bolt", "profiles", B.profile, NULL)
                          : g_build_filename(g_get_user_data_dir(), "bolt", NULL);
    g_mkdir_with_parents(B.datadir, 0700);
    B.kf = g_key_file_new();
    char *kf = g_build_filename(B.datadir, "settings.ini", NULL);
    g_key_file_load_from_file(B.kf, kf, G_KEY_FILE_KEEP_COMMENTS, NULL);
    g_free(kf);
    char *sync = cfg_get("sync_dir", "");
    if (*sync && keep_data() && g_file_test(sync, G_FILE_TEST_IS_DIR)) B.syncdir = sync; else g_free(sync);
    const char *live = g_getenv("BOLT_LIVE_TABS");
    B.max_live = live && atoi(live) > 0 ? (guint)atoi(live) : (guint)cfg_int("live_tabs", 5);

    /* Be a good neighbour: lower CPU and disk priority, inherited by every
     * WebKit process spawned later. Costs nothing when the machine is idle. */
    const char *nice_env = g_getenv("BOLT_NICE");
    int nice_val = nice_env ? atoi(nice_env) : cfg_on("low_priority", TRUE) ? 5 : 0;
    if (nice_val) {
        if (setpriority(PRIO_PROCESS, 0, nice_val) != 0) { /* not fatal */ }
        syscall(SYS_ioprio_set, 1 /* IOPRIO_WHO_PROCESS */, 0, (2 << 13) | 7 /* best-effort, lowest */);
    }
    if (no_gpu()) {
        B.cpu = TRUE;
        g_setenv("GSK_RENDERER", "cairo", FALSE);
        g_setenv("WEBKIT_DISABLE_DMABUF_RENDERER", "1", FALSE);
        /* The window needs no OpenGL at all without a GPU: keep GTK and EGL
         * from loading Mesa and LLVM into this process (~30 MB). Page
         * processes do need EGL, so this is undone before the first starts. */
        if (!g_getenv("GDK_DEBUG")) { g_setenv("GDK_DEBUG", "gl-disable", TRUE); B.egl_hidden = TRUE; }
        if (!g_getenv("__EGL_VENDOR_LIBRARY_FILENAMES")) {
            /* libEGL picks its drivers once, at its first call: make that
             * call now with none visible, then show them again for the page
             * processes started later. */
            g_setenv("__EGL_VENDOR_LIBRARY_FILENAMES", "/dev/null", TRUE);
            void *egl = dlopen("libEGL.so.1", RTLD_LAZY | RTLD_LOCAL);
            void *(*get_display)(void *) = egl ? (void *(*)(void *))dlsym(egl, "eglGetDisplay") : NULL;
            if (get_display) get_display(NULL);
            g_unsetenv("__EGL_VENDOR_LIBRARY_FILENAMES");
        }
    }
    if (B.loop) {               /* --prepare: no window, just the block list */
        setup_adblock();
        g_main_loop_run(B.loop);
        return B.pending < 0;
    }
    /* One window per profile; private and benchmark windows stand alone. */
    char *id = B.profile ? g_strdup_printf("local.bolt.Browser.p_%s", B.profile) : g_strdup("local.bolt.Browser");
    g_strdelimit(id, "-", '_');
    gboolean alone = B.private_mode || B.bench;
    B.app = gtk_application_new(alone ? NULL : id,
                                G_APPLICATION_HANDLES_COMMAND_LINE | (alone ? G_APPLICATION_NON_UNIQUE : 0));
    g_free(id);
    g_signal_connect(B.app, "command-line", G_CALLBACK(on_cmdline), NULL);
    int rc = g_application_run(G_APPLICATION(B.app), argc, argv);
    g_object_unref(B.app);
    return rc;
}
