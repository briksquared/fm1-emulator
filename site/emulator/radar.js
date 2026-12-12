// Firmware radar panel: scan → review → apply selected finds. Pending scans live in a
// separate localStorage key until Apply, so a scan never silently changes the running list.
import { scanCatalog, classifyScan, isSafeRemembered, pageDevice, forDevice } from "./catalog-updates.js?v=9";

// Radar state is per device page: a pending FM-1 scan must never render on the SMK
// page (and vice versa), and the two pages keep separate last-scan summaries.
const DEVICE = pageDevice();
const PENDING_KEY = `fm1.firmware-radar.pending.${DEVICE}.v1`;
const LAST_KEY = `fm1.firmware-radar.last.${DEVICE}.v1`;
const LEGACY_PENDING_KEY = "fm1.firmware-radar.pending.v1";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch { return fallback; }
}
function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode / quota */ }
}
function clearKey(key) {
  try { localStorage.removeItem(key); } catch { /* private mode */ }
}

function chip(text, cls = "") {
  return `<span class="${cls}">${esc(text)}</span>`;
}

function rowHtml(row) {
  const e = row.entry;
  const kindLabel = row.kind === "new" ? "new" : row.kind === "update" ? "update" : "kept";
  const version = row.kind === "update"
    ? `${esc(row.fromVersion || row.prior?.version || "?")} → ${esc(e.version || "?")}`
    : esc(e.version || "");
  const hashHint = e.sha256 ? ` · ${esc(e.sha256.slice(0, 8))}…` : "";
  const about = (e.about || "").trim();
  const tags = [
    `<i>${kindLabel}</i>`,
    e.license ? `<i>${esc(e.license)}</i>` : "",
    e.kind ? `<i>${esc(e.kind)}</i>` : "",
    e.author ? `<i>${esc(e.author)}</i>` : "",
    e.product ? `<i>${esc(e.product)}</i>` : "",
  ].filter(Boolean).join("");
  return `<li data-kind="${row.kind}" data-id="${esc(e.id)}">
    <label>
      <input type="checkbox" data-radar-id="${esc(e.id)}" ${row.selected ? "checked" : ""}>
      <span class="radar-body">
        <span class="radar-name" title="${esc(e.name)} (${esc(e.id)})">${esc(e.name)}</span>
        <span class="radar-detail">${version}${e.released ? ` · ${esc(e.released.slice(0, 10))}` : ""}${hashHint}</span>
        ${about ? `<span class="radar-about">${esc(about.slice(0, 140))}${about.length > 140 ? "…" : ""}</span>` : ""}
        <span class="radar-tags">${tags}</span>
      </span>
    </label>
  </li>`;
}

