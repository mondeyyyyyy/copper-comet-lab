# Handoff: custom control software for Eufy T2250 (RoboVac G30)

Status: research and scoping only. Nothing is built. No design doc has been approved yet.

## Goal (from the user)
- Own desktop app and iPhone app for the Eufy T2250 robot vacuum.
- Reverse engineer the vacuum's control path, add useful features and quality-of-life extras.
- Lightweight. Remove Eufy cloud/analytics dependence ("spyware").
- Visual style: the user's "Harbor Wave" and "Drift" design language.

## Constraints
- The user has **no Mac**, so Xcode and native iOS builds are not possible locally.
- The user does **not have a Raspberry Pi yet**, so any always-on home bridge (a small LAN server the phone talks to) cannot be hosted there for now.

## Findings
- **T2250 is the Eufy RoboVac G30** (base model; T2251 Edge, T2252 Verge, T2253 Hybrid share the series). Sources: [Kmart listing](https://www.kmart.com/eufy-ak-t2250111-eufy-by-anker-robovac-g30/p-A100722506), [Eufy support: G30 differences](https://service.eufy.com/article-description/The-Differences-Between-RoboVac-G30-G30-Edge-G30-Verge-and-G30-Hybrid), [ManualsLib T2250](https://www.manualslib.com/manual/3922355/Eufy-T2250.html).
- Older Eufy RoboVacs are controlled locally over the **Tuya protocol** on the LAN, needing a device ID and a local key. Community projects: [eufy-robovac (npm/GitHub)](https://github.com/apexad/eufy-robovac), [PyRobovac](https://github.com/BnMcG/PyRobovac), [eufy_robovac (HA)](https://github.com/d03n3rfr1tz3/eufy_vacuum), [local-tuya](https://github.com/gpajot/local-tuya). The common way to get the key is `adb logcat` on an Android phone running the Eufy Home app, or a script that reads it from the Eufy account.
- **Not confirmed:** that the G30 specifically uses Tuya local control. Newer Eufy models may use a different protocol. A search result noted the 15C differs from the 11C. Verify this first (packet capture or a working open-source library against the device).
- Eufy's own account/cloud keys are needed once to obtain the local key; after that local control needs no cloud.

## Drift.exe analysis (user-supplied reference for the design)
File: `Drift.exe`, 10,449,408 bytes, sha256 `853855a8b0b6953349e3e40cb9b00da62a4cf83bdde78146aef87f73734f6428`. Static triage only; it was never run.
- Unsigned PE32+ x86-64 Windows GUI app, product "Drift" v0.1.0.
- Built with **Tauri 2.12 (Rust)**: web UI in a webview, with the clipboard-manager plugin. (Read from strings and cargo paths in the binary.)
- The HTML/CSS/JS assets are compressed inside the exe, so **no colours, fonts or layout were recovered**. Extracting them was not attempted.
- "Harbor Wave" is still unidentified.

## Open decisions (the user had not answered)
1. **Local key source:** one-time Eufy-login tool, Android + adb, or user pastes ID and key.
2. **iPhone route (no Mac):** installable Home Screen web app (PWA) is the likely fit, but browsers cannot speak Tuya TCP directly, so the phone needs a bridge on the LAN. Without a Pi, the bridge could run on the desktop app (PC must be on) or another always-on machine. Alternative: native app through a cloud build, which still needs a paid Apple developer account.
3. **Design source:** screenshots/links of Drift and Harbor Wave, or let the builder choose a calm harbor-themed style.

## Suggested next steps
1. Get the user's answers to the three decisions above, plus whether the vacuum is on Wi-Fi.
2. Confirm the protocol with one of: a packet capture, the Eufy Android APK, or testing an open-source Tuya library against the vacuum.
3. Suggested architecture (the builder's call, not agreed with the user): a small shared core library for the protocol, a Tauri desktop app (same stack as Drift, lightweight), and a PWA for iPhone that connects to the desktop app over the home network.
4. Candidate features to propose after the protocol is known: scheduling, room/zone cleaning if supported, battery and consumable tracking, cleaning history, quiet hours, local-only operation with no telemetry.
5. Spyware removal scope: the apps will not contact Eufy's cloud. Blocking the vacuum's own outbound calls would be done at the router (needs a list of hosts it contacts, found via packet capture). Firmware changes are out of scope without a firmware file.
6. Follow the brainstorming flow: approaches message, then design doc, approval, then plan.
