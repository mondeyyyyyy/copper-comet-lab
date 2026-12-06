#!/usr/bin/env python3
"""Cold-start page-load benchmark: bolt vs. other browsers.

A local server plays both a news site (news.test) and a fake ad network
(16 real ad/tracker hostnames pointed at 127.0.0.1 in /etc/hosts). Ad
responses are delayed 80-300 ms and ad scripts burn ~25 ms of CPU and pull in
more trackers, the way real ad tags do. Nothing touches the internet, so runs
are repeatable.

For each browser and run:
  t0   = process launch (fresh profile, nothing running)
  dcl  = page's DOMContentLoaded beacon reaches the server
  load = page's window.onload beacon reaches the server (all subresources done)
  mem  = total PSS of every process the browser spawned, 1.5 s after load
  cpu  = CPU time (user+system) all its processes used up to that point
  idle = CPU time its live processes used in the next 5 s, page loaded, nothing happening
  ads  = requests that reached the fake ad network

Needs: an X display ($DISPLAY, e.g. Xvfb), the /etc/hosts entries listed in
bench/README.md, and the browsers you want to compare.
Usage: bench/run.py [runs] > results.json
       BENCH_PAGE=plain bench/run.py [runs] > results-plain.json   (no ads: raw startup)
"""
import hashlib, json, os, shutil, signal, statistics, subprocess, sys, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = 8080
SITE = f"http://news.test:{PORT}/"
AD_HOSTS = ["b.adnxs.com", "b.criteo.com", "15.taboola.com", "mv.outbrain.com",
            "a.scorecardresearch.com", "px.quantserve.com", "s.moatads.com",
            "ads.rubiconproject.com", "t.pubmatic.com", "c.amazon-adsystem.com",
            "adm.hotjar.com", "api.chartbeat.com", "r.openx.net", "b.casalemedia.com",
            "a.adsrvr.org", "cdn.krxd.net"]
ROOT = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(ROOT)

state = {"dcl": None, "load": None, "ads": 0, "lock": threading.Lock()}

PARA = ("Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer nec odio. "
        "Praesent libero. Sed cursus ante dapibus diam. Sed nisi. Nulla quis sem at "
        "nibh elementum imperdiet. Duis sagittis ipsum. Praesent mauris. ") * 3


PLAIN = os.environ.get("BENCH_PAGE") == "plain"  # same article, no ads at all


def article():
    if PLAIN:
        body = "".join(f"<h2>Section {i}</h2><p>{PARA}</p><img src='/img/{i}.svg' width=600 height=300>"
                       for i in range(12))
        return f"""<!doctype html><html><head><meta charset=utf-8><title>Daily News</title>
<link rel=stylesheet href="/site.css"><script>
document.addEventListener('DOMContentLoaded',()=>navigator.sendBeacon('/beacon/dcl'));
addEventListener('load',()=>navigator.sendBeacon('/beacon/load'));
</script></head><body><h1>Daily News</h1>{body}</body></html>"""
    head_tags = "".join(f'<script src="http://{h}:{PORT}/tag.js?n=0"></script>' for h in AD_HOSTS[:2])
    async_tags = "".join(f'<script async src="http://{h}:{PORT}/tag.js?n=1"></script>' for h in AD_HOSTS[2:12])
    frames = "".join(f'<iframe class="ad" src="http://{h}:{PORT}/frame.html"></iframe>' for h in AD_HOSTS[12:16])
    pixels = "".join(f'<img width=1 height=1 src="http://{h}:{PORT}/px.gif?p={i}">' for i, h in enumerate(AD_HOSTS))
    body = "".join(f"<h2>Section {i}</h2><p>{PARA}</p><img src='/img/{i}.svg' width=600 height=300>"
                   + (f"<div class='ad-banner'>ADVERTISEMENT</div>" if i % 3 == 0 else "")
                   for i in range(12))
    return f"""<!doctype html><html><head><meta charset=utf-8><title>Daily News</title>
<link rel=stylesheet href="/site.css">{head_tags}
<script>
document.addEventListener('DOMContentLoaded',()=>navigator.sendBeacon('/beacon/dcl'));
addEventListener('load',()=>navigator.sendBeacon('/beacon/load'));
</script></head><body><h1>Daily News: a typical ad-heavy article</h1>
{async_tags}{frames}{body}{pixels}</body></html>"""


CSS = "body{font:16px/1.6 Georgia,serif;max-width:720px;margin:auto;padding:1em}" \
      "iframe.ad{width:300px;height:250px;border:0}.ad-banner{height:90px;background:#eee}"


