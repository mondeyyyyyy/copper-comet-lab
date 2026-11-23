from datetime import datetime, time
from pathlib import Path

import pytest

from g30 import dps
from g30.brain import Brain, Notify, SetFan, Start
from g30.config import Config, QuietHours, Schedule, load
from g30.vacuum import G30, State, VacuumError

ROOT = Path(__file__).resolve().parents[1]


class FakeDevice:
    def __init__(self, dps_values=None):
        self.dps = dict(dps_values or {})
        self.calls = []

    def status(self):
        return {"dps": self.dps}

    def set_value(self, index, value):
        self.calls.append((str(index), value))
        return {"dps": {str(index): value}}

    def set_multiple_values(self, data):
        for k, v in data.items():
            self.calls.append((str(k), v))
        return {"dps": data}


def state(status="standby", battery=100, fan="Standard", error="0"):
    return State(status=status, battery=battery, mode="Auto", fan_speed=fan, error=error, raw={})


def cfg(**kw):
    base = dict(device_id="x", host="1.2.3.4", local_key="k" * 16)
    base.update(kw)
    return Config(**base)


MON_1030 = datetime(2026, 11, 23, 10, 30)  # a Monday


# ---- vacuum ---------------------------------------------------------------

def test_state_parses_dps():
    dev = FakeDevice({"15": "Running", "104": 87, "5": "Auto", "102": "Turbo", "106": "no_error"})
    s = G30(dev).state()
    assert (s.status, s.battery, s.fan_speed) == ("Running", 87, "Turbo")
    assert s.is_cleaning and not s.has_error


def test_state_raises_on_tuya_error():
    class Bad(FakeDevice):
        def status(self):
            return {"Error": "Network Error: Unable to Connect", "Err": "901"}

    with pytest.raises(VacuumError):
        G30(Bad()).state()


def test_start_sends_mode_fan_then_go():
    dev = FakeDevice()
    G30(dev).start("edge", "boost_iq")
    assert dev.calls == [(dps.MODE, "Edge"), (dps.FAN_SPEED, "Boost_IQ"), (dps.START_PAUSE, True)]


def test_simple_commands():
    dev = FakeDevice()
    v = G30(dev)
    v.pause(); v.return_home(); v.locate(); v.drive("left")
    assert dev.calls == [
        (dps.START_PAUSE, False), (dps.RETURN_HOME, True), (dps.LOCATE, True), (dps.DIRECTION, "Left"),
    ]


def test_bad_value_rejected():
    with pytest.raises(ValueError):
        G30(FakeDevice()).set_fan_speed("ludicrous")


# ---- config ---------------------------------------------------------------

def test_example_config_loads():
    c = load(ROOT / "config.example.toml")
    assert len(c.schedules) == 3
    assert c.schedules[0].days == {0, 1, 2, 3, 4}
    assert c.schedules[1].days == {5, 6}
    assert c.schedules[2].days == {2}
    assert c.quiet_hours.contains(time(23, 0)) and c.quiet_hours.contains(time(7, 59))
    assert not c.quiet_hours.contains(time(8, 0))


def test_config_rejects_typos(tmp_path):
    p = tmp_path / "c.toml"
    p.write_text('[device]\nid="a"\nhost="b"\nlocal_key="c"\n[[schedule]]\nat="10:00"\nfan_speed="turbo!"\n')
    with pytest.raises(ValueError):
        load(p)


# ---- brain ----------------------------------------------------------------

def weekday_cfg(**kw):
    return cfg(schedules=[Schedule(time(10, 30), set(range(5)), "auto", "max", "wk")], **kw)


def test_schedule_fires_once():
    b = Brain(weekday_cfg())
    assert b.step(MON_1030, state()) == [Start("auto", "max")]
    assert b.step(MON_1030.replace(minute=31), state()) == []


def test_schedule_fires_late_within_grace_but_not_after():
    assert Brain(weekday_cfg()).step(MON_1030.replace(minute=39), state()) == [Start("auto", "max")]
    assert Brain(weekday_cfg()).step(MON_1030.replace(minute=41), state()) == []


def test_schedule_respects_days():
    sat = datetime(2026, 11, 28, 10, 30)
    assert Brain(weekday_cfg()).step(sat, state()) == []


def test_low_battery_skips_with_alert():
    acts = Brain(weekday_cfg(min_battery_to_start=40)).step(MON_1030, state(battery=20))
    assert len(acts) == 1 and isinstance(acts[0], Notify) and "20%" in acts[0].message


def test_already_cleaning_is_left_alone():
    assert Brain(weekday_cfg()).step(MON_1030, state(status="Running")) == []


