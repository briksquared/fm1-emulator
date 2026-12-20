<div align="center">

# FM-1 Emulator

Browse through firmwares until you find one you like the most and then flash it. This is also an offline desktop emulator for the **M-VAVE FM-1** and **SMK-37**. Run FM-1 and SMK-37 firmware with no hardware:
choose a firmware, press **Start**, and play with your M-Vave, computer keyboard, mouse, or a MIDI controller.

[![Release](https://img.shields.io/github/v/release/briksquared/fm1-emulator?label=release&style=flat)](https://github.com/briksquared/fm1-emulator/releases/latest)
[![Release date](https://img.shields.io/github/release-date/briksquared/fm1-emulator?style=flat)](https://github.com/briksquared/fm1-emulator/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/briksquared/fm1-emulator/total?label=downloads&style=flat)](https://github.com/briksquared/fm1-emulator/releases)
[![License](https://img.shields.io/github/license/briksquared/fm1-emulator?style=flat)](LICENSE)
![Platforms](https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-informational?style=flat)
[![Release build](https://img.shields.io/github/actions/workflow/status/briksquared/fm1-emulator/release.yml?label=release%20build&style=flat)](https://github.com/briksquared/fm1-emulator/actions/workflows/release.yml)
[![Pages](https://img.shields.io/github/actions/workflow/status/briksquared/fm1-emulator/pages.yml?label=pages&style=flat)](https://github.com/briksquared/fm1-emulator/actions/workflows/pages.yml)
[![Stars](https://img.shields.io/github/stars/briksquared/fm1-emulator?style=flat)](https://github.com/briksquared/fm1-emulator/stargazers)
[![Forks](https://img.shields.io/github/forks/briksquared/fm1-emulator?style=flat)](https://github.com/briksquared/fm1-emulator/forks)
[![Watchers](https://img.shields.io/github/watchers/briksquared/fm1-emulator?style=flat)](https://github.com/briksquared/fm1-emulator/watchers)
[![Repo size](https://img.shields.io/github/repo-size/briksquared/fm1-emulator?style=flat)](https://github.com/briksquared/fm1-emulator)
[![Last commit](https://img.shields.io/github/last-commit/briksquared/fm1-emulator?style=flat)](https://github.com/briksquared/fm1-emulator/commits/main)
[![Open issues](https://img.shields.io/github/issues/briksquared/fm1-emulator?style=flat)](https://github.com/briksquared/fm1-emulator/issues)

</div>

---

## What it does

**Load firmware**
- 524 open-license firmwares built in, every one boot-checked — search by name, ID, version, author, license, or description
- **Open-source firmwares bundled** - 524 packages, newest first, unique, fully offline
- Drag any `.fwsc` file onto the window to load your own
- Dedicated SMK-37 page for the 37-key M-VAVE keyboard
- Update radar finds newly published open-license packages; downloads only the ones you pick
- Two M-VAVE factory stock images (FM-1 and SMK-37 Elite) bundled for restoring a device to stock

**Test firmware**
- Runs firmware purely in software — it cannot harm your computer or your device
- Boot-health warnings flag firmwares that halt, stay silent, or show a blank screen
- Play with your computer keyboard, mouse, or USB MIDI; Bluetooth/USB MIDI link to a paired FM-1
- Focus Mode enlarges the LCD to fit the window; session export/import for UI preferences
- Patch bay with generative modules, presets, grooves, and moving cables
- 8 themes, panel colours, decals, and stickers

**Troubleshoot & recover**
- Firmware recovery on Windows: backup, restore, reinstall
- Safer flashing: warns before writing to a device in update mode or an unverified board
- Guides: [Installation & first run](docs/Installation.md) · [Troubleshooting](docs/Troubleshooting.md) · [Firmware](docs/Firmware.md) · [Hardware flashing & recovery](docs/Recovery.md)

## Download

Get the latest build from the [Releases](https://github.com/briksquared/fm1-emulator/releases/latest) page.

| OS | File |
| --- | --- |
| **Windows** | `FM-1-Emulator-Setup-*.exe` (installer) or `*-portable.exe` (no install) |
| **macOS** | `*-arm64.dmg` (Apple Silicon) · `*-x64.dmg` (Intel) |
| **Linux** | `*.AppImage` or `*.deb` |

The builds aren't code-signed, so your OS shows a one-time warning on first launch — [Installation & first run](docs/Installation.md) has the per-platform steps.

**Downloads of the latest release, by file:**

![Windows Setup downloads](https://img.shields.io/github/downloads/briksquared/fm1-emulator/v1.1.7/FM-1-Emulator-Setup-1.1.7.exe?label=Windows%20Setup&style=flat)
![Windows Portable downloads](https://img.shields.io/github/downloads/briksquared/fm1-emulator/v1.1.7/FM-1-Emulator-1.1.7-portable.exe?label=Windows%20Portable&style=flat)
![macOS Apple Silicon downloads](https://img.shields.io/github/downloads/briksquared/fm1-emulator/v1.1.7/FM-1-Emulator-1.1.7-arm64.dmg?label=macOS%20Apple%20Silicon&style=flat)
![macOS Intel downloads](https://img.shields.io/github/downloads/briksquared/fm1-emulator/v1.1.7/FM-1-Emulator-1.1.7-x64.dmg?label=macOS%20Intel&style=flat)
![Linux AppImage downloads](https://img.shields.io/github/downloads/briksquared/fm1-emulator/v1.1.7/FM-1-Emulator-1.1.7-x86_64.AppImage?label=Linux%20AppImage&style=flat)
![Linux deb downloads](https://img.shields.io/github/downloads/briksquared/fm1-emulator/v1.1.7/FM-1-Emulator-1.1.7-amd64.deb?label=Linux%20.deb&style=flat)

<p align="center">
  <img src="docs/hero.jpg?v=2026-12-11" alt="FM-1 Emulator — AURORA" width="760">
</p>

## Colours

<p align="center">
  <img src="docs/screenshots/01-midnight.png?v=2026-12-11" alt="Midnight — AURORA" width="48%">
  <img src="docs/screenshots/02-graphite.png?v=2026-12-11" alt="Graphite — JIANT FM" width="48%">
</p>
<p align="center">
  <img src="docs/screenshots/03-cobalt.png?v=2026-12-11" alt="Cobalt — SIDOU" width="48%">
  <img src="docs/screenshots/04-emerald.png?v=2026-12-11" alt="Emerald — Melodee" width="48%">
</p>
<p align="center">
  <img src="docs/screenshots/05-crimson.png?v=2026-12-11" alt="Crimson — Bigorna" width="48%">
  <img src="docs/screenshots/06-vaporwave.png?v=2026-12-11" alt="Vaporwave — Ravel" width="48%">
</p>
<p align="center">
  <img src="docs/screenshots/07-ice.png?v=2026-12-11" alt="Ice — Cut-A-Dor" width="48%">
  <img src="docs/screenshots/08-paper.png?v=2026-12-11" alt="Paper — Bunker Evolved" width="48%">
</p>

<p align="center">
  <img src="docs/screenshots/09-cobalt-customize.png?v=2026-12-11" alt="Customize" width="48%">
  <img src="docs/screenshots/10-emerald-browser.png?v=2026-12-11" alt="Browser" width="48%">
</p>
<p align="center">
  <img src="docs/screenshots/11-ice-patch-bay.png?v=2026-12-11" alt="Patch bay" width="48%">
  <img src="docs/screenshots/12-vaporwave-keys.png?v=2026-12-11" alt="Keys" width="48%">
</p>
<p align="center">
  <img src="docs/screenshots/13-smk37-black.png" alt="SMK-37 — Black" width="760">
</p>

## Build from source

Requires [Node.js](https://nodejs.org) 18+.

```bash
git clone https://github.com/briksquared/fm1-emulator.git
cd fm1-emulator
npm install
npm start
```

## Safety

The emulator runs firmware in software and cannot harm your computer or your FM-1. Flashing real hardware is the only risk — a real flash can still brick a unit, and you flash at your own risk. See [Hardware flashing & recovery](docs/Recovery.md) and [DISCLAIMER.md](DISCLAIMER.md).

## Credits & license

A fork of [fm1-emu](https://github.com/joakimeriksson/fm1-emu) by Joakim Eriksson (MIT), which provides the Rust→WebAssembly emulation engine. Only firmwares under a clear redistributable open-source license, with a passing boot audit, are bundled — see [THIRD-PARTY.md](THIRD-PARTY.md). [MIT](LICENSE). Unofficial — not affiliated with, authorized by, or endorsed by M-VAVE.
