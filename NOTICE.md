# Notices

The [MIT License](LICENSE) covers the FM-1 Emulator desktop wrapper and the parts of the web UI
authored for this project. The following third-party components are included under their own terms.

## Based on
A fork of [fm1-emu](https://github.com/joakimeriksson/fm1-emu) by Joakim Eriksson (MIT) — the
Rust→WebAssembly pi32v2 emulation engine and the base player page.

## Bundled firmware
The `.fwsc` files under `site/` are the separate work of their authors, redistributed unchanged
under their own GPL, MPL, MIT, or other stated open-source licenses. Two of them — the FM-1 and
SMK-37 Elite factory stock images — are M-VAVE's own firmware, bundled unchanged so the app can
recover a device to stock. See
[THIRD-PARTY.md](THIRD-PARTY.md) for authors and corresponding source,
[FIRMWARE-SOURCES.json](FIRMWARE-SOURCES.json) for exact package hashes and identities, and
[LICENSES](LICENSES/) for the license texts shipped with the application.

## Bundled tools
**M-Flasher** by Julius Vitkauskas (MIT) is bundled in the Windows build for FM-1 firmware backup,
restore, and recovery.

## Trademarks
"M-VAVE" and "FM-1" are trademarks of their respective owner. This project is an independent,
unofficial emulator and is not affiliated with, authorized by, or endorsed by M-VAVE. See
[DISCLAIMER.md](DISCLAIMER.md).