def test_quiet_hours_block_and_quieten():
    q = QuietHours(time(21), time(8), "standard")
    c = cfg(schedules=[Schedule(time(22), set(range(7)), name="late")], quiet_hours=q)
    night = datetime(2026, 11, 23, 22, 0)
    acts = Brain(c).step(night, state())
    assert isinstance(acts[0], Notify) and "quiet" in acts[0].message

    # Someone starts it by hand at night on Max: suction gets turned down.
    manual = cfg(quiet_hours=q)
    assert Brain(manual).step(night, state(status="Running", fan="Max")) == [SetFan("standard")]
    assert Brain(manual).step(night, state(status="Running", fan="Standard")) == []


def test_quiet_hours_allow_low_power_when_unblocked():
    q = QuietHours(time(21), time(8), "standard")
    c = cfg(schedules=[Schedule(time(22), set(range(7)), fan_speed="max")], quiet_hours=q,
            block_starts_in_quiet_hours=False)
    assert Brain(c).step(datetime(2026, 11, 23, 22, 0), state()) == [Start("auto", "standard")]


def test_error_alert_once_per_new_error():
    b = Brain(cfg())
    assert b.step(MON_1030, state()) == []
    first = b.step(MON_1030, state(error="wheel_stuck"))
    assert isinstance(first[0], Notify) and "wheel_stuck" in first[0].message
    assert b.step(MON_1030, state(error="wheel_stuck")) == []


def test_finished_and_stuck_alerts():
    b = Brain(cfg(stuck_minutes=60))
    b.step(datetime(2026, 11, 23, 10, 0), state(status="Running"))
    stuck = b.step(datetime(2026, 11, 23, 11, 5), state(status="Running"))
    assert "stuck" in stuck[0].title
    assert b.step(datetime(2026, 11, 23, 11, 10), state(status="Running")) == []
    done = b.step(datetime(2026, 11, 23, 11, 20), state(status="Charging"))
    assert done == [Notify("Cleaning finished", "Back on the dock after about 80 min.")]


# ---- app server -----------------------------------------------------------

import json as _json
import threading
import urllib.request
from http.server import ThreadingHTTPServer

from g30.server import App, make_handler, save_device


def _run(app, pin=None):
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(app, pin))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, f"http://127.0.0.1:{httpd.server_address[1]}"


def _req(url, body=None, pin=None):
    headers = {"Content-Type": "application/json"}
    if pin:
        headers["X-Pin"] = pin
    data = None if body is None else _json.dumps(body).encode()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data, headers)) as r:
            return r.status, _json.loads(r.read() or b"{}") if "api" in url else r.read()
    except urllib.error.HTTPError as e:
        return e.code, _json.loads(e.read())


def test_app_demo_end_to_end():
    app = App(ROOT / "config.example.toml", demo=True)
    httpd, base = _run(app)
    try:
        code, page = _req(base + "/")
        assert code == 200 and b"RoboVac" in page
        code, st = _req(base + "/api/state")
        assert st["online"] and st["robot"]["docked"] and len(st["schedules"]) == 3
        assert _req(base + "/api/command", {"action": "start", "mode": "edge", "fan_speed": "max"})[0] == 200
        st = _req(base + "/api/state")[1]
        assert st["robot"]["cleaning"] and st["robot"]["mode"] == "Edge"
        assert _req(base + "/api/command", {"action": "home"})[0] == 200
        assert _req(base + "/api/command", {"action": "fly"})[0] == 400
        assert _req(base + "/api/setup", {"id": "a", "host": "b", "local_key": "c"})[0] == 400
    finally:
        httpd.shutdown()


def test_app_pin_required():
    app = App(ROOT / "config.example.toml", demo=True)
    httpd, base = _run(app, pin="1234")
    try:
        assert _req(base + "/api/state")[0] == 401
        assert _req(base + "/api/state", pin="0000")[0] == 401
        assert _req(base + "/api/state", pin="1234")[0] == 200
    finally:
        httpd.shutdown()


def test_app_without_config_shows_setup(tmp_path):
    app = App(tmp_path / "config.toml")
    st = app.state()
    assert not st["configured"] and not st["online"] and st["problem"]


def test_save_device_keeps_other_settings(tmp_path):
    p = tmp_path / "config.toml"
    save_device(p, "dev123", "192.168.1.9", "abcdefghijklmnop", 3.4)
    c = load(p)
    assert (c.device_id, c.host, c.local_key, c.version) == ("dev123", "192.168.1.9", "abcdefghijklmnop", 3.4)
    assert len(c.schedules) == 3  # example schedules survived
    save_device(p, "dev123", "192.168.1.10", "abcdefghijklmnop", 3.3)
    assert load(p).host == "192.168.1.10" and len(load(p).schedules) == 3
