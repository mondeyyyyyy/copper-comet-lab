"""The app: a small web server your phone and PC both open in a browser.

Run `python -m g30 app` on a computer at home, then visit the address it prints.

Speed: one background thread talks to the robot and keeps a cached snapshot.
Pages get that snapshot instantly and receive changes live over Server-Sent
Events, so nothing in the browser ever waits on the robot.
"""

from __future__ import annotations

import dataclasses
import gzip
import hashlib
import hmac
import json
import logging
import os
import random
import re
import socket
import threading
import time
from datetime import date, datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from . import dps, notify
from .brain import Brain, Finished, Notify, SetFan, Start, next_run
from .config import Config, QuietHours, Schedule, _time, dump, load
from .vacuum import G30, VacuumError, _pick

log = logging.getLogger("g30.app")
WEB = Path(__file__).parent / "web"
EXAMPLE = Path(__file__).resolve().parent.parent / "config.example.toml"
STATIC = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/manifest.webmanifest": ("manifest.webmanifest", "application/manifest+json"),
    "/icon.svg": ("icon.svg", "image/svg+xml"),
}

QUIET_KEYS = {"updated_at"}  # changes every poll; not worth waking clients for
HEARTBEAT = 25.0             # seconds between keep-alive messages on the live stream
FAST_POLL = 2.0        # seconds between robot checks while someone has the app open
CLIENT_WINDOW = 30.0   # how long after the last request the app counts as "open"

# Rough service intervals in hours of cleaning. eufy only gives calendar
# guidance, so these are estimates; tap "Done" in the app to reset one.
PARTS = {
    "filter_clean": ("Clean the filter", 15),
    "filter": ("Replace the filter", 90),
    "side_brush": ("Replace side brushes", 150),
    "rolling_brush": ("Replace rolling brush", 300),
}


# ---- helpers ---------------------------------------------------------------

def _join(parts: dict[str, str]) -> str:
    """Assemble a JSON object from already-encoded values."""
    return "{" + ",".join(f"{json.dumps(k)}:{v}" for k, v in parts.items()) + "}"


def minify(text: str) -> str:
    """Cheap, safe shrink of our own HTML: comments, indentation and blank lines."""
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    return "\n".join(line.strip() for line in text.splitlines() if line.strip())


def lan_ip() -> str:
    """Best guess at this computer's address on the home network."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))  # no packet is sent; just picks a route
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def save_device(path: Path, device_id: str, host: str, local_key: str, version: float) -> None:
    """First-time setup: write [device], keeping everything else in the file."""
    text = path.read_text() if path.exists() else EXAMPLE.read_text()
    values = {"id": device_id, "host": host, "local_key": local_key, "version": version}
    m = re.search(r"^\[device\][^\[]*", text, flags=re.M)
    new = "[device]\n" + "".join(f"{k} = {json.dumps(v)}\n" for k, v in values.items()) + "\n"
    text = text.replace(m.group(0), new, 1) if m else new + text
    path.write_text(text)


def scan(seconds: int = 6) -> list[dict]:
    """Look for Tuya devices (the robot is one) broadcasting on this network."""
    import tinytuya

    found = tinytuya.deviceScan(verbose=False, maxretry=seconds, poll=False)
    return [
        {"ip": ip, "id": d.get("gwId") or d.get("id"), "version": d.get("version")}
        for ip, d in (found or {}).items()
    ]


def explain(err: str, c: Config | None) -> str:
    """Turn tinytuya's error into something a person can act on."""
    e = err.lower()
    if "914" in e or "key or version" in e:
        return ("The robot answered but rejected the local key. Get the key again "
                "(it changes if the robot was re-added in the eufy app), or try protocol 3.4.")
    if any(w in e for w in ("901", "unable to connect", "timed out", "no route", "refused", "905")):
        where = f" at {c.host}" if c else ""
        return (f"Nothing answered{where}. The robot may be off its Wi-Fi, or its IP "
                "address changed. Try “Find my robot” in Settings.")
    return err


def _hhmm(text: str) -> str:
    _time(text)  # validates
    h, m = text.split(":")
    return f"{int(h):02d}:{int(m):02d}"


