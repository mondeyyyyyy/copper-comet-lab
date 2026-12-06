/*
 * bolt — a barebones, unbloated web browser.
 *
 * One window, one URL bar, one web view. Ads and trackers are blocked by
 * WebKit's native content-blocker engine: the rule list is compiled once to
 * bytecode and cached, so blocking costs microseconds per request and blocked
 * requests never touch the network.
 *
 * Keys:  Ctrl+L  focus URL bar      Alt+Left / Alt+Right  back / forward
 *        Ctrl+R / F5  reload        Esc  stop               Ctrl+Q  quit
 *        Ctrl+= / Ctrl+-  zoom      Ctrl+0  reset zoom
 *
 * Usage: see HELP below.
 *
 * Env:   BOLT_RULES=path     use another content-blocker JSON list
 *        BOLT_CPU=1          force CPU rendering (automatic when no GPU)
 *        BOLT_NICE=n         CPU niceness for all bolt processes (default 5; 0 = off)
 *        BOLT_MEM_MB=n       memory budget per process before caches are shed (default 1024)
 *        BOLT_WEBGL=1        enable WebGL (default off)
 */
#define _GNU_SOURCE
#include <gtk/gtk.h>
#include <webkit/webkit.h>
#include <glib/gstdio.h>
#include <string.h>
#include <stdlib.h>
#include <sys/resource.h>
#include <sys/syscall.h>
#include <unistd.h>

#ifndef BOLT_RULES_DIR
#define BOLT_RULES_DIR "rules"
#endif
#define SEARCH_HOST "duckduckgo.com"
#define SEARCH_URL "https://" SEARCH_HOST "/html/?q="

static const char HELP[] =
    "usage: bolt [options] [URL or search]\n"
    "  --private     keep nothing: no cookies, cache or logins after you close it\n"
    "  --no-adblock  turn off ad blocking\n"
    "  --bench       print ms from launch to page loaded, then exit\n"
    "keys: Ctrl+L address bar, Alt+Left/Right back/forward, Ctrl+R reload,\n"
    "      Esc stop, Ctrl+=/-/0 zoom, Ctrl+Q quit\n";

typedef struct {
    char          *rules_path;
    char           filter_id[64];   /* "bolt-<mtime>-<size>": changes when rules do */
    GtkWindow     *win;
    GtkEntry      *url;
    WebKitWebView *view;
    WebKitUserContentManager *ucm;
    WebKitNetworkSession *ns;
    char          *start_url;
    gboolean       bench, private_mode, no_adblock;
    gboolean       cpu;             /* no GPU: render on CPU, skip GL entirely */
    gint64         t0;
} Bolt;

/* ---------- URL handling ---------- */

static char *to_uri(const char *in) {
    while (*in == ' ') in++;
    if (!*in) return g_strdup("about:blank");
    if (strstr(in, "://") || g_str_has_prefix(in, "about:") ||
        g_str_has_prefix(in, "file:") || g_str_has_prefix(in, "data:"))
        return g_strdup(in);
    if (in[0] == '/') return g_strconcat("file://", in, NULL);
    /* Looks like a host (has a dot or is localhost, no spaces)? Go there. */
    if (!strchr(in, ' ') && (strchr(in, '.') || g_str_has_prefix(in, "localhost")))
        return g_strconcat("https://", in, NULL);
    char *q = g_uri_escape_string(in, NULL, FALSE);
    char *r = g_strconcat(SEARCH_URL, q, NULL);
    g_free(q);
    return r;
}

static void go(Bolt *b, const char *text) {
    char *uri = to_uri(text);
    webkit_web_view_load_uri(b->view, uri);
    g_free(uri);
    gtk_widget_grab_focus(GTK_WIDGET(b->view));
}

/* ---------- Ad blocking ---------- */

static gboolean load_start_idle(gpointer data) {
    Bolt *b = data;
    if (b->start_url) go(b, b->start_url);
    return G_SOURCE_REMOVE;
}

/* Always via the main loop: the view may not exist yet when this is called. */
static void load_start(Bolt *b) {
    g_idle_add_full(G_PRIORITY_HIGH, load_start_idle, b, NULL);
}

