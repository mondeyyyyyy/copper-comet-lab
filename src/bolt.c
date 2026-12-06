/*
 * bolt — a small, fast, quiet web browser.
 *
 * Tabs down the left (or across the top), the page in the rest of the window.
 * One field for addresses and searches. Ads and trackers are blocked by
 * WebKit's content-blocker engine before any network activity. Tabs are
 * lazy: a page engine is only created when a tab is first shown, and tabs
 * unused for a while are unloaded, so many tabs cost almost nothing.
 *
 * The ad block list is built into the binary (rules/domains.z), so bolt is a
 * single file: copy it anywhere and run it.
 *
 * Env:   BOLT_RULES=path     use another block list: a hosts file, a list of
 *                            domains, or WebKit content-blocker JSON
 *        BOLT_CPU=1          force CPU rendering (automatic when no GPU)
 *        BOLT_NICE=n         CPU niceness for all bolt processes (default 5; 0 = off)
 *        BOLT_MEM_MB=n       memory budget per process before caches are shed (default 1024)
 *        BOLT_LIVE_TABS=n    most tabs kept loaded at once (default 8)
 *        BOLT_WEBGL=1        enable WebGL (default off)
 */
#define _GNU_SOURCE
#include <gtk/gtk.h>
#include <webkit/webkit.h>
#include <glib/gstdio.h>
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <sys/resource.h>
#include <sys/syscall.h>
#include <unistd.h>

#ifndef BOLT_LIST
#define BOLT_LIST "rules/domains.z"
#endif
#define SEARCH_HOST "duckduckgo.com"
#define SEARCH_URL "https://" SEARCH_HOST "/html/?q="

static const char HELP[] =
    "usage: bolt [options] [URL or search]\n"
    "  --private     private window: nothing is kept after you close it\n"
    "  --no-adblock  turn off ad blocking\n"
    "  --prepare     compile the block list now (else the first launch does it), then exit\n"
    "  --bench       print ms from launch to page loaded, then exit\n"
    "\n"
    "Ctrl+L address      Ctrl+K switch tab     Ctrl+T new tab      Ctrl+W close\n"
    "Ctrl+Shift+T reopen Ctrl+Shift+N private  Ctrl+Tab next tab   Ctrl+1..9 jump\n"
    "Alt+Left/Right, Ctrl+[ ]  back/forward    Ctrl+R reload       Ctrl+Alt+R from origin\n"
    "Ctrl+S fold tabs    Ctrl+Shift+S tabs left/top                Ctrl+F find\n"
    "Ctrl+Shift+R reading mode   Ctrl+Shift+H hide something   Ctrl+Shift+U unhide site\n"
    "Ctrl+D duplicate    Ctrl+Shift+C copy address   Ctrl+Shift+V paste and go\n"
    "Ctrl+= - 0 zoom     Esc stop/close panel        Ctrl+Q quit\n";

/* ------------------------------------------------------------------ state */

typedef struct {
    char          *uri, *title;
    WebKitWebView *view;        /* NULL until shown, and again once unloaded */
    GtkWidget     *btn, *lbl;
    gboolean       priv;
    gint64         used;        /* last time shown, for unloading */
} Tab;

static struct {
    GtkWindow     *win;
    GtkWidget     *root, *side, *tabbox, *tabscroll, *stack, *find, *status;
    GtkEntry      *url;
    GPtrArray     *tabs;        /* Tab* in display order */
    Tab           *cur;
    GPtrArray     *closed;      /* char* uris, for Ctrl+Shift+T */
    WebKitSettings *settings;
    WebKitWebsitePolicies *pol;
    WebKitWebContext *ctx;
    WebKitNetworkSession *ns, *ns_priv;
    WebKitUserContentManager *ucm;
    char          *datadir, *rules_path, *start_url;
    char           filter_id[64];
    GMainLoop     *loop;      /* --prepare */
    int            pending;
    gboolean       bench, private_mode, no_adblock, cpu, ready, top, switching, completing;
    guint          save_id, status_id, max_live;
    long           typed_len;
    GPtrArray     *hist;        /* hosts, most recent first; loaded on first keystroke */
    gint64         t0;
} B;

static void tab_select(Tab *t);
static void status(const char *msg);
static Tab *tab_new(const char *uri, const char *title, gboolean priv, gboolean after_cur);

/* Focus sits on a text widget inside the entry, not on the entry itself. */
static gboolean url_focused(void) {
    GtkWidget *f = B.win ? gtk_root_get_focus(GTK_ROOT(B.win)) : NULL;
    return f && (f == GTK_WIDGET(B.url) || gtk_widget_is_ancestor(f, GTK_WIDGET(B.url)));
}

static char *data_file(const char *name) { return g_build_filename(B.datadir, name, NULL); }
static gboolean keep_data(void) { return !B.private_mode && !B.bench; }

/* ------------------------------------------------------------------- URLs */

static char *to_uri(const char *in) {
    while (*in == ' ') in++;
    if (!*in) return g_strdup("about:blank");
    if (strstr(in, "://") || g_str_has_prefix(in, "about:") ||
        g_str_has_prefix(in, "file:") || g_str_has_prefix(in, "data:"))
        return g_strdup(in);
    if (in[0] == '/') return g_strconcat("file://", in, NULL);
    if (!strchr(in, ' ') && (strchr(in, '.') || g_str_has_prefix(in, "localhost")))
        return g_strconcat("https://", in, NULL);
    char *q = g_uri_escape_string(in, NULL, FALSE);
    char *r = g_strconcat(SEARCH_URL, q, NULL);
    g_free(q);
    return r;
}

static char *host_of(const char *uri) {
    GUri *u = uri && *uri ? g_uri_parse(uri, G_URI_FLAGS_NONE, NULL) : NULL;
    char *h = u && g_uri_get_host(u) && *g_uri_get_host(u) ? g_strdup(g_uri_get_host(u)) : NULL;
    if (u) g_uri_unref(u);
    return h;
}

