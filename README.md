# bolt

A small, fast, quiet web browser for Linux with a built-in ad blocker. Tabs
down the left (or across the top), the page in the rest of the window, one
field for addresses and searches, everything on a key. No account, no
telemetry, nothing running in the background. About 3,700 lines of C.

**bolt is one 358 KB file**, ad block list included: about 130 KB of program
and 220 KB of compressed list. Copy it anywhere and run it.

The design follows [Search](https://github.com/driceroland/Search), a macOS
browser by Office Commun (MIT licence), rebuilt on GTK and WebKitGTK for
Linux. bolt has Search's features (see [the list below](#features-from-search))
except the few that only exist on a Mac, Search's settings (about 60 of
them, grouped as Search groups them, with a "Find a setting" field), and
Search's look: its greys, a white (or 11% grey) column with a hairline, quiet
28 px rows marked with the site's letter, pins as pale tiles, a faint
"+ New tab", and no address bar until you want one (Ctrl+L, or click the tab
you're on). Search's appearance options are there too: the page as a card,
roomier tabs, a narrow column of icons, a loading line, high-contrast text.

![bolt with ad blocking on](mockups/bolt-adblock-on.png)

| Split view, pinned tabs | Peek at a link | Settings, dark theme | The page as a card |
|---|---|---|---|
| ![](mockups/bolt-split.png) | ![](mockups/bolt-peek.png) | ![](mockups/bolt-settings.png) | ![](mockups/bolt-card.png) |

## Why it's fast

- **Ads are blocked by the browser engine itself.** WebKit's native content
  blocker compiles the block list (43,000 ad and tracker domains) into
  bytecode once, then checks each request in microseconds. A blocked request
  never touches the network, and blocked ad scripts never run.
- **The block list is compiled once and cached.** Compiling takes under 2 s;
  the installer does it for you, or else the first launch does (it says so).
  After that, loading the cached list costs about 12 ms, and it loads
  off-thread while the window is built.
- **The page engine starts before the window is built.** The tabs are read
  and the first tab's page process is started straight away on an empty
  page, so it boots while the window is built and is up by the time the
  block list is in. Launch to a local page loaded: about 150 ms (it was 275
  two versions ago, 195 one version ago).
- **Links are looked up before you click.** When the pointer rests on a
  link, bolt asks for the site's address (DNS) then, so the click doesn't
  wait for it.
- **Hundreds of tabs stay quick.** Opening or closing a tab moves only the
  buttons that change, not the whole column: 11–17 ms with 400 tabs, where
  it was about 50.
- **Nothing runs in the background.** No history database, no sync service,
  no extensions. Third-party cookies are off, autoplay is off, popups are off.
- **Features cost nothing until you use them.** Panels, peek, split view and
  the floating video create their page engines only when opened. Even
  WebKit's network process (23 MB) waits for the first page or the first key
  typed in the field, so a blank window is one process.
- **Revisits come from disk.** The HTTP cache persists between runs.
- **No GPU? No GL.** On a machine without a GPU render node, bolt draws on
  the CPU, and keeps its own window from loading OpenGL at all: no Mesa, no
  LLVM. The window process went from 97 MB to 48 MB, and starts faster.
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
- **Memory handed back.** Once a page has loaded, or a tab is put to sleep,
  bolt returns the memory it freed to the system instead of keeping it for
  later: 4–11 MB less for the window process.
- **Tabs go to sleep.** As in Search, a tab you haven't looked at for a while
  is unloaded: after 10 minutes by default (Search's "Sooner"; "Normal" is 30
  minutes, "Later" 2 hours), never one playing sound, a floating video, or a
  site you keep awake. At most 5 stay loaded. Tabs left alone for days can
  also close themselves, as in Search. Each loaded tab is a page process of
  40–80 MB, so this is most of bolt's memory. Change both in settings.
- **Small caches.** WebKit runs with its "document browser" cache model:
  smaller memory caches, fewer pages kept for Back, and a disk cache of tens
  of MB rather than up to a GB.
- **Tracker-free links.** Click trackers (`utm_`, `fbclid`, `gclid` and the
  like) are taken off links before they load, http links try https first,
  and sites get the Global Privacy Control signal. All on by default, as in
  Search.
- **No disk clutter.** bolt keeps the compiled block list (7.5 MB), cookies,
  a capped HTTP cache and the small text files below. There is no
  tracking-prevention database (third-party cookies are off and trackers are
  blocked outright; that database grew with every site visited). Old copies
  of the block list are deleted when it changes. `--private` keeps nothing.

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

## bolt and Search, measured

Search (the macOS browser bolt follows) publishes its own measurements in its
source tree (`README.md`, `PERF-NOTES.md`, late November 2026). bolt was
measured the same way where it could be, on Linux in a cloud container. The
machines and operating systems differ, so read these as orders of magnitude,
not a race on one computer.

| | Search 1.0.x (macOS) | bolt |
|---|---:|---:|
| On disk | about 14 MB | **358 KB** |
| Code | about 298,000 lines of Swift | about 3,800 lines of C |
| Blank window, at rest | 40.8 MB in 1 process (66 MB in 3 in 1.0.21) | **10 MB, 1 process** (47 MB counting shared library code) |
| Memory, 50 tabs, one page shown | 75 MB | **44–45 MB**, all processes |
| Memory, 400 tabs, one page shown | 114 MB | **51 MB**, all processes |
| Memory per extra tab | about 110 KB | **under 20 KB** |
| Switch space, 50 tabs | 470 ms | **2–16 ms** |
| Switch space, 400 tabs | 880–1,150 ms | **3–38 ms** |
| New tab, 400 tabs | about 160 ms (0.4 ms a tab) | **11–17 ms** |
| Ad blocking | WebKit content blocker | WebKit content blocker, 43,000 domains built in |

Memory: Search quotes macOS "footprint" (memory the app has written to);
bolt's figure is the nearest Linux measure: private dirty memory, summed over
the browser and both WebKit processes, median of 3 runs. A blank window has
no WebKit processes yet; they start with the first page. Times are from the key
press until the window has redrawn. The tab sessions were built like
Search's test: 3 spaces holding 50, 30 and 20 % of the tabs, 6 pins in
each. `bench/run.py` doesn't run Search (it needs a Mac).

## Benchmark

Cold start, from launch to the page's `load` event, using a fresh profile each
run. Median of 7 runs. The test page is a local copy of a typical ad-heavy news
article: 16 real ad and tracker hostnames, ~100 ad requests with 80–300 ms of
ad-server latency, and ad scripts that burn CPU and chain-load more trackers.

| Browser | Ad-heavy page | Plain page (no ads) | Memory | CPU to load | Idle CPU (5 s) | Ad requests |
|---|---:|---:|---:|---:|---:|---:|
| **bolt** | **330 ms** | **350 ms** | **159 MB** | **360 ms** | **10 ms** | **0** |
| bolt, adblock off | 2,922 ms | 354 ms | 180 MB | 2,060 ms | 10 ms | 99 |
| Chromium 1243 | 2,154 ms | 448 ms | 432 MB | 3,220 ms | 220 ms | 96 |
| surf 2.1 | 3,522 ms | 996 ms | 300 MB | 3,140 ms | 1,370 ms | 102 |

Memory, CPU and ad requests are for the ad-heavy page. CPU is user + system
time across all the browser's processes. Raw data is in `bench/results.json` and `bench/results-plain.json`. See
[bench/README.md](bench/README.md) for how to run it and what it does and does
not show. In short: on clean pages bolt starts a little faster than Chromium
(350 vs 448 ms) in about a third of the memory. The big win is on real-world,
ad-heavy pages, where the ad blocker removes most of the work.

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
Tabs you haven't looked at for 10 minutes are unloaded (and at most 5 stay
loaded), drawn fainter, and reload when you go back to them.

