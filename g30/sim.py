"""A pretend G30 for `python -m g30 app --demo`: try the app without a robot."""

from __future__ import annotations

import time

from . import dps


class SimulatedRobot:
    def __init__(self):
        self.d = {dps.STATUS: "Charging", dps.BATTERY: 82, dps.MODE: "Auto",
                  dps.FAN_SPEED: "Boost_IQ", dps.ERROR: "no_error"}
        self._t = time.monotonic()

    def _tick(self) -> None:
        now = time.monotonic()
        mins = (now - self._t) / 6  # one real second = 10 robot seconds
        self._t = now
        s = self.d[dps.STATUS]
        b = self.d[dps.BATTERY]
        if s == "Running":
            b -= mins * 1.5
            if b < 15:
                self.d[dps.STATUS] = "Recharge"
        elif s == "Recharge":
            self.d[dps.STATUS] = "Charging"
        elif s == "Charging":
            b += mins * 2
        self.d[dps.BATTERY] = max(0, min(100, round(b)))

    def status(self) -> dict:
        self._tick()
        return {"dps": dict(self.d)}

    def set_value(self, index, value):
        self._tick()
        index = str(index)
        if index == dps.START_PAUSE:
            self.d[dps.STATUS] = "Running" if value else "Paused"
        elif index == dps.RETURN_HOME and value:
            self.d[dps.STATUS] = "Recharge"
        elif index in (dps.FAN_SPEED, dps.MODE):
            self.d[index] = value
        return {"dps": {index: value}}

    def set_multiple_values(self, data):
        for k, v in data.items():
            self.set_value(k, v)
        return {"dps": data}
