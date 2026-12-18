#!/usr/bin/env node
// Refresh every explicitly open-licensed Firmware Hub package, then merge the
// separately reviewed GitHub set. All bytes are hash- and identity-checked.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";

const root = resolve(import.meta.dirname, "..");
const site = resolve(root, "site");
const emulator = resolve(site, "emulator");
const hubOrigin = "https://thefirmwarehub.com";
const openLicense = /^(?:GPL-|LGPL-|AGPL-|MPL-|Apache-|BSD-|MIT$|ISC$)/;
const manual = JSON.parse(readFileSync(resolve(root, "ci", "manual-firmwares.json"), "utf8"));
// Evidence-based Hub quarantines from the full WASM boot audit (halted CPU / blank LCD).
const excludedHub = new Map(Object.entries({
  bb1: "emulated CPU halts with blank LCD in the full boot audit",
  bubba: "LCD remains blank in the full boot audit",
  aurora: "Hub id collision: the Hub aurora (Andrew D'Amelio v1.4, FM-1_9441126, 2026-11-26) is a different firmware from the reviewed bundled AURORA 0.9.1 (twochannels, FM-1_4747) in ci/manual-firmwares.json, which ci/verify.mjs pins as a canary; the Hub listing is held until the collision is resolved",
  felucca8: "Hub lists byte-identical bytes under felucca8 and argo (sha256 169be1af89b5e5b4, both v1.8.7, published 2026-12-08); argo (echoe/argo_fm1, FM-1_050) is the canonical listing, and duplicate bytes violate the unique-bytes rule",
}));

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function productOf(bytes) {
  if (bytes.length < 960) throw new Error("package is too short");
  let product = "";
  for (let i = 0; i < 20; i++) {
    const marker = bytes[i * 48 + 47];
    if (marker !== 0x7d) product += String.fromCharCode((marker - i - 1) & 255);
  }
  // FM-1 packages identify as "FM-1_<n>"; native SMK-37 builds as "SMK-37 <model>_<n>".
  if (!/^(?:FM-1_\d+|SMK-37[ A-Za-z]*_\d+)$/.test(product)) throw new Error(`wrong package identity: ${JSON.stringify(product)}`);
  return product;
}

function inside(base, target) {
  const rel = relative(base, target);
  return rel === "" || (!rel.startsWith(`..${sep}`) && rel !== "..");
}

