"""Local (no cloud) control of a eufy RoboVac G30 over the Tuya LAN protocol."""

from __future__ import annotations

import threading
from dataclasses import dataclass
from typing import Any, Protocol

from . import dps


class Transport(Protocol):
    """The subset of tinytuya.Device that we use (lets tests swap in a fake)."""

    def status(self) -> dict: ...
    def set_value(self, index: Any, value: Any) -> Any: ...
    def set_multiple_values(self, data: dict) -> Any: ...


@dataclass(frozen=True)
class State:
    status: str
    battery: int | None
    mode: str | None
    fan_speed: str | None
    error: str | None
    raw: dict

    @property
    def has_error(self) -> bool:
        return self.error not in dps.NO_ERROR_VALUES

    @property
    def _s(self) -> str:
        return self.status.lower()

    @property
    def is_cleaning(self) -> bool:
        return self._s in {"running", "cleaning", "spot", "edge", "smallroom", "auto"}

    @property
    def is_returning(self) -> bool:
        return self._s in {"recharge", "recharging", "returning", "going_home"}

    @property
    def is_docked(self) -> bool:
        return self._s in {"charging", "completed", "charged", "docked", "fully_charged"}

    @property
    def is_idle(self) -> bool:
        return not (self.is_cleaning or self.is_returning)


class VacuumError(RuntimeError):
    pass


def _pick(name: str, table: dict[str, str]) -> str:
    key = name.strip().lower().replace("-", "_").replace(" ", "_")
    if key in table:
        return table[key]
    # Accept the robot's own spelling too (e.g. "Boost_IQ").
    for value in table.values():
        if value.lower() == name.strip().lower():
            return value
    raise ValueError(f"unknown value {name!r}; choose one of: {', '.join(table)}")


class G30:
    def __init__(self, transport: Transport):
        self._t = transport
        # The app's web requests and the scheduler share one connection.
        self._lock = threading.RLock()

    @classmethod
    def connect(cls, device_id: str, host: str, local_key: str, version: float = 3.3) -> "G30":
        import tinytuya  # imported lazily so tests don't need the network stack

        dev = tinytuya.Device(device_id, host, local_key, version=version)
        # Keep one connection open: skips the handshake on every command.
        dev.set_socketPersistent(True)
        dev.set_socketTimeout(5)
        dev.set_socketRetryLimit(2)
        return cls(dev)

    # ---- reading -------------------------------------------------------
    def state(self) -> State:
        with self._lock:
            reply = self._t.status() or {}
        if "Error" in reply:
            raise VacuumError(f"{reply.get('Error')} (code {reply.get('Err')})")
        d = {str(k): v for k, v in (reply.get("dps") or {}).items()}
        battery = d.get(dps.BATTERY)
        return State(
            status=str(d.get(dps.STATUS, "unknown")),
            battery=int(battery) if battery is not None else None,
            mode=d.get(dps.MODE),
            fan_speed=d.get(dps.FAN_SPEED),
            error=None if d.get(dps.ERROR) is None else str(d.get(dps.ERROR)),
            raw=d,
        )

    # ---- commands ------------------------------------------------------
    def _check(self, reply: Any) -> Any:
        if isinstance(reply, dict) and "Error" in reply:
            raise VacuumError(f"{reply.get('Error')} (code {reply.get('Err')})")
        return reply

    def start(self, mode: str = "auto", fan_speed: str | None = None) -> None:
        values: dict[str, Any] = {dps.MODE: _pick(mode, dps.MODES)}
        if fan_speed:
            values[dps.FAN_SPEED] = _pick(fan_speed, dps.FAN_SPEEDS)
        with self._lock:
            self._check(self._t.set_multiple_values(values))
            self._check(self._t.set_value(dps.START_PAUSE, True))

    def pause(self) -> None:
        with self._lock:
            self._check(self._t.set_value(dps.START_PAUSE, False))

    def resume(self) -> None:
        with self._lock:
            self._check(self._t.set_value(dps.START_PAUSE, True))

    def return_home(self) -> None:
        with self._lock:
            self._check(self._t.set_value(dps.RETURN_HOME, True))

    def locate(self) -> None:
        with self._lock:
            self._check(self._t.set_value(dps.LOCATE, True))

    def set_fan_speed(self, speed: str) -> None:
        with self._lock:
            self._check(self._t.set_value(dps.FAN_SPEED, _pick(speed, dps.FAN_SPEEDS)))

    def drive(self, direction: str) -> None:
        with self._lock:
            self._check(self._t.set_value(dps.DIRECTION, _pick(direction, dps.DIRECTIONS)))