export function wireRadar({
  bundledCatalog,
  radarRemembered,
  radarKey,
  legacyRadarKey,
  sharedRadarKey,
  store,
}) {
  const scan = document.getElementById("firmware-radar-scan");
  const updates = document.getElementById("firmware-radar-updates");
  const apply = document.getElementById("firmware-radar-apply");
  const discard = document.getElementById("firmware-radar-discard");
  const reset = document.getElementById("firmware-radar-reset");
  const status = document.getElementById("firmware-radar-status");
  const list = document.getElementById("firmware-radar-list");
  const filters = document.getElementById("firmware-radar-filters");
  const meta = document.getElementById("firmware-radar-meta");
  const filterNew = document.getElementById("radar-filter-new");
  const filterUpd = document.getElementById("radar-filter-upd");
  const filterKept = document.getElementById("radar-filter-kept");
  const filterQ = document.getElementById("radar-filter-q");
  const selectAll = document.getElementById("radar-select-all");
  const selectNone = document.getElementById("radar-select-none");
  if (!scan || !apply || !reset || !status || !list) return;

  let pending = readJson(PENDING_KEY, null);
  if (!pending) {
    // Adopt this device's rows from a pre-split shared pending scan, if one exists.
    const legacy = readJson(LEGACY_PENDING_KEY, null);
    if (Array.isArray(legacy?.rows)) {
      const mine = legacy.rows.filter((r) => forDevice(r?.entry, DEVICE));
      if (mine.length) { pending = { ...legacy, rows: mine }; writeJson(PENDING_KEY, pending); }
    }
  }
  let rows = Array.isArray(pending?.rows) ? pending.rows : [];

  // E2: firmwares the community tracks for this device but that have no hash-pinned package yet
  // (the bundled catalog's `tracked` list). Shown as reference rows — never selectable, never
  // counted as finds — so the radar is honest about what it can and cannot supply.
  const trackedRows = (Array.isArray(bundledCatalog.tracked) ? bundledCatalog.tracked : [])
    .filter((t) => t && t.id)
    .map((t) => ({ kind: "tracked", entry: t, selected: false }));
  const trackedRowHtml = (row) => {
    const e = row.entry;
    const links = [
      e.guide ? `<a href="${esc(e.guide)}" target="_blank" rel="noopener">Guide</a>` : "",
      e.install ? `<a href="${esc(e.install)}" target="_blank" rel="noopener">Source</a>` : "",
    ].filter(Boolean).join(" · ");
    return `<li class="radar-row radar-tracked">
      <span class="radar-body">
        <span class="radar-line"><b>${esc(e.name || e.id)}</b>${e.version ? ` <span class="radar-ver">${esc(e.version)}</span>` : ""} <span class="radar-kind radar-kind--tracked">tracked</span></span>
        ${e.about ? `<span class="radar-detail">${esc(e.about)}</span>` : ""}
        <span class="radar-detail">Tracked for this device — no verified package yet, so it can't be added from here.${links ? ` ${links}` : ""}</span>
      </span>
    </li>`;
  };

  const idle = () => {
    const last = readJson(LAST_KEY, null);
    const base = radarRemembered.length
      ? `${plural(bundledCatalog.firmwares.length, "firmware")} bundled + ${plural(radarRemembered.length, "find")} in use`
      : `${plural(bundledCatalog.firmwares.length, "open-license firmware")} in this build`;
    const base2 = trackedRows.length
      ? `${base} · ${plural(trackedRows.length, "more firmware")} tracked below (no verified package yet)`
      : base;
    if (!last?.scannedAt) return base2;
    const when = last.scannedAt.slice(0, 16).replace("T", " ");
    return `${base2} · last scan ${when}Z · checked ${last.checked ?? "?"}`;
  };

  const showMeta = (result) => {
    if (!meta) return;
    if (!result) { meta.hidden = true; meta.textContent = ""; return; }
    meta.hidden = false;
    meta.innerHTML = [
      chip(`${result.checked} open`, "ok"),
      chip(`${result.liveTotal} live`),
      result.closedLicense ? chip(`${result.closedLicense} closed skipped`, "warn") : "",
      result.badShape ? chip(`${result.badShape} unreadable skipped`) : "",
      result.noRepo ? chip(`${result.noRepo} no-repo skipped`) : "",
      chip(`${result.newCount} new`, result.newCount ? "ok" : ""),
      chip(`${result.updateCount} updates`, result.updateCount ? "warn" : ""),
      result.kept ? chip(`${result.kept} kept`) : "",
    ].filter(Boolean).join("");
  };

  const visibleKinds = () => ({
    new: !filterNew || filterNew.checked,
    update: !filterUpd || filterUpd.checked,
    kept: !filterKept || filterKept.checked,
  });

  const queryTokens = () => String(filterQ?.value || "").toLowerCase().trim().split(/\s+/).filter(Boolean);
  const rowMatchesQuery = (row) => {
    const toks = queryTokens();
    if (!toks.length) return true;
    const e = row.entry || {};
    const hay = `${e.id || ""} ${e.name || ""} ${e.author || ""} ${e.about || ""} ${e.license || ""} ${e.kind || ""} ${e.product || ""} ${e.version || ""}`.toLowerCase();
    return toks.every((t) => hay.includes(t));
  };

  const renderList = () => {
    const show = visibleKinds();
    const visible = rows.filter((r) => show[r.kind] && rowMatchesQuery(r));
    const visibleTracked = trackedRows.filter((r) => rowMatchesQuery(r));
    const anyRows = rows.length + visibleTracked.length;
    list.hidden = !anyRows;
    filters.hidden = !rows.length;
    if (!anyRows) { list.innerHTML = ""; return; }
    list.innerHTML = (visible.map(rowHtml).join("") + visibleTracked.map(trackedRowHtml).join(""))
      || `<li class="radar-empty"><span class="radar-body"><span class="radar-detail">No rows match these filters.</span></span></li>`;
    const selected = selectedEntries().length;
    apply.hidden = !rows.length;
    apply.textContent = selected ? `Add ${plural(selected, "selected find")}` : "Select finds to add";
    apply.disabled = selected === 0;
    if (discard) discard.hidden = !rows.length;
  };

  const selectedEntries = () => {
    const on = new Set([...list.querySelectorAll("input[data-radar-id]:checked")].map((el) => el.dataset.radarId));
    // Keep selection state on the row objects too (filters may hide nodes).
    for (const row of rows) {
      if (list.querySelector(`input[data-radar-id="${CSS.escape(row.entry.id)}"]`)) {
        row.selected = on.has(row.entry.id);
      }
    }
    return rows.filter((r) => r.selected).map((r) => r.entry).filter((e) => isSafeRemembered(e, DEVICE));
  };

  const syncChrome = () => {
    status.dataset.error = "false";
    status.textContent = rows.length
      ? `Review ${plural(rows.length, "result")} below, then add the ones you want. Nothing is in the list until you apply.`
      : idle();
    reset.hidden = !radarRemembered.length;
    if (discard) discard.hidden = !rows.length;
    apply.hidden = !rows.length;
    renderList();
    if (pending?.result) showMeta(pending.result);
    else showMeta(readJson(LAST_KEY, null));
  };

  list.addEventListener("change", (e) => {
    if (!(e.target instanceof HTMLInputElement) || !e.target.dataset.radarId) return;
    const row = rows.find((r) => r.entry.id === e.target.dataset.radarId);
    if (row) row.selected = e.target.checked;
    writeJson(PENDING_KEY, { ...pending, rows });
    renderList();
  });

  for (const el of [filterNew, filterUpd, filterKept]) el?.addEventListener("change", renderList);
  filterQ?.addEventListener("input", renderList);
  selectAll?.addEventListener("click", () => {
    const show = visibleKinds();
    for (const row of rows) if (show[row.kind] && rowMatchesQuery(row)) row.selected = true;
    writeJson(PENDING_KEY, { ...pending, rows });
    renderList();
  });
  selectNone?.addEventListener("click", () => {
    const show = visibleKinds();
    for (const row of rows) if (show[row.kind] && rowMatchesQuery(row)) row.selected = false;
    writeJson(PENDING_KEY, { ...pending, rows });
    renderList();
  });

  async function runScan(btn, startLabel) {
    scan.disabled = true;
    if (updates) updates.disabled = true;
    btn.classList.add("scanning");
    apply.hidden = true;
    if (discard) discard.hidden = true;
    status.dataset.error = "false";
    status.textContent = startLabel;
    list.hidden = true;
    try {
      const result = await scanCatalog(bundledCatalog, fetch, { previous: radarRemembered, device: DEVICE });
      rows = classifyScan(result, radarRemembered, { device: DEVICE }).map((row) => {
        if (row.kind === "update" && !row.fromVersion) {
          const base = result.baselines?.get?.(row.entry.id) || result.baselines?.get?.(row.entry.sourceId);
          row.fromVersion = base?.version || row.prior?.version || "";
        }
        return row;
      });
      pending = { result: { ...result, baselines: undefined }, rows, at: result.scannedAt };
      writeJson(PENDING_KEY, pending);
      writeJson(LAST_KEY, {
        scannedAt: result.scannedAt,
        checked: result.checked,
        liveTotal: result.liveTotal,
        closedLicense: result.closedLicense,
        badShape: result.badShape,
        newCount: result.newCount,
        updateCount: result.updateCount,
        kept: result.kept,
      });
      const bits = [];
      if (result.newCount) bits.push(plural(result.newCount, "new firmware"));
      if (result.updateCount) bits.push(plural(result.updateCount, "update"));
      if (result.already) bits.push(`${result.already} already in use`);
      status.textContent = bits.length
        ? `Found ${bits.join(", ")}. Pick what to add — apply does not download packages.`
        : `Up to date against ${plural(result.checked, "open package")}${result.closedLicense ? ` (${result.closedLicense} closed licenses skipped)` : ""}.`;
      showMeta(result);
      renderList();
    } catch (error) {
      status.dataset.error = "true";
      status.textContent = `Firmware scan failed: ${error.message}`;
    } finally {
      scan.disabled = false;
      if (updates) updates.disabled = false;
      btn.classList.remove("scanning");
    }
  }

  scan.addEventListener("click", () => runScan(scan, "Scanning the live open-source catalog…"));
  updates?.addEventListener("click", () => runScan(updates, "Checking the live catalog for newer versions…"));

  apply.addEventListener("click", () => {
    const chosen = selectedEntries();
    if (!chosen.length) {
      status.dataset.error = "true";
      status.textContent = "Select at least one find before adding.";
      return;
    }
    // Only the checked rows become the remembered set (unchecked "kept" finds drop out).
    store(radarKey, JSON.stringify(chosen));
    clearKey(PENDING_KEY);
    clearKey(legacyRadarKey);
    if (sharedRadarKey) clearKey(sharedRadarKey);
    location.reload();
  });

  discard?.addEventListener("click", () => {
    clearKey(PENDING_KEY);
    pending = null;
    rows = [];
    syncChrome();
  });

  reset.addEventListener("click", () => {
    if (!confirm("Clear radar finds and go back to this build’s bundled list? Saved flash is kept.")) return;
    clearKey(radarKey);
    clearKey(legacyRadarKey);
    clearKey(PENDING_KEY);
    if (sharedRadarKey) clearKey(sharedRadarKey);
    location.reload();
  });

  syncChrome();
  scan.disabled = false;
  if (updates) updates.disabled = false;
}
