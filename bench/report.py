#!/usr/bin/env python3
"""Render mockups/index.html from bench/results*.json and the screenshots."""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ad = json.load(open(os.path.join(ROOT, "bench/results.json")))
plain = json.load(open(os.path.join(ROOT, "bench/results-plain.json")))
ORDER = ["bolt", "Chromium", "surf", "bolt (adblock off)"]
NOTE = {"bolt": "this browser", "Chromium": "engine of Chrome, Edge, Brave",
        "surf": "minimal WebKit browser", "bolt (adblock off)": "same build, blocker disabled"}


def bars(data, key, unit, fmt=lambda v: f"{v:,.0f}"):
    top = max(data[n][key] for n in ORDER) or 1
    rows = []
    for n in ORDER:
        v = data[n][key]
        cls = "bar me" if n == "bolt" else "bar"
        rows.append(f"""<div class="row"><div class="who"><b>{n}</b><small>{NOTE[n]}</small></div>
<div class="track"><div class="{cls}" style="width:{v/top*100:.1f}%" title="{n}: {fmt(v)} {unit}"></div></div>
<div class="val">{fmt(v)}<small> {unit}</small></div></div>""")
    return "\n".join(rows)


b, c, s = ad["bolt"], ad["Chromium"], ad["surf"]
speed_c = c["load_ms"] / b["load_ms"]
speed_s = s["load_ms"] / b["load_ms"]
mem_ratio = c["mem_mb"] / b["mem_mb"]

table = "\n".join(
    f"<tr><td>{n}</td><td>{ad[n]['load_ms']:,.0f} ms</td><td>{ad[n]['dcl_ms']:,.0f} ms</td>"
    f"<td>{plain[n]['load_ms']:,.0f} ms</td><td>{ad[n]['mem_mb']:,.0f} MB</td>"
    f"<td>{ad[n]['cpu_ms']:,.0f} ms</td><td>{ad[n]['idle_cpu_ms']:,.0f} ms</td>"
    f"<td>{ad[n]['ad_requests']:.0f}</td><td>{ad[n]['procs']:.0f}</td></tr>" for n in ORDER)

SEARCH = [  # (what, Search's published figure, bolt measured here)
 ("On disk", "14 MB", "358 KB"),
 ("Code", "~298,000 lines of Swift", "~3,800 lines of C"),
 ("Blank window, at rest", "40.8 MB, 1 process", "10 MB, 1 process"),
 ("Memory, 50 tabs", "75 MB", "55–56 MB"),
 ("Memory, 400 tabs", "114 MB", "55–61 MB"),
 ("Each extra tab", "~110 KB", "under 20 KB"),
 ("Switch space, 50 tabs", "470 ms", "2–16 ms"),
 ("Switch space, 400 tabs", "880–1,150 ms", "3–38 ms"),
 ("New tab, 400 tabs", "~160 ms", "11–17 ms"),
]
search_rows = "\n".join(f"<tr><td>{a}</td><td>{b}</td><td><b>{c}</b></td></tr>" for a, b, c in SEARCH)
html = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>bolt browser benchmarks</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@400;500;700&display=swap" rel="stylesheet">
<style>
/* VOICE: a newspaper graphics desk reporting a speed test, plainly.
   IDEA: a test report: the finding as headline, the ruled result sheet as the picture.
   PICTURE: the load-time bars, then the real screenshots side by side.
   COLOUR and TYPE: stone ground, black ink, brick for bolt only; Schibsted Grotesk.
   LAYOUT: headline and key figures, main chart, screenshots, secondary charts, table, caveats. */
