#!/usr/bin/env node
// SMK-37-only catalog merge: fold ci/manual-smk37.json into
// site/emulator/smk37/firmwares.json with the same SHA-256 and product-identity
// gate ci/sync-open-firmwares.mjs applies, without re-syncing the FM-1 catalog
// from the live Hub (so an SMK-only addition never churns the FM-1 set or its
// catalog revision). Existing bundled entries are preserved and re-validated —
// never deleted; entries the Hub tracks that are now bundled drop out of the
// `tracked` list, exactly as in the full sync.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";

const root = resolve(import.meta.dirname, "..");
const site = resolve(root, "site");
const emulator = resolve(site, "emulator");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

function productOf(bytes) {
  if (bytes.length < 960) throw new Error("package is too short");
  let product = "";
  for (let i = 0; i < 20; i++) {
    const marker = bytes[i * 48 + 47];
    if (marker !== 0x7d) product += String.fromCharCode((marker - i - 1) & 255);
  }
  if (!/^(?:FM-1_\d+|SMK-37[ A-Za-z]*_\d+)$/.test(product)) throw new Error(`wrong package identity: ${JSON.stringify(product)}`);
  return product;
}
function inside(base, target) {
  const rel = relative(base, target);
  return rel === "" || (!rel.startsWith(`..${sep}`) && rel !== "..");
}

const smkPath = resolve(emulator, "smk37", "firmwares.json");
const existing = existsSync(smkPath) ? JSON.parse(readFileSync(smkPath, "utf8")) : { firmwares: [], tracked: [] };
const LICENSE_SPDX = new Map([
  ["GNU General Public License v3.0", "GPL-3.0"],
  ["GNU General Public License v2.0", "GPL-2.0"],
  ["MIT License", "MIT"],
  ["Apache License 2.0", "Apache-2.0"],
]);
const fixText = (t) => String(t || "")
  .replace(/â€[\u009d\u201d]/g, "—")
  .replace(/â€[\u009c\u0153]/g, "“")
  .replace(/â€™/g, "’")
  .replace(/â€˜/g, "‘")
  .replace(/Ã©/g, "é");
const SMK_TWINS = {
  "cozy-fm1-games": "cozyfm1games", "fmel-1": "fmel", juicy: "juicy",
  "m-vance-2": "mvance", "polly-smk37": "polly", "stallion-fm1": "stallion",
};
const fm1Ids = new Set(JSON.parse(readFileSync(resolve(emulator, "firmwares.json"), "utf8")).firmwares.map((f) => f.id));

const entries = [], ids = new Set(), hashes = new Set();
function add(entry) {
  const file = resolve(emulator, entry.package);
  if (!inside(site, file) || !existsSync(file)) throw new Error(`${entry.id}: missing SMK package ${entry.package}`);
  const bytes = readFileSync(file);
  const digest = sha256(bytes);
  const product = productOf(bytes);
  if (entry.sha256 && entry.sha256 !== digest) throw new Error(`${entry.id}: SMK package changed since review`);
  if (entry.product && entry.product !== product) throw new Error(`${entry.id}: SMK product identity mismatch`);
  if (ids.has(entry.id)) throw new Error(`duplicate SMK firmware id: ${entry.id}`);
  if (hashes.has(digest)) throw new Error(`duplicate SMK firmware bytes: ${entry.id}`);
  ids.add(entry.id); hashes.add(digest);
  const twin = SMK_TWINS[entry.id];
  entries.push({
    ...entry,
    about: fixText(entry.about),
    license: LICENSE_SPDX.get(entry.license) || entry.license,
    sha256: digest,
    product,
    ...(twin && fm1Ids.has(twin) ? { fm1: twin } : {}),
  });
}
for (const entry of existing.firmwares || []) add(entry);
const manual = JSON.parse(readFileSync(resolve(root, "ci", "manual-smk37.json"), "utf8"));
let added = 0;
for (const entry of manual) {
  if (ids.has(entry.id) || hashes.has(entry.sha256)) {
    console.log(`Skipping reviewed SMK package ${entry.id}: already in the SMK catalog.`);
    continue;
  }
  add(entry);
  added++;
}
const tracked = (existing.tracked || []).filter((t) => !ids.has(t.id));
writeFileSync(smkPath, JSON.stringify({
  note: existing.note || "Public, redistributable SMK-37 packages. Every package is SHA-256 and product-identity checked; `tracked` lists the SMK-37 builds the Firmware Hub follows that are not bundled (the Hub publishes no packages or hashes for them).",
  default: entries.some((e) => e.id === existing.default) ? existing.default : entries[0]?.id,
  firmwares: entries,
  tracked,
}, null, 2) + "\n");
console.log(`SMK-37 catalog: ${entries.length} bundled packages (${added} new), ${tracked.length} tracked-not-bundled.`);
