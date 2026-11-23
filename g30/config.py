"""Load settings from a TOML file (see config.example.toml)."""

from __future__ import annotations

import tomllib
from dataclasses import dataclass, field
from datetime import time
from pathlib import Path

from . import dps
from .vacuum import _pick

DAY_NAMES = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


def _time(text: str) -> time:
    h, m = text.split(":")
    return time(int(h), int(m))


def _days(value) -> set[int]:
    if value in (None, "all", "daily", "every"):
        return set(range(7))
    if value == "weekdays":
        return set(range(5))
    if value == "weekends":
        return {5, 6}
    return {DAY_NAMES.index(d.strip().lower()[:3]) for d in value}


@dataclass(frozen=True)
class Schedule:
    at: time
    days: set[int]
    mode: str = "auto"
    fan_speed: str | None = None
    name: str = ""
    enabled: bool = True


@dataclass(frozen=True)
class QuietHours:
    start: time
    end: time
    fan_speed: str = "standard"

    def contains(self, t: time) -> bool:
        if self.start <= self.end:
            return self.start <= t < self.end
        return t >= self.start or t < self.end  # wraps past midnight


@dataclass(frozen=True)
class Config:
    device_id: str
    host: str
    local_key: str
    version: float = 3.3
    schedules: list[Schedule] = field(default_factory=list)
    quiet_hours: QuietHours | None = None
    block_starts_in_quiet_hours: bool = True
    min_battery_to_start: int = 30
    ntfy_topic: str | None = None
    ntfy_server: str = "https://ntfy.sh"
    poll_seconds: int = 30
    stuck_minutes: int = 120
    pin: str | None = None


def load(path: str | Path) -> Config:
    data = tomllib.loads(Path(path).read_text())
    dev = data["device"]
    rules = data.get("rules", {})
    notify = data.get("notify", {})

    schedules = []
    for i, s in enumerate(data.get("schedule", [])):
        # Validate names up front so typos fail at load time, not at 3am.
        mode = s.get("mode", "auto")
        _pick(mode, dps.MODES)
        fan = s.get("fan_speed")
        if fan:
            _pick(fan, dps.FAN_SPEEDS)
        schedules.append(
            Schedule(
                at=_time(s["at"]),
                days=_days(s.get("days")),
                mode=mode,
                fan_speed=fan,
                name=s.get("name", f"schedule {i + 1}"),
                enabled=bool(s.get("enabled", True)),
            )
        )

    quiet = None
    if "quiet_hours" in rules:
        q = rules["quiet_hours"]
        quiet = QuietHours(_time(q["start"]), _time(q["end"]), q.get("fan_speed", "standard"))
        _pick(quiet.fan_speed, dps.FAN_SPEEDS)

    return Config(
        device_id=dev["id"],
        host=dev["host"],
        local_key=dev["local_key"],
        version=float(dev.get("version", 3.3)),
        schedules=schedules,
        quiet_hours=quiet,
        block_starts_in_quiet_hours=rules.get("block_starts_in_quiet_hours", True),
        min_battery_to_start=int(rules.get("min_battery_to_start", 30)),
        ntfy_topic=notify.get("ntfy_topic") or None,
        ntfy_server=notify.get("ntfy_server", "https://ntfy.sh"),
        poll_seconds=int(rules.get("poll_seconds", 30)),
        stuck_minutes=int(rules.get("stuck_minutes", 120)),
        pin=str(data.get("app", {}).get("pin") or "") or None,
    )


def _q(v) -> str:
    import json

    return json.dumps(v)  # JSON strings are valid TOML basic strings


def _days_out(days: set[int]):
    d = sorted(days)
    if d == list(range(7)):
        return _q("daily")
    if d == list(range(5)):
        return _q("weekdays")
    if d == [5, 6]:
        return _q("weekends")
    return "[" + ", ".join(_q(DAY_NAMES[i]) for i in d) + "]"


def dump(c: Config) -> str:
    """Write a Config back out as TOML (used when settings change in the app)."""
    out = [
        "# Saved by the RoboVac app. You can still edit this by hand;",
        "# restart the app afterwards. See config.example.toml for notes.",
        "",
        "[device]",
        f"id = {_q(c.device_id)}",
        f"host = {_q(c.host)}",
        f"local_key = {_q(c.local_key)}",
        f"version = {c.version}",
        "",
        "[rules]",
        f"min_battery_to_start = {c.min_battery_to_start}",
        f"stuck_minutes = {c.stuck_minutes}",
        f"poll_seconds = {c.poll_seconds}",
        f"block_starts_in_quiet_hours = {str(c.block_starts_in_quiet_hours).lower()}",
    ]
    if c.quiet_hours:
        q = c.quiet_hours
        out += [
            "",
            "[rules.quiet_hours]",
            f"start = {_q(q.start.strftime('%H:%M'))}",
            f"end = {_q(q.end.strftime('%H:%M'))}",
            f"fan_speed = {_q(q.fan_speed)}",
        ]
    out += ["", "[notify]", f"ntfy_topic = {_q(c.ntfy_topic or '')}", f"ntfy_server = {_q(c.ntfy_server)}",
            "", "[app]", f"pin = {_q(c.pin or '')}"]
    for s in c.schedules:
        out += ["", "[[schedule]]", f"name = {_q(s.name)}", f"at = {_q(s.at.strftime('%H:%M'))}",
                f"days = {_days_out(s.days)}", f"mode = {_q(s.mode)}"]
        if s.fan_speed:
            out.append(f"fan_speed = {_q(s.fan_speed)}")
        if not s.enabled:
            out.append("enabled = false")
    return "\n".join(out) + "\n"