:root{{color-scheme:light dark;--bg:light-dark(#e7e4df,#171513);--panel:light-dark(#fff,#211f1c);
--ink:light-dark(#141414,#efebe6);--mute:light-dark(#5b5853,#a39e97);--rule:light-dark(#cfcac2,#3a3631);
--brick:light-dark(#c8371e,#e2553b);--gray:light-dark(#8d8881,#6f6a63)}}
:root[data-theme=light]{{color-scheme:light}}:root[data-theme=dark]{{color-scheme:dark}}
*{{box-sizing:border-box;min-width:0}}
body{{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 "Schibsted Grotesk",system-ui,sans-serif;overflow-x:clip}}
.band{{padding:clamp(28px,4vw,64px) max(5vw,16px);max-width:1240px;margin:auto}}
h1{{font-size:clamp(32px,5vw,52px);line-height:1.05;margin:0 0 14px;text-wrap:balance;font-weight:700}}
h2{{font-size:24px;line-height:1.2;margin:0 0 6px}}
p{{max-width:68ch;margin:0 0 12px}} .lede{{font-size:17px;color:var(--mute)}}
.kpis{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:2px;margin:26px 0 0;background:var(--rule);border:2px solid var(--rule)}}
.kpi{{background:var(--panel);padding:16px 18px}} .kpi b{{display:block;font-size:clamp(28px,4vw,40px);line-height:1.1;white-space:nowrap}}
.kpi span{{color:var(--mute);font-size:14px}} .kpi.me b{{color:var(--brick)}}
.sheet{{background:var(--panel);padding:clamp(16px,3vw,32px);margin-top:26px;border-top:4px solid var(--ink)}}
.sub{{color:var(--mute);font-size:14px;margin-bottom:18px}}
.row{{display:grid;grid-template-columns:minmax(0,190px) minmax(0,1fr) 110px;gap:14px;align-items:center;padding:10px 0;border-bottom:1px solid var(--rule)}}
.who b{{display:block;font-weight:500}} .who small{{color:var(--mute);font-size:13px}}
.track{{height:22px}} .bar{{height:100%;background:var(--gray);border-radius:0 4px 4px 0;min-width:3px}} .bar.me{{background:var(--brick)}}
.val{{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;font-weight:500}} .val small{{color:var(--mute);font-weight:400}}
.two{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:24px}}
.two .sheet .row{{grid-template-columns:minmax(0,150px) minmax(0,1fr) 92px}}
figure{{margin:0}} .win{{border:1px solid var(--rule);border-radius:10px;overflow:hidden;background:#fff;box-shadow:0 10px 30px -18px #0007}}
.chrome{{display:flex;gap:6px;align-items:center;padding:8px 10px;background:light-dark(#f2f0ec,#2b2825);border-bottom:1px solid var(--rule)}}
.chrome i{{width:11px;height:11px;border-radius:50%;background:var(--rule)}} .chrome span{{margin-left:8px;font-size:13px;color:var(--mute)}}
.win img{{display:block;width:100%;height:auto}}
figcaption{{font-size:14px;color:var(--mute);margin-top:10px}} figcaption b{{color:var(--ink)}}
table{{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}}
th,td{{padding:10px 8px;border-bottom:1px solid var(--rule);text-align:right;white-space:nowrap}}
th:first-child,td:first-child{{text-align:left}} th{{font-size:13px;color:var(--mute);font-weight:500}}
tbody tr:first-child td{{color:var(--brick);font-weight:700}}
.scroll{{overflow-x:auto}} ul{{padding-left:20px;max-width:72ch}} li{{margin-bottom:8px}}
.keys{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:6px 24px;font-size:15px}}
kbd{{font:500 13px "Schibsted Grotesk",sans-serif;border:1px solid var(--rule);border-bottom-width:2px;border-radius:4px;padding:1px 6px;background:var(--panel)}}
@media(max-width:600px){{.row,.two .sheet .row{{grid-template-columns:minmax(0,1fr) 84px}}.track{{grid-column:1/-1;order:3}}table{{font-size:13px}}}}
</style></head><body>
<main>
<section class="band">
<h1>bolt loads an ad-heavy page {speed_c:.1f}× faster than Chromium</h1>
<p class="lede">bolt is a small, fast browser for Linux, one 358 KB file in the style of the macOS browser Search: tabs down the side, one field for addresses and searches, a built-in ad blocker, and Search's features (pinned tabs, spaces, split view, floating video, peek, passwords, reading mode) and settings. Below: what it looks like, and how it compares in a cold-start test, launch to fully loaded page, median of 7 runs.</p>
<div class="kpis">
<div class="kpi me"><b>{b['load_ms']:,.0f} ms</b><span>bolt, ad-heavy page</span></div>
<div class="kpi"><b>{c['load_ms']:,.0f} ms</b><span>Chromium, same page</span></div>
<div class="kpi"><b>{mem_ratio:.1f}× less</b><span>memory than Chromium ({b['mem_mb']:,.0f} vs {c['mem_mb']:,.0f} MB)</span></div>
<div class="kpi"><b>{c['cpu_ms']/b['cpu_ms']:.0f}× less</b><span>CPU time than Chromium to load it ({b['cpu_ms']:,.0f} vs {c['cpu_ms']:,.0f} ms)</span></div>
<div class="kpi"><b>0 of ~{c['ad_requests']:.0f}</b><span>ad requests let through</span></div>
</div>

<div class="sheet">
<h2>Time to fully loaded: ad-heavy news page</h2>
<div class="sub">Launch to window.onload, milliseconds, lower is better. 16 real ad and tracker hosts, ~100 ad requests with 80–300 ms latency.</div>
{bars(ad, "load_ms", "ms")}
</div>
</section>

<section class="band">
<h2>What it looks like</h2>
<p class="sub">Real screenshots of bolt on the benchmark page, not drawings. Tabs down the left, one field for addresses and searches, the page in the rest of the window.</p>
<div class="two">
<figure><div class="win"><div class="chrome"><i></i><i></i><i></i><span>bolt</span></div>
<img src="bolt-adblock-on.png" alt="bolt showing the article with no ads" width="1280" height="820"></div>
<figcaption><b>Ad blocker on.</b> The article starts at the top. Blocked ad frames are hidden, not left as holes.</figcaption></figure>
<figure><div class="win"><div class="chrome"><i></i><i></i><i></i><span>bolt, blocker off</span></div>
<img src="bolt-adblock-off.png" alt="the same page buried under sponsored banners" width="1280" height="820"></div>
<figcaption><b>Ad blocker off.</b> The same page: the article is pushed below a stack of injected ads.</figcaption></figure>
</div>
<div class="two" style="margin-top:24px">
<figure><div class="win"><div class="chrome"><i></i><i></i><i></i><span>bolt, tabs across the top</span></div>
<img src="bolt-top.png" alt="bolt with its tabs in a row across the top" width="1280" height="820"></div>
<figcaption><b>Tabs across the top</b> with <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>S</kbd>, or fold them away with <kbd>Ctrl</kbd> <kbd>S</kbd>.</figcaption></figure>
<figure><div class="win"><div class="chrome"><i></i><i></i><i></i><span>bolt, reading mode</span></div>
<img src="bolt-reader.png" alt="an article in bolt's reading mode: just the text" width="1280" height="820"></div>
<figcaption><b>Reading mode</b> with <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>R</kbd>: menus, sidebars and footers gone.</figcaption></figure>
</div>
<div class="two" style="margin-top:24px">
<figure><div class="win"><div class="chrome"><i></i><i></i><i></i><span>bolt, split view</span></div>
<img src="bolt-split.png" alt="two pages side by side, a pinned tab at the top of the sidebar" width="1280" height="820"></div>
<figcaption><b>Split view</b> with <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>N</kbd>, or drag a tab onto the page. Pinned tabs are the tiles at the top.</figcaption></figure>
<figure><div class="win"><div class="chrome"><i></i><i></i><i></i><span>bolt, peek</span></div>
<img src="bolt-peek.png" alt="a link opened in a sheet over the current page" width="1280" height="820"></div>
<figcaption><b>Peek</b>: <kbd>Shift</kbd>-click a link to look without leaving the page. <kbd>Ctrl</kbd> <kbd>Enter</kbd> keeps it as a tab.</figcaption></figure>
</div>
<div class="two" style="margin-top:24px">
<figure><div class="win"><div class="chrome"><i></i><i></i><i></i><span>bolt, passwords</span></div>
<img src="bolt-passwords.png" alt="the passwords page listing saved sign-ins" width="1280" height="820"></div>
<figcaption><b>Passwords</b> in the system keyring, filled on sign-in pages, imported from Chrome, Brave, Edge, Firefox or Bitwarden.</figcaption></figure>
<figure><div class="win"><div class="chrome"><i></i><i></i><i></i><span>bolt, settings</span></div>
<img src="bolt-settings.png" alt="the settings page in the dark theme" width="1280" height="820"></div>
<figcaption><b>Settings</b> with <kbd>Ctrl</kbd> <kbd>,</kbd>: about 60 of them, grouped as Search's are, with a field to find one.</figcaption></figure>
</div>
<div class="two" style="margin-top:24px">
<figure><div class="win"><div class="chrome"><i></i><i></i><i></i><span>bolt, the page as a card</span></div>
<img src="bolt-card.png" alt="the page inset as a rounded card on a pale grey frame" width="1280" height="820"></div>
<figcaption><b>The page as a card</b>, one of Search's looks: inset with rounded corners on a pale frame. Also: roomier tabs, a narrow column of icons, a loading line.</figcaption></figure>
</div>
<div class="sheet" style="margin-top:24px">
<h2>Controls</h2>
<div class="sub">No toolbar, no menus. Everything is a key.</div>
<div class="keys">
<div><kbd>Ctrl</kbd> <kbd>L</kbd> address or search</div><div><kbd>Ctrl</kbd> <kbd>K</kbd> switch tab by name</div>
<div><kbd>Ctrl</kbd> <kbd>T</kbd> / <kbd>W</kbd> new / close tab</div><div><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>T</kbd> reopen closed</div>
<div><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>N</kbd> private tab</div><div><kbd>Ctrl</kbd> <kbd>1</kbd>…<kbd>9</kbd> jump to tab</div>
<div><kbd>Alt</kbd> <kbd>←</kbd> <kbd>→</kbd> back, forward</div><div><kbd>Ctrl</kbd> <kbd>R</kbd> reload</div>
<div><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>R</kbd> reading mode</div><div><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>H</kbd> hide something</div>
<div><kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>P</kbd> pin tab</div><div><kbd>Alt</kbd> <kbd>1</kbd>…<kbd>9</kbd> switch space</div>
<div><kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>N</kbd> split view</div><div><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>P</kbd> float the video</div>
<div><kbd>Shift</kbd>-click peek at a link</div><div><kbd>Ctrl</kbd> <kbd>I</kbd> this site's settings</div>
<div><kbd>Ctrl</kbd> <kbd>B</kbd> / <kbd>Y</kbd> bookmarks / history</div><div><kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>L</kbd> passwords</div>
<div><kbd>Ctrl</kbd> <kbd>,</kbd> settings</div><div><kbd>Ctrl</kbd> <kbd>F</kbd> find</div>
</div></div>
</section>

<section class="band">
<h2>Without ads, startup is close to Chromium's</h2>
<p>The lead above comes mostly from the blocker: ad scripts never download or run. On a clean page bolt is still the fastest here, but only by about {plain['Chromium']['load_ms']-plain['bolt']['load_ms']:,.0f} ms, and it uses less than half the memory.</p>
<div class="two">
<div class="sheet"><h2>Plain page, no ads</h2><div class="sub">Launch to onload, ms</div>{bars(plain, "load_ms", "ms")}</div>
<div class="sheet"><h2>Memory, ad-heavy page</h2><div class="sub">Total PSS of all processes, MB</div>{bars(ad, "mem_mb", "MB")}</div>
</div>
<h2 style="margin-top:40px">Easy on the rest of your computer</h2>
<p>CPU time is what slows down everything else you have open. bolt runs at lower CPU and disk priority, so when your machine is busy your other programs go first, and blocked ads mean far less work in the first place.</p>
<div class="two">
<div class="sheet"><h2>CPU time to load the ad-heavy page</h2><div class="sub">All processes, user + system, ms</div>{bars(ad, "cpu_ms", "ms")}</div>
<div class="sheet"><h2>CPU while sitting open</h2><div class="sub">5 s after load, page idle, ms</div>{bars(ad, "idle_cpu_ms", "ms")}</div>
</div>
<div class="sheet">
<h2>All results</h2>
<div class="scroll"><table>
<thead><tr><th>Browser</th><th>Ad page, loaded</th><th>Ad page, DOM ready</th><th>Plain page, loaded</th><th>Memory</th><th>CPU to load</th><th>Idle CPU / 5 s</th><th>Ad requests</th><th>Processes</th></tr></thead>
<tbody>{table}</tbody></table></div>
</div>
</section>

<section class="band">
<h2>bolt and Search, measured</h2>
<p>Search publishes its own numbers for size, memory and tab handling. bolt was measured the same way here: tabs restored from a session file, memory counted when they have settled. Search's tab figures count sleeping tabs; bolt's tabs also sleep until opened.</p>
<div class="sheet"><div class="scroll"><table>
<thead><tr><th></th><th>Search (macOS)</th><th>bolt (Linux)</th></tr></thead>
<tbody>{search_rows}</tbody></table></div>
<p class="sub">Search's figures are from its README and performance notes, on a Mac. bolt's are from this Linux container, no GPU, median of 3 runs. Memory is what each browser has written to (macOS footprint; on Linux, private dirty memory of all bolt's processes), with one page shown. Different machines and systems, so read these as orders of magnitude, not a race.</p></div>
</section>

<section class="band">
<h2>How this was measured, and what it doesn't show</h2>
<ul>
<li>Each run starts the browser from nothing with a fresh profile and times launch to the page's <code>load</code> event. One warm-up run, then 7 measured runs; medians shown.</li>
<li>Run in a cloud Linux container: virtual display, no GPU. WebKitGTK 2.52.6, Chromium build 1243, surf 2.1. A desktop with a GPU will give different numbers for all of them.</li>
<li><b>Firefox, Chrome, Brave, Edge and Safari were not tested</b>: they could not be installed there. Chromium is the engine under Chrome, Edge and Brave, but those add their own startup work, and Brave has its own ad blocker. GNOME Web crashed in the container and was left out.</li>
<li>The ad-heavy page is synthetic, served locally so runs repeat. Real sites vary widely.</li>
<li>bolt's block list was already compiled. Setting it up (compiling 43,000 rules) takes about 2 s, once: the installer does it, or else the first launch.</li>
</ul>
<p class="sub">Source, raw data and the benchmark script are in the repository: <code>bench/run.py</code>, <code>bench/results.json</code>.</p>
</section>
</main></body></html>
"""
open(os.path.join(ROOT, "mockups/index.html"), "w").write(html)
print("wrote mockups/index.html")