static void filter_ready(WebKitUserContentFilter *f, Bolt *b) {
    if (f) {
        webkit_user_content_manager_add_filter(b->ucm, f);
        webkit_user_content_filter_unref(f);
    }
    load_start(b);
}

static void on_removed(GObject *src, GAsyncResult *res, gpointer data) {
    (void)data;
    webkit_user_content_filter_store_remove_finish(WEBKIT_USER_CONTENT_FILTER_STORE(src), res, NULL);
}

/* After a recompile, delete the compiled copies of older lists (~10 MB each). */
static void on_ids(GObject *src, GAsyncResult *res, gpointer data) {
    Bolt *b = data;
    WebKitUserContentFilterStore *store = WEBKIT_USER_CONTENT_FILTER_STORE(src);
    char **ids = webkit_user_content_filter_store_fetch_identifiers_finish(store, res);
    for (char **i = ids; i && *i; i++)
        if (strcmp(*i, b->filter_id))
            webkit_user_content_filter_store_remove(store, *i, NULL, on_removed, NULL);
    g_strfreev(ids);
}

static void on_filter_saved(GObject *src, GAsyncResult *res, gpointer data) {
    GError *err = NULL;
    WebKitUserContentFilterStore *store = WEBKIT_USER_CONTENT_FILTER_STORE(src);
    WebKitUserContentFilter *f = webkit_user_content_filter_store_save_finish(store, res, &err);
    if (err) { g_printerr("bolt: adblock disabled: %s\n", err->message); g_error_free(err); }
    filter_ready(f, data);
    if (f) webkit_user_content_filter_store_fetch_identifiers(store, NULL, on_ids, data);
}

/* Cache miss: compile rules JSON to bytecode (once per rules change). */
static void compile_rules(WebKitUserContentFilterStore *store, Bolt *b) {
    char *json = NULL; gsize len = 0;
    if (!g_file_get_contents(b->rules_path, &json, &len, NULL)) {
        filter_ready(NULL, b);
        return;
    }
    GBytes *bytes = g_bytes_new_take(json, len);
    webkit_user_content_filter_store_save(store, b->filter_id, bytes, NULL, on_filter_saved, b);
    g_bytes_unref(bytes);
}

static void on_filter_loaded(GObject *src, GAsyncResult *res, gpointer data) {
    WebKitUserContentFilterStore *store = WEBKIT_USER_CONTENT_FILTER_STORE(src);
    WebKitUserContentFilter *f = webkit_user_content_filter_store_load_finish(store, res, NULL);
    if (f) filter_ready(f, data);         /* cache hit: precompiled bytecode */
    else   compile_rules(store, data);
}

/* First block list found: $BOLT_RULES, ~/.local/share/bolt, next to the
 * binary (rules/ in a source checkout), then the install prefix. */
static char *find_rules(void) {
    const char *env = g_getenv("BOLT_RULES");
    if (env) return g_strdup(env);
    char *exe = g_file_read_link("/proc/self/exe", NULL);
    char *exedir = exe ? g_path_get_dirname(exe) : g_strdup(".");
    char *c[] = {
        g_build_filename(g_get_user_data_dir(), "bolt", "blocklist.json", NULL),
        g_build_filename(exedir, "rules", "blocklist.json", NULL),
        g_build_filename(BOLT_RULES_DIR, "blocklist.json", NULL),
    };
    char *found = NULL;
    for (unsigned i = 0; i < G_N_ELEMENTS(c); i++) {
        if (!found && g_file_test(c[i], G_FILE_TEST_IS_REGULAR)) found = c[i];
        else g_free(c[i]);
    }
    g_free(exe); g_free(exedir);
    return found;
}

static void setup_adblock(Bolt *b) {
    if (b->no_adblock) { load_start(b); return; }
    b->rules_path = find_rules();
    GStatBuf st;
    if (!b->rules_path || g_stat(b->rules_path, &st) != 0) {
        g_printerr("bolt: no block list found, ad blocking is off\n");
        load_start(b);
        return;
    }
    g_snprintf(b->filter_id, sizeof b->filter_id, "bolt-%lld-%lld",
               (long long)st.st_mtime, (long long)st.st_size);
    char *dir = g_build_filename(g_get_user_cache_dir(), "bolt", "filters", NULL);
    WebKitUserContentFilterStore *store = webkit_user_content_filter_store_new(dir);
    g_free(dir);
    webkit_user_content_filter_store_load(store, b->filter_id, NULL, on_filter_loaded, b);
    g_object_unref(store);  /* async op holds its own ref */
}