def parse_settings(body: dict, cfg: Config) -> Config:
    """Apply a partial settings update from the app, validating everything."""
    changes: dict = {}
    if "schedules" in body:
        out = []
        for i, s in enumerate(body["schedules"]):
            mode = s.get("mode") or "auto"
            _pick(mode, dps.MODES)
            fan = s.get("fan_speed") or None
            if fan:
                _pick(fan, dps.FAN_SPEEDS)
            days = {int(d) for d in s.get("days", range(7))}
            if not days or not days <= set(range(7)):
                raise ValueError("pick at least one day")
            out.append(Schedule(_time(_hhmm(s["at"])), days, mode, fan,
                                str(s.get("name") or f"Clean {i + 1}")[:60], bool(s.get("enabled", True))))
        changes["schedules"] = out
    if "quiet_hours" in body:
        q = body["quiet_hours"]
        if q:
            _pick(q.get("fan_speed", "standard"), dps.FAN_SPEEDS)
            changes["quiet_hours"] = QuietHours(_time(_hhmm(q["start"])), _time(_hhmm(q["end"])),
                                                q.get("fan_speed", "standard"))
        else:
            changes["quiet_hours"] = None
    if "block_starts_in_quiet_hours" in body:
        changes["block_starts_in_quiet_hours"] = bool(body["block_starts_in_quiet_hours"])
    if "min_battery_to_start" in body:
        changes["min_battery_to_start"] = max(0, min(100, int(body["min_battery_to_start"])))
    if "stuck_minutes" in body:
        changes["stuck_minutes"] = max(10, min(600, int(body["stuck_minutes"])))
    if "ntfy_topic" in body:
        topic = str(body["ntfy_topic"] or "").strip()
        if topic and not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", topic):
            raise ValueError("topic can only use letters, numbers, - and _")
        changes["ntfy_topic"] = topic or None
    if "pin" in body:
        changes["pin"] = str(body["pin"] or "").strip() or None
    return dataclasses.replace(cfg, **changes)


# ---- the app -----------------------------------------------------------------