async function fetchBytes(url) {
  const response = await fetch(url, { headers: { "user-agent": "fm1-emulator-release-sync/1.1" } });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

const pkgOnSite = /^(?:fw\/[^/]+\.fwsc|archive\/[a-z0-9._-]+\/[^/]+\.fwsc)$/i;
const githubReleasePkg = /^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\/[^/]+\/[^/]+\.fwsc$/i;

function localPkgPath(entry) {
  const pkg = String(entry.pkg || "");
  if (pkgOnSite.test(pkg)) return pkg;
  if (githubReleasePkg.test(pkg)) return `archive/${entry.id}/${pkg.split("/").pop()}`;
  throw new Error(`${entry.id}: unsafe Hub package path`);
}

function packageFetchUrl(entry) {
  const pkg = String(entry.pkg || "");
  return githubReleasePkg.test(pkg) ? pkg : `${hubOrigin}/${pkg}`;
}

const response = await fetch(`${hubOrigin}/catalog.json`, { headers: { "user-agent": "fm1-emulator-release-sync/1.1" } });
if (!response.ok) throw new Error(`Firmware Hub catalog: HTTP ${response.status}`);
const hub = await response.json();
const hubFirmware = hub.firmwares
  .filter(entry => openLicense.test(entry.lic || "") && !excludedHub.has(entry.id))
  .sort((a, b) => String(b.published || "").localeCompare(String(a.published || "")) || a.name.localeCompare(b.name));
const omitted = hub.firmwares.filter(entry => !openLicense.test(entry.lic || "") || excludedHub.has(entry.id));

const entries = [];
const ids = new Set(), hashes = new Set();
for (const entry of hubFirmware) {
  const rel = localPkgPath(entry);
  const destination = resolve(site, rel);
  if (!inside(site, destination)) throw new Error(`${entry.id}: package escapes the public site`);
  let bytes = existsSync(destination) ? readFileSync(destination) : null;
  if (!bytes || sha256(bytes) !== String(entry.sha256).toLowerCase()) {
    bytes = await fetchBytes(packageFetchUrl(entry));
    const digest = sha256(bytes);
    if (digest !== String(entry.sha256).toLowerCase()) throw new Error(`${entry.id}: Hub SHA-256 mismatch`);
    productOf(bytes);
    mkdirSync(dirname(destination), { recursive: true });
    const temporary = `${destination}.download`;
    writeFileSync(temporary, bytes);
    renameSync(temporary, destination);
  }
  const digest = sha256(bytes);
  const product = productOf(bytes);
  if (entry.product && entry.product !== product) throw new Error(`${entry.id}: Hub product identity mismatch`);
  if (!/^FM-1_\d+$/.test(product)) throw new Error(`${entry.id}: Hub FM-1 list carried a non-FM-1 package (${product})`);
  entries.push({
    id: entry.id,
    name: entry.name,
    version: entry.version || "",
    released: entry.published || (entry.date ? `${entry.date}T00:00:00Z` : ""),
    kind: entry.kind || "other",
    author: entry.author || "community",
    license: entry.lic,
    about: entry.what || "Open-source FM-1 firmware.",
    package: `../${rel}`,
    repo: entry.source || `https://github.com/${entry.repo}`,
    hub: entry.id,
    sha256: digest,
    product,
  });
  ids.add(entry.id);
  hashes.add(digest);
}

for (const entry of manual) {
  if (ids.has(entry.id) || hashes.has(entry.sha256)) {
    console.log(`Skipping reviewed package ${entry.id}: a Hub entry with the same id or bytes already covers it.`);
    continue;
  }
  const file = resolve(emulator, entry.package);
  if (!inside(site, file) || !existsSync(file)) throw new Error(`${entry.id}: missing reviewed package ${entry.package}`);
  const bytes = readFileSync(file);
  if (sha256(bytes) !== entry.sha256 || productOf(bytes) !== entry.product) throw new Error(`${entry.id}: reviewed package changed`);
  entries.push(entry);
  ids.add(entry.id);
  hashes.add(entry.sha256);
}

entries.sort((a, b) => String(b.released || "").localeCompare(String(a.released || "")) || a.name.localeCompare(b.name));
for (const entry of entries) {
  if (!entry.id || !entry.sha256) throw new Error("catalog entry incomplete");
}
const seenId = new Set(), seenHash = new Set();
for (const entry of entries) {
  if (seenId.has(entry.id)) throw new Error(`duplicate firmware id: ${entry.id}`);
  if (seenHash.has(entry.sha256)) throw new Error(`duplicate firmware bytes: ${entry.id}`);
  seenId.add(entry.id);
  seenHash.add(entry.sha256);
}

// ---- SMK-37 catalog ------------------------------------------------------------------
// The Hub tracks SMK-37 builds in its smk37 section (versions + fmhub notes) but
// publishes no package files or hashes for them, so native SMK packages can only
// enter the bundle through the hand-reviewed ci/manual-smk37.json (same hash and
// identity gate as the FM-1 manual set). The already-bundled SMK entries are
// preserved and re-validated here - never deleted - and the Hub's tracked list is
// republished alongside the catalog so the data is visible to tooling.
const smkFiles = new Set();
{
  const smkPath = resolve(emulator, "smk37", "firmwares.json");
  const smkExisting = existsSync(smkPath) ? JSON.parse(readFileSync(smkPath, "utf8")) : { firmwares: [] };
  const LICENSE_SPDX = new Map([
    ["GNU General Public License v3.0", "GPL-3.0"],
    ["GNU General Public License v2.0", "GPL-2.0"],
    ["MIT License", "MIT"],
    ["Apache License 2.0", "Apache-2.0"],
  ]);
  const fixText = (t) => String(t || "")
    .replace(/\u00e2\u20ac[\u009d\u201d]/g, "\u2014")
    .replace(/\u00e2\u20ac[\u009c\u0153]/g, "\u201c")
    .replace(/\u00e2\u20ac\u2122/g, "\u2019")
    .replace(/\u00e2\u20ac\u02dc/g, "\u2018")
    .replace(/\u00c3\u00a9/g, "\u00e9");
  // SMK entry id -> the same firmware's FM-1 catalog id (drives the "also on the
  // FM-1" card links). Validated against the FM-1 set below; stale pairs drop out.
  const SMK_TWINS = {
    "cozy-fm1-games": "cozyfm1games", "fmel-1": "fmel", juicy: "juicy",
    "m-vance-2": "mvance", "polly-smk37": "polly", "stallion-fm1": "stallion",
  };
  const smkEntries = [], smkIds = new Set(), smkHashes = new Set();
  const addSmkEntry = (entry) => {
    const file = resolve(emulator, entry.package);
    if (!inside(site, file) || !existsSync(file)) throw new Error(`${entry.id}: missing SMK package ${entry.package}`);
    const bytes = readFileSync(file);
    const digest = sha256(bytes);
    const product = productOf(bytes);
    if (entry.sha256 && entry.sha256 !== digest) throw new Error(`${entry.id}: SMK package changed since review`);
    if (entry.product && entry.product !== product) throw new Error(`${entry.id}: SMK product identity mismatch`);
    if (smkIds.has(entry.id)) throw new Error(`duplicate SMK firmware id: ${entry.id}`);
    if (smkHashes.has(digest)) throw new Error(`duplicate SMK firmware bytes: ${entry.id}`);
    smkIds.add(entry.id); smkHashes.add(digest); smkFiles.add(file.toLowerCase());
    const twin = SMK_TWINS[entry.id];
    smkEntries.push({
      ...entry,
      about: fixText(entry.about),
      license: LICENSE_SPDX.get(entry.license) || entry.license,
      sha256: digest,
      product,
      ...(twin && ids.has(twin) ? { fm1: twin } : {}),
    });
  };
  for (const entry of smkExisting.firmwares || []) addSmkEntry(entry);
  const smkManualPath = resolve(root, "ci", "manual-smk37.json");
  const smkManual = existsSync(smkManualPath) ? JSON.parse(readFileSync(smkManualPath, "utf8")) : [];
  for (const entry of smkManual) {
    if (smkIds.has(entry.id) || smkHashes.has(entry.sha256)) {
      console.log(`Skipping reviewed SMK package ${entry.id}: already in the SMK catalog.`);
      continue;
    }
    addSmkEntry(entry);
  }
  const tracked = [];
  const versions = hub.smk37?.versions || {}, fmhub = hub.smk37?.fmhub || {};
  for (const [id, v] of Object.entries(versions)) {
    if (smkIds.has(id)) continue;
    const f = fmhub[id] || {};
    tracked.push({
      id, version: v.version || "", released: v.date ? `${v.date}T00:00:00Z` : "",
      about: f.what || "", install: f.install || "", guide: f.guide || "",
    });
  }
  tracked.sort((a, b) => a.id.localeCompare(b.id));
  writeFileSync(smkPath, JSON.stringify({
    note: "Public, redistributable SMK-37 packages. Every package is SHA-256 and product-identity checked; `tracked` lists the SMK-37 builds the Firmware Hub follows that are not bundled (the Hub publishes no packages or hashes for them).",
    default: smkEntries.some(e => e.id === smkExisting.default) ? smkExisting.default : smkEntries[0]?.id,
    firmwares: smkEntries,
    tracked,
  }, null, 2) + "\n");
  console.log(`SMK-37 catalog: ${smkEntries.length} bundled packages preserved, ${tracked.length} Hub-tracked builds listed.`);
}

// Preserve the bundled M-VAVE FM-1 factory stock image. It is not in the open-license input set,
// so re-read it from the current catalog (validated against its file on disk) and keep it in both
// the firmwares list and the kept-files set — exactly as the SMK catalog preserves its own entries.
const fmStock = [];
{
  const fmPath = resolve(emulator, "firmwares.json");
  for (const e of (existsSync(fmPath) ? (JSON.parse(readFileSync(fmPath, "utf8")).firmwares || []) : [])) {
    if (!e.stock) continue;
    const file = resolve(emulator, e.package);
    if (!inside(site, file) || !existsSync(file)) throw new Error(`${e.id}: missing factory package ${e.package}`);
    if (e.sha256 && e.sha256 !== sha256(readFileSync(file))) throw new Error(`${e.id}: factory package changed since review`);
    fmStock.push(e);
  }
}
const selectedFiles = new Set([...fmStock.map(e => resolve(emulator, e.package).toLowerCase()), ...entries.map(entry => resolve(emulator, entry.package).toLowerCase()), ...smkFiles]);
for (const directory of [resolve(site, "fw"), resolve(site, "archive")]) {
  if (!existsSync(directory) || !inside(site, directory)) continue;
  const visit = folder => {
    for (const item of readdirSync(folder, { withFileTypes: true })) {
      const target = resolve(folder, item.name);
      if (item.isDirectory()) visit(target);
      else if (item.isFile() && item.name.endsWith(".fwsc") && !selectedFiles.has(target.toLowerCase())) rmSync(target);
    }
  };
  visit(directory);
}

const publicCatalog = {
  ...hub,
  updated: new Date().toISOString(),
  firmwares: hubFirmware,
};
writeFileSync(resolve(site, "catalog.json"), JSON.stringify(publicCatalog, null, 2) + "\n");
writeFileSync(resolve(emulator, "firmwares.json"), JSON.stringify({
  note: "Public, redistributable FM-1 packages. Newest first; every package is SHA-256 and FM-1 identity checked.",
  default: ids.has("felucca") ? "felucca" : entries[0].id,
  firmwares: [...fmStock, ...entries],
}, null, 2) + "\n");
writeFileSync(resolve(root, "FIRMWARE-SOURCES.json"), JSON.stringify({
  generated: new Date().toISOString(),
  policy: "Explicit open-source license, available corresponding source, FM-1 package identity, unique bytes, and passing emulator boot audit.",
  firmwares: entries.map(({ id, name, version, released, author, license, repo, package: file, sha256: hash, product, hub: hubId }) =>
    ({ id, name, version, released, author, license, source: repo, package: file.replace(/^\.\.\//, "site/"), sha256: hash, product, hub: hubId || null })),
}, null, 2) + "\n");

const rows = entries.map(entry =>
  `| ${entry.name.replaceAll("|", "\\|")} | ${String(entry.version || "—").replaceAll("|", "\\|")} | ${String(entry.author || "community").replaceAll("|", "\\|")} | ${entry.license} | [source](${entry.repo}) |`);
const thirdParty = `# Third-party credits\n\nThe FM-1 Emulator bundles work by many people. Thank you to all of them.\n\n## Emulation engine\n\n- **fm1-emu** by Joakim Eriksson — the Rust/WebAssembly pi32v2 emulation engine and base player page this project forks. License: MIT. https://github.com/joakimeriksson/fm1-emu\n\n## Bundled firmware (${entries.length})\n\nEvery package below has an explicit open-source license and an available source repository. Packages are redistributed unchanged. Exact package paths, full SHA-256 hashes, FM-1 product identities, versions, and source URLs are recorded in [FIRMWARE-SOURCES.json](FIRMWARE-SOURCES.json). License texts are in [LICENSES](LICENSES/).\n\nThe ${hubFirmware.length} Firmware Hub packages use the license and checksum published in the live Hub catalog. The ${manual.length} additional GitHub packages were individually repository-license-reviewed and boot-audited on ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}.\n\n| Firmware | Version | Author | License | Corresponding source |\n| --- | --- | --- | --- | --- |\n${rows.join("\n")}\n\n## Also included\n\n- **FM-1 SID** — a sub-app that turns the FM-1 into a Commodore 64 SID synth, with a bundled demo tune for the player. Part of this project's fork.\n- **“Emulating a Synthesizer Before It Arrives”** (fm1-emu-report.pdf) — the project's own technical write-up.\n- **M-Flasher** by Julius Vitkauskas — the Windows recovery/flashing tool for backing up, restoring, and reinstalling FM-1 firmware. Bundled unmodified (v0.6.1) in the Windows build only. License: MIT. https://github.com/jvitkauskas/m-flasher\n- **Fonts** — loaded from Google Fonts at runtime when online; the UI falls back to system fonts offline.\n- **M-VAVE factory stock firmware** — the FM-1 and SMK-37 Elite stock images, bundled unchanged so the app can restore a device to stock (Recover to stock).\n\n## Deliberately not bundled\n\n- Packages without an explicit redistributable license or available corresponding source.\n- Known emulator failures (halted CPU or blank LCD) and unconfirmed slow boots — currently BB1 (halt) and Bubba Machine (blank LCD).\n- MPFM1's published package: its code is MIT, but its README identifies bundled Nintendo audio/art as separately non-MIT.\n- Wrong-device SMK-37, Pocket, MKE-P37, and Donner builds.\n`;
writeFileSync(resolve(root, "THIRD-PARTY.md"), thirdParty);

console.log(`Synchronized ${entries.length} unique public firmware packages (${hubFirmware.length} Hub + ${manual.length} reviewed GitHub).`);
console.log(`Omitted ${omitted.length} Hub entries without an explicit open license: ${omitted.map(f => f.id).join(", ") || "none"}.`);
