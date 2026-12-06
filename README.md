# bolt

A small, fast, quiet web browser for Linux with a built-in ad blocker. Tabs
down the left (or across the top), the page in the rest of the window, one
field for addresses and searches, everything on a key. No account, no
telemetry, nothing running in the background. About 3,000 lines of C.

**bolt is one 367 KB file**, ad block list included: 115 KB of program and
250 KB of compressed list. Copy it anywhere and run it.

The design follows [Search](https://github.com/driceroland/Search), a macOS
browser by Office Commun (MIT licence), rebuilt on GTK and WebKitGTK for
Linux. bolt has Search's features (see [the list below](#features-from-search))
except the few that only exist on a Mac.

![bolt with ad blocking on](mockups/bolt-adblock-on.png)

| Split view, pinned tab | Peek at a link | Settings, dark theme |
|---|---|---|
| ![](mockups/bolt-split.png) | ![](mockups/bolt-peek.png) | ![](mockups/bolt-settings.png) |

## Why it's fast

- **Ads are blocked by the browser engine itself.** WebKit's native content
  blocker compiles the block list (43,000 ad and tracker domains) into
  bytecode once, then checks each request in microseconds. A blocked request
  never touches the network, and blocked ad scripts never run.
- **The block list is compiled once and cached.** Compiling takes about 2 s;
  the installer does it for you, or else the first launch does (it says so).
  After that, loading the cached list costs about 12 ms, and it loads
  off-thread while the window is built.
- **Nothing runs in the background.** No history database, no sync service,
  no extensions. Third-party cookies are off, autoplay is off, popups are off.
- **Features cost nothing until you use them.** Panels, peek, split view and
  the floating video create their page engines only when opened. The new
  features added no measurable startup time (same load time as the previous
  build, run alternately, within noise).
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
- **Background tabs are throttled, then unloaded.** WebKit slows timers in
  tabs you can't see; tabs unused for a while are unloaded entirely.
- **No disk clutter.** Besides cookies and the HTTP cache (which WebKit
  trims itself), bolt keeps only the compiled block list (~9.5 MB) and the small text files below. Old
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
| **bolt** | **382 ms** | **392 ms** | **210 MB** | **390 ms** | **0 ms** | **0** |
| bolt, adblock off | 3,056 ms | 371 ms | 214 MB | 2,030 ms | 0 ms | 101 |
| Chromium 1243 | 2,194 ms | 422 ms | 445 MB | 3,270 ms | 200 ms | 96 |
| surf 2.1 | 3,577 ms | 983 ms | 322 MB | 3,080 ms | 1,370 ms | 103 |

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
then), builds bolt, copies the one file to `~/.local/bin`, adds an app-menu
entry (with a "New private window" action) and sets up the ad blocker so the
first launch is instant. It also remembers the folder, so bolt can update
itself: once a day it runs `git pull` there and rebuilds, in the background
at low priority (turn it off in settings). Remove it all with
`./install.sh --uninstall`.

Or skip installing: `make && ./bolt`. The result is a single file with
nothing to set up; move or copy it wherever you like. `make rules` downloads
the latest block list and rebuilds bolt.

## Use

```sh
bolt                       # your tabs from last time
bolt example.com           # open a site (in the running window, if bolt is open)
bolt how to cook rice      # search
bolt --private             # private window: nothing kept after closing
bolt --profile work        # a separate profile: own tabs, cookies, history, settings
bolt --no-adblock          # ad blocking off
bolt --prepare             # set up the ad blocker now, without a window
bolt --update              # update now (it also checks once a day by itself)
```

**One window.** If bolt is already open, `bolt example.com` (or clicking a
link in another app) opens a tab in it in about 0.04 s instead of starting a
second browser.

**Tabs are nearly free.** Tabs from last time come back as names only: a tab
gets a page engine the first time you open it, and a new blank tab has none.
Tabs you haven't looked at for a while are unloaded (8 stay loaded by
default) and reload when you go back to them.

**One field.** Type an address to go there, or words to search. It completes
site names from your own history as you type and sends nothing anywhere
until you press Enter.

**Settings are a page, not a file.** Ctrl+, opens them: theme, tab position,
the wall behind a blank tab, search engine, ad blocking, memory, shortcuts,
space names, sync folder and updates. They're saved in
`~/.local/share/bolt/settings.ini`.

## Features from Search