class App:
    """Robot connection, scheduler, cached snapshot and saved app data."""

    def __init__(self, config_path: Path, demo: bool = False):
        self.config_path = config_path
        self.demo = demo
        self.data_path = config_path.with_name("g30-data.json")
        self.cfg: Config | None = None
        self.vac: G30 | None = None
        self.brain: Brain | None = None
        self.problem: str | None = None
        self.robot: dict | None = None
        self.updated_at: float | None = None
        self.raw: dict = {}
        self.data = self._load_data()
        self.cond = threading.Condition()
        self.version = 0
        self.snapshot: dict = {}
        self._snap_json = ""
        self._parts: dict[str, str] = {}
        self._wake = threading.Event()
        self.last_client = 0.0
        self.failures = 0
        self.reload()

    # ---- saved data (history, reminders, log, timer, holiday mode) -------
    def _load_data(self) -> dict:
        data = {"history": [], "log": [], "resets": {}, "paused_until": None, "timer": None}
        if self.demo:
            data["history"] = _demo_history()
        else:
            try:
                data.update(json.loads(self.data_path.read_text()))
            except FileNotFoundError:
                pass
            except (ValueError, OSError) as e:
                log.warning("couldn't read %s (%s); starting fresh", self.data_path, e)
        now = datetime.now().isoformat(timespec="seconds")
        for part in PARTS:  # new installs start with a clean slate, not overdue
            data["resets"].setdefault(part, data["history"][0]["start"] if data["history"] else now)
        return data

    def save_data(self) -> None:
        if self.demo:
            return
        tmp = self.data_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.data, indent=1))
        os.replace(tmp, self.data_path)

    def event(self, title: str, message: str, push: bool = True) -> None:
        self.data["log"].insert(0, {"at": datetime.now().isoformat(timespec="seconds"),
                                    "title": title, "message": message})
        del self.data["log"][50:]
        self.save_data()
        if push and self.cfg:
            notify.send(self.cfg.ntfy_server, self.cfg.ntfy_topic, title, message)

    # ---- config ------------------------------------------------------------
    def reload(self) -> None:
        try:
            cfg = load(self.config_path)
        except FileNotFoundError:
            self.cfg = self.vac = self.brain = None
            self.problem = "Not set up yet."
            return
        except Exception as e:  # bad TOML, typo in a schedule, ...
            self.cfg = self.vac = self.brain = None
            self.problem = f"Problem in {self.config_path.name}: {e}"
            return
        self.cfg = cfg
        if self.demo:
            from .sim import SimulatedRobot

            self.vac = G30(SimulatedRobot())
        else:
            self.vac = G30.connect(cfg.device_id, cfg.host, cfg.local_key, cfg.version)
        self.brain = Brain(cfg)
        self.brain.paused_until = self._paused_until()
        self.problem = None
        self.robot = None

    def apply_settings(self, new: Config) -> None:
        """Save changed settings without dropping the robot connection."""
        if not self.demo:
            self.config_path.write_text(dump(new))
        self.cfg = new
        if self.brain:
            self.brain.cfg = new

    def _paused_until(self) -> date | None:
        p = self.data.get("paused_until")
        return date.fromisoformat(p) if p else None

    # ---- background loop -------------------------------------------------
    def wake(self, also_after: float | None = None) -> None:
        self._wake.set()
        if also_after:
            threading.Timer(also_after, self._wake.set).start()

    def run(self) -> None:
        while True:
            try:
                self.poll_once()
            except Exception:  # keep the loop alive whatever happens
                log.exception("poll failed")
            fast = time.monotonic() - self.last_client < CLIENT_WINDOW
            interval = FAST_POLL if fast else (self.cfg.poll_seconds if self.cfg else 5)
            self._wake.wait(interval)
            self._wake.clear()

    def poll_once(self) -> None:
        cfg, vac, brain = self.cfg, self.vac, self.brain
        if not (cfg and vac and brain):
            self.robot = None
            return self.publish()
        try:
            state = vac.state()
        except (VacuumError, OSError) as e:
            self.failures += 1
            self.problem = explain(str(e), cfg)
            self.robot = None
            if self.failures == 3:
                self.event("RoboVac offline", "Couldn't reach it 3 times in a row.")
            return self.publish()
        if self.failures >= 3:
            self.event("RoboVac back online", state.status, push=False)
        self.failures = 0
        self.problem = None
        self.updated_at = time.time()
        self.robot = {
            "status": state.status, "battery": state.battery, "mode": state.mode,
            "fan_speed": state.fan_speed, "error": state.error, "has_error": state.has_error,
            "cleaning": state.is_cleaning, "returning": state.is_returning, "docked": state.is_docked,
            "paused": "pause" in state.status.lower(),
        }
        self.raw = state.raw  # only sent when the Settings debug panel asks
        now = datetime.now().astimezone()
        brain.paused_until = self._paused_until()
        for a in brain.step(now, state):
            if isinstance(a, Start):
                vac.start(a.mode, a.fan_speed)
                self.event("Scheduled clean started", f"{a.mode}, suction {a.fan_speed or 'unchanged'}", push=False)
                self.wake(also_after=1.5)
            elif isinstance(a, SetFan):
                vac.set_fan_speed(a.fan_speed)
                self.event("Quiet hours", f"Suction turned down to {a.fan_speed}", push=False)
            elif isinstance(a, Notify):
                self.event(a.title, a.message)
            elif isinstance(a, Finished):
                self.data["history"].append({
                    "start": a.started.replace(tzinfo=None).isoformat(timespec="seconds"),
                    "minutes": round((a.ended - a.started).total_seconds() / 60),
                    "mode": a.mode,
                })
                del self.data["history"][:-500]
                self.save_data()
        self._run_timer(now, state)
        self.publish()

    def _run_timer(self, now: datetime, state) -> None:
        t = self.data.get("timer")
        if not t or datetime.fromisoformat(t["at"]) > now.replace(tzinfo=None):
            return
        self.data["timer"] = None
        if state.is_idle and not state.has_error:
            fan = self.brain.fan_for(t.get("fan_speed"), now)
            self.vac.start(t.get("mode", "auto"), fan)
            self.event("Timer clean started", f"{t.get('mode', 'auto')}, suction {fan or 'unchanged'}", push=False)
            self.wake(also_after=1.5)
        else:
            self.event("Timer clean skipped", "The robot was busy or reporting an error.")

    # ---- snapshot ----------------------------------------------------------
    def build(self) -> dict:
        c, now = self.cfg, datetime.now()
        snap = {
            "configured": c is not None, "online": self.robot is not None, "demo": self.demo,
            "problem": self.problem, "robot": self.robot, "updated_at": self.updated_at,
            "modes": [m for m in dps.MODES if m != "nosweep"], "fan_speeds": list(dps.FAN_SPEEDS),
            "log": self.data["log"][:30], "timer": self.data.get("timer"),
            "paused_until": self.data.get("paused_until"),
            "history": self.data["history"][-120:],
            "maintenance": self._maintenance(),
        }
        if c:
            nr = next_run(c, now.astimezone(), self._paused_until())
            snap.update(
                device={"host": c.host, "id": c.device_id, "version": c.version},
                quiet_now=bool(self.brain and self.brain.in_quiet_hours(now)),
                schedules=[{"name": s.name, "at": s.at.strftime("%H:%M"), "days": sorted(s.days),
                            "mode": s.mode, "fan_speed": s.fan_speed, "enabled": s.enabled}
                           for s in c.schedules],
                quiet_hours=c.quiet_hours and {"start": c.quiet_hours.start.strftime("%H:%M"),
                                               "end": c.quiet_hours.end.strftime("%H:%M"),
                                               "fan_speed": c.quiet_hours.fan_speed},
                rules={"min_battery_to_start": c.min_battery_to_start, "stuck_minutes": c.stuck_minutes,
                       "block_starts_in_quiet_hours": c.block_starts_in_quiet_hours},
                ntfy_topic=c.ntfy_topic or "", pin_set=bool(c.pin),
                next_run=nr and {"at": nr[0].replace(tzinfo=None).isoformat(timespec="minutes"), "name": nr[1].name},
            )
        return snap

    def _maintenance(self) -> list[dict]:
        out = []
        for part, (label, every) in PARTS.items():
            since = self.data["resets"].get(part, "")
            mins = sum(h["minutes"] for h in self.data["history"] if h["start"] >= since)
            out.append({"part": part, "label": label, "hours": round(mins / 60, 1), "every": every})
        return out

    def publish(self) -> None:
        """Store the latest snapshot; wake live clients only if something real changed.

        `updated_at` ticks on every robot check, so it never counts as a change
        on its own (it rides along with the next real change or heartbeat).
        """
        snap = self.build()
        parts = {k: json.dumps(v, default=str, separators=(",", ":")) for k, v in snap.items()}
        with self.cond:
            changed = any(self._parts.get(k) != v for k, v in parts.items() if k not in QUIET_KEYS)
            self.snapshot, self._parts = snap, parts
            self._snap_json = _join(parts)
            if changed:
                self.version += 1
                self.cond.notify_all()

    # ---- actions -----------------------------------------------------------
    def command(self, body: dict) -> None:
        if not (self.vac and self.brain):
            raise VacuumError("Not set up yet.")
        action, v, now = body.get("action"), self.vac, datetime.now()
        if action == "start":
            v.start(body.get("mode") or "auto", self.brain.fan_for(body.get("fan_speed"), now))
        elif action == "pause":
            v.pause()
        elif action == "resume":
            v.resume()
        elif action == "home":
            v.return_home()
        elif action == "find":
            v.locate()
        elif action == "fan":
            v.set_fan_speed(body["fan_speed"])
        elif action == "drive":
            v.drive(body["direction"])
        else:
            raise ValueError(f"unknown action {action!r}")
        self.wake(also_after=1.5)

    def set_timer(self, body: dict) -> None:
        if body.get("cancel"):
            self.data["timer"] = None
        else:
            minutes = max(1, min(24 * 60, int(body["minutes"])))
            mode = body.get("mode") or "auto"
            _pick(mode, dps.MODES)
            at = datetime.now() + timedelta(minutes=minutes)
            self.data["timer"] = {"at": at.isoformat(timespec="seconds"), "mode": mode,
                                  "fan_speed": body.get("fan_speed")}
        self.save_data()
        self.publish()

    def set_pause(self, until: str | None) -> None:
        self.data["paused_until"] = date.fromisoformat(until).isoformat() if until else None
        self.save_data()
        self.publish()

    def reset_part(self, part: str) -> None:
        if part not in PARTS:
            raise ValueError("unknown part")
        self.data["resets"][part] = datetime.now().isoformat(timespec="seconds")
        self.event("Maintenance", f"{PARTS[part][0]}: done", push=False)
        self.publish()


