"""Tuya data-point (DPS) codes for the eufy RoboVac G30 (model T2250).

Source: the damacus/robovac Home Assistant integration's T2250 model file.
Values are the exact strings the robot sends and accepts.
"""

START_PAUSE = "2"      # bool: True = start / resume, False = pause
DIRECTION = "3"        # manual drive: Forward / Back / Left / Right
MODE = "5"             # cleaning mode
STATUS = "15"          # work status string reported by the robot
RETURN_HOME = "101"    # bool: True = go back to the dock
FAN_SPEED = "102"      # suction power
LOCATE = "103"         # bool: True = beep so you can find it
BATTERY = "104"        # int: battery percentage
ERROR = "106"          # error code, "0" / "no_error" when fine

MODES = {
    "auto": "Auto",
    "small_room": "SmallRoom",
    "spot": "Spot",
    "edge": "Edge",
    "nosweep": "Nosweep",
}

FAN_SPEEDS = {
    "standard": "Standard",
    "turbo": "Turbo",
    "max": "Max",
    "boost_iq": "Boost_IQ",
}

DIRECTIONS = {
    "forward": "Forward",
    "back": "Back",
    "left": "Left",
    "right": "Right",
}

NO_ERROR_VALUES = {"", "0", 0, "no_error", "No error", None}