/* ---------- Signals ---------- */

static void on_activate_url(GtkEntry *e, Bolt *b) {
    go(b, gtk_editable_get_text(GTK_EDITABLE(e)));
}

/* Look the host up while it is still being typed, so DNS is done by Enter. */
static void on_typing(GtkEditable *e, Bolt *b) {
    if (!gtk_widget_has_focus(GTK_WIDGET(b->url))) return;
    const char *t = gtk_editable_get_text(e);
    while (*t == ' ') t++;
    const char *h = strstr(t, "://");
    h = h ? h + 3 : t;
    size_t n = strcspn(h, "/:?# ");
    if (h[n] == ' ' || !memchr(h, '.', n)) {         /* a search, not a host */
        webkit_network_session_prefetch_dns(b->ns, SEARCH_HOST);
        return;
    }
    char *host = g_strndup(h, n);
    if (strlen(host) > 3 && host[n - 1] != '.') webkit_network_session_prefetch_dns(b->ns, host);
    g_free(host);
}

static void on_uri_changed(WebKitWebView *v, GParamSpec *ps, Bolt *b) {
    (void)ps;
    if (gtk_widget_has_focus(GTK_WIDGET(b->url))) return;
    const char *u = webkit_web_view_get_uri(v);
    gtk_editable_set_text(GTK_EDITABLE(b->url), u ? u : "");
}

static void on_title_changed(WebKitWebView *v, GParamSpec *ps, Bolt *b) {
    (void)ps;
    const char *t = webkit_web_view_get_title(v);
    gtk_window_set_title(b->win, t && *t ? t : "bolt");
}

static void on_progress(WebKitWebView *v, GParamSpec *ps, Bolt *b) {
    (void)ps;
    double p = webkit_web_view_get_estimated_load_progress(v);
    gtk_entry_set_progress_fraction(b->url, p >= 1.0 ? 0.0 : p);
}

static void on_load_changed(WebKitWebView *v, WebKitLoadEvent ev, Bolt *b) {
    (void)v;
    if (ev == WEBKIT_LOAD_FINISHED && b->bench) {
        g_print("%.1f\n", (g_get_monotonic_time() - b->t0) / 1000.0);
        exit(0);
    }
}

/* New-window requests (target=_blank, window.open) open in the same view:
 * no tabs, no popups. */
static GtkWidget *on_create(WebKitWebView *v, WebKitNavigationAction *a, Bolt *b) {
    (void)v; (void)b;
    WebKitURIRequest *r = webkit_navigation_action_get_request(a);
    if (webkit_navigation_action_is_user_gesture(a))
        webkit_web_view_load_request(b->view, r);
    return NULL;
}

static gboolean on_key(GtkEventControllerKey *c, guint key, guint code,
                       GdkModifierType mods, Bolt *b) {
    (void)c; (void)code;
    gboolean ctrl = mods & GDK_CONTROL_MASK, alt = mods & GDK_ALT_MASK;
    if (ctrl && key == GDK_KEY_l) { gtk_widget_grab_focus(GTK_WIDGET(b->url));
                                    gtk_editable_select_region(GTK_EDITABLE(b->url), 0, -1); return TRUE; }
    if ((ctrl && key == GDK_KEY_r) || key == GDK_KEY_F5) { webkit_web_view_reload(b->view); return TRUE; }
    if (alt && key == GDK_KEY_Left)  { webkit_web_view_go_back(b->view); return TRUE; }
    if (alt && key == GDK_KEY_Right) { webkit_web_view_go_forward(b->view); return TRUE; }
    if (key == GDK_KEY_Escape) { webkit_web_view_stop_loading(b->view); return TRUE; }
    if (ctrl && key == GDK_KEY_q) { gtk_window_destroy(b->win); return TRUE; }
    if (ctrl && (key == GDK_KEY_equal || key == GDK_KEY_plus)) {
        webkit_web_view_set_zoom_level(b->view, webkit_web_view_get_zoom_level(b->view) + 0.1); return TRUE; }
    if (ctrl && key == GDK_KEY_minus) {
        webkit_web_view_set_zoom_level(b->view, webkit_web_view_get_zoom_level(b->view) - 0.1); return TRUE; }
    if (ctrl && key == GDK_KEY_0) { webkit_web_view_set_zoom_level(b->view, 1.0); return TRUE; }
    return FALSE;
}