def _demo_history() -> list[dict]:
    rng = random.Random(7)
    today = datetime.now().replace(hour=10, minute=30, second=0, microsecond=0)
    out = []
    for d in range(20, 0, -1):
        if rng.random() < 0.75:
            out.append({"start": (today - timedelta(days=d)).isoformat(timespec="seconds"),
                        "minutes": rng.randint(35, 95), "mode": rng.choice(["Auto", "Auto", "Edge", "Spot"])})
    return out


# ---- HTTP --------------------------------------------------------------------

class _Static:
    """Static files, gzipped once and cached with an ETag."""

    def __init__(self):
        self.cache: dict[str, tuple[bytes, bytes, str]] = {}

    def get(self, name: str):
        path = WEB / name
        mtime = path.stat().st_mtime
        hit = self.cache.get(name)
        if not hit or not hit[2].endswith(f"-{mtime}"):
            raw = path.read_bytes()
            if name.endswith(".html"):
                raw = minify(raw.decode()).encode()
            tag = hashlib.sha1(raw).hexdigest()[:16] + f"-{mtime}"
            hit = (raw, gzip.compress(raw, 9), tag)
            self.cache[name] = hit
        return hit


def make_handler(app: App):
    static = _Static()

    class Handler(BaseHTTPRequestHandler):
        server_version = "g30"
        protocol_version = "HTTP/1.1"  # keep-alive: fewer connections from the phone

        def log_message(self, fmt, *args):
            log.debug(fmt, *args)

        def _send(self, code: int, body: bytes, ctype: str = "application/json", extra: dict | None = None):
            gz = len(body) > 1024 and "gzip" in self.headers.get("Accept-Encoding", "")
            if gz:
                body = gzip.compress(body, 5)
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            if gz:
                self.send_header("Content-Encoding", "gzip")
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body)

        def _json(self, code: int, obj) -> None:
            self._send(code, json.dumps(obj, default=str).encode())

        def _authed(self, query: dict) -> bool:
            pin = app.cfg.pin if app.cfg else None
            given = self.headers.get("X-Pin") or (query.get("pin") or [""])[0]
            if not pin or hmac.compare_digest(given.encode(), pin.encode()):
                app.last_client = time.monotonic()
                return True
            self._json(401, {"error": "pin"})
            return False

        def do_GET(self):
            url = urlsplit(self.path)
            q = parse_qs(url.query)
            if url.path in STATIC:
                name, ctype = STATIC[url.path]
                raw, gz, tag = static.get(name)
                if self.headers.get("If-None-Match") == tag:
                    self.send_response(304)
                    self.send_header("ETag", tag)
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                use_gz = "gzip" in self.headers.get("Accept-Encoding", "")
                body = gz if use_gz else raw
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(body)))
                self.send_header("ETag", tag)
                self.send_header("Cache-Control", "no-cache")
                if use_gz:
                    self.send_header("Content-Encoding", "gzip")
                self.end_headers()
                self.wfile.write(body)
                return
            if url.path == "/api/state":
                if self._authed(q):
                    if not app.snapshot:
                        app.publish()
                    app.wake()
                    self._send(200, app._snap_json.encode())
                return
            if url.path == "/api/raw":
                if self._authed(q):
                    self._json(200, app.raw)
                return
            if url.path == "/api/events":
                if self._authed(q):
                    self._events()
                return
            self._json(404, {"error": "not found"})

        def _events(self):
            """Server-Sent Events. The first message is the whole state; after
            that each message carries only the parts that changed for this
            client, e.g. a battery tick is ~60 bytes instead of the full state."""
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Accel-Buffering", "no")
            self.end_headers()
            self.close_connection = True
            if not app.snapshot:
                app.publish()
            app.wake()
            with app.cond:
                seen, sent = app.version, dict(app._parts)
                first = app._snap_json
            try:
                self.wfile.write(f'data: {{"full":{first}}}\n\n'.encode())
                self.wfile.flush()
                while True:
                    with app.cond:
                        app.cond.wait_for(lambda: app.version != seen, timeout=HEARTBEAT)
                        seen, parts = app.version, dict(app._parts)
                    app.last_client = time.monotonic()
                    diff = {k: v for k, v in parts.items() if sent.get(k) != v}
                    sent.update(diff)
                    msg = f'data: {{"patch":{_join(diff)}}}\n\n' if diff else ": ping\n\n"
                    self.wfile.write(msg.encode())
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, OSError):
                return

        def do_POST(self):
            url = urlsplit(self.path)
            if not self._authed(parse_qs(url.query)):
                return
            n = int(self.headers.get("Content-Length") or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
            except json.JSONDecodeError:
                return self._json(400, {"error": "bad json"})
            p = url.path
            try:
                if p == "/api/command":
                    app.command(body)
                elif p == "/api/timer":
                    app.set_timer(body)
                elif p == "/api/pause-schedules":
                    app.set_pause(body.get("until"))
                elif p == "/api/maintenance":
                    app.reset_part(body.get("part", ""))
                elif p == "/api/settings":
                    if not app.cfg:
                        raise ValueError("Connect the robot first.")
                    app.apply_settings(parse_settings(body, app.cfg))
                    app.publish()
                elif p == "/api/test-notify":
                    if not (app.cfg and app.cfg.ntfy_topic):
                        raise ValueError("Add a ntfy topic first.")
                    notify.send(app.cfg.ntfy_server, app.cfg.ntfy_topic, "RoboVac test", "Notifications work!")
                elif p == "/api/scan":
                    return self._json(200, {"devices": scan()})
                elif p == "/api/setup":
                    if app.demo:
                        raise ValueError("Settings can't be saved in demo mode.")
                    key = str(body.get("local_key") or "").strip() or (app.cfg.local_key if app.cfg else "")
                    if not key:
                        raise ValueError("Enter the local key.")
                    args = (str(body["id"]).strip(), str(body["host"]).strip(), key,
                            float(body.get("version") or 3.3))
                    if app.cfg:
                        app.config_path.write_text(dump(dataclasses.replace(
                            app.cfg, device_id=args[0], host=args[1], local_key=args[2], version=args[3])))
                    else:
                        save_device(app.config_path, *args)
                    app.reload()
                    app.poll_once()
                else:
                    return self._json(404, {"error": "not found"})
            except (VacuumError, OSError) as e:
                return self._json(502, {"error": explain(str(e), app.cfg)})
            except (ValueError, KeyError, TypeError) as e:
                return self._json(400, {"error": str(e).strip("'") or "invalid request"})
            self._send(200, app._snap_json.encode() if app._snap_json else b"{}")

    return Handler


class Server(ThreadingHTTPServer):
    daemon_threads = True  # live-update connections shouldn't block shutdown


def serve(config_path: str, host: str = "0.0.0.0", port: int = 8765, demo: bool = False) -> None:
    if demo:  # pretend robot, example settings, nothing written to disk
        config_path = str(EXAMPLE)
    app = App(Path(config_path), demo=demo)
    threading.Thread(target=app.run, daemon=True).start()
    httpd = Server((host, port), make_handler(app))
    print(f"\n  RoboVac app is running{' in DEMO mode (pretend robot)' if demo else ''}.\n")
    print(f"  On this computer:  http://localhost:{port}")
    print(f"  On your phone:     http://{lan_ip()}:{port}   (same Wi-Fi)\n")
    print("  Leave this window open. Press Ctrl+C to stop.\n")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