/* --------------------------------------------------------------- session */

static gboolean save_now(gpointer d) {
    (void)d;
    if (B.save_id) { g_source_remove(B.save_id); B.save_id = 0; }
    if (!keep_data()) return G_SOURCE_REMOVE;
    GString *s = g_string_new(NULL);
    guint cur = 0, n = 0;
    for (guint i = 0; i < B.tabs->len; i++) {
        Tab *t = B.tabs->pdata[i];
        if (t->priv || !t->uri || !*t->uri) continue;
        if (t == B.cur) cur = n;
        n++;
    }
    g_string_append_printf(s, "bolt-session 1 %d %d %u\n", B.top, !gtk_widget_get_visible(B.side), cur);
    for (guint i = 0; i < B.tabs->len; i++) {
        Tab *t = B.tabs->pdata[i];
        if (t->priv || !t->uri || !*t->uri) continue;
        char *title = g_strdup(t->title ? t->title : "");
        g_strdelimit(title, "\t\n\r", ' ');
        g_string_append_printf(s, "%s\t%s\n", t->uri, title);
        g_free(title);
    }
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

/* Returns the index of the tab to select, or -1. */
static int restore_session(void) {
    char *f = data_file("session"), *txt = NULL;
    gboolean ok = g_file_get_contents(f, &txt, NULL, NULL);
    g_free(f);
    if (!ok) return -1;
    char **lines = g_strsplit(txt, "\n", -1);
    int top = 0, folded = 0, cur = -1;
    if (!lines[0] || sscanf(lines[0], "bolt-session 1 %d %d %d", &top, &folded, &cur) != 3) {
        g_strfreev(lines); g_free(txt); return -1;
    }
    for (int i = 1; lines[i]; i++) {
        if (!*lines[i]) continue;
        char **p = g_strsplit(lines[i], "\t", 2);
        tab_new(p[0], p[1], FALSE, FALSE);
        g_strfreev(p);
    }
    B.top = top;
    if (folded) gtk_widget_set_visible(B.side, FALSE);
    g_strfreev(lines);
    g_free(txt);
    return cur;
}

/* ---------------------------------------------------------------- history */

static void history_add(Tab *t) {
    if (!keep_data() || t->priv || !t->uri || !g_str_has_prefix(t->uri, "http")) return;
    char *f = data_file("history");
    FILE *fp = fopen(f, "a");
    if (fp) { fprintf(fp, "%s\n", t->uri); fclose(fp); }
    g_free(f);
    if (B.hist) {                              /* keep the in-memory list current */
        char *h = host_of(t->uri);
        if (h) g_ptr_array_insert(B.hist, 0, h);
    }
}

static void history_load(void) {
    B.hist = g_ptr_array_new_with_free_func(g_free);
    char *f = data_file("history"), *txt = NULL;
    gsize len = 0;
    if (g_file_get_contents(f, &txt, &len, NULL)) {
        char **lines = g_strsplit(txt, "\n", -1);
        guint n = g_strv_length(lines);
        GHashTable *seen = g_hash_table_new(g_str_hash, g_str_equal);
        for (guint i = n; i-- > 0 && B.hist->len < 5000;) {
            char *h = host_of(lines[i]);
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

/* Inline completion: "git" -> "git|hub.com", the completed part selected.
 * Runs from idle: GTK is still finishing the keystroke during "changed". */
static gboolean complete_idle(gpointer data) {
    char *typed = data;
    if (!B.hist) history_load();
    if (strcmp(typed, gtk_editable_get_text(GTK_EDITABLE(B.url)))) { g_free(typed); return G_SOURCE_REMOVE; }
    size_t n = strlen(typed);
    if (n < 2 || strpbrk(typed, " /:")) { g_free(typed); return G_SOURCE_REMOVE; }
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
            webkit_network_session_prefetch_dns(B.ns, c);
            g_free(full);
            break;
        }
    }
    g_free(low);
    g_free(typed);
    return G_SOURCE_REMOVE;
}

/* --------------------------------------------------------- hidden elements */

static void add_hide_sheet(const char *host, const char *sel) {
    char *css = g_strdup_printf("%s{display:none!important}", sel);
    char *a = g_strdup_printf("*://%s/*", host);
    const char *allow[] = { a, NULL };
    WebKitUserStyleSheet *s = webkit_user_style_sheet_new(css, WEBKIT_USER_CONTENT_INJECT_ALL_FRAMES,
                                                          WEBKIT_USER_STYLE_LEVEL_USER, allow, NULL);
    webkit_user_content_manager_add_style_sheet(B.ucm, s);
    webkit_user_style_sheet_unref(s);
    g_free(css); g_free(a);
}

/* Re-reads the hidden-elements file, dropping one host's entries if given. */
static void hidden_reload(const char *drop_host) {
    webkit_user_content_manager_remove_all_style_sheets(B.ucm);
    char *f = data_file("hidden"), *txt = NULL;
    if (g_file_get_contents(f, &txt, NULL, NULL)) {
        GString *keep = g_string_new(NULL);
        char **lines = g_strsplit(txt, "\n", -1);
        for (int i = 0; lines[i]; i++) {
            char **p = g_strsplit(lines[i], "\t", 2);
            if (p[0] && p[1]) {
                if (!drop_host || strcmp(p[0], drop_host)) {
                    add_hide_sheet(p[0], p[1]);
                    g_string_append_printf(keep, "%s\t%s\n", p[0], p[1]);
                }
            }
            g_strfreev(p);
        }
        if (drop_host) g_file_set_contents(f, keep->str, (gssize)keep->len, NULL);
        g_string_free(keep, TRUE);
        g_strfreev(lines);
        g_free(txt);
    }
    g_free(f);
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
    "const c=e=>{e.preventDefault();e.stopPropagation();const q=s(e.target);d();"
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
    "document.documentElement.innerHTML='<head><meta name=viewport content=\"width=device-width\"><title></title><style>"
    "body{max-width:38em;margin:3em auto;padding:0 1em;font:19px/1.65 Georgia,serif;color:#222;background:#fbfaf7}"
    "img,video{max-width:100%;height:auto}a{color:inherit}pre{overflow:auto}"
    "@media(prefers-color-scheme:dark){body{background:#1b1b1b;color:#ddd}}</style></head><body id=bolt-reader><h1></h1></body>';"
    "document.title=t;document.querySelector('h1').textContent=t;document.body.append(...h.childNodes)})()";

static void run_js(const char *js) {
    if (B.cur && B.cur->view)
        webkit_web_view_evaluate_javascript(B.cur->view, js, -1, NULL, NULL, NULL, NULL, NULL);
}

/* -------------------------------------------------------------- ad block */

/* The built-in list: ad and tracker domains with their labels reversed
 * ("com.example.ads"), sorted, each line starting with one byte that says how
 * many characters it shares with the line before, then zlib-compressed.
 * About 250 KB for 43,000 domains. tools/gen-rules.py makes it. */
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

static void filter_ready(WebKitUserContentFilter *f) {
    if (B.loop) {                   /* --prepare: compiled and cached, done */
        if (f) webkit_user_content_filter_unref(f);
        else B.pending = -1000;     /* failed: exit code 1 */
        if (B.pending < 0) g_main_loop_quit(B.loop); else quit_when_done();
        return;
    }
    if (f) {
        webkit_user_content_manager_add_filter(B.ucm, f);
        webkit_user_content_filter_unref(f);
    }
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
    /* Unanchored ("://" rather than "^https?://"): compiles ~30% smaller. */
    g_string_append(j, "{\"trigger\":{\"url-filter\":\"://([^/:]*\\\\.)?");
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

static GBytes *inflate_list(void) {
    GInputStream *mem = g_memory_input_stream_new_from_data(bolt_list, bolt_list_end - bolt_list, NULL);
    GZlibDecompressor *z = g_zlib_decompressor_new(G_ZLIB_COMPRESSOR_FORMAT_ZLIB);
    GInputStream *in = g_converter_input_stream_new(mem, G_CONVERTER(z));
    GOutputStream *out = g_memory_output_stream_new_resizable();
    gssize r = g_output_stream_splice(out, in, G_OUTPUT_STREAM_SPLICE_CLOSE_SOURCE |
                                      G_OUTPUT_STREAM_SPLICE_CLOSE_TARGET, NULL, NULL);
    GBytes *b = r < 0 ? NULL : g_memory_output_stream_steal_as_bytes(G_MEMORY_OUTPUT_STREAM(out));
    g_object_unref(out); g_object_unref(in); g_object_unref(z); g_object_unref(mem);
    return b;
}

/* Decode the built-in list (see above) into rules. */
static void add_builtin(GString *j) {
    GBytes *b = inflate_list();
    if (!b) return;
    gsize n;
    const char *p = g_bytes_get_data(b, &n), *end = p + n;
    char rev[256], dom[256];
    gsize len = 0;
    while (p < end) {
        gsize keep = (unsigned char)*p++;
        const char *nl = memchr(p, '\n', end - p);
        if (!nl || keep > len || keep + (nl - p) > 253) break;
        memcpy(rev + keep, p, nl - p);
        len = keep + (nl - p);
        p = nl + 1;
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
        g_snprintf(B.filter_id, sizeof B.filter_id, "bolt-file-%lld-%lld",
                   (long long)st.st_mtime, (long long)st.st_size);
    } else {    /* the built-in list: its checksum names the compiled copy */
        char *sum = g_compute_checksum_for_data(G_CHECKSUM_MD5, bolt_list, bolt_list_end - bolt_list);
        g_snprintf(B.filter_id, sizeof B.filter_id, "bolt-%.16s", sum);
        g_free(sum);
    }
    char *dir = g_build_filename(g_get_user_cache_dir(), "bolt", "filters", NULL);
    WebKitUserContentFilterStore *store = webkit_user_content_filter_store_new(dir);
    g_free(dir);
    webkit_user_content_filter_store_load(store, B.filter_id, NULL, on_filter_loaded, NULL);
    g_object_unref(store);
}

/* ---------------------------------------------------------------- status */

static gboolean status_clear(gpointer d) {
    (void)d;
    gtk_widget_set_visible(B.status, FALSE);
    B.status_id = 0;
    return G_SOURCE_REMOVE;
}

static void status(const char *msg) {
    gtk_label_set_text(GTK_LABEL(B.status), msg);
    gtk_widget_set_visible(B.status, TRUE);
    if (B.status_id) g_source_remove(B.status_id);
    B.status_id = g_timeout_add_seconds(5, status_clear, NULL);
}

/* -------------------------------------------------------------- downloads */

static gboolean on_dl_dest(WebKitDownload *d, const char *name, gpointer u) {
    (void)u;
    const char *dir = g_get_user_special_dir(G_USER_DIRECTORY_DOWNLOAD);
    if (!dir) dir = g_get_home_dir();
    char *base = g_path_get_basename(name && *name ? name : "download");
    char *path = g_build_filename(dir, base, NULL);
    for (int i = 1; g_file_test(path, G_FILE_TEST_EXISTS) && i < 1000; i++) {
        g_free(path);
        char *n = g_strdup_printf("%d-%s", i, base);
        path = g_build_filename(dir, n, NULL);
        g_free(n);
    }
    webkit_download_set_destination(d, path);
    char *m = g_strdup_printf("Downloading %s", base);
    status(m);
    g_free(m); g_free(base); g_free(path);
    return TRUE;
}

static void on_dl_done(WebKitDownload *d, gpointer u) {
    (void)u;
    const char *p = webkit_download_get_destination(d);
    char *b = p ? g_path_get_basename(p) : g_strdup("file");
    char *m = g_strdup_printf("Downloaded %s", b);
    status(m);
    g_free(m); g_free(b);
}

static void on_download(WebKitNetworkSession *s, WebKitDownload *d, gpointer u) {
    (void)s; (void)u;
    g_signal_connect(d, "decide-destination", G_CALLBACK(on_dl_dest), NULL);
    g_signal_connect(d, "finished", G_CALLBACK(on_dl_done), NULL);
}

/* ------------------------------------------------------------- web views */

static void tab_label(Tab *t) {
    const char *s = t->title && *t->title ? t->title : t->uri && *t->uri ? t->uri : "New tab";
    gtk_label_set_text(GTK_LABEL(t->lbl), s);
    gtk_widget_set_tooltip_text(t->btn, t->priv ? "Private tab" : t->uri);
}

static void on_uri(WebKitWebView *v, GParamSpec *ps, Tab *t) {
    (void)ps;
    g_free(t->uri);
    t->uri = g_strdup(webkit_web_view_get_uri(v));
    if (t == B.cur && !url_focused())
        gtk_editable_set_text(GTK_EDITABLE(B.url), t->uri ? t->uri : "");
    tab_label(t);
    save_soon();
}

static void on_title(WebKitWebView *v, GParamSpec *ps, Tab *t) {
    (void)ps;
    g_free(t->title);
    t->title = g_strdup(webkit_web_view_get_title(v));
    tab_label(t);
    if (t == B.cur) gtk_window_set_title(B.win, t->title && *t->title ? t->title : "bolt");
    save_soon();
}

static void on_progress(WebKitWebView *v, GParamSpec *ps, Tab *t) {
    (void)ps;
    if (t != B.cur) return;
    double p = webkit_web_view_get_estimated_load_progress(v);
    gtk_entry_set_progress_fraction(B.url, p >= 1.0 ? 0.0 : p);
}

static void on_load(WebKitWebView *v, WebKitLoadEvent ev, Tab *t) {
    (void)v;
    if (ev != WEBKIT_LOAD_FINISHED) return;
    if (B.bench) { g_print("%.1f\n", (double)(g_get_monotonic_time() - B.t0) / 1000.0); exit(0); }
    history_add(t);
}

static WebKitWebView *view_new(Tab *t, WebKitWebView *related);

/* target=_blank and window.open (after a click): a new tab next to this one. */
static GtkWidget *on_create(WebKitWebView *v, WebKitNavigationAction *a, Tab *t) {
    (void)a;
    Tab *n = tab_new("", NULL, t->priv, TRUE);
    view_new(n, v);
    tab_select(n);
    return GTK_WIDGET(n->view);
}

/* Middle-click or Ctrl+click on a link: open it in a background tab. */
static gboolean on_policy(WebKitWebView *v, WebKitPolicyDecision *d, WebKitPolicyDecisionType type, Tab *t) {
    (void)v;
    if (type != WEBKIT_POLICY_DECISION_TYPE_NAVIGATION_ACTION) return FALSE;
    WebKitNavigationAction *a = webkit_navigation_policy_decision_get_navigation_action(
        WEBKIT_NAVIGATION_POLICY_DECISION(d));
    if (webkit_navigation_action_get_navigation_type(a) != WEBKIT_NAVIGATION_TYPE_LINK_CLICKED) return FALSE;
    if (webkit_navigation_action_get_mouse_button(a) != 2 &&
        !(webkit_navigation_action_get_modifiers(a) & GDK_CONTROL_MASK)) return FALSE;
    tab_new(webkit_uri_request_get_uri(webkit_navigation_action_get_request(a)), NULL, t->priv, TRUE);
    webkit_policy_decision_ignore(d);
    save_soon();
    return TRUE;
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

static WebKitWebView *view_new(Tab *t, WebKitWebView *related) {
    if (related)
        t->view = WEBKIT_WEB_VIEW(g_object_new(WEBKIT_TYPE_WEB_VIEW, "related-view", related,
            "settings", B.settings, "user-content-manager", B.ucm, "website-policies", B.pol, NULL));
    else
        t->view = WEBKIT_WEB_VIEW(g_object_new(WEBKIT_TYPE_WEB_VIEW, "settings", B.settings,
            "user-content-manager", B.ucm, "website-policies", B.pol, "web-context", B.ctx,
            "network-session", t->priv && !B.private_mode ? priv_session() : B.ns, NULL));
    gtk_widget_set_vexpand(GTK_WIDGET(t->view), TRUE);
    gtk_widget_set_hexpand(GTK_WIDGET(t->view), TRUE);
    g_signal_connect(t->view, "notify::uri", G_CALLBACK(on_uri), t);
    g_signal_connect(t->view, "notify::title", G_CALLBACK(on_title), t);
    g_signal_connect(t->view, "notify::estimated-load-progress", G_CALLBACK(on_progress), t);
    g_signal_connect(t->view, "load-changed", G_CALLBACK(on_load), t);
    g_signal_connect(t->view, "create", G_CALLBACK(on_create), t);
    g_signal_connect(t->view, "decide-policy", G_CALLBACK(on_policy), t);
    gtk_stack_add_child(GTK_STACK(B.stack), GTK_WIDGET(t->view));
    return t->view;
}

/* ------------------------------------------------------------------ tabs */

static void tab_close(Tab *t);
static void on_tab_click(GtkButton *b, Tab *t) { (void)b; tab_select(t); }
static void on_tab_middle(GtkGestureClick *g, int n, double x, double y, Tab *t) {
    (void)g; (void)n; (void)x; (void)y;
    tab_close(t);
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
    t->lbl = gtk_label_new(NULL);
    gtk_label_set_ellipsize(GTK_LABEL(t->lbl), PANGO_ELLIPSIZE_END);
    gtk_label_set_xalign(GTK_LABEL(t->lbl), 0);
    gtk_label_set_width_chars(GTK_LABEL(t->lbl), 6);
    gtk_label_set_max_width_chars(GTK_LABEL(t->lbl), 24);
    t->btn = gtk_button_new();
    gtk_button_set_child(GTK_BUTTON(t->btn), t->lbl);
    gtk_widget_add_css_class(t->btn, "tab");
    gtk_widget_set_focusable(t->btn, FALSE);
    if (priv && !B.private_mode) gtk_widget_add_css_class(t->btn, "private");
    g_signal_connect(t->btn, "clicked", G_CALLBACK(on_tab_click), t);
    GtkGesture *mid = gtk_gesture_click_new();
    gtk_gesture_single_set_button(GTK_GESTURE_SINGLE(mid), 2);
    g_signal_connect(mid, "released", G_CALLBACK(on_tab_middle), t);
    gtk_widget_add_controller(t->btn, GTK_EVENT_CONTROLLER(mid));
    tab_label(t);

    guint at = B.tabs->len;
    if (after_cur && B.cur) {
        at = tab_index(B.cur) + 1;
        /* tabs opened from one page stay in the order they were opened */
        while (at < B.tabs->len && ((Tab *)B.tabs->pdata[at])->used == 0) at++;
    }
    GtkWidget *prev = at > 0 ? ((Tab *)B.tabs->pdata[at - 1])->btn : NULL;
    gtk_box_insert_child_after(GTK_BOX(B.tabbox), t->btn, prev);
    g_ptr_array_insert(B.tabs, (int)at, t);
    return t;
}

/* Unload the least recently used page engines beyond the limit. */
static void unload_old(void) {
    guint live = 0;
    for (guint i = 0; i < B.tabs->len; i++) if (((Tab *)B.tabs->pdata[i])->view) live++;
    while (live > B.max_live) {
        Tab *old = NULL;
        for (guint i = 0; i < B.tabs->len; i++) {
            Tab *t = B.tabs->pdata[i];
            if (t->view && t != B.cur && (!old || t->used < old->used)) old = t;
        }
        if (!old) break;
        gtk_stack_remove(GTK_STACK(B.stack), GTK_WIDGET(old->view));
        old->view = NULL;
        live--;
    }
}

static void tab_select(Tab *t) {
    if (B.cur && B.cur != t) gtk_widget_remove_css_class(B.cur->btn, "current");
    B.cur = t;
    gtk_widget_add_css_class(t->btn, "current");
    t->used = g_get_monotonic_time();
    gtk_editable_set_text(GTK_EDITABLE(B.url), t->uri ? t->uri : "");
    gtk_entry_set_progress_fraction(B.url, 0);
    gtk_window_set_title(B.win, t->title && *t->title ? t->title : "bolt");
    if (!B.ready) return;                       /* block list not in yet: load once it is */
    if (!t->view) {
        view_new(t, NULL);
        if (t->uri && *t->uri) webkit_web_view_load_uri(t->view, t->uri);
    }
    gtk_stack_set_visible_child(GTK_STACK(B.stack), GTK_WIDGET(t->view));
    if (t->uri && *t->uri) gtk_widget_grab_focus(GTK_WIDGET(t->view));
    else gtk_widget_grab_focus(GTK_WIDGET(B.url));
    unload_old();
    save_soon();
}

static void tab_close(Tab *t) {
    guint i = tab_index(t);
    if (i == B.tabs->len) return;
    if (!t->priv && t->uri && *t->uri) g_ptr_array_add(B.closed, g_strdup(t->uri));
    if (t->view) gtk_stack_remove(GTK_STACK(B.stack), GTK_WIDGET(t->view));
    gtk_box_remove(GTK_BOX(B.tabbox), t->btn);
    g_ptr_array_remove_index(B.tabs, i);
    if (B.cur == t) {                           /* back to the tab used before it */
        B.cur = NULL;
        if (B.tabs->len == 0) tab_new("", NULL, FALSE, FALSE);
        Tab *next = B.tabs->pdata[i < B.tabs->len ? i : B.tabs->len - 1];
        for (guint k = 0; k < B.tabs->len; k++)
            if (((Tab *)B.tabs->pdata[k])->used > next->used) next = B.tabs->pdata[k];
        tab_select(next);
    }
    g_free(t->uri); g_free(t->title); g_free(t);
    save_soon();
}

static void tab_step(int d) {
    int n = (int)B.tabs->len, i = (int)tab_index(B.cur);
    tab_select(B.tabs->pdata[((i + d) % n + n) % n]);
}

static void layout(void) {
    GtkOrientation o = B.top ? GTK_ORIENTATION_HORIZONTAL : GTK_ORIENTATION_VERTICAL;
    gtk_orientable_set_orientation(GTK_ORIENTABLE(B.root),
        B.top ? GTK_ORIENTATION_VERTICAL : GTK_ORIENTATION_HORIZONTAL);
    gtk_orientable_set_orientation(GTK_ORIENTABLE(B.side), o);
    gtk_orientable_set_orientation(GTK_ORIENTABLE(B.tabbox), o);
    gtk_scrolled_window_set_policy(GTK_SCROLLED_WINDOW(B.tabscroll),
        B.top ? GTK_POLICY_AUTOMATIC : GTK_POLICY_NEVER, B.top ? GTK_POLICY_NEVER : GTK_POLICY_AUTOMATIC);
    gtk_widget_set_size_request(B.side, B.top ? -1 : 230, -1);
    gtk_widget_set_size_request(GTK_WIDGET(B.url), B.top ? 360 : -1, -1);
    gtk_widget_set_hexpand(B.tabscroll, B.top);
    gtk_widget_set_vexpand(B.tabscroll, !B.top);
}

/* -------------------------------------------------------- address field */

static void switch_mode(gboolean on) {
    B.switching = on;
    gtk_entry_set_placeholder_text(B.url, on ? "Switch to tab" : "Search or enter address");
    if (!on) {
        for (guint i = 0; i < B.tabs->len; i++) gtk_widget_set_visible(((Tab *)B.tabs->pdata[i])->btn, TRUE);
        if (B.cur) gtk_editable_set_text(GTK_EDITABLE(B.url), B.cur->uri ? B.cur->uri : "");
    } else gtk_editable_set_text(GTK_EDITABLE(B.url), "");
}

static void on_go(GtkEntry *e, gpointer d) {
    (void)d;
    const char *text = gtk_editable_get_text(GTK_EDITABLE(e));
    if (B.switching) {
        Tab *pick = NULL;
        for (guint i = 0; i < B.tabs->len && !pick; i++)
            if (gtk_widget_get_visible(((Tab *)B.tabs->pdata[i])->btn)) pick = B.tabs->pdata[i];
        switch_mode(FALSE);
        if (pick) tab_select(pick);
        return;
    }
    if (!B.cur) return;
    char *uri = to_uri(text);
    g_free(B.cur->uri);
    B.cur->uri = uri;
    B.typed_len = 0;
    if (!B.cur->view) tab_select(B.cur);
    else webkit_web_view_load_uri(B.cur->view, uri);
    if (B.cur->view) gtk_widget_grab_focus(GTK_WIDGET(B.cur->view));
}

static gboolean contains_ci(const char *hay, const char *needle) {
    if (!hay) return FALSE;
    char *a = g_utf8_casefold(hay, -1), *b = g_utf8_casefold(needle, -1);
    gboolean r = strstr(a, b) != NULL;
    g_free(a); g_free(b);
    return r;
}

static void on_typing(GtkEditable *e, gpointer d) {
    (void)d;
    if (B.completing || !url_focused()) return;
    const char *t = gtk_editable_get_text(e);
    if (B.switching) {
        for (guint i = 0; i < B.tabs->len; i++) {
            Tab *x = B.tabs->pdata[i];
            gtk_widget_set_visible(x->btn, !*t || contains_ci(x->title, t) || contains_ci(x->uri, t));
        }
        return;
    }
    long len = (long)strlen(t);
    gboolean grew = len > B.typed_len && gtk_editable_get_position(e) == (int)g_utf8_strlen(t, -1);
    B.typed_len = len;
    if (grew && keep_data()) g_idle_add(complete_idle, g_strdup(t));
    /* DNS lookup while typing, so it is done by the time Enter is pressed */
    while (*t == ' ') t++;
    const char *h = strstr(t, "://");
    h = h ? h + 3 : t;
    size_t n = strcspn(h, "/:? ");
    if (h[n] == ' ' || !memchr(h, '.', n)) { webkit_network_session_prefetch_dns(B.ns, SEARCH_HOST); return; }
    char *host = g_strndup(h, n);
    if (n > 3 && host[n - 1] != '.') webkit_network_session_prefetch_dns(B.ns, host);
    g_free(host);
}

static void on_url_leave(GtkEventControllerFocus *c, gpointer d) {
    (void)c; (void)d;
    if (B.switching) switch_mode(FALSE);
    else if (B.cur) gtk_editable_set_text(GTK_EDITABLE(B.url), B.cur->uri ? B.cur->uri : "");
    B.typed_len = 0;
}

static void focus_url(void) {
    gtk_widget_set_visible(B.side, TRUE);
    gtk_widget_grab_focus(GTK_WIDGET(B.url));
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

static gboolean on_key(GtkEventControllerKey *c, guint key, guint code, GdkModifierType mods, gpointer d) {
    (void)c; (void)code; (void)d;
    gboolean ctrl = mods & GDK_CONTROL_MASK, alt = mods & GDK_ALT_MASK, shift = mods & GDK_SHIFT_MASK;
    WebKitWebView *v = B.cur ? B.cur->view : NULL;
    key = gdk_keyval_to_lower(key);
    if (key == GDK_KEY_Escape) {
        if (gtk_widget_get_visible(B.find)) { find_close(); return TRUE; }
        if (url_focused()) {
            if (B.switching) switch_mode(FALSE);
            if (v) gtk_widget_grab_focus(GTK_WIDGET(v));
            return TRUE;
        }
        if (v && webkit_web_view_is_loading(v)) { webkit_web_view_stop_loading(v); return TRUE; }
        return FALSE;                                   /* the page gets it */
    }
    if (ctrl && (key == GDK_KEY_Tab || key == GDK_KEY_ISO_Left_Tab)) {
        tab_step(shift || key == GDK_KEY_ISO_Left_Tab ? -1 : 1); return TRUE; }
    if (ctrl && key == GDK_KEY_Page_Down) { tab_step(1); return TRUE; }
    if (ctrl && key == GDK_KEY_Page_Up) { tab_step(-1); return TRUE; }
    if (key == GDK_KEY_F5) { if (v) webkit_web_view_reload(v); return TRUE; }
    if (alt && !ctrl && key == GDK_KEY_Left)  { if (v) webkit_web_view_go_back(v); return TRUE; }
    if (alt && !ctrl && key == GDK_KEY_Right) { if (v) webkit_web_view_go_forward(v); return TRUE; }
    if (!ctrl) return FALSE;
    if (key >= GDK_KEY_1 && key <= GDK_KEY_9 && !shift) {
        guint i = key == GDK_KEY_9 ? B.tabs->len - 1 : MIN(key - GDK_KEY_1, B.tabs->len - 1);
        tab_select(B.tabs->pdata[i]);
        return TRUE;
    }
    switch (key) {
    case GDK_KEY_l: switch_mode(FALSE); focus_url(); return TRUE;
    case GDK_KEY_k: focus_url(); switch_mode(TRUE); return TRUE;
    case GDK_KEY_t:
        if (shift) {
            if (B.closed->len) {
                char *u = g_ptr_array_steal_index(B.closed, B.closed->len - 1);
                tab_select(tab_new(u, NULL, FALSE, TRUE));
                g_free(u);
            }
        } else { tab_select(tab_new("", NULL, FALSE, FALSE)); focus_url(); }
        return TRUE;
    case GDK_KEY_n:
        if (shift) { tab_select(tab_new("", NULL, TRUE, FALSE)); focus_url(); return TRUE; }
        return FALSE;
    case GDK_KEY_w: if (B.cur) tab_close(B.cur); return TRUE;
    case GDK_KEY_q: save_now(NULL); gtk_window_destroy(B.win); return TRUE;
    case GDK_KEY_bracketleft:  if (v) webkit_web_view_go_back(v); return TRUE;
    case GDK_KEY_bracketright: if (v) webkit_web_view_go_forward(v); return TRUE;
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
    case GDK_KEY_h: if (shift) { run_js(PICKER_JS); return TRUE; } return FALSE;
    case GDK_KEY_u:
        if (shift && B.cur) {
            char *h = host_of(B.cur->uri);
            if (h) { hidden_reload(h); if (v) webkit_web_view_reload(v); status("Everything hidden on this site is back"); }
            g_free(h);
            return TRUE;
        }
        return FALSE;
    case GDK_KEY_d: if (B.cur) tab_select(tab_new(B.cur->uri, B.cur->title, B.cur->priv, TRUE)); return TRUE;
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
    case GDK_KEY_equal: case GDK_KEY_plus:
        if (v) webkit_web_view_set_zoom_level(v, webkit_web_view_get_zoom_level(v) + 0.1);
        return TRUE;
    case GDK_KEY_minus: if (v) webkit_web_view_set_zoom_level(v, webkit_web_view_get_zoom_level(v) - 0.1); return TRUE;
    case GDK_KEY_0: if (v) webkit_web_view_set_zoom_level(v, 1.0); return TRUE;
    }
    return FALSE;
}

/* ---------------------------------------------------------------- window */

static const char CSS[] =
    ".side{padding:6px;}"
    ".tab{padding:5px 8px;border-radius:6px;background:none;box-shadow:none;border:none;min-height:0;}"
    ".tab:hover{background:alpha(currentColor,.07);}"
    ".tab.current{background:alpha(currentColor,.14);}"
    ".tab.private label{font-style:italic;}"
    ".status{font-size:smaller;opacity:.7;padding:4px;}";

static gboolean on_close_request(GtkWindow *w, gpointer d) { (void)w; (void)d; save_now(NULL); return FALSE; }

static void activate(GtkApplication *app, gpointer d) {
    (void)d;
    /* Load the compiled block list first: it is read off-thread while the
     * window is built. Pages start loading once it is in. */
    B.ucm = webkit_user_content_manager_new();
    setup_adblock();
    webkit_user_content_manager_register_script_message_handler(B.ucm, "bolthide", NULL);
    g_signal_connect(B.ucm, "script-message-received::bolthide", G_CALLBACK(on_hide_msg), NULL);
    hidden_reload(NULL);

    /* Classic scrollbars: overlay ones fade in and out on every page load,
     * which repaints the whole window for seconds (~0.8 s CPU without a GPU). */
    g_object_set(gtk_settings_get_default(), "gtk-overlay-scrolling", FALSE, NULL);

    B.settings = webkit_settings_new_with_settings(
        "enable-developer-extras", FALSE,
        "enable-write-console-messages-to-stdout", FALSE,
        "enable-smooth-scrolling", FALSE,
        "enable-back-forward-navigation-gestures", FALSE,
        "enable-page-cache", TRUE,
        "enable-webgl", g_getenv("BOLT_WEBGL") != NULL,
        "javascript-can-open-windows-automatically", FALSE,
        "media-playback-requires-user-gesture", TRUE,
        NULL);
    if (B.cpu)
        webkit_settings_set_hardware_acceleration_policy(B.settings, WEBKIT_HARDWARE_ACCELERATION_POLICY_NEVER);
    B.pol = webkit_website_policies_new_with_policies("autoplay", WEBKIT_AUTOPLAY_DENY, NULL);

    /* Memory: page and network processes start shedding caches at ~1/3 and
     * ~1/2 of the budget, checked every 5 s, instead of growing until the
     * system swaps. */
    WebKitMemoryPressureSettings *mp = webkit_memory_pressure_settings_new();
    const char *mem = g_getenv("BOLT_MEM_MB");
    webkit_memory_pressure_settings_set_memory_limit(mp, mem ? (guint)atoi(mem) : 1024);
    webkit_memory_pressure_settings_set_poll_interval(mp, 5.0);
    webkit_network_session_set_memory_pressure_settings(mp);
    B.ctx = WEBKIT_WEB_CONTEXT(g_object_new(WEBKIT_TYPE_WEB_CONTEXT, "memory-pressure-settings", mp, NULL));
    webkit_memory_pressure_settings_free(mp);

    /* Cookies and HTTP cache persist (revisits load from disk, logins survive).
     * Private windows and tabs keep nothing. */
    if (keep_data()) {
        char *c = g_build_filename(g_get_user_cache_dir(), "bolt", NULL);
        B.ns = webkit_network_session_new(B.datadir, c);
        g_free(c);
    } else B.ns = webkit_network_session_new_ephemeral();
    webkit_cookie_manager_set_accept_policy(webkit_network_session_get_cookie_manager(B.ns),
                                            WEBKIT_COOKIE_POLICY_ACCEPT_NO_THIRD_PARTY);
    webkit_network_session_set_itp_enabled(B.ns, TRUE);
    g_signal_connect(B.ns, "download-started", G_CALLBACK(on_download), NULL);

    GtkCssProvider *css = gtk_css_provider_new();
    gtk_css_provider_load_from_string(css, CSS);
    gtk_style_context_add_provider_for_display(gdk_display_get_default(), GTK_STYLE_PROVIDER(css),
                                               GTK_STYLE_PROVIDER_PRIORITY_APPLICATION);
    g_object_unref(css);

    B.url = GTK_ENTRY(gtk_entry_new());
    gtk_entry_set_placeholder_text(B.url, "Search or enter address");
    gtk_entry_set_input_purpose(B.url, GTK_INPUT_PURPOSE_URL);
    g_signal_connect(B.url, "activate", G_CALLBACK(on_go), NULL);
    g_signal_connect(B.url, "changed", G_CALLBACK(on_typing), NULL);
    GtkEventController *fc = gtk_event_controller_focus_new();
    g_signal_connect(fc, "leave", G_CALLBACK(on_url_leave), NULL);
    gtk_widget_add_controller(GTK_WIDGET(B.url), fc);

    B.tabbox = gtk_box_new(GTK_ORIENTATION_VERTICAL, 2);
    B.tabscroll = gtk_scrolled_window_new();
    gtk_scrolled_window_set_child(GTK_SCROLLED_WINDOW(B.tabscroll), B.tabbox);
    B.status = gtk_label_new(NULL);
    gtk_widget_add_css_class(B.status, "status");
    gtk_label_set_ellipsize(GTK_LABEL(B.status), PANGO_ELLIPSIZE_MIDDLE);
    gtk_widget_set_visible(B.status, FALSE);

    B.side = gtk_box_new(GTK_ORIENTATION_VERTICAL, 6);
    gtk_widget_add_css_class(B.side, "side");
    gtk_box_append(GTK_BOX(B.side), GTK_WIDGET(B.url));
    gtk_box_append(GTK_BOX(B.side), B.tabscroll);
    gtk_box_append(GTK_BOX(B.side), B.status);

    B.stack = gtk_stack_new();
    gtk_widget_set_hexpand(B.stack, TRUE);
    gtk_widget_set_vexpand(B.stack, TRUE);
    B.find = gtk_search_entry_new();
    gtk_widget_set_visible(B.find, FALSE);
    g_signal_connect(B.find, "search-changed", G_CALLBACK(on_find), NULL);
    g_signal_connect(B.find, "activate", G_CALLBACK(on_find_next), NULL);
    GtkWidget *content = gtk_box_new(GTK_ORIENTATION_VERTICAL, 0);
    gtk_box_append(GTK_BOX(content), B.stack);
    gtk_box_append(GTK_BOX(content), B.find);

    B.root = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 0);
    gtk_box_append(GTK_BOX(B.root), B.side);
    gtk_box_append(GTK_BOX(B.root), content);

    B.win = GTK_WINDOW(gtk_application_window_new(app));
    gtk_window_set_title(B.win, "bolt");
    gtk_window_set_default_size(B.win, 1280, 820);
    gtk_window_set_child(B.win, B.root);
    g_signal_connect(B.win, "close-request", G_CALLBACK(on_close_request), NULL);
    GtkEventController *keys = gtk_event_controller_key_new();
    gtk_event_controller_set_propagation_phase(keys, GTK_PHASE_CAPTURE);
    g_signal_connect(keys, "key-pressed", G_CALLBACK(on_key), NULL);
    gtk_widget_add_controller(GTK_WIDGET(B.win), keys);

    /* Tabs: the last session, as placeholders (nothing loads until a tab is
     * shown), then the address given on the command line. */
    int cur = keep_data() ? restore_session() : -1;
    if (B.start_url) {
        char *u = to_uri(B.start_url);
        tab_new(u, NULL, FALSE, FALSE);
        cur = (int)B.tabs->len - 1;
        g_free(u);
    }
    if (B.tabs->len == 0) { tab_new("", NULL, FALSE, FALSE); cur = 0; }
    if (cur < 0 || cur >= (int)B.tabs->len) cur = (int)B.tabs->len - 1;
    layout();
    tab_select(B.tabs->pdata[cur]);
    gtk_window_present(B.win);
    if (!B.cur->uri || !*B.cur->uri) gtk_widget_grab_focus(GTK_WIDGET(B.url));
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
    for (int i = 1; i < argc; i++) {
        const char *a = argv[i];
        if (!strcmp(a, "--bench")) B.bench = TRUE;
        else if (!strcmp(a, "--private")) B.private_mode = TRUE;
        else if (!strcmp(a, "--no-adblock")) B.no_adblock = TRUE;
        else if (!strcmp(a, "--prepare")) B.loop = g_main_loop_new(NULL, FALSE);
        else if (a[0] == '-' && a[1]) {
            gboolean h = !strcmp(a, "-h") || !strcmp(a, "--help");
            fputs(HELP, h ? stdout : stderr);
            return h ? 0 : 2;
        } else B.start_url = B.start_url ? g_strjoin(" ", B.start_url, a, NULL) : g_strdup(a);
    }
    B.tabs = g_ptr_array_new();
    B.closed = g_ptr_array_new_with_free_func(g_free);
    B.datadir = g_build_filename(g_get_user_data_dir(), "bolt", NULL);
    g_mkdir_with_parents(B.datadir, 0700);
    const char *live = g_getenv("BOLT_LIVE_TABS");
    B.max_live = live && atoi(live) > 0 ? (guint)atoi(live) : 8;

    /* Be a good neighbour: lower CPU and disk priority, inherited by every
     * WebKit process spawned later. Costs nothing when the machine is idle. */
    const char *nice_env = g_getenv("BOLT_NICE");
    int nice_val = nice_env ? atoi(nice_env) : 5;
    if (nice_val) {
        if (setpriority(PRIO_PROCESS, 0, nice_val) != 0) { /* not fatal */ }
        syscall(SYS_ioprio_set, 1 /* IOPRIO_WHO_PROCESS */, 0, (2 << 13) | 7 /* best-effort, lowest */);
    }
    if (no_gpu()) {
        B.cpu = TRUE;
        g_setenv("GSK_RENDERER", "cairo", FALSE);
        g_setenv("WEBKIT_DISABLE_DMABUF_RENDERER", "1", FALSE);
    }
    if (B.loop) {               /* --prepare: no window, just the block list */
        setup_adblock();
        g_main_loop_run(B.loop);
        return B.pending < 0;
    }
    GtkApplication *app = gtk_application_new(NULL, G_APPLICATION_NON_UNIQUE);
    g_signal_connect(app, "activate", G_CALLBACK(activate), NULL);
    char *args[] = { argv[0], NULL };
    int rc = g_application_run(G_APPLICATION(app), 1, args);
    g_object_unref(app);
    return rc;
}
