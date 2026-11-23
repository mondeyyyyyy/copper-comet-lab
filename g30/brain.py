"""The "smarts": decides what to do given the time and the robot's state.

Pure logic with no I/O, so it can be tested without a robot.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta

from . import dps
from .config import Config, Schedule
from .vacuum import State, _pick

# A schedule still fires if the watcher was briefly offline at the exact minute.
SCHEDULE_GRACE = timedelta(minutes=10)


@dataclass(frozen=True)
class Start:
    mode: str
    fan_speed: str | None


@dataclass(frozen=True)
class SetFan:
    fan_speed: str


@dataclass(frozen=True)
class Notify:
    title: str
    message: str


@dataclass(frozen=True)
class Finished:
    """A completed clean, for the history page."""

    started: datetime
    ended: datetime
    mode: str | None


Action = Start | SetFan | Notify | Finished


class Brain:
    def __init__(self, config: Config):
        self.cfg = config
        self.paused_until: date | None = None  # holiday mode: no schedules before this day
        self._fired: set[tuple[str, date]] = set()
        self._prev: State | None = None
        self._clean_started: datetime | None = None
        self._stuck_warned = False

    def in_quiet_hours(self, now: datetime) -> bool:
        q = self.cfg.quiet_hours
        return bool(q and q.contains(now.time()))

    def fan_for(self, requested: str | None, now: datetime) -> str | None:
        """Quiet hours override whatever fan speed was asked for."""
        if self.in_quiet_hours(now):
            return self.cfg.quiet_hours.fan_speed
        return requested

    def step(self, now: datetime, state: State) -> list[Action]:
        actions: list[Action] = []
        actions += self._schedules(now, state)
        actions += self._quiet_fan(now, state)
        actions += self._transitions(now, state)
        self._prev = state
        return actions

    # ---- rules ---------------------------------------------------------
    def _due(self, s: Schedule, now: datetime) -> bool:
        if not s.enabled or now.weekday() not in s.days:
            return False
        if self.paused_until and now.date() < self.paused_until:
            return False
        at = datetime.combine(now.date(), s.at, tzinfo=now.tzinfo)
        return at <= now < at + SCHEDULE_GRACE

    def _schedules(self, now: datetime, state: State) -> list[Action]:
        out: list[Action] = []
        for s in self.cfg.schedules:
            key = (f"{s.name}@{s.at}", now.date())
            if key in self._fired or not self._due(s, now):
                continue
            self._fired.add(key)
            if self.in_quiet_hours(now) and self.cfg.block_starts_in_quiet_hours:
                out.append(Notify("Clean skipped", f"{s.name}: it's quiet hours."))
            elif state.has_error:
                out.append(Notify("Clean skipped", f"{s.name}: robot reports error {state.error}."))
            elif not state.is_idle:
                pass  # already cleaning or heading home; leave it alone
            elif state.battery is not None and state.battery < self.cfg.min_battery_to_start:
                out.append(
                    Notify(
                        "Clean skipped",
                        f"{s.name}: battery {state.battery}% is below "
                        f"{self.cfg.min_battery_to_start}%.",
                    )
                )
            else:
                out.append(Start(s.mode, self.fan_for(s.fan_speed, now)))
        # Forget old days so the set doesn't grow forever.
        self._fired = {k for k in self._fired if k[1] >= now.date() - timedelta(days=1)}
        return out

    def _quiet_fan(self, now: datetime, state: State) -> list[Action]:
        if not (state.is_cleaning and self.in_quiet_hours(now)):
            return []
        want = self.cfg.quiet_hours.fan_speed
        if state.fan_speed != _pick(want, dps.FAN_SPEEDS):
            return [SetFan(want)]
        return []

    def _transitions(self, now: datetime, state: State) -> list[Action]:
        out: list[Action] = []
        prev = self._prev

        if state.has_error and (prev is None or prev.error != state.error):
            out.append(Notify("RoboVac needs help", f"Error {state.error} (status: {state.status})."))

        if state.is_cleaning and (prev is None or not prev.is_cleaning):
            self._clean_started = now
            self._stuck_warned = False

        if (
            state.is_cleaning
            and self._clean_started
            and not self._stuck_warned
            and now - self._clean_started > timedelta(minutes=self.cfg.stuck_minutes)
        ):
            self._stuck_warned = True
            out.append(
                Notify(
                    "RoboVac may be stuck",
                    f"It has been cleaning for over {self.cfg.stuck_minutes} minutes.",
                )
            )

        if prev is not None and not prev.is_docked and state.is_docked and self._clean_started:
            mins = int((now - self._clean_started).total_seconds() // 60)
            out.append(Finished(self._clean_started, now, prev.mode or state.mode))
            out.append(Notify("Cleaning finished", f"Back on the dock after about {mins} min."))
            self._clean_started = None

        return out


def next_run(cfg: Config, now: datetime, paused_until: date | None = None) -> tuple[datetime, Schedule] | None:
    """When the next enabled schedule will fire (looks a week ahead)."""
    best = None
    for s in cfg.schedules:
        if not s.enabled:
            continue
        for d in range(8):
            day = (now + timedelta(days=d)).date()
            if day.weekday() not in s.days or (paused_until and day < paused_until):
                continue
            at = datetime.combine(day, s.at, tzinfo=now.tzinfo)
            if at > now:
                if best is None or at < best[0]:
                    best = (at, s)
                break
    return best
