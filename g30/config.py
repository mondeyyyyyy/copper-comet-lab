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
    )
