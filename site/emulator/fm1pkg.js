// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Leo Kuroshita (@kurogedelic), Hügelton Instruments
//
// FM-1 .fwsc packages in the browser: the package identity and the image the
// device reads during an update.

const BLOCKS = 20,
  BLK = 0x30,
  KEEP = 0x2f

// The M-VAVE product families this app understands: the FM-1 and the SMK-37 (Elite / Pro).
// Both are the same JieLi chip with the same 1 MiB flash map, and the install model-guard
// (fm1ota.js) compares the connected unit's reported model against the package's, so a package
// can never be written to the wrong one. This allowlist is the single source of truth for "is
// this a package for a device we support" — it keeps non-M-VAVE junk out, nothing more. Any
// change to the families supported goes here and nowhere else.
export const PRODUCT_RE = /^(?:FM-1|SMK-37 (?:Elite|Pro))_\d{1,10}$/i
// The same, allowing the "ota-" prefix the update loader reports while in update mode. Used by
// the flash journal / log, which may record a loader identity as well as a package product.
export const PRODUCT_RE_OTA = /^(?:ota-)?(?:FM-1|SMK-37 (?:Elite|Pro))_\d{1,10}$/i

// the package identity ("FM-1_904", "SMK-37 Elite_016"): one marker byte after each of the first
// 20 blocks. The model is everything before the final "_<digits>" (fm1ota.js / install use it).
export function productOf(fwsc) {
  if (fwsc.length < BLOCKS * BLK) throw new Error('not an FM-1 package (too short)')
  let s = ''
  for (let i = 0; i < BLOCKS; i++) {
    const m = fwsc[i * BLK + KEEP]
    if (m !== 0x7d) s += String.fromCharCode((m - i - 1) & 0xff)
  }
  if (!PRODUCT_RE.test(s)) throw new Error('not an FM-1 package (invalid product identity)')
  return s
}

// the image the device addresses during an update: the .fwsc without the 20 marker bytes
export function logicalImage(fwsc) {
  const out = new Uint8Array(fwsc.length - BLOCKS)
  for (let i = 0; i < BLOCKS; i++) out.set(fwsc.subarray(i * BLK, i * BLK + KEEP), i * KEEP)
  out.set(fwsc.subarray(BLOCKS * BLK), BLOCKS * KEEP)
  return out
}
