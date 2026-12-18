#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { relative, resolve, sep } from "node:path";

const root = resolve(import.meta.dirname, "..");
const site = resolve(root, "site");
const emulator = resolve(site, "emulator");
const json = file => JSON.parse(readFileSync(resolve(root, file), "utf8"));
const text = file => readFileSync(resolve(root, file), "utf8");
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const browserModule = file => import(`data:text/javascript;base64,${readFileSync(file).toString("base64")}`);
const productOf = bytes => {
  assert.ok(bytes.length >= 960, "package has a complete FM-1 header");
  let product = "";
  for (let i = 0; i < 20; i++) {
    const marker = bytes[i * 48 + 47];
    if (marker !== 0x7d) product += String.fromCharCode((marker - i - 1) & 255);
  }
  assert.match(product, /^FM-1_\d+$/, "package has an FM-1 product identity");
  return product;
};
const inside = (base, target) => {
  const rel = relative(base, target);
  return rel === "" || (!rel.startsWith(`..${sep}`) && rel !== "..");
};

const packageJson = json("package.json");
const lock = json("package-lock.json");
const manifest = json("site/emulator/firmwares.json");
const sources = json("FIRMWARE-SOURCES.json");
const catalog = json("site/catalog.json");
const entries = manifest.firmwares;
// Factory recovery images (M-VAVE stock) are a distinct, intentional class: SHA-256 and
// product-identity checked like every package, but proprietary and not GitHub-sourced, so they are
// not in the open-license source manifest and skip the open-license / repo / order checks. The
// exemption is pinned to this explicit allowlist (id + product + exact hash), NOT to a truthy
// `stock` flag — so a non-factory package cannot bypass the licensing checks by claiming stock.
const FACTORY = {
  "stock-fm1-016":         { product: "FM-1_016",         sha256: "d017fb65e70aca97ee29d944470c3515a74581df5c0576bf70de917c7b2b61d5" },
  "stock-smk37-elite-016": { product: "SMK-37 Elite_016", sha256: "b2ee38abfef3ae922e4eecdb8a551e14345300ae6f270265feacd33b6ef99cb6" },
};
const isFactory = e => { const f = FACTORY[e.id]; return !!f && f.sha256 === e.sha256 && f.product === e.product; };
const openEntries = entries.filter(e => !isFactory(e));
assert.equal(packageJson.version, lock.version, "package-lock root version");
assert.equal(packageJson.version, lock.packages[""].version, "package-lock package version");
assert.equal(openEntries.length, sources.firmwares.length, "source manifest count");
assert.ok(entries.length >= 250, "expanded public firmware set");
assert.ok(entries.some(entry => entry.id === manifest.default), "default firmware exists");
assert.ok(catalog.firmwares.length >= 160, "current open-license Hub catalog");