def svg(i):
    return (f"<svg xmlns='http://www.w3.org/2000/svg' width='600' height='300'>"
            f"<rect width='600' height='300' fill='hsl({i*29},50%,70%)'/>"
            f"<text x='20' y='160' font-size='40'>Photo {i}</text></svg>")


def ad_script(host, n):
    # More trackers, deeper chain. Plus CPU burn, like real ad tags.
    nxt = [AD_HOSTS[(AD_HOSTS.index(host) + k) % len(AD_HOSTS)] for k in (3, 7)]
    load = "".join(
        f"var s=document.createElement('script');s.src='http://{h}:{PORT}/tag.js?n={n+1}';"
        f"document.head.appendChild(s);" for h in nxt) if n < 2 else ""
    pix = "".join(f"new Image().src='http://{h}:{PORT}/px.gif?c={n}';" for h in nxt)
    banner = ("var d=document.createElement('div');d.textContent='Sponsored: you won\\'t believe this';"
              "d.style.cssText='background:#e33;color:#fff;padding:24px;font:bold 20px sans-serif;margin:8px 0';"
              "(document.body||document.documentElement).prepend(d);") if n == 1 else ""
    return f"(function(){{var t=performance.now();while(performance.now()-t<25){{}}{load}{pix}{banner}}})();"


FRAME = ("<html><body style='margin:0;background:#f4c430;font:bold 28px sans-serif;"
         "display:flex;align-items:center;justify-content:center;height:250px'>"
         "BUY NOW! 70% OFF<img src='px.gif?f=1' width=1 height=1>"
         "<script src='tag.js?n=2'></script></body></html>")
GIF = bytes.fromhex("47494638396101000100800000000000ffffff21f90401000000002c00000000010001000002024401003b")


class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def send(self, body, ctype):
        if isinstance(body, str):
            body = body.encode()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        self.do_GET()

    def do_GET(self):
        host = (self.headers.get("Host") or "").split(":")[0]
        path = self.path
        if host in AD_HOSTS:
            with state["lock"]:
                state["ads"] += 1
            h = int(hashlib.md5(f"{host}{path}".encode()).hexdigest(), 16)
            time.sleep(0.08 + (h % 220) / 1000)  # ad-server latency 80-300 ms
            if path.startswith("/tag.js"):
                n = int(path.split("n=")[1]) if "n=" in path else 0
                return self.send(ad_script(host, n), "application/javascript")
            if path.startswith("/frame.html"):
                return self.send(FRAME, "text/html")
            return self.send(GIF, "image/gif")
        if path.startswith("/beacon/"):
            k = path.rsplit("/", 1)[1]
            n = int(self.headers.get("Content-Length") or 0)
            if n:
                self.rfile.read(n)
            with state["lock"]:
                if state[k] is None:
                    state[k] = time.monotonic()
            self.send_response(204)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        if path == "/site.css":
            return self.send(CSS, "text/css")
        if path.startswith("/img/"):
            return self.send(svg(int(path[5:].split(".")[0])), "image/svg+xml")
        if path == "/":
            return self.send(article(), "text/html")
        self.send_response(404)
        self.send_header("Content-Length", "0")
        self.end_headers()


# ---------- process accounting ----------

def descendants(root):
    kids = {}
    for p in os.listdir("/proc"):
        if not p.isdigit():
            continue
        try:
            with open(f"/proc/{p}/stat") as f:
                ppid = int(f.read().rsplit(")", 1)[1].split()[1])
            kids.setdefault(ppid, []).append(int(p))
        except OSError:
            pass
    out, todo = set(), [root]
    while todo:
        p = todo.pop()
        if p not in out:
            out.add(p)
            todo += kids.get(p, [])
    return out


def pss_mb(pids):
    total = 0
    for p in pids:
        try:
            with open(f"/proc/{p}/smaps_rollup") as f:
                for line in f:
                    if line.startswith("Pss:"):
                        total += int(line.split()[1])
                        break
        except OSError:
            pass
    return total / 1024


TICK = os.sysconf("SC_CLK_TCK")


def cpu_ms(pids):
    """User+system CPU time of the given processes (and their reaped children)."""
    total = 0
    for p in pids:
        try:
            with open(f"/proc/{p}/stat") as f:
                v = f.read().rsplit(")", 1)[1].split()
            total += sum(int(x) for x in v[11:15])  # utime stime cutime cstime
        except OSError:
            pass
    return total * 1000 / TICK


