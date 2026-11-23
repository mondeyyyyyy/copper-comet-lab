"""The app: a small web server your phone and PC both open in a browser.

Run `python -m g30 app` on a computer at home, then visit the address it prints.
It also runs the schedules / quiet hours / alerts in the background.
"""

from __future__ import annotations

import hmac
import json
import logging
import re
import socket
import threading
import time
from dataclasses import asdict
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from . import dps, notify
from .brain import Brain, Notify, SetFan, Start
from .config import Config, load
from .vacuum import G30, VacuumError

log = logging.getLogger("g30.app")
WEB = Path(__file__).parent / "web"
EXAMPLE = Path(__file__).resolve().parent.parent / "config.example.toml"
STATIC = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/manifest.webmanifest": ("manifest.webmanifest", "application/manifest+json"),
    "/icon.svg": ("icon.svg", "image/svg+xml"),
}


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
    """Write the [device] section, keeping everything else in the file."""
    text = path.read_text() if path.exists() else EXAMPLE.read_text()
    values = {"id": device_id, "host": host, "local_key": local_key, "version": version}
    m = re.search(r"^\[device\][^\[]*", text, flags=re.M)
    block = m.group(0) if m else "[device]\n"
    new = "[device]\n" + "".join(
        f"{k} = {json.dumps(v)}\n" for k, v in values.items()
    ) + "\n"
    text = text.replace(block, new, 1) if m else new + text
    path.write_text(text)


def scan(seconds: int = 6) -> list[dict]:
    """Look for Tuya devices (the robot is one) broadcasting on this network."""
    import tinytuya

    found = tinytuya.deviceScan(verbose=False, maxretry=seconds, poll=False)
    return [
        {"ip": ip, "id": d.get("gwId") or d.get("id"), "version": d.get("version"),
         "product": d.get("productKey")}
        for ip, d in (found or {}).items()
    ]


class App:
    """Holds the robot connection, the scheduler thread and the last known state."""

    def __init__(self, config_path: Path, demo: bool = False):
        self.config_path = config_path
        self.demo = demo
        self.cfg: Config | None = None
        self.vac: G30 | None = None
        self.brain: Brain | None = None
        self.last_error: str | None = None
        self.log: list[dict] = []
        self._lock = threading.Lock()
        self.reload()

    def reload(self) -> None:
        with self._lock:
            try:
                self.cfg = load(self.config_path)
            except FileNotFoundError:
                self.cfg, self.vac, self.brain = None, None, None
                self.last_error = "Not set up yet."
                return
            except Exception as e:  # bad TOML, typo in a schedule, ...
                self.cfg, self.vac, self.brain = None, None, None
                self.last_error = f"Problem in {self.config_path.name}: {e}"
                return
            c = self.cfg
            if self.demo:
                from .sim import SimulatedRobot

                self.vac = G30(SimulatedRobot())
            else:
                self.vac = G30.connect(c.device_id, c.host, c.local_key, c.version)
            self.brain = Brain(c)
            self.last_error = None

    def event(self, title: str, message: str, push: bool = True) -> None:
        self.log.insert(0, {"at": datetime.now().strftime("%a %H:%M"), "title": title, "message": message})
        del self.log[30:]
        if push and self.cfg:
            notify.send(self.cfg.ntfy_server, self.cfg.ntfy_topic, title, message)

    # ---- background scheduler -------------------------------------------
    def run_scheduler(self) -> None:
        failures = 0
        while True:
            cfg, vac, brain = self.cfg, self.vac, self.brain
            if not (cfg and vac and brain):
                time.sleep(5)
                continue
            try:
                state = vac.state()
                if failures >= 3:
                    self.event("RoboVac back online", state.status)
                failures = 0
                for a in brain.step(datetime.now().astimezone(), state):
                    if isinstance(a, Start):
                        vac.start(a.mode, a.fan_speed)
                        self.event("Scheduled clean started", f"{a.mode}, suction {a.fan_speed or 'unchanged'}", push=False)
                    elif isinstance(a, SetFan):
                        vac.set_fan_speed(a.fan_speed)
                        self.event("Quiet hours", f"Suction turned down to {a.fan_speed}", push=False)
                    elif isinstance(a, Notify):
                        self.event(a.title, a.message)
            except (VacuumError, OSError) as e:
                failures += 1
                log.warning("can't reach robot: %s", e)
                if failures == 3:
                    self.event("RoboVac offline", "Couldn't reach it 3 times in a row.")
            time.sleep(cfg.poll_seconds)

    # ---- API ------------------------------------------------------------
    def state(self) -> dict:
        out = {
            "configured": self.cfg is not None,
            "online": False,
            "problem": self.last_error,
            "log": self.log,
            "modes": list(dps.MODES),
            "fan_speeds": list(dps.FAN_SPEEDS),
            "schedules": [],
            "quiet_hours": None,
        }
        if not (self.cfg and self.vac and self.brain):
            return out
        c = self.cfg
        out["device"] = {"host": c.host, "id": c.device_id, "version": c.version}
        out["quiet_now"] = self.brain.in_quiet_hours(datetime.now())
        out["schedules"] = [
            {"name": s.name, "at": s.at.strftime("%H:%M"),
             "days": sorted(s.days), "mode": s.mode, "fan_speed": s.fan_speed}
            for s in c.schedules
        ]
        if c.quiet_hours:
            q = c.quiet_hours
            out["quiet_hours"] = {"start": q.start.strftime("%H:%M"), "end": q.end.strftime("%H:%M"), "fan_speed": q.fan_speed}
        try:
            s = self.vac.state()
        except (VacuumError, OSError) as e:
            out["problem"] = explain(str(e), c)
            return out
        out["online"] = True
        out["robot"] = {k: v for k, v in asdict(s).items() if k != "raw"}
        out["robot"].update(
            cleaning=s.is_cleaning, returning=s.is_returning, docked=s.is_docked,
            has_error=s.has_error, raw=s.raw,
        )
        return out

    def command(self, body: dict) -> None:
        if not (self.vac and self.brain):
            raise VacuumError("Not set up yet.")
        action = body.get("action")
        v = self.vac
        if action == "start":
            fan = self.brain.fan_for(body.get("fan_speed"), datetime.now())
            v.start(body.get("mode", "auto"), fan)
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