**One field.** Type an address to go there, or words to search. It completes
site names from your own history as you type and sends nothing anywhere
until you press Enter. Shift+Enter searches with a second engine (Google by
default). Site shortcuts as in Search: `w otters` searches Wikipedia, and
`yt`, `gh`, `r` (Reddit), `m` (maps), `so`, `amz`, `g` and `d` work
too; add your own in settings.

**Settings are a page, not a file.** Ctrl+, opens them, laid out as Search's
are, with a field to find one:

- **General:** confirm before quitting, where downloads go (or ask each
  time), sync folder, export bookmarks.
- **Appearance:** light, dark or system; darken pages that stay light; tabs
  in a column or across the top; the page as a card; a loading line; always
  show the address bar; shorter tab bar; roomier tabs; a narrow column of
  icons; high-contrast text; dim sleeping tabs; reduce animations.
- **Home background:** a colour, gradient or picture behind a new tab.
- **Tabs:** where new tabs go; new tabs private; load background tabs only
  when you go to them; closing goes back to the tab before (or the one below);
  close the window with its last tab; tidy tab titles.
- **Memory:** when tabs sleep (Sooner, Normal, Later, Never), close tabs left
  alone (12 hours to a week), tabs kept loaded, memory budget, low priority.
- **Browsing:** search engine, Shift+Enter engine, site shortcuts, videos
  (wait for a click, play muted, or play), page zoom, spelling, WebGL.
