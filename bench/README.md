# Benchmark

`run.py` measures cold-start page loads. It runs a local server that plays both
a news site and a fake ad network, so nothing touches the internet and runs are
repeatable.

## Setup

Point the fake ad hosts at your machine:

```
127.0.0.1 news.test b.adnxs.com b.criteo.com 15.taboola.com mv.outbrain.com a.scorecardresearch.com px.quantserve.com s.moatads.com ads.rubiconproject.com t.pubmatic.com c.amazon-adsystem.com adm.hotjar.com api.chartbeat.com r.openx.net b.casalemedia.com a.adsrvr.org cdn.krxd.net
```

Add that line to `/etc/hosts`, build bolt, then:

```sh
python3 bench/run.py 7 > bench/results.json                          # ad-heavy page
BENCH_PAGE=plain python3 bench/run.py 7 > bench/results-plain.json   # same page, no ads
```

It compares any of bolt, Chromium/Chrome and surf that are installed.

## What it measures

For each browser, one warm-up run (fills the OS disk cache) and then N runs,
each with a fresh profile:

- **load**: launch to the page's `window.onload` (every subresource done)
- **dcl**: launch to `DOMContentLoaded`
- **mem**: total PSS of all the browser's processes, 1.5 s after load
- **ad requests**: requests that reached the fake ad network

## Caveats

The published numbers came from a cloud Linux container: Xvfb display, no GPU,
WebKitGTK 2.52.6, Chromium build 1243 (the Playwright build), surf 2.1.

- **Firefox, Chrome, Brave, Edge and Safari were not measured.** They could not
  be installed there. Chromium is the engine of Chrome, Brave and Edge, but
  those add their own startup work (and Brave its own ad blocker).
- **Epiphany (GNOME Web) was not measured.** Its web process crashed in the
  container.
- **No GPU.** Chromium ran with `--disable-gpu`; bolt switched to CPU rendering
  automatically; surf used its defaults. On a desktop with a GPU, all of them
  will differ.
- **The ad page is synthetic.** It is modelled on real ad-heavy pages, but real
  sites vary a lot. On a page with no ads, bolt starts a little faster than
  Chromium (360 vs 443 ms): most of bolt's lead comes from blocking ads.
- bolt's block list was already compiled. Compiling it takes about 2 s,
  once: `install.sh` does it (`bolt --prepare`), or else the first launch.
