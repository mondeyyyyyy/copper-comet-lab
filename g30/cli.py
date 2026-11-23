"""Command line: `python -m g30 <command>`."""

from __future__ import annotations

import argparse
import json
import logging
import sys
import time
from datetime import datetime

from . import dps, notify
from .brain import Brain, Notify, SetFan, Start
from .config import Config, load
from .vacuum import G30, VacuumError

log = logging.getLogger("g30")


def _vac(cfg: Config) -> G30:
    return G30.connect(cfg.device_id, cfg.host, cfg.local_key, cfg.version)


def _print_state(vac: G30) -> None:
    s = vac.state()
    print(f"status:  {s.status}")
    print(f"battery: {s.battery}%")
    print(f"mode:    {s.mode}")
    print(f"suction: {s.fan_speed}")
    print(f"error:   {s.error if s.has_error else 'none'}")


def watch(cfg: Config) -> None:
    """Run forever: poll the robot and apply schedules / rules."""
    vac = _vac(cfg)
    brain = Brain(cfg)
    failures = 0
    log.info("watching %s every %ss", cfg.host, cfg.poll_seconds)
    while True:
        try:
            state = vac.state()
            if failures >= 3:
                notify.send(cfg.ntfy_server, cfg.ntfy_topic, "RoboVac back online", state.status)
            failures = 0
            for action in brain.step(datetime.now().astimezone(), state):
                if isinstance(action, Start):
                    log.info("starting %s (suction %s)", action.mode, action.fan_speed or "unchanged")
                    vac.start(action.mode, action.fan_speed)
                elif isinstance(action, SetFan):
                    log.info("quiet hours: suction -> %s", action.fan_speed)
                    vac.set_fan_speed(action.fan_speed)
                elif isinstance(action, Notify):
                    notify.send(cfg.ntfy_server, cfg.ntfy_topic, action.title, action.message)
        except (VacuumError, OSError) as e:
            failures += 1
            log.warning("can't reach robot (%s)", e)
            if failures == 3:
                notify.send(
                    cfg.ntfy_server, cfg.ntfy_topic, "RoboVac offline",
                    "Couldn't reach it 3 times in a row. Check its Wi-Fi and IP address.",
                )
        time.sleep(cfg.poll_seconds)


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="g30", description="Local control for a eufy RoboVac G30 (T2250).")
    p.add_argument("-c", "--config", default="config.toml", help="path to config (default: config.toml)")
    p.add_argument("-v", "--verbose", action="store_true")
    sub = p.add_subparsers(dest="cmd", required=True)

    sub.add_parser("status", help="show what the robot is doing")
    sub.add_parser("raw", help="dump every raw data point (for debugging)")
    st = sub.add_parser("start", help="start cleaning")
    st.add_argument("mode", nargs="?", default="auto", choices=list(dps.MODES))
    st.add_argument("--fan", choices=list(dps.FAN_SPEEDS), help="suction power")
    sub.add_parser("pause", help="pause cleaning")
    sub.add_parser("resume", help="resume cleaning")
    sub.add_parser("home", help="go back to the dock")
    sub.add_parser("find", help="make it beep")
    fan = sub.add_parser("fan", help="change suction power")
    fan.add_argument("speed", choices=list(dps.FAN_SPEEDS))
    dr = sub.add_parser("drive", help="nudge it manually")
    dr.add_argument("direction", choices=list(dps.DIRECTIONS))
    sub.add_parser("watch", help="run schedules, quiet hours and alerts (leave this running)")
    sub.add_parser("test-notify", help="send a test phone notification")
    ap = sub.add_parser("app", help="run the phone/PC app (also runs schedules and alerts)")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--demo", action="store_true", help="use a pretend robot to try the app")

    a = p.parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if a.verbose else logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
    )

    if a.cmd == "app":
        from .server import serve

        serve(a.config, port=a.port, demo=a.demo)
        return 0

    try:
        cfg = load(a.config)
    except FileNotFoundError:
        print(f"No config at {a.config}. Copy config.example.toml to config.toml and fill it in.")
        return 2

    try:
        if a.cmd == "watch":
            watch(cfg)
        elif a.cmd == "test-notify":
            if not cfg.ntfy_topic:
                print("Set notify.ntfy_topic in your config first.")
                return 2
            notify.send(cfg.ntfy_server, cfg.ntfy_topic, "RoboVac test", "Notifications work!")
            print("Sent. Check your phone.")
        else:
            vac = _vac(cfg)
            if a.cmd == "status":
                _print_state(vac)
            elif a.cmd == "raw":
                print(json.dumps(vac.state().raw, indent=2, sort_keys=True))
            elif a.cmd == "start":
                fan_speed = Brain(cfg).fan_for(a.fan, datetime.now())
                vac.start(a.mode, fan_speed)
                print(f"Cleaning ({a.mode}, suction {fan_speed or 'unchanged'}).")
            elif a.cmd == "pause":
                vac.pause()
            elif a.cmd == "resume":
                vac.resume()
            elif a.cmd == "home":
                vac.return_home()
            elif a.cmd == "find":
                vac.locate()
            elif a.cmd == "fan":
                vac.set_fan_speed(a.speed)
            elif a.cmd == "drive":
                vac.drive(a.direction)
    except VacuumError as e:
        print(f"The robot didn't respond properly: {e}")
        print("Check the IP address, device id, local key and protocol version in your config.")
        return 1
    except KeyboardInterrupt:
        return 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