def self_cpu(pids):
    """{pid: own user+system ticks}, excluding reaped children."""
    out = {}
    for p in pids:
        try:
            with open(f"/proc/{p}/stat") as f:
                v = f.read().rsplit(")", 1)[1].split()
            out[p] = int(v[11]) + int(v[12])
        except OSError:
            pass
    return out


def kill_tree(proc, pids):
    for p in pids | {proc.pid}:
        try:
            os.kill(p, signal.SIGKILL)
        except OSError:
            pass
    try:
        os.killpg(proc.pid, signal.SIGKILL)
    except OSError:
        pass
    proc.wait()


# ---------- browsers ----------

def browsers(profile):
    chromium = (shutil.which("chromium") or shutil.which("google-chrome")
                or next((os.path.join(r, "chrome") for r, _, fs in os.walk("/opt/pw-browsers")
                         if "chrome" in fs and "headless" not in r), None))
    b = {
        # --private: a fresh, empty profile each run, like the others get.
        "bolt": ([os.path.join(REPO, "bolt"), "--private", SITE], {}),
        "bolt (adblock off)": ([os.path.join(REPO, "bolt"), "--private", "--no-adblock", SITE], {}),
    }
    if chromium:
        b["Chromium"] = ([chromium, f"--user-data-dir={profile}", "--no-first-run",
                          "--no-default-browser-check", "--no-proxy-server",
                          "--disable-gpu", "--no-sandbox", "--password-store=basic", SITE], {})
    if shutil.which("surf"):
        b["surf"] = (["surf", SITE], {})
    return b


def run_once(cmd, extra_env):
    env = {k: v for k, v in os.environ.items() if "proxy" not in k.lower()}
    env.update(extra_env)
    with state["lock"]:
        state.update(dcl=None, load=None, ads=0)
    t0 = time.monotonic()
    proc = subprocess.Popen(cmd, env=env, stdout=subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL, start_new_session=True)
    deadline = t0 + 60
    while state["load"] is None and time.monotonic() < deadline:
        time.sleep(0.002)
    ok = state["load"] is not None
    time.sleep(1.5)
    pids = descendants(proc.pid)
    mem = pss_mb(pids)
    cpu_load = cpu_ms(pids)
    before = self_cpu(pids)
    time.sleep(5)                       # sitting open, page loaded
    pids |= descendants(proc.pid)
    after = self_cpu(pids)
    # Only CPU the processes themselves used in these 5 s. (Counting reaped
    # children here would charge a helper's whole lifetime to "idle".)
    cpu_idle = sum(t - before.get(p, 0) for p, t in after.items()) * 1000 / TICK
    res = {"dcl_ms": (state["dcl"] - t0) * 1000 if state["dcl"] else None,
           "load_ms": (state["load"] - t0) * 1000 if ok else None,
           "mem_mb": mem, "cpu_ms": cpu_load, "idle_cpu_ms": cpu_idle, "ad_requests": state["ads"], "procs": len(pids)}
    kill_tree(proc, pids)
    time.sleep(0.5)
    return res


def main():
    runs = int(sys.argv[1]) if len(sys.argv) > 1 else 7
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), H)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    out = {}
    only = os.environ.get("BENCH_ONLY")  # e.g. BENCH_ONLY=bolt: just that browser
    for name in [n for n in browsers("x") if not only or n == only]:
        samples = []
        for i in range(runs + 1):  # first run is warm-up (disk cache), discarded
            prof = tempfile.mkdtemp(prefix="bench-")
            cmd, env = browsers(prof)[name]
            r = run_once(cmd, env)
            shutil.rmtree(prof, ignore_errors=True)
            if i:
                samples.append(r)
            print(f"{name:24} run {i}: {r}", file=sys.stderr)
        good = [s for s in samples if s["load_ms"]]
        med = lambda k: round(statistics.median(s[k] for s in good), 1) if good else None
        out[name] = {"runs": len(samples), "ok": len(good),
                     "dcl_ms": med("dcl_ms"), "load_ms": med("load_ms"),
                     "load_ms_min": round(min(s["load_ms"] for s in good), 1) if good else None,
                     "mem_mb": med("mem_mb"), "cpu_ms": med("cpu_ms"),
                     "idle_cpu_ms": med("idle_cpu_ms"), "ad_requests": med("ad_requests"),
                     "procs": med("procs"), "samples": samples}
    json.dump(out, sys.stdout, indent=1)


if __name__ == "__main__":
    main()