| Search (macOS) | bolt |
|---|---|
| Tabs in a sidebar or across the top, fold them away | Yes: Ctrl+Shift+S, Ctrl+S |
| One field for addresses and search, Ctrl+K tab switcher | Yes |
| Pinned tabs | Yes: right-click a tab or Ctrl+Alt+P. Pins sit at the top of their space as a letter |
| Spaces | Yes: Alt+1–9 to switch, Alt+Shift+1–9 to move a tab; name them in settings |
| Split view | Yes: Ctrl+Alt+N, or drag a tab onto the page. Drag the divider; Ctrl+Alt+←/→ switches side |
| Picture in picture | Yes: Ctrl+Shift+P floats the video in a small window kept above others |
| Peek at a link | Yes: Shift+click (or Alt+click); Ctrl+Enter makes it a tab |
| Built-in ad and tracker blocker, off per site | Yes, at the engine level; Ctrl+I turns it off for one site |
| Reading mode | Yes: Ctrl+Shift+R |
| Hide parts of a page | Yes: Ctrl+Shift+H, click. Remembered per site; undo from the site card |
| Site card (what's set for this site) | Yes: Ctrl+I |
| Passwords: save, fill, import from other browsers | Yes, in your system keyring (GNOME Keyring or KWallet). Import a CSV export from Chrome, Brave, Edge, Firefox or Bitwarden |
| Bookmarks, history, downloads pages | Yes: Ctrl+B, Ctrl+Y, Ctrl+Shift+J, each searchable |
| Light / dark / system theme, a wall behind blank tabs | Yes: colour, gradient or picture |
| Choice of search engine | Yes: 8 built in, or your own |
| Restore tabs, reopen closed tabs, private tabs | Yes |
| Profiles | Yes: `--profile NAME` |
| Automatic updates | Yes: daily, from the git folder you installed from |
| iCloud sync between Macs | Sync folder instead: point it at a Syncthing, Nextcloud or Dropbox folder and your tabs, bookmarks and hidden items go there |
| Chrome extensions | **Not possible.** WebKitGTK has no extension runtime. Ad blocking, reading mode, hiding and passwords are built in instead |
| Apple Passwords, passkeys, Handoff, AppleScript | **Mac-only**, no Linux equivalent. Passwords use the Linux keyring instead |

## Keys

| Key | Action |
|---|---|
| Ctrl+L | Address field |
| Ctrl+K | Switch tab: type part of its name, Enter |
| Ctrl+T / Ctrl+W | New tab / close tab |
| Ctrl+Shift+T | Reopen closed tab |
| Ctrl+Shift+N | New private tab |
| Ctrl+D | Duplicate tab |
| Ctrl+1 … Ctrl+9 | Jump to tab (9 = last) |
| Ctrl+Tab, Ctrl+Shift+] / Ctrl+Shift+[ | Next / previous tab |
| Alt+← / Alt+→, Ctrl+[ / Ctrl+] | Back / forward |
| Ctrl+R, F5 / Ctrl+Alt+R | Reload / reload from origin |
| Ctrl+S / Ctrl+Shift+S | Fold the tabs away / tabs on the left or across the top |
| Ctrl+Alt+P | Pin or unpin the tab |
| Alt+1–9 / Alt+Shift+1–9 | Switch space / move the tab to a space |
| Ctrl+Alt+N | Split view on or off |
| Ctrl+Alt+← / → | Other side of the split |
| Ctrl+Shift+P | Float the video (again to bring it back) |
| Shift+click a link | Peek at it; Ctrl+Enter opens it as a tab |
| Ctrl+Shift+R | Reading mode (again to leave) |
| Ctrl+Shift+H | Hide something: click it |
| Ctrl+I, Ctrl+Shift+U | This site: ad blocking, keep awake, what's hidden |
| Ctrl+Shift+B / Ctrl+B | Bookmark this page / bookmarks |
| Ctrl+Y (or Ctrl+H) | History |
| Ctrl+Shift+J | Downloads |
| Ctrl+Alt+L | Passwords |
| Ctrl+, | Settings |
| Ctrl+F, Ctrl+G / Ctrl+Shift+G | Find, next / previous |
| Ctrl+Shift+C / Ctrl+Shift+V | Copy address / paste and go |
| Ctrl+= / Ctrl+- / Ctrl+0 | Zoom |
| Esc | Close the panel, find bar or field; otherwise stop loading |
| Ctrl+Q | Quit |

Middle-click or Ctrl+click a link to open it in a background tab;
middle-click a tab to close it; right-click a tab to pin it. Scripts can't
open popups.

## Your data

Everything lives in `~/.local/share/bolt` and `~/.cache/bolt`, as plain text
files you can read: `session` (tabs), `history`, `bookmarks`, `hidden`,
`downloads`, `settings.ini`. Passwords are never written there: they're in
your system keyring, and a copied password is wiped from the clipboard after
30 s. bolt keeps cookies and an HTTP cache, so you stay logged in and
revisited sites load from disk. Private tabs and windows keep nothing.

Environment variables override settings, for scripts:

| Variable | Effect |
|---|---|
| `BOLT_RULES=path` | Use another block list: a hosts file, a list of domains, or WebKit content-blocker JSON |
| `BOLT_NICE=n` | CPU niceness for all bolt processes (default 5, `0` = normal priority) |
| `BOLT_MEM_MB=n` | Memory budget before caches are dropped (default 1024) |
| `BOLT_LIVE_TABS=n` | Most tabs kept loaded at once (default 8) |
| `BOLT_WEBGL=1` | Enable WebGL |
| `BOLT_CPU=1` | Force CPU rendering (automatic when there is no GPU) |

## Block list

`rules/domains.z` is generated by `tools/gen-rules.py` from
[StevenBlack/hosts](https://github.com/StevenBlack/hosts) (MIT) and built
into the binary. To keep it small, subdomains of already-blocked domains are
dropped, each domain is stored as just the characters that differ from the
one before it (sorted by reversed name, so `com.example.ads` follows
`com.example`), and the result is compressed: 796 KB of names become
250 KB. On first run bolt expands it into WebKit rules in about 15 ms. A
few generic cosmetic rules also hide leftover ad slots.