/* ---------- Window ---------- */

static void activate(GtkApplication *app, Bolt *b) {
    /* Start loading the compiled block list first: it is read off-thread
     * while the window below is built. The start URL loads once it is in. */
    b->ucm = webkit_user_content_manager_new();
    setup_adblock(b);

    /* Classic scrollbars: overlay ones fade in and out on every page load,
     * which repaints the whole window for seconds (~0.8 s CPU without a GPU). */
    g_object_set(gtk_settings_get_default(), "gtk-overlay-scrolling", FALSE, NULL);

    /* Lean engine settings: nothing that runs in the background for its own sake. */
    WebKitSettings *s = webkit_settings_new_with_settings(
        "enable-developer-extras", FALSE,
        "enable-write-console-messages-to-stdout", FALSE,
        "enable-smooth-scrolling", FALSE,
        "enable-back-forward-navigation-gestures", FALSE,
        "enable-page-cache", TRUE,            /* instant back/forward */
        "enable-webgl", g_getenv("BOLT_WEBGL") != NULL,   /* off: saves memory, stops GPU fingerprinting */
        "javascript-can-open-windows-automatically", FALSE,
        "media-playback-requires-user-gesture", TRUE,
        NULL);
    if (b->cpu)
        webkit_settings_set_hardware_acceleration_policy(s, WEBKIT_HARDWARE_ACCELERATION_POLICY_NEVER);

    WebKitWebsitePolicies *pol = webkit_website_policies_new_with_policies(
        "autoplay", WEBKIT_AUTOPLAY_DENY, NULL);

    /* Memory: page and network processes start shedding caches at ~1/3 and
     * ~1/2 of the limit, checked every 5 s, instead of growing until the
     * system swaps. Limit = BOLT_MEM_MB, default 1024. */
    WebKitMemoryPressureSettings *mp = webkit_memory_pressure_settings_new();
    const char *mem = g_getenv("BOLT_MEM_MB");
    webkit_memory_pressure_settings_set_memory_limit(mp, mem ? (guint)atoi(mem) : 1024);
    webkit_memory_pressure_settings_set_poll_interval(mp, 5.0);
    webkit_network_session_set_memory_pressure_settings(mp);
    WebKitWebContext *ctx = WEBKIT_WEB_CONTEXT(g_object_new(WEBKIT_TYPE_WEB_CONTEXT,
        "memory-pressure-settings", mp, NULL));
    webkit_memory_pressure_settings_free(mp);

    /* Cookies and HTTP cache persist, so revisits load from disk and logins
     * survive. There is no history database. --private keeps nothing. */
    WebKitNetworkSession *ns;
    if (!b->private_mode) {
        char *d = g_build_filename(g_get_user_data_dir(), "bolt", NULL);
        char *c = g_build_filename(g_get_user_cache_dir(), "bolt", NULL);
        ns = webkit_network_session_new(d, c);
        g_free(d); g_free(c);
    } else {
        ns = webkit_network_session_new_ephemeral();
    }
    webkit_cookie_manager_set_accept_policy(
        webkit_network_session_get_cookie_manager(ns),
        WEBKIT_COOKIE_POLICY_ACCEPT_NO_THIRD_PARTY);
    webkit_network_session_set_itp_enabled(ns, TRUE);

    b->view = WEBKIT_WEB_VIEW(g_object_new(WEBKIT_TYPE_WEB_VIEW,
        "settings", s,
        "user-content-manager", b->ucm,
        "website-policies", pol,
        "network-session", ns,
        "web-context", ctx,
        NULL));
    b->ns = ns;   /* kept for DNS prefetch */
    g_object_unref(s); g_object_unref(pol); g_object_unref(ctx);

    b->url = GTK_ENTRY(gtk_entry_new());
    gtk_entry_set_placeholder_text(b->url, "Search or enter address");
    gtk_entry_set_input_purpose(b->url, GTK_INPUT_PURPOSE_URL);
    gtk_widget_set_hexpand(GTK_WIDGET(b->url), TRUE);

    GtkWidget *box = gtk_box_new(GTK_ORIENTATION_VERTICAL, 0);
    gtk_box_append(GTK_BOX(box), GTK_WIDGET(b->url));
    gtk_widget_set_vexpand(GTK_WIDGET(b->view), TRUE);
    gtk_box_append(GTK_BOX(box), GTK_WIDGET(b->view));

    b->win = GTK_WINDOW(gtk_application_window_new(app));
    gtk_window_set_title(b->win, "bolt");
    gtk_window_set_default_size(b->win, 1200, 800);
    gtk_window_set_child(b->win, box);

    GtkEventController *keys = gtk_event_controller_key_new();
    gtk_event_controller_set_propagation_phase(keys, GTK_PHASE_CAPTURE);
    g_signal_connect(keys, "key-pressed", G_CALLBACK(on_key), b);
    gtk_widget_add_controller(GTK_WIDGET(b->win), keys);

    g_signal_connect(b->url,  "activate", G_CALLBACK(on_activate_url), b);
    g_signal_connect(b->url,  "changed", G_CALLBACK(on_typing), b);
    g_signal_connect(b->view, "notify::uri", G_CALLBACK(on_uri_changed), b);
    g_signal_connect(b->view, "notify::title", G_CALLBACK(on_title_changed), b);
    g_signal_connect(b->view, "notify::estimated-load-progress", G_CALLBACK(on_progress), b);
    g_signal_connect(b->view, "load-changed", G_CALLBACK(on_load_changed), b);
    g_signal_connect(b->view, "create", G_CALLBACK(on_create), b);

    gtk_window_present(b->win);
    if (!b->start_url) gtk_widget_grab_focus(GTK_WIDGET(b->url));
}