const ids = new Set(), hashes = new Set(), files = new Set();
let previous = "9999";
for (const entry of entries) {
  assert.ok(!ids.has(entry.id), `unique id: ${entry.id}`);
  assert.ok(!hashes.has(entry.sha256), `unique package bytes: ${entry.id}`);
  assert.equal(!!entry.stock, isFactory(entry), `${entry.id}: stock flag matches the factory allowlist`);
  if (!isFactory(entry)) {
    assert.match(entry.license, /^(?:GPL-|LGPL-|AGPL-|MPL-|Apache-|BSD-|MIT$|ISC$)/, `${entry.id}: open license`);
    assert.match(entry.repo, /^https:\/\/github\.com\//, `${entry.id}: source repository`);
    assert.ok(String(entry.released || "") <= previous, `${entry.id}: newest-to-oldest order`);
    previous = String(entry.released || "");
  }
  const file = resolve(emulator, entry.package);
  assert.ok(inside(site, file), `${entry.id}: package remains inside site`);
  assert.ok(existsSync(file), `${entry.id}: package exists`);
  const bytes = readFileSync(file);
  assert.equal(sha256(bytes), entry.sha256, `${entry.id}: SHA-256`);
  assert.equal(productOf(bytes), entry.product, `${entry.id}: product identity`);
  ids.add(entry.id);
  hashes.add(entry.sha256);
  files.add(file.toLowerCase());
}

// The SMK37 page ships its own catalog (site/emulator/smk37/firmwares.json);
// its packages live in the same site/fw pool and are listed there, so they
// count as listed packages for the set check below.
const smk37 = json("site/emulator/smk37/firmwares.json");
{
  const productOfAny = bytes => {
    let product = "";
    for (let i = 0; i < 20; i++) {
      const marker = bytes[i * 48 + 47];
      if (marker !== 0x7d) product += String.fromCharCode((marker - i - 1) & 255);
    }
    return product;
  };
  const smkIds = new Set(), smkHashes = new Set();
  assert.ok(smk37.firmwares.some(entry => entry.id === smk37.default), "SMK37 default firmware exists");
  for (const entry of smk37.firmwares) {
    assert.ok(!smkIds.has(entry.id), `unique SMK37 id: ${entry.id}`);
    assert.ok(!smkHashes.has(entry.sha256), `unique SMK37 package bytes: ${entry.id}`);
    assert.equal(!!entry.stock, isFactory(entry), `${entry.id}: SMK37 stock flag matches the factory allowlist`);
    if (!isFactory(entry)) {
      assert.match(entry.license, /^(?:GPL-|LGPL-|AGPL-|MPL-|Apache-|BSD-|MIT$|ISC$)/, `${entry.id}: SMK37 open license (SPDX)`);
      assert.match(entry.repo, /^https:\/\/github\.com\//, `${entry.id}: SMK37 source repository`);
    }
    assert.match(entry.sha256 || "", /^[a-f0-9]{64}$/, `${entry.id}: SMK37 SHA-256 recorded`);
    const file = resolve(emulator, entry.package);
    assert.ok(inside(site, file), `${entry.id}: SMK37 package remains inside site`);
    assert.ok(existsSync(file), `${entry.id}: SMK37 package exists`);
    const bytes = readFileSync(file);
    assert.equal(sha256(bytes), entry.sha256, `${entry.id}: SMK37 SHA-256`);
    assert.equal(productOfAny(bytes), entry.product, `${entry.id}: SMK37 product identity`);
    assert.match(entry.product || "", /^(?:FM-1_\d+|SMK-37[ A-Za-z]*_\d+)$/, `${entry.id}: SMK37 product shape`);
    smkIds.add(entry.id);
    smkHashes.add(entry.sha256);
    files.add(file.toLowerCase());
  }
}

const diskPackages = [];
for (const directory of [resolve(site, "fw"), resolve(site, "archive")]) {
  const visit = folder => {
    if (!existsSync(folder)) return;
    for (const item of readdirSync(folder, { withFileTypes: true })) {
      const target = resolve(folder, item.name);
      if (item.isDirectory()) visit(target);
      else if (item.isFile() && item.name.endsWith(".fwsc")) diskPackages.push(target.toLowerCase());
    }
  };
  visit(directory);
}
assert.deepEqual(new Set(diskPackages), files, "no stale or unlisted .fwsc packages");
const windowsUsbBlock = json("ci/windows-usb-blocklist.json").packages || {};
for (const excluded of ["modfm1", "fm1-operator", "fm1-doom", "core-fm1", "fm1-neverhood", "ketch", "mpfm1", "vesper", "emb", "bb1", "bubba", ...Object.keys(windowsUsbBlock)])
  assert.ok(!ids.has(excluded), `excluded unsafe/unverified package: ${excluded}`);
assert.equal(
  JSON.stringify(json("site/emulator/windows-usb-blocklist.json")),
  JSON.stringify(json("ci/windows-usb-blocklist.json")),
  "site and ci Windows USB blocklists stay in sync",
);
assert.ok(existsSync(resolve(emulator, "windows-usb-policy.js")), "Windows USB policy module is shipped");
assert.match(text("site/emulator/install.js"), /windows-usb-policy\.js/, "install uses centralized Windows USB policy");
assert.match(text("site/emulator/main.js"), /filterFirmwaresForPlatform/, "emulator catalog filters blocked firmware on Windows");
assert.match(text("site/emulator/extras.js"), /!o\.hidden\s*&&\s*!o\.disabled/, "Random only picks enabled, platform-safe firmware options");
assert.match(text("site/emulator/gallery.js"), /fws\.filter\(matches\)/, "gallery Random only picks from the filtered platform catalog");
assert.match(text("main.js"), /staleDriver/, "desktop USB check detects stale driver without MIDI");
assert.match(text("main.js"), /-Quick/, "USB repair supports quick stale-driver purge");
assert.match(text("package.json"), /repair-fm1-usb\.ps1/, "Windows build bundles USB repair script");

const host = text("main.js");
const page = text("site/emulator/main.js");
const worklet = text("site/emulator/worklet.js");
assert.match(host, /FM1_SOFTWARE_RENDERING === "1"/, "software rendering is opt-in");
assert.match(host, /app\.disableHardwareAcceleration\(\)/, "software-rendering switch");
assert.match(page, /defaultMhz.*FM1Desktop.*240/, "desktop defaults to hardware FM-1 clock");
assert.match(page, /STREAM_PREFILL_DESKTOP/, "desktop uses a deeper audio queue");
assert.match(host, /render-process-gone/, "renderer recovery hook");
assert.match(host, /showRecovery/, "visible renderer recovery page");
// Worker engine (default): JIT on, queue absorbs compiles. Audio-thread fallback
// (?engine=worklet): interpreter default, ?jit=1 opts in. Fixes Mac Apple Silicon
// "noise instead of sound" underruns (issue #1).
assert.match(page, /async function ensurePlaying/, "firmware picks start audio and boot");
assert.match(page, /sessionLive\(\).*ensurePlaying/, "firmware change auto-plays only after Start");
assert.match(page, /from "\.\/session-play\.js/, "session-play module wires Start-once flow");
assert.match(text("site/emulator/index.html"), /fm1-session/, "session hides Start before JS loads");
assert.match(page, /jitEnabled/, "JIT policy module wires worker defaults");
assert.ok(existsSync(resolve(emulator, "jit-policy.js")), "jit policy module is shipped");
assert.match(text("site/emulator/worklet.js"), /m\.jitMax/, "desktop can raise JIT compile budget");
assert.match(host, /powerSaveBlocker/, "desktop blocks OS sleep while audio runs");
assert.match(text("preload.js"), /setPowerActive/, "renderer can hold power save off");
assert.match(page, /stream-worklet\.js/, "threaded audio reader is wired");
assert.match(page, /new Worker\("engine\.js/, "emulator runs off the audio thread by default");
assert.ok(existsSync(resolve(emulator, "engine.js")), "engine.js is shipped");
assert.ok(existsSync(resolve(emulator, "stream-worklet.js")), "stream-worklet.js is shipped");
assert.ok(existsSync(resolve(emulator, "layout.js")), "hide/show layout is shipped");
assert.ok(existsSync(resolve(emulator, "flash-core.js")), "install recovery core is shipped");
assert.ok(existsSync(resolve(emulator, "flash-vault.js")), "package vault for resume/rollback is shipped");
assert.ok(existsSync(resolve(emulator, "install.js")), "install UI is shipped");
assert.ok(existsSync(resolve(root, "ci/fake-fm1.mjs")), "simulated FM-1 for flash tests is shipped");
assert.match(text("site/emulator/flash-core.js"), /pendingRecovery/, "interrupted-install recovery is shipped");
assert.match(text("site/emulator/flash-core.js"), /JOURNAL_STALE_MS/, "stale journal warning is shipped");
assert.match(text("site/emulator/flash-core.js"), /BADREQ_LIMIT/, "bad-request retry limit is shipped");
assert.match(text("site/emulator/install.js"), /createPackageVault/, "install keeps package bytes for recovery");
assert.match(text("site/emulator/install.js"), /fi-checks/, "install requires safety acknowledgements");
assert.match(text("docs/Recovery.md"), /Package vault/, "recovery docs describe the package vault");
assert.match(text("main.js"), /isPeExecutable/, "M-Flasher PE check is shipped");
assert.match(text("main.js"), /usb-check/, "USB check is logged");
assert.match(text("main.js"), /fm1:check-updates/, "app update IPC is wired");
assert.match(text("preload.js"), /checkUpdates/, "app update bridge is exposed");
assert.match(text("updater.js"), /briksquared\/fm1-emulator/, "public updater points at the public repo");
assert.match(text("site/emulator/extras.js"), /app-upd-btn/, "desktop Updates control is injected");
{
  const html = text("site/emulator/index.html");
  const nav = html.match(/<nav class="sitenav"[\s\S]*?<\/nav>/)?.[0] || "";
  const header = html.match(/<header class="site"[\s\S]*?<\/header>/)?.[0] || "";
  assert.ok(nav, "site nav exists");
  assert.doesNotMatch(nav, /href="#firmwares"|href="#guide"|href="#plugin"/, "top nav does not link to hidden sections");
  // Docs lives under More ▾ (site-more), not the empty plugin host nav.
  assert.match(header, /briksquared\/fm1-emulator#readme/, "Docs link remains in the site header");
}
assert.match(text("site/emulator/install.js"), /Keep the visible line short/, "install errors stay compact");
assert.ok(existsSync(resolve(emulator, "catalog-source.js")), "neutral catalog source is shipped");
assert.match(text("site/emulator/index.html"), /layout\.js\?v=\d+/, "layout.js is loaded");
assert.doesNotMatch(text("site/emulator/index.html"), /Firmware Hub|thefirmwarehub/i, "page must not brand the Firmware Hub");
assert.match(page, /finally\s*{\s*requestAnimationFrame\(draw\)/, "render loop survives a bad frame");
assert.match(worklet, /m\.jit === true \? 1 : 0/, "worklet cannot silently re-enable JIT");
assert.match(worklet, /applyPackageResources\(x, m\.package\)/, "type-101 package resources applied");
assert.match(host, /fm1:usb-check/, "desktop USB check IPC is wired");
assert.match(host, /require\("\.\/updater"\)/, "app update check is wired");
assert.ok(existsSync(resolve(root, "updater.js")), "updater.js is shipped");

const { packageResources } = await browserModule(resolve(emulator, "package-resources.js"));
const melodee = entries.find(entry => entry.id === "melodee");
assert.ok(melodee, "Melodee is bundled");
assert.ok(packageResources(readFileSync(resolve(emulator, melodee.package)))?.data.length > 0, "Melodee type-101 resource is decoded");
const felucca = entries.find(entry => entry.id === "felucca");
assert.equal(packageResources(readFileSync(resolve(emulator, felucca.package))), null, "ordinary packages do not invent resources");

const { fromHub, mergeCatalog, scanOpenFirmwareUpdates, classifyScan } = await browserModule(resolve(emulator, "catalog-updates.js"));
const liveExample = {
  id: "test-open", name: "Test Open", version: "2.0", published: "2026-11-09T12:00:00Z",
  kind: "synth", author: "tester", lic: "GPL-3.0", what: "Test entry", pkg: "fw/test-open-2.0.fwsc",
  sha256: "a".repeat(64), product: "FM-1_123", source: "https://github.com/example/test-open/tree/v2.0",
};
assert.equal(fromHub({ ...liveExample, lic: "" }), null, "scanner rejects a missing license");
assert.equal(fromHub({ ...liveExample, product: "SMK-37 Pro_900", devices: ["m-vave-smk-37-pro"] }), null, "scanner rejects a native SMK product on the FM-1 page");
assert.equal(fromHub({ ...liveExample, devices: ["m-vave-smk-37-pro"] }), null, "scanner keeps SMK-only finds off the FM-1 page");
assert.equal(fromHub({ ...liveExample, id: "test-smk", product: "SMK-37 Pro_900", devices: ["m-vave-smk-37-pro"] }, "smk37")?.product, "SMK-37 Pro_900", "scanner accepts a native SMK package on the SMK page");
assert.equal(fromHub({ ...liveExample, devices: ["m-vave-fm-1", "m-vave-smk-37-elite"] }, "smk37")?.id, "test-open", "scanner accepts a cross-device FM-1 build on the SMK page");
const converted = fromHub(liveExample);
assert.equal(converted.package, "https://thefirmwarehub.com/fw/test-open-2.0.fwsc", "scanner creates a pinned Hub URL");
const merged = mergeCatalog({ default: "felucca", firmwares: [felucca] }, [converted, { ...converted, id: "bad", package: "https://evil.example/fw/bad.fwsc" }]);
assert.deepEqual(merged.firmwares.map(entry => entry.id), ["test-open", "felucca"], "only safe remembered entries merge");
const scanned = await scanOpenFirmwareUpdates({ firmwares: [felucca] }, { firmwares: [felucca] }, async () => ({ ok: true, json: async () => ({ firmwares: [liveExample, { ...liveExample, id: "closed", lic: "" }] }) }));
assert.deepEqual({ checked: scanned.checked, newCount: scanned.newCount, updateCount: scanned.updateCount, remembered: scanned.remember.length, closedLicense: scanned.closedLicense },
  { checked: 1, newCount: 1, updateCount: 0, remembered: 1, closedLicense: 1 }, "open-source update scan filters and counts releases");
const review = classifyScan(scanned, []);
assert.equal(review.length, 1, "review list has the new open find");
assert.equal(review[0].kind, "new", "new find is marked for review");
assert.ok(existsSync(resolve(emulator, "radar.js")), "radar panel module is shipped");
assert.match(text("site/emulator/index.html"), /firmware-radar-list/, "radar results list is in the page");
assert.match(text("site/emulator/index.html"), /radar-filter-new/, "radar filters are in the page");
assert.match(text("site/emulator/index.html"), /radar-filter-q/, "radar text filter is in the page");
assert.match(text("site/emulator/index.html"), /assist\.js\?v=\d+/, "Play assist panel is loaded");
assert.match(text("site/emulator/assist.js"), /fm1\.assist\.v1/, "Play assist persists its state");
assert.match(text("site/emulator/audition.js"), /STYLES/, "audition has multiple phrase styles");
assert.match(text("site/emulator/midimon.js"), /mon-pause/, "MIDI monitor can pause capture");
assert.match(text("site/emulator/style.css"), /flex-wrap:\s*nowrap/, "key legend stays on one row");
assert.ok(entries.some(entry => entry.id === "aurora" && entry.version === "0.9.1" && entry.product === "FM-1_4747"), "AURORA 0.9.1 is bundled and identified");

assert.ok(existsSync(resolve(emulator, "play-bar.js")), "play-bar toolbar is shipped");
assert.match(text("site/emulator/focus-lcd.js"), /pointer-events:none/, "focus veil does not steal clicks");
assert.match(text("site/emulator/index.html"), /play-bar\.js/, "play-bar is loaded");

const playBarTests = spawnSync(process.execPath, [resolve(root, "ci/play-bar-tests.mjs")], { encoding: "utf8" });
assert.equal(playBarTests.status, 0, `play-bar unit tests failed:\n${playBarTests.stdout}\n${playBarTests.stderr}`);
assert.match(playBarTests.stdout, /PASS: \d+ play-bar tests/, "play-bar unit tests report a pass count");

const midiTests = spawnSync(process.execPath, [resolve(root, "ci/test-midi-bridge.mjs")], { encoding: "utf8" });
assert.equal(midiTests.status, 0, `midi bridge unit tests failed:\n${midiTests.stdout}\n${midiTests.stderr}`);
assert.match(midiTests.stdout, /PASS: \d+ midi-bridge tests/, "midi bridge unit tests report a pass count");
assert.match(text("updater.js"), /release\.draft/, "app update check skips draft GitHub releases");

const radarTests = spawnSync(process.execPath, [resolve(root, "ci/test-radar.mjs")], { encoding: "utf8" });
assert.equal(radarTests.status, 0, `radar unit tests failed:\n${radarTests.stdout}\n${radarTests.stderr}`);
assert.match(radarTests.stdout, /PASS: \d+ radar tests/, "radar unit tests report a pass count");
const flashTests = spawnSync(process.execPath, [resolve(root, "ci/test-flash.mjs")], { encoding: "utf8" });
assert.equal(flashTests.status, 0, `flash unit tests failed:\n${flashTests.stdout}\n${flashTests.stderr}`);
assert.match(flashTests.stdout, /PASS: \d+ flash tests/, "flash unit tests report a pass count");
const perfTests = spawnSync(process.execPath, [resolve(root, "ci/perf-tests.mjs")], { encoding: "utf8" });
assert.equal(perfTests.status, 0, `perf judge unit tests failed:\n${perfTests.stdout}\n${perfTests.stderr}`);
assert.match(perfTests.stdout, /perf tests: \d+ passed/, "perf judge unit tests report a pass count");
const jitTests = spawnSync(process.execPath, [resolve(root, "ci/jit-policy-tests.mjs")], { encoding: "utf8" });
assert.equal(jitTests.status, 0, `jit policy unit tests failed:\n${jitTests.stdout}\n${jitTests.stderr}`);
assert.match(jitTests.stdout, /jit-policy tests: \d+ passed/, "jit policy unit tests report a pass count");
const sessionTests = spawnSync(process.execPath, [resolve(root, "ci/session-play-tests.mjs")], { encoding: "utf8" });
assert.equal(sessionTests.status, 0, `session-play unit tests failed:\n${sessionTests.stdout}\n${sessionTests.stderr}`);
assert.match(sessionTests.stdout, /session-play tests: \d+ passed/, "session-play unit tests report a pass count");
assert.ok(existsSync(resolve(emulator, "session-play.js")), "session-play module is shipped");

const updaterTests = spawnSync(process.execPath, [resolve(root, "ci/updater-tests.mjs")], { encoding: "utf8" });
assert.equal(updaterTests.status, 0, `updater unit tests failed:\n${updaterTests.stdout}\n${updaterTests.stderr}`);
assert.match(updaterTests.stdout, /updater tests: \d+ passed/, "updater unit tests report a pass count");
const themeTests = spawnSync(process.execPath, [resolve(root, "ci/theme-tests.mjs")], { encoding: "utf8" });
assert.equal(themeTests.status, 0, `theme unit tests failed:\n${themeTests.stdout}\n${themeTests.stderr}`);
assert.match(themeTests.stdout, /theme tests: \d+ looks readable/, "theme unit tests report a pass count");
const rollTests = spawnSync(process.execPath, [resolve(root, "ci/pianoroll-tests.mjs")], { encoding: "utf8" });
assert.equal(rollTests.status, 0, `pianoroll unit tests failed:\n${rollTests.stdout}\n${rollTests.stderr}`);
assert.match(rollTests.stdout, /PASS: \d+ pianoroll tests/, "pianoroll unit tests report a pass count");
assert.ok(existsSync(resolve(emulator, "pianoroll.js")), "piano roll module is shipped");

// E3 regression guard: a bare .filter(isSafeRemembered) hands the filter the array index as its
// device argument and silently drops native SMK-37 finds. The device must be passed explicitly.
for (const f of ["site/emulator/main.js", "site/emulator/radar.js"]) {
  assert.ok(!/\.filter\(isSafeRemembered\)/.test(text(f)), `${f}: bare .filter(isSafeRemembered) (E3)`);
}
// Same class, inside the scanner itself: a single-argument isSafeRemembered(...) call falls back
// to the pageDevice() default instead of the device the scan is actually for. Every internal
// call must pass its device explicitly (the pageDevice() default stays only on the exported
// signatures, for Node tests and first-load migration).
assert.ok(!/isSafeRemembered\([A-Za-z_$][\w$.]*\)/.test(text("site/emulator/catalog-updates.js")),
  "catalog-updates.js: single-argument isSafeRemembered call leans on the pageDevice() default");
// Device purity: each page's bundled catalog carries only its own device's package identities.
{
  const smkCat = JSON.parse(text("site/emulator/smk37/firmwares.json"));
  assert.ok(smkCat.firmwares.length > 0 && smkCat.firmwares.every((f) => /^SMK-37[ A-Za-z]*_\d+$/.test(f.product || "")), "SMK-37 catalog is device-pure");
  const fm1Cat = JSON.parse(text("site/emulator/firmwares.json"));
  assert.ok(fm1Cat.firmwares.length > 0 && fm1Cat.firmwares.every((f) => /^FM-1_\d+$/.test(f.product || "")), "FM-1 catalog is device-pure");
}

const readme = text("README.md");
{
  const claims = [...readme.matchAll(/(\d+) open-license firmwares built in/g), ...readme.matchAll(/(\d+) packages, newest first/g)];
  assert.ok(claims.length >= 2 && claims.every(m => Number(m[1]) === openEntries.length), "README firmware count");
}
assert.match(text("THIRD-PARTY.md"), new RegExp(`Bundled firmware \\(${openEntries.length}\\)`), "third-party count");
assert.ok(packageJson.build.files.includes("FIRMWARE-SOURCES.json"), "source manifest included in packaged app");
assert.ok(packageJson.build.files.includes("LICENSES/**/*"), "third-party license texts included in packaged app");
// Link/nav guard: every internal page or asset referenced by the shipped pages must
// exist in site/ - a directory reference resolves to its index.html, exactly like a web
// server (and like the desktop app's fm1: protocol handler). This is the check that
// catches the desktop "SMK-37 not found" class of bug before it ships.
{
  const pages = ["index.html", "emulator/index.html", "emulator/smk37/index.html", "emulator/fm1-sid/index.html"];
  const refs = new Set();
  for (const page of pages) {
    const html = readFileSync(resolve(site, page), "utf8");
    const pageDir = page.includes("/") ? page.slice(0, page.lastIndexOf("/") + 1) : "";
    const baseM = html.match(/<base\s+href="([^"]+)"/i);
    const baseDir = baseM ? new URL(baseM[1], `http://x/${page}`).pathname.slice(1) : pageDir;
    for (const m of html.matchAll(/(?:href|src)="([^"]+)"/gi)) {
      let ref = m[1].trim();
      if (!ref || ref.startsWith("#") || /^(https?:|data:|mailto:|blob:)/i.test(ref)) continue;
      ref = ref.split(/[?#]/)[0];
      if (!ref) continue;
      refs.add(ref.startsWith("/") ? ref.slice(1) : baseDir + ref);
    }
  }
  // Runtime fetches the pages make on load (catalogs, revision pin, wasm, data JSON).
  for (const extra of ["emulator/firmwares.json", "emulator/smk37/firmwares.json",
    "emulator/catalog-revision.txt", "emulator/fm1_web.wasm", "emulator/banks.json",
    "emulator/classify.json", "emulator/boot-health.json"]) refs.add(extra);
  const missing = [];
  for (const ref of refs) {
    let file = resolve(site, decodeURIComponent(ref));
    try { if (statSync(file).isDirectory()) file = resolve(file, "index.html"); } catch { /* missing: reported below */ }
    if (!inside(site, file) || !existsSync(file)) missing.push(ref);
  }
  assert.deepEqual(missing, [], `site link/nav check - referenced but missing from site/: ${missing.join(", ")}`);
  console.log(`link/nav check: ${refs.size} internal references resolve in site/`);
}

console.log(`PASS: ${openEntries.length} open-license FM-1 packages + ${entries.length - openEntries.length} bundled factory image(s); hashes, identities, order, source manifest, patch, and resource loader verified.`);
