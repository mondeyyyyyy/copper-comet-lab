# bolt

A barebones, unbloated web browser with a built-in ad blocker. One window, one
address bar, one web view. No tabs, no sidebar, no sync, no telemetry, no
extensions, no history database. About 400 lines of C.

![bolt with ad blocking on](mockups/bolt-adblock-on.png)

## Why it's fast

- **Ads are blocked by the browser engine itself.** WebKit's native content
  blocker compiles the block list (43,000 ad and tracker domains) into
  bytecode once, then checks each request in microseconds. A blocked request
  never touches the network, and blocked ad scripts never run.
- **The block list is compiled once and cached.** The first launch takes about
  2–3 s to compile it. After that, loading the cached list costs about 12 ms,
  and it loads off-thread while the window is built.
- **Nothing runs in the background.** No history database, no sync, no
  extensions. Third-party cookies are off, autoplay is off, popups are off.
- **Revisits come from disk.** The HTTP cache persists between runs.
- **No GPU? No GL.** On a machine without a GPU render node, bolt skips
  software OpenGL (llvmpipe), which would cost about 100 MB, and renders on the
  CPU instead.
- **WebGL is off** by default (`BOLT_WEBGL=1` to enable). It saves memory and
  closes a fingerprinting hole; very few sites need it.

## Easy on the rest of your computer

- **Lower priority.** bolt and every process it spawns run at CPU niceness 5
  and the lowest disk-I/O priority. When your machine is idle this costs
  nothing. When it is busy, your other programs get the CPU and disk first.
  `BOLT_NICE=0` turns this off.
- **Memory budget.** The page and network processes start dropping caches at
  about a third of a 1 GB budget (checked every 5 s), instead of growing until
  the system swaps. Set the budget with `BOLT_MEM_MB`.
- **Background tabs don't exist.** There is one page at a time, so nothing
  runs out of sight.
- **No disk clutter.** Besides cookies and the HTTP cache (which WebKit
  trims itself), bolt keeps only the compiled block list (~9.5 MB). Old
  copies are deleted when the list changes. `--private` keeps no cookies,
  cache or site data.

## Where ads are blocked

Ads are blocked **before any network activity**. Every request a page makes
(scripts, images, frames, XHR/fetch, WebSockets) is checked against the
compiled list inside the browser engine *before* it goes to the network
process. A blocked request never does a DNS lookup or opens a connection.

That is earlier and finer-grained than DNS-level blocking (Pi-hole, a hosts
file): it also matches URL paths, and it doesn't need a system change. If you
want *every* app on your machine covered too, install the source list,
[StevenBlack/hosts](https://github.com/StevenBlack/hosts), as your system
hosts file. bolt keeps working the same way alongside it.

## Benchmark

Cold start, from launch to the page's `load` event, using a fresh profile each
run. Median of 7 runs. The test page is a local copy of a typical ad-heavy news
article: 16 real ad and tracker hostnames, ~100 ad requests with 80–300 ms of
ad-server latency, and ad scripts that burn CPU and chain-load more trackers.

| Browser | Ad-heavy page | Plain page (no ads) | Memory | CPU to load | Idle CPU (5 s) | Ad requests |
|---|---:|---:|---:|---:|---:|---:|
| **bolt** | **398 ms** | **386 ms** | **219 MB** | **400 ms** | **0 ms** | **0** |
| bolt, adblock off | 3,163 ms | 376 ms | 221 MB | 2,010 ms | 0 ms | 98 |
| Chromium 1243 | 2,161 ms | 429 ms | 447 MB | 3,300 ms | 200 ms | 96 |
| surf 2.1 | 3,556 ms | 978 ms | 333 MB | 3,070 ms | 1,340 ms | 105 |

Memory, CPU and ad requests are for the ad-heavy page. CPU is user + system
time across all the browser's processes. Raw data is in `bench/results.json` and `bench/results-plain.json`. See
[bench/README.md](bench/README.md) for how to run it and what it does and does
not show. In short: on clean pages bolt starts about as fast as Chromium. The
big win is on real-world, ad-heavy pages, where the ad blocker removes most of
the work.

## Install

One command, on any Linux with apt, dnf, pacman or zypper:

```sh
git clone https://github.com/mondeyyyyyy/copper-comet-lab bolt && cd bolt
./install.sh            # add --default to make bolt your default browser
```

It installs the build dependencies if they're missing (asking for sudo only
then), builds bolt, and installs it for your user: `bolt` in `~/.local/bin`,
the block list in `~/.local/share/bolt`, and an app-menu entry (with a
"New private window" action). Remove it all with `./install.sh --uninstall`.

To build without installing: `make && ./bolt`. bolt finds its block list
next to the binary, so this works from any folder. `make rules` refreshes the
block list; bolt recompiles it on next launch.

## Use

```sh
bolt                       # empty window, cursor in the address bar
bolt example.com           # open a site
bolt how to cook rice      # search DuckDuckGo
bolt --private example.com # no cookies, cache or site data kept
bolt --no-adblock          # ad blocking off
```

By default bolt keeps cookies and an HTTP cache, so you stay logged in and
revisited sites load from disk (about 2.5× faster in a test with 20 cacheable
files). It keeps no history. `--private` keeps no cookies, cache or site
data.

| Key | Action |
|---|---|
| Ctrl+L | Focus the address bar |
| Enter | Go (text that is not a URL is searched on DuckDuckGo) |
| Alt+← / Alt+→ | Back / forward |
| Ctrl+R, F5 | Reload |
| Esc | Stop loading |
| Ctrl+= / Ctrl+- / Ctrl+0 | Zoom in / out / reset |
| Ctrl+Q | Quit |

Links that try to open a new window open in the same window. Scripts cannot
open popups. While you type an address, bolt already looks up the site's IP
address, so the DNS lookup is done by the time you press Enter.

Advanced settings, as environment variables:

| Variable | Effect |
|---|---|
| `BOLT_RULES=path` | Use another block list (WebKit content-blocker JSON) |
| `BOLT_NICE=n` | CPU niceness for all bolt processes (default 5, `0` = normal priority) |
| `BOLT_MEM_MB=n` | Memory budget before caches are dropped (default 1024) |
| `BOLT_WEBGL=1` | Enable WebGL |
| `BOLT_CPU=1` | Force CPU rendering (automatic when there is no GPU) |

## Block list

`rules/blocklist.json` is generated by `tools/gen-rules.py` from
[StevenBlack/hosts](https://github.com/StevenBlack/hosts) (MIT). Subdomains of
already-blocked domains are dropped to keep the list small. A few generic
cosmetic rules also hide leftover ad slots.