/* No GPU render node means GL would run in software (llvmpipe): ~100 MB of
 * LLVM/Mesa per process for nothing. Use the plain CPU paths instead.
 * Explicit user settings of these variables always win. */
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
    static Bolt b;
    b.t0 = g_get_monotonic_time();
    for (int i = 1; i < argc; i++) {
        const char *a = argv[i];
        if (!strcmp(a, "--bench")) b.bench = TRUE;
        else if (!strcmp(a, "--private")) b.private_mode = TRUE;
        else if (!strcmp(a, "--no-adblock")) b.no_adblock = TRUE;
        else if (a[0] == '-' && a[1]) { fputs(HELP, strcmp(a, "-h") && strcmp(a, "--help") ? stderr : stdout);
                                        return strcmp(a, "-h") && strcmp(a, "--help") ? 2 : 0; }
        else b.start_url = b.start_url ? g_strjoin(" ", b.start_url, a, NULL) : g_strdup(a);
    }
    /* Be a good neighbour: lower CPU and disk priority, inherited by every
     * WebKit process spawned later. When the machine is idle this costs
     * nothing; when it is busy, other programs win. BOLT_NICE=0 to opt out. */
    const char *nice_env = g_getenv("BOLT_NICE");
    int nice_val = nice_env ? atoi(nice_env) : 5;
    if (nice_val) {
        if (setpriority(PRIO_PROCESS, 0, nice_val) != 0) { /* not fatal */ }
        syscall(SYS_ioprio_set, 1 /* IOPRIO_WHO_PROCESS */, 0, (2 << 13) | 7 /* best-effort, lowest */);
    }
    if (no_gpu()) {
        b.cpu = TRUE;
        g_setenv("GSK_RENDERER", "cairo", FALSE);
        g_setenv("WEBKIT_DISABLE_DMABUF_RENDERER", "1", FALSE);
    }
    GtkApplication *app = gtk_application_new(NULL, G_APPLICATION_NON_UNIQUE);
    g_signal_connect(app, "activate", G_CALLBACK(activate), &b);
    char *args[] = { argv[0], NULL };
    int rc = g_application_run(G_APPLICATION(app), 1, args);
    g_object_unref(app);
    return rc;
}
