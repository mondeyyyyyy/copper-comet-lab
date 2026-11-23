# Smarter eufy RoboVac G30 (T2250)

Control your RoboVac **directly over your home Wi-Fi, with no eufy cloud involved**,
and add the things the app doesn't do well:

- **Schedules that think:** different modes and suction for different days, with
  catch-up if the computer was briefly asleep at the scheduled minute
- **Battery guard:** a scheduled clean won't start on a nearly flat battery
- **Quiet hours:** no scheduled cleans late at night, and any clean that runs gets
  turned down to low suction
- **Phone alerts** (free ntfy app): finished, error, probably stuck, offline
- **A command line**: `start`, `pause`, `home`, `find`, `fan`, `drive`, `status`

It talks to the robot with the same Tuya LAN protocol the eufy app uses, through
[tinytuya](https://github.com/jasonacox/tinytuya). The command codes come from the
[damacus/robovac](https://github.com/damacus/robovac) project's T2250 file. This
doesn't change the robot's firmware, so the eufy app keeps working too.

> The G30 navigates with a gyroscope, not lidar, so it has no map. Room
> selection and no-go zones aren't possible on this model.

## The app (phone + PC)

```bash
python -m g30 app            # the real thing
python -m g30 app --demo     # try it with a pretend robot first
```

It prints two addresses. Open the first on the PC and the second on your phone
(the phone has to be on the same Wi-Fi). On the phone, use **Add to Home Screen**
so it opens full-screen like a normal app:

- **iPhone:** Safari, then the Share button, then *Add to Home Screen*
- **Android:** Chrome, then the ⋮ menu, then *Add to Home screen*
- **PC:** Chrome or Edge, then the install icon in the address bar (or just bookmark it)

What's in it:

- **Home:** status, battery, start/pause, dock, spot clean, beep, mode and
  suction, a **Start later** timer, and hold-to-drive arrows
- **Schedule:** add, edit and switch schedules on or off, **holiday mode** to
  pause them all until a date, and quiet hours
- **History:** cleans per day, weekly totals, recent cleans, and
  **maintenance reminders** for the filter and brushes, counted in hours of
  cleaning (the intervals are estimates)
- **Settings:** find and connect the robot, phone alerts with a test button,
  battery guard, stuck warning, and an optional PIN
- On a PC: <kbd>Space</kbd> start/pause, <kbd>H</kbd> dock, <kbd>B</kbd> beep,
  arrow keys drive, <kbd>1</kbd>–<kbd>4</kbd> switch tabs

It's quick because one background thread talks to the robot and the app gets
changes pushed to it live, so the page never waits on the robot. Settings you
change in the app are saved to `config.toml`. History and reminders are saved to
`g30-data.json` next to it.

The app also runs the schedules and alerts, so you don't need `watch` as well.
The PC has to stay on for the app to work. If it sleeps a lot, use a Raspberry
Pi instead. If the robot isn't connected, the app opens on a **Connect your
robot** screen with a *Find my robot* button that searches your Wi-Fi for it.

Anyone on your Wi-Fi can open the app. To lock it, set a PIN under `[app]` in
`config.toml`. It only works at home. To use it while you're out, install
[Tailscale](https://tailscale.com) on the PC and the phone. Don't open the port
on your router.

## What you need

- An always-on computer on the same Wi-Fi: a Raspberry Pi, an old laptop or a NAS.
  Python 3.11 or newer.
- About 30 minutes for the one-time setup.

## Setup

### 1. Install

```bash
git clone <this repo> robovac && cd robovac
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
cp config.example.toml config.toml
```

### 2. Find the robot's ID, IP and protocol version

With the robot on its dock and connected to Wi-Fi:

```bash
python -m tinytuya scan
```

Copy the **ID**, **IP** and **version** into `[device]` in `config.toml`. Then give
the robot a fixed (reserved/DHCP) IP address in your router so it doesn't move.

### 3. Get the local key (the fiddly part)

The robot only accepts commands signed with a 16-character "local key". eufy keeps
it in its cloud account and doesn't show it in the app. Ways people get it:

- **Android + adb:** turn on USB debugging, connect the phone, run
  `adb logcat -e 'tuya.m.my.group.device.list'`, then open the eufy app. The key
  appears as `localKey` in the JSON output. Newer app versions may not log this.
- **Community key-grabber tools** that log in to your eufy account and list your
  devices' keys. The [damacus/robovac](https://github.com/damacus/robovac) project
  does this during its own setup. Only use one whose code you've read, because it
  sees your eufy password.

The key changes if you remove and re-add the robot in the eufy app. If a working
setup suddenly stops responding, get the key again.

### 4. Try it

```bash
python -m g30 status     # should print status, battery and suction
python -m g30 find       # the robot beeps
python -m g30 raw        # every data point, useful for debugging
```

If you get `Check device key or version`, recheck the key and try `version = 3.4`.

### 5. Phone alerts (optional)

Install **ntfy** ([Android](https://play.google.com/store/apps/details?id=io.heckel.ntfy) /
[iOS](https://apps.apple.com/app/ntfy/id1625396347)), subscribe to a long, random
topic name, put the same name in `notify.ntfy_topic`, then run:

```bash
python -m g30 test-notify
```

Anyone who knows the topic name can read the messages, so don't pick an obvious one.

### 6. Leave it running

```bash
python -m g30 watch
```

To start it automatically on a Raspberry Pi or Linux box, create
`/etc/systemd/system/robovac.service`:

```ini
[Unit]
Description=RoboVac G30 automations
After=network-online.target
Wants=network-online.target

[Service]
WorkingDirectory=/home/pi/robovac
ExecStart=/home/pi/robovac/.venv/bin/python -m g30 watch
Restart=always
User=pi

[Install]
WantedBy=multi-user.target
```

then run `sudo systemctl enable --now robovac`. (Use `app` instead of `watch` in
`ExecStart` if you want the app.) Remove any schedules in the eufy
app so the two don't clash.

## Commands

| Command | What it does |
| --- | --- |
| `status` | Status, battery, suction and any error |
| `start [auto\|small_room\|spot\|edge] [--fan standard\|turbo\|max\|boost_iq]` | Start cleaning (low suction during quiet hours) |
| `pause` / `resume` | Pause or carry on |
| `home` | Go back to the dock |
| `find` | Beep |
| `fan <speed>` | Change suction mid-clean |
| `drive forward\|back\|left\|right` | Nudge it, e.g. off a rug fringe |
| `watch` | Run schedules, quiet hours and alerts |

## Known unknowns

The status strings the G30 reports (`Running`, `Charging`, `Recharge`, ...) come
from community reports, not eufy documentation. If "finished" or "stuck" alerts
don't fire, run `python -m g30 raw` while it's cleaning, docking and charging and
compare data point `15` with the lists in `g30/vacuum.py`.

## Development

```bash
pip install pytest && python -m pytest
```

The decision logic (`g30/brain.py`) is pure and fully tested without a robot.