- **Spaces:** switch keys, names, links from pins open in a new tab.
- **Passwords:** offer to save, fill in sign-ins.
- **Privacy:** ad blocking, third-party cookies, click trackers, Global
  Privacy Control, https first, notifications, camera/microphone/location
  (asked in a bar above the page), clear history, cookies or cache.
- **Keyboard and mouse:** peek key, Alt+click to split, Backspace goes back,
  Esc stops loading, Tab reaches links, smooth scrolling.
- **About:** automatic updates, developer tools (Ctrl+Shift+I).

They're saved in `~/.local/share/bolt/settings.ini`.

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
| Choice of search engine, Shift-Return engine, site shortcuts | Yes: 8 built in, or your own; `w otters` style shortcuts |
| Search's settings pages | Yes, about 60 settings in the same groups, with a search field. The ones bolt lacks are below |
| Page as a card, roomier tabs, narrow column, loading line, high contrast, dim sleeping tabs | Yes, in Appearance |
| Sleep tabs (Sooner / Normal / Later), close tabs left alone | Yes |
| Remove click trackers, Do Not Sell (GPC), HTTPS first, permission prompts | Yes |
| Restore tabs, reopen closed tabs, private tabs | Yes |
| Profiles | Yes: `--profile NAME` |
| Automatic updates | Yes: daily, from the git folder you installed from |
| iCloud sync between Macs | Sync folder instead: point it at a Syncthing, Nextcloud or Dropbox folder and your tabs, bookmarks and hidden items go there |
| Chrome extensions | **Not possible.** WebKitGTK has no extension runtime. Ad blocking, reading mode, hiding and passwords are built in instead |
| Apple Passwords, passkeys, Touch ID, Handoff, iPhone app, AppleScript | **Mac-only**, no Linux equivalent. Passwords use the Linux keyring instead |
| Liquid Glass, translucency, grain, menu bar in full screen | **Mac-only** looks (macOS materials) |
| Site favicons on tabs | Letter marks instead: fetching icons costs a request per site |
| Page translation, capture pages, your own page scripts and styles, AI tab titles | Not yet |

## Keys

| Key | Action |
|---|---|
| Ctrl+L, or click the tab you're on | Address field |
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
| Ctrl+Shift+I | Web Inspector (turn on developer tools in settings) |
| Shift+Enter in the field | Search with the second engine |
| Alt+click a link | Open it beside this page, in split view |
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
| `BOLT_LIVE_TABS=n` | Most tabs kept loaded at once (default 5) |
| `BOLT_WEBGL=1` | Enable WebGL |
| `BOLT_CPU=1` | Force CPU rendering (automatic when there is no GPU) |

## Block list

`rules/domains.z` is generated by `tools/gen-rules.py` from
[StevenBlack/hosts](https://github.com/StevenBlack/hosts) (MIT) and built
into the binary. To keep it small, subdomains of already-blocked domains are
dropped, each domain is stored as just the characters that differ from the
one before it (sorted by reversed name, so `com.example.ads` follows
`com.example`), and the result is LZMA-compressed: 796 KB of names become
220 KB. On first run bolt expands it into WebKit rules in about 15 ms. A
few generic cosmetic rules also hide leftover ad slots.