def explain(err: str, c: Config) -> str:
    """Turn tinytuya's error into something a person can act on."""
    e = err.lower()
    if "914" in e or "key or version" in e:
        return ("The robot answered but rejected the local key. Get the key again "
                "(it changes if the robot was re-added in the eufy app), or try protocol 3.4.")
    if "901" in e or "unable to connect" in e or "timed out" in e or "no route" in e or "refused" in e:
        return (f"Nothing answered at {c.host}. The robot may be off its Wi-Fi, or its IP "
                "address changed. Use “Find my robot” below.")
    return err


def make_handler(app: App, pin: str | None):
    class Handler(BaseHTTPRequestHandler):
        server_version = "g30"

        def log_message(self, fmt, *args):  # quieter console
            log.debug(fmt, *args)

        def _send(self, code: int, body: bytes, ctype: str = "application/json") -> None:
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def _json(self, code: int, obj) -> None:
            self._send(code, json.dumps(obj).encode())

        def _authed(self) -> bool:
            if not pin:
                return True
            if hmac.compare_digest(self.headers.get("X-Pin", ""), pin):
                return True
            self._json(401, {"error": "pin"})
            return False

        def do_GET(self):
            path = self.path.split("?")[0]
            if path in STATIC:
                name, ctype = STATIC[path]
                return self._send(200, (WEB / name).read_bytes(), ctype)
            if path == "/api/state":
                if self._authed():
                    self._json(200, app.state() | {"pin_required": bool(pin)})
                return
            self._json(404, {"error": "not found"})

        def do_POST(self):
            if not self._authed():
                return
            n = int(self.headers.get("Content-Length") or 0)
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
            except json.JSONDecodeError:
                return self._json(400, {"error": "bad json"})
            try:
                if self.path == "/api/command":
                    app.command(body)
                    return self._json(200, {"ok": True})
                if self.path == "/api/scan":
                    return self._json(200, {"devices": scan()})
                if self.path == "/api/setup":
                    if app.demo:
                        return self._json(400, {"error": "Settings can't be saved in demo mode."})
                    save_device(app.config_path, str(body["id"]).strip(), str(body["host"]).strip(),
                                str(body["local_key"]).strip(), float(body.get("version") or 3.3))
                    app.reload()
                    return self._json(200, app.state())
            except (VacuumError, OSError) as e:
                return self._json(502, {"error": explain(str(e), app.cfg) if app.cfg else str(e)})
            except (ValueError, KeyError) as e:
                return self._json(400, {"error": str(e)})
            self._json(404, {"error": "not found"})

    return Handler


def serve(config_path: str, host: str = "0.0.0.0", port: int = 8765, demo: bool = False) -> None:
    if demo:  # pretend robot, example settings, nothing written to disk
        config_path = str(EXAMPLE)
    app = App(Path(config_path), demo=demo)
    pin = None
    try:
        import tomllib

        pin = str(tomllib.loads(Path(config_path).read_text()).get("app", {}).get("pin", "")) or None
    except (FileNotFoundError, ValueError):
        pass
    threading.Thread(target=app.run_scheduler, daemon=True).start()
    httpd = ThreadingHTTPServer((host, port), make_handler(app, pin))
    print(f"\n  RoboVac app is running{' in DEMO mode (pretend robot)' if demo else ''}.\n")
    print(f"  On this computer:  http://localhost:{port}")
    print(f"  On your phone:     http://{lan_ip()}:{port}   (same Wi-Fi)\n")
    print("  Leave this window open. Press Ctrl+C to stop.\n")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
