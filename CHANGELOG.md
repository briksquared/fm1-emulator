# Changelog

## 1.1.5 — 2026-12-11 (unreleased)

- Layout correction: both pages use the original FM-1 sidebar layout — machine in the center,
  panels in the left and right sidebars. The SMK-37's under-deck band is removed (its panels
  moved up into sidebars) and the FM-1 page's brief under-deck band is reverted. Install /
  flash lives in the right sidebar on both pages; Recovery and help opens as a wide sheet
  instead of a tall scrolling panel.
- Counts agree: the library blurb now counts what the page offers on this platform, matching
  the picker and the cards. The catalog ships 524 FM-1 packages; on Windows the USB blocklist
  (the FM-1_961 identity, blocked for masif-fm1's documented Windows USB failure) also holds
  back fomajam and trireme-fm1, which share that identity — so Windows shows 522.
- Radar hardening: every internal remembered-find check now passes its device explicitly
  (classifyScan and scanOpenFirmwareUpdates take a device; no scanner call leans on the
  pageDevice() default), with a verify guard against regressions.
- Release CI: the SMK-37 boot selftest now asserts the sidebar grammar (band absent, picker
  and radar in the left sidebar, Install in the right sidebar, deck measured between the
  sidebars) instead of the removed under-deck band; the deck boot check is unchanged.
- Deferred (deep-review E14): the pages still load Google Fonts at runtime, so the app is
  not fully offline — offline it degrades to fallback fonts. Bundling the fonts / shipping
  a CSP for true offline behaviour is deferred past this release.

## 1.1.3 — 2026-11-11

- Windows USB recovery guidance and MASIF compatibility filtering.
- Focus and fullscreen buttons on the header next to Flash.
- Focus enlarges the LCD screen well to fit the viewport, not the whole panel.
- Release CI uploads all platform builds in one step; MIDI bridge tests run in verify.

## 1.1.2 — 2026-11-10

- Documented both production flash chips (0x856014 / 0xB36014) in recovery help.
- Patch bay with generative modules, presets, and cable motion.
- Desktop MIDI link to a real FM-1; Focus Mode; shorter Install confirm.
- Themes, wave app icon, open-license catalog cleanup.

## 1.1.1 — 2026-11-09

- Ported the private-app update set into the public tree while keeping the **open-license-only**
  catalog (259 packages). Closed / unlicensed firmwares stay private.
- Fixed Apple Silicon audio noise (issue #1): worker + stream queue (`engine.js` /
  `stream-worklet.js`). Fallback: `?engine=worklet`. Worker JIT on by default (`?jit=0` off).
- Neutral catalog naming (no “Firmware Hub” branding); open-license radar still filters licenses.
- Hide/show every bar and panel (`layout.js`); MIDI/Tape/Scope start folded.
- Compact install / recovery flow, Advanced recovery for M-Flasher only, USB check IPC,
  flash-core troubleshooting.
- Play-assist chain (transpose / chords / arp / scale), command palette, help, themes, scope,
  tuner, MIDI monitor, notes, and related tools.
- Desktop app update check against this public repo’s Releases; Mac ad-hoc codesign unchanged.

## 1.1.0 — 2026-11-09

- Expanded the public offline library from 115 to 259 unique, explicitly open-licensed FM-1 firmware packages.
- Refreshed all catalog packages to their current releases and ordered the library newest to oldest.
- Added AURORA 0.9.1 by twochannels, including its newer-UC25HQ80 flash compatibility update.
- Added an in-app firmware radar that compares the bundled catalog with the live firmware catalog and remembers new releases without downloading them until selected.
- Rebuilt firmware search as a visible all-catalog result list with accent-insensitive matching across names, IDs, versions, authors, licenses, products, and descriptions.
- Defaulted to software rendering on desktop to prevent the full-window black-screen failure after Start.
- Defaulted firmware execution to the stable interpreter; the JIT is now opt-in with `?jit=1`.
- Kept the animation loop alive after a transient detached WebAssembly view instead of freezing the panel.
- Added visible renderer recovery, desktop failure logs, truthful running-firmware identity, and package SHA-256/product checks.
- Added type-101 factory-resource loading so Melodee displays its own resources instead of falling back to another firmware's screen.
- Added a reproducible catalog verifier, exact source/hash manifest, third-party license texts, and release-CI validation.
