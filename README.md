# FM-1 Emulator

An offline desktop emulator for the **M-VAVE FM-1** and **SMK-37**. Run FM-1 and SMK-37 firmware with no hardware: choose a firmware, press **Start**, and play with your keyboard, mouse, or a MIDI controller.

## What it does

**Load firmware**
- 524 open-license firmwares built in, every one boot-checked — search by name, ID, version, author, license, or description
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
