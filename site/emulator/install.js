// "Install firmware": install a firmware on the real FM-1 over USB-MIDI (desktop app, Chrome or
// Edge), using the community OTA module (foma/Felucca lineage, GPL-3.0), with recovery help for
// an install that stops and for a unit whose screen stays black. Injects a box into the side bar.
import { Updater, isCandidatePort, isKnownOtherGear, isBluetoothMidiPort, familyOf } from "./fm1ota.js?v=17";
import { FlashJournal, deviceJournal, FlashLog, explain, pendingRecovery, troubleshootingText, validatePackage, journalAgeMs, writeSafetyFlags, BADREQ_LIMIT } from "./flash-core.js?v=8";
import { createPackageVault } from "./flash-vault.js?v=2";
import { loadWindowsUsbPolicy, blockedOnWindows, blockReason } from "./windows-usb-policy.js?v=1";
import { mergeCatalog } from "./catalog-updates.js?v=7";

const params = new URLSearchParams(location.search);
// Which device's page this install panel is on: the FM-1 (index.html) or the SMK-37
// (smk37/index.html, <html data-device="smk37">, served with <base href="../">). DEV_NAME is the
// user-facing product word; CATALOG_PREFIX points the catalog fetch at that device's own list.
const SMK = document.documentElement.dataset.device === "smk37";
const DEV_NAME = SMK ? "SMK-37" : "FM-1";
const CATALOG_PREFIX = SMK ? "smk37/" : "";
let cat = { firmwares: [] };
try {
  const rev = await (globalThis.FM1CatalogRevision ? globalThis.FM1CatalogRevision() : Promise.resolve("0"));
  cat = await (await fetch(`${CATALOG_PREFIX}firmwares.json?v=${rev}`)).json();
} catch (e) { console.warn("firmware catalog not loaded:", e); }
// Fold in the radar's remembered finds so the flash/install menus match the emulator's firmware
// list — imported GitHub firmwares are flashable (catalogBytes downloads them via the bridge), and
// without this they only showed in the player's list, not here. main.js runs first and dedupes the
// stored list, so this reads the already-collapsed set. The flashbar in deck.js mirrors #inst-fw.
try {
  // Match the keys main.js actually writes: the per-device radar key first, then the shared and
  // legacy keys it migrates from. (The old device-prefixed names here matched nothing main.js
  // stored, so current radar finds never reached the flash list.)
  const radarKey = `fm1.firmware-radar.${SMK ? "smk37" : "fm1"}.v1`;
  const raw = JSON.parse(localStorage.getItem(radarKey) || localStorage.getItem("fm1.firmware-radar.v1") || localStorage.getItem("fm1.open-source-catalog.v1") || "[]");
  if (Array.isArray(raw) && raw.length) cat = mergeCatalog(cat, raw);
} catch { /* no remembered finds, or private mode */ }
await loadWindowsUsbPolicy();

// prefer the right column (saves / MIDI), falling back to any sidebar on older single-column layouts
const side = document.querySelector(".side.side-right") || document.querySelector(".side.bar") || document.querySelector(".side");
if (side) build(side);

function build(side) {
  const style = document.createElement("style");
  // The flasher wears the app's own theme, driven by the same CSS variables the rest of the UI uses
  // (--amber / --amber-hi recolour live when the user changes the accent in Customize; --card/--well/
  // --rule/--line/--ink/--dim/--green are the shared dark-panel tokens). No hardcoded palette, so it
  // follows every theme change. Connection-state colours stay semantic: green ok, amber-hi update,
  // a fixed warm red for problems (a recoloured accent must not make "not connected" look fine).
  style.textContent = `
    .future-install{position:relative;overflow:hidden;padding:0!important}
    .fi-head{padding:9px 14px 8px;border-bottom:1px solid var(--line);background:linear-gradient(90deg,color-mix(in srgb,var(--amber) 11%,transparent),transparent)}
    .fi-eye{display:flex;align-items:center;gap:7px;font:700 9px 'Space Mono',monospace;letter-spacing:.16em;color:var(--amber-ink, var(--amber))}
    .fi-eye i{width:7px;height:7px;border-radius:50%;background:var(--amber);box-shadow:0 0 10px var(--amber);animation:fiPulse 1.9s ease-in-out infinite}
    .fi-head h2{margin:4px 0 0!important;font:650 15px 'Space Grotesk',sans-serif!important;letter-spacing:.01em;color:var(--ink)}
    .fi-pitch{margin:4px 0 0!important;font:11px/1.35 'Space Grotesk',sans-serif!important;color:var(--dim)!important}
    .fi-core{padding:10px 14px 12px}
    .fi-scope{display:flex;flex-wrap:wrap;align-items:center;gap:6px 9px;min-height:40px;margin:0 0 9px;padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:var(--well);font:10px 'Space Mono',monospace;color:var(--dim)}
    .fi-orb{width:15px;height:15px;flex:0 0 15px;border-radius:50%;border:1px solid var(--line)}
    .fi-connwrap{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 112px;line-height:1.3}
    #inst-state{font:700 11px 'Space Mono',monospace;letter-spacing:.06em;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #inst-conn{font:11px 'Space Grotesk',sans-serif;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .fi-scope button{flex:none;white-space:nowrap}
    #inst-conn-more{width:22px;height:22px;padding:0!important;border-radius:50%!important;font:700 11px 'Space Grotesk',sans-serif!important}
    #inst-conn-more[hidden]{display:none}
    .fi-connhelp{margin:-3px 0 9px!important;padding:7px 9px;border:1px solid var(--line);border-radius:7px;background:var(--well);color:var(--ink)!important;font:11px/1.45 'Space Grotesk',sans-serif!important}
    .fi-connhelp[hidden]{display:none}
    .fi-file{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;margin-top:8px;min-width:0}
    .fi-file button{flex:none;white-space:nowrap;color:var(--ink)!important;border-radius:6px!important;font:10px 'Space Grotesk',sans-serif!important;padding:3px 7px!important;min-height:0;cursor:pointer}
    .fi-file button:hover{filter:brightness(1.1)}
    .fi-fname{flex:1 1 90px;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--dim);font:11px 'Space Grotesk',sans-serif}
    .fi-fname.on{color:var(--ink)}
    #inst-scan{box-shadow:var(--raised,inset 0 1px 0 rgba(255,255,255,.12),0 2px 3px rgba(0,0,0,.45))!important}
    #inst-scan:hover{filter:brightness(1.1)}
    .fi-field{display:grid;gap:6px;margin:8px 0}
    .fi-field{min-width:0}
    .fi-field label{display:flex!important;justify-content:space-between;align-items:center;gap:8px;min-width:0;color:var(--dim)!important;font:10px 'Space Mono',monospace!important;letter-spacing:.07em;text-transform:uppercase}
    .fi-field select{max-width:62%!important;min-width:0!important;flex:0 1 auto!important;border:1px solid var(--line)!important;background:var(--well)!important;color:var(--ink)!important;border-radius:6px!important;font:12px 'Space Grotesk',sans-serif!important}
    .fi-main{width:100%;border:1px solid var(--amber-edge,#6e6e6e)!important;background:linear-gradient(180deg,var(--amber-hi),var(--amber) 55%,var(--amber-lo,#9a9a9a))!important;color:var(--ui-on-accent,#111)!important;border-radius:6px;font:700 10.5px 'Space Grotesk',sans-serif!important;letter-spacing:.02em;min-height:0;padding:5px 8px!important;white-space:normal;line-height:1.25;height:auto;box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -2px 0 rgba(0,0,0,.18),0 2px 4px rgba(0,0,0,.45)!important}
    .fi-main:hover{filter:brightness(1.08)}
    .fi-main:active{transform:translateY(1px);box-shadow:inset 0 2px 4px rgba(0,0,0,.35)!important}
    .fi-confirm{margin-top:6px;padding:7px 8px;border:1px solid var(--amber);border-radius:7px;background:color-mix(in srgb,var(--amber) 13%,var(--card));box-shadow:0 8px 22px rgba(0,0,0,.45)}
    .fi-confirm p{margin:0 0 6px;font-size:10.5px;line-height:1.35;color:var(--ink)}
    .fi-confirm .fi-checks{display:grid;gap:5px;margin:0 0 8px}
    .fi-confirm .fi-checks label{display:flex;gap:7px;align-items:flex-start;font-size:10.5px;line-height:1.35;color:var(--ink);cursor:pointer}
    .fi-confirm .fi-checks input{margin-top:2px;flex:none}
    .fi-confirm-btns{display:grid;grid-template-columns:1fr 1fr;gap:5px}
    .fi-confirm .fi-yes:disabled{opacity:.45;cursor:not-allowed}
    .fi-confirm .fi-yes{border:1px solid var(--amber-edge,#6e6e6e)!important;background:linear-gradient(180deg,var(--amber-hi),var(--amber))!important;color:var(--ui-on-accent,#111)!important;border-radius:6px!important;font:700 10px 'Space Grotesk',sans-serif!important;padding:4px 6px!important;cursor:pointer;box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 2px 3px rgba(0,0,0,.4)!important}
    .fi-confirm .fi-yes:hover{filter:brightness(1.08)}
    .fi-confirm .fi-no{color:var(--ink)!important;border-radius:6px!important;font:10px 'Space Grotesk',sans-serif!important;padding:4px 6px!important;cursor:pointer}
    .fi-confirm .fi-no:hover{filter:brightness(1.1)}
    .fi-subrow{display:grid;grid-template-columns:1fr;gap:4px;margin-top:5px}
    .fi-subrow button,.fi-recov-grid button{color:var(--ink)!important;border-radius:6px!important;font:10px 'Space Grotesk',sans-serif!important;padding:4px 7px;min-height:0;cursor:pointer;min-width:0;white-space:normal;overflow:visible;text-overflow:clip;text-align:center;line-height:1.25;height:auto}
    .fi-subrow button:hover,.fi-recov-grid button:hover{filter:brightness(1.1)}
    .fi-progress{margin-top:10px;display:none}.fi-progress[active]{display:block}
    .fi-progress-track{height:3px;overflow:hidden;background:var(--line);border-radius:2px}
    .fi-progress-track::after{content:'';display:block;width:42%;height:100%;background:linear-gradient(90deg,transparent,var(--amber),transparent);animation:fiSweep 1.05s linear infinite}
    .fi-readout{min-height:16px;max-height:2.6em;margin:5px 0 0!important;color:var(--dim)!important;font:10px/1.3 'Space Mono',monospace!important;
      overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;word-break:break-word}
    .future-install[data-state="ok"] .fi-readout{color:var(--green)!important}
    .future-install[data-state="error"] .fi-readout{color:var(--ui-warn,var(--ink))!important}
    .fi-links{display:flex;justify-content:space-between;gap:9px;margin-top:6px;font:10px 'Space Mono',monospace;color:var(--faint)}
    .fi-links a{color:var(--amber-ink, var(--amber))!important}
    .fi-recovery{border-top:1px solid var(--line);background:rgba(0,0,0,.14)}
    .fi-recovery summary{padding:7px 12px;cursor:pointer;color:var(--ink);font:600 10.5px 'Space Grotesk',sans-serif;letter-spacing:.03em}
    .fi-recovery ol{margin:0;padding:0 18px 13px 29px;color:var(--dim);font-size:10.5px;line-height:1.5}
    .fi-recovery b{color:var(--ink)}
    .fi-recov-title{margin:0;padding:10px 14px 0;color:var(--ink);font:600 11px 'Space Grotesk',sans-serif}
    .fi-recov-grid{display:grid;grid-template-columns:1fr;gap:6px;padding:10px 14px 4px}
    .fi-recov-grid button{text-align:center}
    .fi-before{margin:7px 0 0!important;color:var(--dim)!important;font:10.5px/1.4 'Space Grotesk',sans-serif!important}
    .fi-triage{padding:4px 14px 12px;color:var(--dim);font-size:10.5px;line-height:1.5}
    .fi-triage h3{margin:8px 0 4px;color:var(--ink);font:600 11px 'Space Grotesk',sans-serif}
    .fi-triage .fi-verdict{margin:6px 0;padding:8px 9px;border:1px solid var(--line);border-radius:7px;background:var(--well);color:var(--ink);white-space:pre-line}
    .fi-triage .fi-verdict:empty{display:none}
    .fi-triage ol{padding-left:17px!important;margin:4px 0!important}
    .fi-triage a{color:var(--amber-ink, var(--amber))!important}
    .fi-triage button{color:var(--ink)!important;border-radius:6px!important;font:10px 'Space Grotesk',sans-serif!important;padding:3px 7px;cursor:pointer}
    .fi-triage button:hover,.fi-triage button:focus-visible{filter:brightness(1.1)}
    .future-install button:focus-visible,.future-install summary:focus-visible,.future-install a:focus-visible{outline:2px solid var(--amber);outline-offset:2px}
    .future-install button:disabled{opacity:.55;cursor:default}
    .fi-recov-grid button[hidden]{display:none}
    .fi-subrow.fi-one{grid-template-columns:1fr}
    .fi-adv{margin:4px 14px 12px;border:1px solid var(--line);border-radius:8px;background:var(--well)}
    .fi-adv summary{padding:9px 10px;cursor:pointer;color:var(--ink);font:600 11px 'Space Grotesk',sans-serif}
    .fi-adv-body{padding:0 10px 10px;color:var(--dim);font-size:10.5px;line-height:1.5}
    .fi-adv-body p{margin:6px 0}
    .fi-adv-body b{color:var(--ink)}
    .fi-adv-body a{color:var(--amber-ink, var(--amber))!important}
    .fi-adv-body button{color:var(--ink)!important;border-radius:6px!important;font:10px 'Space Grotesk',sans-serif!important;padding:3px 7px;cursor:pointer;max-width:100%;overflow-wrap:anywhere}
    .fi-adv-body button:hover,.fi-adv-body button:focus-visible{filter:brightness(1.1)}
    .fi-adv-body button[hidden]{display:none}
    @keyframes fiSweep{to{transform:translateX(255%)}}@keyframes fiPulse{50%{opacity:.35;transform:scale(.7)}}
    @media(prefers-reduced-motion:reduce){.future-install *{animation:none!important}}
  `;
  document.head.appendChild(style);
  const box = document.createElement("section");
  box.className = "box install-box future-install";
  box.innerHTML = `
    <div class="fi-head"><div class="fi-eye"><i></i> ${DEV_NAME} FIRMWARE</div><h2>Install firmware</h2><p class="fi-pitch">Install a firmware on your ${DEV_NAME} over USB, and get help if an install stops.</p></div>
    <div class="fi-core"><div class="fi-scope"><span class="fi-orb" id="inst-orb"></span><span class="fi-connwrap"><b id="inst-state">NOT CHECKED</b><span id="inst-conn">Press Check to look for it</span></span><button type="button" id="inst-conn-more" aria-expanded="false" aria-controls="inst-conn-help" aria-label="More about this connection state" title="More about this" hidden>?</button><button type="button" id="inst-usb-fix" hidden aria-label="Repair ${DEV_NAME} USB driver" style="margin-left:auto;align-self:center;background:#4a1a1a;border:1px solid #a04040;color:#ffc8c8;border-radius:6px;font:9.5px 'Space Mono',monospace;letter-spacing:.06em;padding:2px 8px;cursor:pointer">FIX USB</button><button type="button" id="inst-scan" aria-label="Check the ${DEV_NAME} connection" style="margin-left:4px;align-self:center;background:var(--well);border:1px solid var(--line);color:var(--ink);border-radius:6px;font:9.5px 'Space Mono',monospace;letter-spacing:.08em;padding:2px 8px;cursor:pointer">CHECK</button></div>
    <p class="fi-connhelp" id="inst-conn-help" role="note" hidden></p>
    <div class="fi-field"><label>Firmware <select id="inst-fw" aria-label="Firmware to install"></select></label></div>
    <input type="file" id="inst-file" accept=".fwsc" hidden>
    <button type="button" id="inst-flash" class="primary fi-main">Install selected firmware</button>
    <p class="fi-before">USB <b>data</b> cable. Leave it on until it restarts.</p>
    <div class="fi-subrow"><button type="button" id="inst-resume">Finish interrupted install</button><button type="button" id="inst-recover-stock" hidden style="color:#bdf5c8!important;border-color:#2f6b3d!important">Recover to stock</button><button type="button" id="inst-rollback-top" hidden>Roll back</button></div>
    <div class="fi-progress" id="inst-prog" aria-hidden="true"><div class="fi-progress-track"></div></div>
    <button type="button" id="inst-stop" hidden aria-label="Stop the install now" title="Stop now — the ${DEV_NAME} stays safe in update mode and the install can be resumed" style="margin:4px auto;display:block;background:#4a1a1a;border:1px solid #a04040;color:#ffc8c8;border-radius:6px;font:10px 'Space Grotesk',sans-serif;letter-spacing:.04em;padding:5px 16px;cursor:pointer">■ Stop</button>
    <p id="inst-status" class="fi-readout" role="status" aria-live="polite">Pick a firmware, connect the ${DEV_NAME}, then press Install.</p>
    <div class="fi-file"><button type="button" id="inst-upload-link" title="Install a .fwsc firmware file from this computer instead of one from the list">Choose .fwsc…</button><span class="fi-fname" id="inst-file-name">or pick one from the list</span></div></div>
    <div id="inst-recovery" class="fi-recovery">
      <h3 class="fi-recov-title">Recovery and help</h3>
      <div class="fi-recov-grid">
        <button type="button" id="inst-rescan">Check connection again</button>
        <button type="button" id="inst-resume2">Finish interrupted install</button>
        <button type="button" id="inst-rollback" hidden>Roll back to previous firmware</button>
        <button type="button" id="inst-native-recovery">Recovery flash (download mode)</button>
        <button type="button" id="inst-device-lab">Open flash recovery tool</button>
        <button type="button" id="inst-triage-check">Check what is connected</button>
        <button type="button" id="inst-copy">Copy troubleshooting info</button>
      </div>
      <ol>
        <li><b>No flash backup is made.</b> This app cannot read the ${DEV_NAME}. <span class="fi-dlrecovery">Before any first install, use <b>Recovery flash (download mode)</b>, which backs up the whole flash to your Documents first, if you may want today’s firmware or on-device songs.</span></li>
        <li><b>You flash at your own risk.</b> A write can brick the unit. The author of this app is not responsible for a bricked or damaged ${DEV_NAME} or lost songs.</li>
        <li><b>Install stopped?</b> Do not switch the ${DEV_NAME} off. Reconnect and press <b>Check connection again</b>. If it shows update mode, press <b>Finish interrupted install</b>. The exact package bytes are kept on this computer for Finish / Roll back after a reload.</li>
        <li><b>Roll back</b> rewrites the last firmware this app successfully installed on this computer — not a dump of the chip. <span class="fi-dlrecovery">If that package is missing, use <b>Recovery flash (download mode)</b> to write the bundled stock firmware.</span></li>
        <li>Use a direct USB data cable (not charge-only, no hub). Only ${DEV_NAME} packages are accepted; other models are refused before any write.</li>
      </ol>
      <div class="fi-triage" id="inst-triage">
        <h3>Screen black or not found?</h3>
        <p class="fi-verdict" id="inst-triage-result" role="status" aria-live="polite"></p>
        <details id="inst-triage-steps"><summary>If nothing is found: steps, in order</summary>
          <ol>
            <li>Use a cable known to carry data, plugged straight into the computer. Charge the ${DEV_NAME}.</li>
            <li>Leave it switched on for two minutes, then check again. Felucca-family firmware restarts itself into the chip's download mode after repeated failed starts.</li>
            <li>Felucca-family firmware: switch off, hold <b>OCT−</b> and <b>OCT+</b> while switching on, keep holding about 10 seconds, then check again. The screen may stay black.</li>
            <li>Still nothing? Stop here, and do not keep switching it off and on. "Not detected" does not prove the boot area is damaged: a cable, port, battery, Windows driver or a firmware-specific start state can look the same. Installing again cannot reach a unit the computer does not see. <span class="fi-dlrecovery">What other owners have done next is the <b>Recovery flash</b> and <b>Open flash recovery tool</b> buttons above.</span></li>
          </ol>
        </details>
      </div>
    </div>`;
  side.appendChild(box);
  for (const b of box.querySelectorAll(".fi-subrow button,.fi-recov-grid button")) if (!b.title) b.title = b.textContent.trim();

  const sel = box.querySelector("#inst-fw");
  for (const f of cat.firmwares) {
    if (blockedOnWindows(f.id, f.product)) continue;
    sel.add(new Option(`${f.name} ${f.version || ""}`.trim(), f.id));
  }
  const hasOpt = (id) => id && [...sel.options].some((o) => o.value === id);
  const savedInstall = (() => { try { return localStorage.getItem("fm1.install.fw"); } catch { return null; } })();
  const cur = params.get("fw");
  const pick = [savedInstall, cur].find((id) => hasOpt(id)) || sel.options[0]?.value || "";
  if (pick) sel.value = pick;
  sel.addEventListener("change", () => { try { localStorage.setItem("fm1.install.fw", sel.value); } catch { /* private mode */ } });

  // One-way follow: when the left bar / gallery / emulator picks a firmware to play, mirror it
  // here so Install is ready without re-searching. Changing #inst-fw by hand never pushes back
  // to the left — working only on this panel leaves the emulator selection alone.
  let followQuiet = false;
  function resolveFollowId(id) {
    if (!id || id === "local") return "";
    const has = (v) => [...sel.options].some((o) => o.value === v);
    if (has(id)) return id;
    // Catalogs can disagree on ids; fall back to a tight name / id match (no fuzzy substring).
    const norm = (s) => String(s || "").toLowerCase().replace(/[\s_-]+/g, "");
    const want = norm(id);
    const hit = cat.firmwares.find((f) => norm(f.id) === want || norm(f.name) === want);
    return hit && has(hit.id) ? hit.id : "";
  }
  function followEmulator(id) {
    if (busy) return false;
    const next = resolveFollowId(id);
    if (!next || sel.value === next) return !!next;
    followQuiet = true;
    sel.value = next;
    followQuiet = false;
    if (uploaded) { uploaded = null; file.value = ""; showFile(); }
    return true;
  }
  window.FM1Install = { followEmulator, selected: () => sel.value };

  const statusEl = box.querySelector("#inst-status");
  const prog = box.querySelector("#inst-prog");
  const flashBtn = box.querySelector("#inst-flash");
  const resumeBtn = box.querySelector("#inst-resume");
  const stopBtn = box.querySelector("#inst-stop");
  const recoverStockBtn = box.querySelector("#inst-recover-stock");
  const file = box.querySelector("#inst-file");
  let uploaded = null; // {bytes, name}
  let busy = false;
  // Tell the desktop app to lock itself (no quit/close/reload) for the whole duration of a write.
  // Lock the whole app against restart while a write is in flight: tell the main process (it blocks
  // close/quit and swallows reload keys), AND arm a beforeunload handler so a programmatic reload or
  // nav fires will-prevent-unload, which main then blocks. Without the handler that event never fires.
  const lockApp = (on) => {
    try { window.FM1Desktop?.flashBusy?.(on); } catch {}
    try { window.onbeforeunload = on ? ((e) => { e.preventDefault(); return (e.returnValue = "A firmware write is in progress — do not close or reload."); }) : null; } catch {}
  };
  // The updater driving the live flash, so Stop can abort its serve loop. Null when idle.
  let activeUpdater = null;
  // "Recover to stock" writes a bundled factory package chosen by the detected board. recoverTarget
  // holds the chosen catalog id for the doFlash("recover") run. Enabled only when stock is bundled.
  let recoverTarget = null;
  const hasStock = cat.firmwares.some((f) => f.stock);
  if (recoverStockBtn && hasStock) {
    recoverStockBtn.hidden = false;
    recoverStockBtn.title = "Write the official factory firmware for the connected board — the safe way out of a bad or interrupted install. Works even when it is stuck in update mode.";
  }
  // Pick the bundled stock package id for a detected identity. Elite/Pro come from the model word;
  // familyOf() alone collapses both to "SMK-37", so match the sub-model here. null = no bundled stock.
  const stockRecoveryId = (model) => {
    const m = String(model || "");
    let id = null;
    if (!SMK && /^(?:ota-)?FM-1/i.test(m)) id = "stock-fm1-016"; // FM-1: one official V16 for both flash chips
    // Pro ≡ Elite board (same chip/flash); the Elite factory image is the verified recovery for both
    // (a bricked Pro recovers by writing Elite stock). There is no separate, trustworthy Pro image, so
    // Elite, Pro, and an unknown SMK-37 sub-model all recover with the one Elite stock package.
    else if (/\b(?:Elite|Pro)\b/i.test(m)) id = "stock-smk37-elite-016";
    else if (/^(?:ota-)?SMK-37\b/i.test(m)) id = "stock-smk37-elite-016";
    return id && cat.firmwares.find((f) => f.id === id) ? id : null;
  };

  const status = (m) => { statusEl.textContent = m; box.dataset.state = m.startsWith("✓") ? "ok" : (m.startsWith("✗") ? "error" : ""); };

  // In-place confirm under Install. Optional safety checkboxes must all be ticked before Yes enables.
  // Returns true | false | "alt".
  function askConfirm(message, yesLabel, altLabel, checks = []) {
    return new Promise((resolve) => {
      box.querySelector(".fi-confirm")?.remove();
      const c = document.createElement("div");
      c.className = "fi-confirm";
      c.innerHTML = `<p></p><div class="fi-checks"></div><div class="fi-confirm-btns"><button type="button" class="fi-yes"></button><button type="button" class="fi-no">Cancel</button></div>`;
      c.querySelector("p").textContent = message;
      const yes = c.querySelector(".fi-yes");
      yes.textContent = yesLabel || "Install";
      const checksEl = c.querySelector(".fi-checks");
      const boxes = [];
      for (const text of checks) {
        const lab = document.createElement("label");
        const inp = document.createElement("input");
        inp.type = "checkbox";
        lab.append(inp, document.createTextNode(text));
        checksEl.appendChild(lab);
        boxes.push(inp);
      }
      const syncYes = () => { yes.disabled = boxes.some((b) => !b.checked); };
      for (const b of boxes) b.addEventListener("change", syncYes);
      syncYes();
      if (altLabel) {
        const alt = document.createElement("button");
        alt.type = "button"; alt.className = "fi-no fi-alt"; alt.textContent = altLabel;
        alt.style.gridColumn = "1 / -1";
        alt.onclick = () => done("alt");
        c.querySelector(".fi-confirm-btns").appendChild(alt);
      }
      flashBtn.insertAdjacentElement("afterend", c);
      const done = (v) => { c.remove(); document.removeEventListener("keydown", onKey, true); resolve(v); };
      const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); done(false); } };
      yes.onclick = () => { if (!yes.disabled) done(true); };
      c.querySelector(".fi-no").onclick = () => done(false);
      document.addEventListener("keydown", onKey, true);
      c.querySelector(".fi-no").focus();
    });
  }

  // --- live connect / disconnect system ---------------------------------------------------------
  // One shared MIDIAccess; a Scan button and WebMIDI statechange keep a non-destructive view of what
  // is connected, so the user can confirm the FM-1 before flashing. detect() never holds the port.
  const orb = box.querySelector("#inst-orb");
  const stateEl = box.querySelector("#inst-state");
  const connEl = box.querySelector("#inst-conn");
  const scanBtn = box.querySelector("#inst-scan");
  const usbFixBtn = box.querySelector("#inst-usb-fix");
  let midiAccess = null, scanning = false, connTimer = null, lastSeen = null, lastUsb = null;
  let lastDriverBad = false;
  let confirmedName = null, confirmedId = null;   // the FM-1 a SCAN confirmed; the indicator holds while it stays plugged in
  // state: "ok" (green, connected), "update" (blue, in update/download loader), "warn" (amber,
  // not connected / problem), "checking" (neutral). label is the one-word verdict; detail explains.
  const connMore = box.querySelector("#inst-conn-more");
  const connHelp = box.querySelector("#inst-conn-help");
  connMore.onclick = () => { const open = connHelp.hidden; connHelp.hidden = !open; connMore.setAttribute("aria-expanded", String(open)); };
  // label: one word or two; detail: a short line (full text in its tooltip); more: the longer
  // explanation, shown under the indicator with the ? button
  const setConn = (label, detail, state, more) => {
    stateEl.textContent = label;
    connEl.textContent = detail || "";
    connEl.title = more ? `${detail}. ${more}` : (detail || "");
    connHelp.textContent = more || "";
    connMore.hidden = !more;
    if (!more) { connHelp.hidden = true; connMore.setAttribute("aria-expanded", "false"); }
    // Connection colours stay semantic (real green / amber) even when Customize chrome is monochrome
    // gray — stock --green/--ui-warn are washed to gray on purpose for decoration, not for this orb.
    const col = state === "ok" ? "var(--ui-conn-ok, #3dd68c)"
      : state === "update" ? "var(--amber-hi)"
      : state === "warn" ? "var(--ui-conn-warn, #e8a045)"
      : "var(--dim)";
    stateEl.style.color = col;
    orb.style.background = state === "checking" ? "transparent" : col;
    orb.style.boxShadow = state === "checking" ? "none" : `0 0 9px ${col}`;
    orb.style.borderColor = col;
  };
  async function ensureAccess() {
    if (midiAccess) return midiAccess;
    // Prefer the page's already-open SysEx MIDI access so Check does not fight MIDI in/out.
    if (typeof window.FM1MidiAccess === "function") {
      let shared = window.FM1MidiAccess();
      // Main may still be opening — wait so Check shares one SysEx session (never a parallel access).
      if (typeof window.FM1MidiOpen === "function" && (!shared || shared.sysexEnabled === false)) {
        try { await window.FM1MidiOpen(); } catch { /* fall through */ }
        shared = window.FM1MidiAccess();
      }
      if (shared && shared.sysexEnabled !== false) {
        midiAccess = shared;
        const prev = midiAccess.onstatechange;
        midiAccess.onstatechange = (ev) => {
          try { if (typeof prev === "function") prev(ev); } catch { /* ignore */ }
          clearTimeout(connTimer);
          connTimer = setTimeout(() => updatePresence(), 400);
        };
        return midiAccess;
      }
    }
    if (!navigator.requestMIDIAccess) { const e = new Error("USB-MIDI needs a supported browser or the FM-1 Emulator desktop app."); e.code = "midiaccess"; throw e; }
    let a;
    try { a = await navigator.requestMIDIAccess({ sysex: true }); }
    catch (e) {
      const denied = /notallowed|security|denied|permission/i.test(`${(e && e.name) || ""} ${(e && e.message) || ""}`);
      const err = new Error(denied
        ? "USB-MIDI/SysEx access was denied. Allow MIDI for this page (the desktop app grants it automatically), then retry."
        : `Could not obtain USB-MIDI access: ${(e && e.message) || e}`);
      err.code = denied ? "midiperm" : "midiaccess"; throw err;
    }
    midiAccess = a;
    // On connect/disconnect, update the live indicator from the device LIST only — never open/probe
    // a port here. Opening a re-enumerating port (a freshly-flashed unit rebooting) fired statechange
    // repeatedly and glitched the device ~once a second; reading names/states can't. The deep handshake
    // happens only on SCAN / Re-scan (and once after a flash).
    midiAccess.onstatechange = () => {
      clearTimeout(connTimer);
      connTimer = setTimeout(() => updatePresence(), 400);
    };
    return midiAccess;
  }
  // The persistent connection indicator: reflects whether the FM-1 is plugged in, read from the MIDI
  // device list (no port opened). It STAYS on while the device is connected. A known FM-1-named port
  // is green CONNECTED on sight. After Check confirms identity, that green holds with the product id.
  // An unknown-but-plausible port is amber PLUGGED IN (press Check to confirm).
  function updatePresence() {
    if (!midiAccess || scanning || busy) return;   // don't fight an in-progress scan / flash
    const live = [...midiAccess.inputs.values()].filter((i) => i.state === "connected");
    const names = live.map((i) => i.name);
    if (confirmedName && !names.includes(confirmedName)) { confirmedName = confirmedId = null; }  // it was unplugged
    const named = live.find((i) => isCandidatePort(i.name) && !isBluetoothMidiPort(i.name))
      || live.find((i) => isCandidatePort(i.name));
    const plausible = live.find((i) => !isKnownOtherGear(i.name) && !isCandidatePort(i.name));
    if (confirmedName) setConn("CONNECTED", `${confirmedId || confirmedName} · ready`, "ok");
    else if (named) setConn("CONNECTED", `${named.name} · ready`, "ok", `Seen “${named.name}”. Press Check for the firmware identity string.`);
    else if (plausible) setConn("PLUGGED IN", "Press Check to confirm", "update", `Seen: ${plausible.name}. Press Check to confirm it is the ${DEV_NAME}.`);
    else if (live.length === 0) setConn("NOT FOUND", "No USB-MIDI device", "warn", `Use a USB data cable (charge-only cables carry no data) straight into the computer, and switch the ${DEV_NAME} on. Screen black? Open Recovery and help, then Screen black or not found?`);
    else setConn("NOT FOUND", "Only other MIDI gear", "warn", `Seen: ${names.join(", ")}. Connect the ${DEV_NAME} with a USB data cable.`);
  }
  async function windowsUsbDriverHint() {
    lastDriverBad = false;
    if (usbFixBtn) usbFixBtn.hidden = !window.FM1Desktop?.repairFm1Usb;
    if (!window.FM1Desktop?.usbCheck) return "";
    try {
      const u = await window.FM1Desktop.usbCheck();
      lastUsb = u;
      if (!u?.ok || !u.devices?.length) return "";
      const bad = u.devices.filter((d) => d.status && d.status !== "OK");
      const err10 = bad.find((d) => d.problem === 10) || bad[0];
      const hasWinMidi = u.winMidi === true || u.midiInterface === true || (u.winMidiPorts && u.winMidiPorts.length > 0);
      const noMidi = !hasWinMidi;
      if (!bad.length && !noMidi && !u.staleDriver) return "";
      lastDriverBad = noMidi && (bad.length > 0 || u.staleDriver === true);
      if (usbFixBtn) usbFixBtn.hidden = !window.FM1Desktop?.repairFm1Usb || !lastDriverBad;
      const masif = /masif/i.test(err10?.name || "") || u.devices.some((d) => /masif/i.test(d.name || ""));
      if (masif && noMidi) {
        return " MASIF on Windows: USB audio fails (error 10), so Web MIDI never sees the FM-1. This app does not offer MASIF on Windows. Press Fix USB, then install Mutable Dreams or Felucca from the list. To keep MASIF, use its web installer on macOS. USB RESCUE on the unit? Connect USB here and install with audio off.";
      }
      if ((err10 && err10.problem === 10) && noMidi) {
        return " Windows error 10 on “" + (err10.name || "FM-1 USB") + "” — USB audio failed, so MIDI may be missing. Press Fix USB (Administrator), then Check again. If you just replaced MASIF firmware, Windows may still cache the old driver until Fix USB runs.";
      }
      if (u.staleDriver && noMidi) {
        return " Windows sees the FM-1 on USB but no MIDI port — often a stale driver after reflash. Press Fix USB once (Administrator), then Check.";
      }
      const who = bad.map((d) => d.name || d.id).join(", ");
      return ` Windows sees ${who} on USB but its driver is “${(bad[0] && bad[0].status) || "Error"}”, so no MIDI port appears. Press Fix USB (Administrator), then Check again.`;
    } catch { return ""; }
  }
  async function runUsbRepair() {
    if (!window.FM1Desktop?.repairFm1Usb || scanning || busy) return;
    setConn("REPAIRING…", "Fixing USB driver…", "checking", "Approve Administrator if Windows asks.");
    status(`Repairing ${DEV_NAME} USB driver…`);
    const r = await window.FM1Desktop.repairFm1Usb({ quick: false });
    if (!r?.ok) { status(r?.message || "USB repair could not start."); setConn("REPAIR FAILED", r?.message || "Could not start repair", "warn"); return; }
    status(`USB repair ran. Unplug the ${DEV_NAME} for 5 seconds, replug, then press Check.`);
    await new Promise((res) => setTimeout(res, 4000));
    await refreshConn();
  }
  if (usbFixBtn) usbFixBtn.onclick = () => runUsbRepair();
  async function refreshConn() {
    if (scanning || busy) return;              // never scan while a flash is in progress
    scanning = true;
    setConn("CHECKING…", "Reading USB-MIDI…", "checking");
    try {
      await ensureAccess();
      try { window.FM1MidiRelease?.(); } catch {}
      const r = await new Updater(midiAccess).detect();
      // remember a confirmed FM-1 so the live indicator can HOLD "CONNECTED" while it stays plugged in
      if (r.found && !r.inUpdateMode) { confirmedName = r.name; confirmedId = r.id; } else { confirmedName = confirmedId = null; }
      lastSeen = r;
      let drv = r.found ? "" : await windowsUsbDriverHint();
      if (!r.found && lastDriverBad && window.FM1Desktop?.repairFm1Usb) {
        let auto = false;
        try { auto = sessionStorage.getItem("fm1.usbfix") !== "1"; } catch { auto = true; }
        if (auto) {
          try { sessionStorage.setItem("fm1.usbfix", "1"); } catch {}
          setConn("REPAIRING…", "USB driver error — fixing…", "checking");
          const rep = await window.FM1Desktop.repairFm1Usb({ quick: true });
          if (rep?.ok) {
            await new Promise((res) => setTimeout(res, 5000));
            const r2 = await new Updater(midiAccess).detect();
            lastSeen = r2;
            if (r2.found) {
              confirmedName = r2.name; confirmedId = r2.id;
              setConn("CONNECTED", `${r2.id} · ready`, "ok", `On “${r2.name}”. Ready to install.`);
              return;
            }
            drv = await windowsUsbDriverHint();
            Object.assign(r, r2);
          }
        }
      }
      if (r.found && r.inUpdateMode) setConn("UPDATE MODE", "Keep it on · press Finish", "update", `${r.id} is waiting in update mode. Do not switch it off; press Finish interrupted install with the same firmware.`);
      else if (r.found) setConn("CONNECTED", `${r.id} · ready`, "ok", `On “${r.name}”. Ready to install.`);
      else if (r.code === "nomidi") setConn("NOT FOUND", drv ? "USB driver error" : "No USB-MIDI device", "warn", drv || `Use a USB data cable (charge-only cables carry no data) straight into the computer, and switch the ${DEV_NAME} on. Screen black? Open Recovery and help, then Screen black or not found?`);
      else if (r.code === "noport") setConn("NOT FOUND", drv ? "USB driver error" : `${DEV_NAME} not among MIDI devices`, "warn", (drv || `Seen: ${r.ports.join(", ")}. Use a USB data cable straight into the computer, or try another port.`));
      else if (r.code === "busy") setConn("PORT BUSY", "Another app is using it", "warn", "Set MIDI in and MIDI out to Off (under Play from), close DAWs and other MIDI tools, then press Check again. Use USB for flash — not Bluetooth.");
      else setConn("NO ANSWER", `Nothing answered as an ${DEV_NAME}`, "warn", `${drv} Ports checked: ${r.ports.join(", ") || "none"}. Open Recovery and help, then Screen black or not found?`.trim());
    } catch (e) {
      const code = (e && e.code) || "error";
      setConn(code === "midiperm" ? "ACCESS DENIED" : "CHECK FAILED", code === "midiperm" ? "MIDI access was not allowed" : "The check did not finish", "warn", (e && e.message) || String(e));
    } finally {
      scanning = false;
      try { updatePresence(); } catch {}
      if (window.FM1?.running?.()) try { window.FM1MidiRefresh?.(); } catch {}
    }
  }
  scanBtn.onclick = () => { refreshConn(); };

  // Desktop-only: flash recovery tool reaches the chip's ROM download mode (USB disk, not MIDI).
  // It lives only in Advanced recovery and opens only from its one button: no failure, check
  // or reconnect launches it.
  const deviceLab = box.querySelector("#inst-device-lab");
  const advancedEl = box.querySelector("#inst-advanced");
  if (!window.FM1Desktop && deviceLab) { deviceLab.hidden = true; }
  const DL_STEPS = `In the recovery tool window: if the ${DEV_NAME} is running, use DOWNLOAD MODE; with Felucca, SLOOP or Snoop37 running, hold OCT− and OCT+ for 5 s. If Windows offers to format a disk, press Cancel. Back up the whole flash before writing anything.`;
  async function launchMFlasher(lead) {
    if (!window.FM1Desktop) return false;
    flog.add("recovery");
    status(lead || "Opening flash recovery tool… approve Windows if it asks.");
    try {
      const result = await window.FM1Desktop.openFlasher();
      if (result.ok) { status(`Flash recovery tool is open. ${DL_STEPS}`); return true; }
      if (result.download) { status("Flash recovery tool isn’t available. Reinstall the desktop app, or use the recovery buttons below."); return false; }
      status(`✗ ${result.message}`); return false;
    } catch (error) { status(`✗ Could not open flash recovery tool: ${error.message || error}`); return false; }
  }
  if (window.FM1Desktop && deviceLab) {
    deviceLab.onclick = async () => { if (busy) return; deviceLab.disabled = true; try { await launchMFlasher("Opening flash recovery tool… approve Windows if it asks."); } finally { deviceLab.disabled = false; } };
  }
  // Native recovery flash: force download mode + full backup + write + verify, via the bundled
  // engine. The never-again path: a firmware that won't answer the normal installer can still be
  // replaced from the UI, one button, no physical key combo.
  // Force ROM download mode over WebMIDI for the native recovery engine. The bundled engine finds
  // the unit by MIDI PORT name ("FM-1"/"SMK-37"/"Felucca"), but custom firmware renames the port
  // (e.g. "BlessedAudio"), so it reports "no FM-1 found on USB MIDI" and never sends its soft key.
  // WebMIDI enumerates the real name, so we send M-Vave's 6-byte download-mode soft key ourselves,
  // to every plausible output (non-Bluetooth, not known other gear). The SysEx carries M-Vave's
  // manufacturer id, so unrelated gear ignores it. The unit then restarts into ROM download mode,
  // which the engine finds as a raw USB device — no MIDI name match needed.
  async function kickDownloadMode() {
    const SOFT_KEY = [0xF0, 0x22, 0x24, 0x35, 0x7D, 0xF7];
    let access;
    try { access = await ensureAccess(); } catch { return false; }
    const outs = [...access.outputs.values()].filter((o) =>
      o.state !== "disconnected" && !isBluetoothMidiPort(o.name) && !isKnownOtherGear(o.name));
    let sent = 0;
    for (const o of outs) {
      try { await o.open(); o.send(SOFT_KEY); sent++; } catch { /* try the next port */ }
    }
    return sent > 0;
  }
  const nativeRecov = box.querySelector("#inst-native-recovery");
  // Native download-mode recovery spawns a Windows-only engine. Off Windows, hide it — otherwise the
  // renderer would kick the unit into ROM download mode and only then have main refuse, stranding it.
  const nativeRecoveryOk = !!(window.FM1Desktop && window.FM1Desktop.recoveryStart
    && (!window.FM1Desktop.platform || window.FM1Desktop.platform === "win32"));
  if (nativeRecov && !nativeRecoveryOk) nativeRecov.hidden = true;
  // When download-mode recovery isn't available (not the Windows desktop app), hide the help-text
  // references to it so an unsupported platform isn't told to press buttons it can't see.
  if (!nativeRecoveryOk) box.querySelectorAll(".fi-dlrecovery").forEach((e) => { e.hidden = true; });
  if (nativeRecov && nativeRecoveryOk) {
    nativeRecov.onclick = async () => {
      if (busy) return;
      const f = cat.firmwares.find((x) => x.id === sel.value);
      if (!f || !f.package) { status("Pick a firmware from the list first."); return; }
      const label = `${f.name} ${f.version || ""}`.trim();
      const ok = await askConfirm(
        `Recovery-flash “${label}” onto the ${DEV_NAME}. This forces ROM download mode, saves a full flash backup to your Documents, then writes and verifies. Use it when a firmware won't answer the normal installer. A write can still brick the unit.`,
        "Recovery flash", null,
        [`The ${DEV_NAME} is charged, on a USB data cable, no hub.`,
         "A full backup is saved first, then the current firmware is overwritten.",
         "I will not unplug or power it off until it finishes."]);
      if (ok !== true) return;
      busy = true; lockApp(true); nativeRecov.disabled = true;
      let recoveryDone = false;
      try {
        flog.add("recovery");
        status(`Loading ${label}…`);
        const pkg = await catalogBytes(sel.value);
        // Kick the unit into ROM download mode ourselves (handles firmware that renamed its MIDI
        // port) so the engine finds it as a raw USB device; harmless if it was already in download
        // mode or ignores the key — the engine's own download-mode step still runs as a fallback.
        status(`Switching the ${DEV_NAME} to download mode…`);
        try {
          const kicked = await kickDownloadMode();
          // Wait for the unit to re-enumerate as the ROM download device (usbCheck mode "download")
          // so the engine finds it at once; if it never appears, go on anyway and let the engine's
          // own download-mode step report.
          let inDownload = false;
          if (window.FM1Desktop.usbCheck) {
            for (let i = 0; i < 10 && !inDownload; i++) {
              await new Promise((r) => setTimeout(r, 1000));
              let u; try { u = await window.FM1Desktop.usbCheck(); } catch { u = null; }
              inDownload = !!(u && Array.isArray(u.devices) && u.devices.some((d) => d.mode === "download"));
            }
          } else {
            await new Promise((r) => setTimeout(r, 3000));
          }
          if (inDownload) status(`${DEV_NAME} in download mode — starting recovery…`);
          else if (kicked) status("Download mode not confirmed — trying recovery anyway…");
        } catch {}
        status("Starting recovery — approve the Windows administrator prompt.");
        // Pass the catalog pin so main re-validates the bytes against the known hash/product before
        // writing, and honour the start response instead of blindly polling global status (a stale
        // prior job must not read as success).
        const started = await window.FM1Desktop.recoveryStart(pkg.bytes, { sha256: f.sha256, product: f.product });
        if (started && started.state === "error") throw new Error(started.message || "Recovery could not start.");
        const labels = { starting: "Requesting administrator access…", download: `Switching the ${DEV_NAME} to download mode…`, backup: "Backing up the whole flash…", writing: "Writing and verifying — keep USB and power connected…" };
        let last = "";
        for (;;) {
          await new Promise((r) => setTimeout(r, 1500));
          let st; try { st = await window.FM1Desktop.recoveryStatus(); } catch { st = { state: "error", message: "lost contact with the recovery engine" }; }
          if (st.state === "done") { status(`✓ Recovery wrote ${label}. Power-cycle the ${DEV_NAME}, then press Check to verify.`); recoveryDone = true; break; }
          if (st.state === "error") { status(`✗ ${st.message || "Recovery failed. Your backup is preserved."}`); break; }
          if (st.state === "idle") { status("Recovery did not start."); break; }
          const m = labels[st.state] || st.message || st.state;
          if (m !== last) { status(m); last = m; }
        }
      } catch (e) { status(`✗ ${(e && e.message) || e}`); }
      finally { busy = false; lockApp(false); nativeRecov.disabled = false; }
      if (recoveryDone) {
        // Auto-verify: wait for the user's power-cycle (the unit leaves download mode and a running
        // FM-1 re-appears on USB), then run Check automatically instead of making them press it.
        nativeRecov.disabled = true;   // keep disabled through the power-cycle wait (no stray re-run)
        try {
          status(`✓ Recovery wrote ${label}. Power-cycle the ${DEV_NAME} now — unplug/replug USB or toggle power…`);
          let back = false;
          if (window.FM1Desktop.usbCheck) {
            for (let i = 0; i < 30 && !back; i++) {
              await new Promise((r) => setTimeout(r, 2000));
              let u; try { u = await window.FM1Desktop.usbCheck(); } catch { u = null; }
              const devs = (u && Array.isArray(u.devices)) ? u.devices : [];
              back = devs.length > 0 && !devs.some((d) => d.mode === "download" || d.mode === "update");
            }
          }
          if (back) {
            status("Power-cycle detected — checking the firmware…");
            await refreshConn();
            status((confirmedId || confirmedName)
              ? `✓ Now running ${confirmedId || confirmedName}. Recovery complete.`
              : `The ${DEV_NAME} is back. Press Check if the firmware identity isn't shown.`);
          } else {
            status(`✓ Recovery wrote ${label}. Power-cycle the ${DEV_NAME}, then press Check to verify.`);
          }
        } catch {}
        finally { nativeRecov.disabled = false; }
      }
    };
  }
  // the persisted install journal: where an install stopped, survives reloads and crashes.
  // Per device, so the FM-1 page never offers to finish an SMK-37 install (or vice versa).
  const journal = deviceJournal(localStorage, SMK ? "smk37" : "fm1");
  const flog = new FlashLog(localStorage);
  const vault = createPackageVault();
  let lastStep = null;
  const JOURNAL_PHASE = { stage: "staging", loader: "loader", write: "writing", reboot: "rebooting", done: "done" };
  const onStep = (phase, n) => {
    prog.setAttribute("active", "");
    const jp = JOURNAL_PHASE[phase];
    if (jp && journal.read()?.phase !== jp) { try { journal.advance(jp); } catch {} }
    if (phase !== lastStep && ["start", "stage", "loader", "write", "reboot"].includes(phase)) { lastStep = phase; flog.add(phase); }
    if (phase === "stage") status(`Step 1 of 3: preparing the ${DEV_NAME}… (${n})`);
    else if (phase === "write") status(`Step 2 of 3: writing the firmware… (${n}) — do not unplug or switch off`);
    else if (phase === "loader") status(`Step 2 of 3: waiting for the ${DEV_NAME} to restart in update mode…`);
    else if (phase === "reboot") status(`Step 3 of 3: written. Waiting for the ${DEV_NAME} to restart…`);
    else if (phase === "start") status(`Starting the install on ${n}…`);
  };
  const rollbackBtn = box.querySelector("#inst-rollback");
  const rollbackTop = box.querySelector("#inst-rollback-top");
  const recoveryEl = box.querySelector("#inst-recovery");
  const resume2Btn = box.querySelector("#inst-resume2");
  function showPending() {
    const p = pendingRecovery(journal.read());
    const showRb = !!(p && p.rollback);
    rollbackBtn.hidden = !showRb;
    if (rollbackTop) rollbackTop.hidden = !showRb;
    if (p?.rollback) {
      const label = `Roll back to ${p.rollback.name}`;
      rollbackBtn.textContent = rollbackBtn.title = label;
      if (rollbackTop) { rollbackTop.textContent = label; rollbackTop.title = label; }
    }
    // badreq limit: Finish must stay disabled (not only titled) so a second click cannot retry.
    const blockFinish = !!p?.badreqBlocked;
    if (!busy) {
      resumeBtn.disabled = blockFinish;
      if (resume2Btn) resume2Btn.disabled = blockFinish;
    }
    if (blockFinish) {
      resumeBtn.title = `Blocked after ${BADREQ_LIMIT} bad-request failures — use Roll back or Recovery flash`;
      if (resume2Btn) resume2Btn.title = resumeBtn.title;
    } else {
      resumeBtn.title = "Finish the interrupted install with the same package";
      if (resume2Btn) resume2Btn.title = resumeBtn.title;
    }
    return p;
  }
  async function rememberPackage(src, pkg) {
    const ok = await vault.put(pkg.sha256, src.bytes, { name: src.name, fwId: src.fwId, product: pkg.product });
    if (!ok) console.warn("flash vault: could not keep package bytes for recovery");
    return ok;
  }
  async function pruneVault() {
    const j = journal.read();
    const keep = [];
    if (j?.sha256) keep.push(j.sha256);
    if (j?.lastGood?.sha256) keep.push(j.lastGood.sha256);
    if (j?.status === "done" && j.sha256) keep.push(j.sha256);
    await vault.prune(keep);
  }
  const failure = (e) => {
    const x = explain(e);
    // flash-core's HELP/explain() text is device-neutral source but written "FM-1"; on the
    // SMK-37 page flip the device name while preserving the "FM-1 Emulator" app name.
    const dn = SMK ? (t) => String(t).replace(/FM-1(?! Emulator)/g, DEV_NAME) : (t) => t;
    // Show the next step on the visible line too (not just hover) — a stuck user needs to see the way out.
    // Keep the visible line short: the .fi-readout is clamped to two lines, so code and detail go to the hover title.
    status(`✗ ${dn(x.what)}${x.next ? ` ${dn(x.next)}` : ""}`);
    statusEl.title = [dn(x.next), x.code ? `[${x.code}]` : "", dn(x.detail)].filter(Boolean).join(" ");
    return x;
  };

  const fname = box.querySelector("#inst-file-name");
  const showFile = () => {
    fname.textContent = uploaded ? `${uploaded.name}.fwsc` : "or pick one from the list";
    fname.title = uploaded ? `Installs this file, not the list choice: ${uploaded.name}.fwsc` : "";
    fname.classList.toggle("on", !!uploaded);
  };
  box.querySelector("#inst-upload-link").onclick = (e) => { e.preventDefault(); if (!busy) file.click(); };
  file.onchange = async () => {
    const f = file.files[0]; if (!f) return;
    uploaded = { bytes: new Uint8Array(await f.arrayBuffer()), name: f.name.replace(/\.fwsc$/i, "") };
    showFile();
    status(`Loaded ${uploaded.name} — press Install.`);
  };
  // picking from the list goes back to the list (a chosen file is no longer used).
  // followQuiet skips the status chatter when the left bar drove the change.
  sel.addEventListener("change", () => {
    if (followQuiet) return;
    if (uploaded && !busy) { uploaded = null; file.value = ""; showFile(); status("Using the firmware picked in the list."); }
  });
  document.addEventListener("fm1-fw-selected", (e) => {
    const id = e?.detail?.id;
    if (id) followEmulator(id);
  });
  // Catch up if the left bar already chose something before this panel mounted.
  const bootFw = document.getElementById("fw")?.value || window.FM1?.runningFirmware?.()?.id;
  if (bootFw) followEmulator(bootFw);

  const isGithubPackage = (url) => { try { return /(?:^|\.)githubusercontent\.com$|^github\.com$/i.test(new URL(url).hostname); } catch { return false; } };
  async function catalogBytes(fwId) {
    const f = cat.firmwares.find(x => x.id === fwId);
    if (!f?.package) { const e = new Error("pick a firmware package"); e.code = "badpackage"; throw e; }
    const meta = { name: `${f.name} ${f.version || ""}`.trim(), fwId: f.id, expected: { sha256: f.sha256, product: f.product } };
    // GitHub-hosted finds (SMK-37 radar) can't be fetched from the renderer (no CORS on release
    // assets), so they come through the desktop bridge. The pinned sha256 is re-checked downstream.
    if (isGithubPackage(f.package)) {
      if (!window.FM1Desktop?.fetchFirmware) { const e = new Error("this firmware downloads from GitHub — open it in the desktop app"); e.code = "checksum"; throw e; }
      const res = await window.FM1Desktop.fetchFirmware(f.package);
      if (!res?.ok) { const e = new Error(`package: ${res?.error || "download failed"}`); e.code = "checksum"; throw e; }
      const bin = atob(res.base64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { bytes, ...meta };
    }
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 30000);
    try {
      let r;
      try { r = await fetch(f.package, { signal: ctl.signal, cache: "no-store" }); }
      catch { r = null; }
      if (!r?.ok) { try { r?.body?.cancel?.(); } catch {} const e = new Error(`package: ${r ? `HTTP ${r.status}` : "not reachable"}`); e.code = "checksum"; throw e; }
      // Stream with a running size cap so a wrong/oversized URL can't exhaust memory, and keep the
      // 30 s abort covering the whole body read (not only the response headers).
      const CAP = 8 * 1024 * 1024;
      const reader = r.body.getReader();
      const chunks = []; let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > CAP) { try { reader.cancel(); } catch {} const e = new Error("package: firmware file is too large"); e.code = "checksum"; throw e; }
        chunks.push(value);
      }
      const bytes = new Uint8Array(total); let off = 0; for (const c of chunks) { bytes.set(c, off); off += c.length; }
      return { bytes, ...meta };
    } finally { clearTimeout(timer); }
  }
  async function sourceBytes() {
    if (uploaded) return { ...uploaded, fwId: null, expected: {} };
    return catalogBytes(sel.value);
  }
  // the package an interrupted install was writing (or the last good one, for a rollback).
  // Prefer the local vault (survives reload / offline), then catalog, then a still-selected upload.
  async function journalBytes(entry) {
    if (entry?.sha256) {
      const hit = await vault.get(entry.sha256);
      if (hit?.bytes?.length) {
        return {
          bytes: hit.bytes,
          name: hit.meta?.name || entry.name || "saved package",
          fwId: hit.meta?.fwId || entry.fwId || null,
          expected: { sha256: entry.sha256, product: entry.product || hit.meta?.product || undefined },
        };
      }
    }
    if (entry.fwId) {
      try { return await catalogBytes(entry.fwId); }
      catch (e) {
        if (e && e.code === "checksum") throw e;
      }
    }
    if (uploaded) return { ...uploaded, fwId: null, expected: { sha256: entry.sha256 } };
    const e = new Error(`No copy of “${entry.name || "that firmware"}” is kept on this computer.`);
    e.code = "vaultmissing";
    throw e;
  }

  // mode: "deploy" (a fresh install), "resume" (finish an interrupted one with the same package),
  // "rollback" (write the last good firmware through the waiting update loader)
  async function doFlash(mode) {
    if (busy) return;
    if (!navigator.requestMIDIAccess) { failure(Object.assign(new Error(""), { code: "midiaccess" })); return; }
    busy = true; lockApp(true);
    lastStep = null;
    flashBtn.disabled = true;
    resumeBtn.disabled = true;
    if (resume2Btn) resume2Btn.disabled = true;
    rollbackBtn.disabled = true;
    if (rollbackTop) rollbackTop.disabled = true;
    if (recoverStockBtn) recoverStockBtn.disabled = true;
    box.setAttribute("aria-busy", "true");
    if (deviceLab) deviceLab.disabled = true;
    let started = false;
    try {
      const pending = pendingRecovery(journal.read());
      if (mode === "resume" && pending?.badreqBlocked) {
        throw Object.assign(new Error(""), { code: "badreqlimit" });
      }
      if (mode === "rollback" && !pending?.rollback) {
        throw Object.assign(new Error(""), { code: "norollback" });
      }
      let src;
      if (mode === "rollback") {
        src = await journalBytes(pending.rollback);
      } else if (mode === "resume" && pending?.kind === "restart") {
        status(`${pending.journal.name} was already written. Power-cycle the ${DEV_NAME}, then press Check.`);
        return;
      } else if (mode === "resume" && pending && (pending.kind === "resume" || pending.kind === "retry")) {
        // Always reload the package recorded in the journal — never a different list pick.
        src = await journalBytes(pending.journal);
      } else if (mode === "recover") {
        // Recover to stock: a bundled factory package chosen by the detected board (set by the button).
        if (!recoverTarget) { status("No bundled stock firmware for this device."); return; }
        src = await catalogBytes(recoverTarget);
      } else {
        src = await sourceBytes();
      }
      status("Checking the package…");
      flog.add("check", { mode: mode === "deploy" ? "install" : mode });
      const pkg = await validatePackage(src.bytes, src.expected);
      if (blockedOnWindows(src.fwId, pkg.product)) {
        const why = blockReason(src.fwId, pkg.product) || "USB-MIDI does not enumerate on Windows.";
        throw Object.assign(new Error(`This package is blocked on Windows: ${why} Pick Mutable Dreams, Felucca, or stock from the list. If the FM-1 already runs a blocked build, reflash after Fix USB.`), { code: "windowsusb" });
      }
      if (mode === "resume" && pending?.journal?.sha256 && pending.journal.sha256 !== pkg.sha256) {
        throw Object.assign(new Error(""), { code: "sourcemismatch" });
      }
      if (mode === "rollback" && pending?.rollback?.sha256 && pending.rollback.sha256 !== pkg.sha256) {
        throw Object.assign(new Error(""), { code: "sourcemismatch" });
      }
      // Keep bytes before any write so Finish / Roll back survive a crash or reload.
      await rememberPackage(src, pkg);

      status(`Looking for the ${DEV_NAME}…`);
      const access = await ensureAccess();   // shared with the Scan/connection system; coded errors
      try { window.FM1MidiRelease?.(); } catch {}
      const up = new Updater(access, (m) => status(m));
      // From here a write can begin: expose Stop, which aborts up.serve() at the next packet.
      activeUpdater = up;
      stopBtn.hidden = false; stopBtn.disabled = false;
      const seen = await up.detect();
      if (!seen.found) throw Object.assign(new Error((seen.diag || []).join("; ")), { code: seen.code });
      if (mode === "deploy" && seen.inUpdateMode) throw Object.assign(new Error(seen.id), { code: "inupdate" });
      // A "retry" (failed before the loader) can run while the unit is still on its old firmware.
      if (mode === "resume" && pending?.kind === "resume" && !seen.inUpdateMode) {
        status(`The ${DEV_NAME} is running ${seen.id}, not waiting in update mode.`);
        const clear = await askConfirm(
          `${seen.id} is running normally — nothing to finish. Clear the leftover install record?`,
          "Clear record",
          "Keep record",
        );
        if (clear === true) {
          journal.clear();
          await pruneVault();
          status(`Cleared. The ${DEV_NAME} is running ${seen.id}. Use Install only if you still want a different firmware.`);
          showPending();
        } else {
          status("Kept the interrupted-install record. Reconnect in update mode to Finish or Roll back.");
        }
        return;
      }
      if (mode === "rollback" && !seen.inUpdateMode) {
        status(`The ${DEV_NAME} is running ${seen.id}, not waiting in update mode, so there is nothing to roll back. Use Install if you want a different firmware.`);
        return;
      }
      // A recover that re-detects into update mode here can't report its board model over USB-MIDI,
      // so the family guard below can't run and the loader write would be unguarded. On a native-
      // capable platform refuse it and send the user back to "Recover to stock", which routes an
      // update-mode unit to the model-checked native recovery (it backs up and reads the real model
      // first). Off a native platform there is no safer path, so the loader-warned write stands.
      if (mode === "recover" && seen.inUpdateMode && nativeRecoveryOk) {
        throw Object.assign(new Error(`${seen.id} is in update mode — press “Recover to stock” again to use the model-checked recovery.`), { code: "model" });
      }
      if ((mode === "deploy" || (mode === "resume" && pending?.kind === "retry") || (mode === "recover" && !seen.inUpdateMode)) && familyOf(seen.model) !== familyOf(pkg.product.split("_")[0])) {
        throw Object.assign(new Error(seen.id), { code: "model" });
      }

      const jNow = journal.read();
      const lastGoodSha = (jNow?.status === "done" ? jNow.sha256 : jNow?.lastGood?.sha256) || null;
      const hasVaultLastGood = !!(lastGoodSha && await vault.has(lastGoodSha));
      const flags = writeSafetyFlags(jNow, { hasVaultLastGood, journalUnsaved: !!journal.unsaved });
      if (flags.journalUnsaved) {
        const cont = await askConfirm(
          "Install journal won’t save here. Keep this window open until it finishes, or use the desktop app.",
          "Continue anyway",
        );
        if (!cont) { flog.add("cancel"); status("Cancelled. Nothing was written."); return; }
      }

      const verb = mode === "recover" ? "Recover to stock" : mode === "deploy" || pending?.kind === "retry" ? "Install" : mode === "resume" ? "Finish" : "Roll back";
      const staleNote = pending?.stale ? ` Interrupted ${Math.max(1, Math.round(journalAgeMs(pending.journal) / 3600000))} h ago — only if it stayed powered.` : "";
      let riskNote = " No flash backup · your risk.";
      if ((mode === "deploy" || pending?.kind === "retry") && !flags.hasRollbackTarget) {
        riskNote += " No in-app rollback yet.";
      } else if ((mode === "deploy" || pending?.kind === "retry") && !flags.rollbackReady) {
        riskNote += " Prior package missing for rollback.";
      }
      const yesLabel = mode === "recover" ? "Recover" : mode === "deploy" || pending?.kind === "retry" ? "Install" : mode === "resume" ? "Finish" : "Roll back";
      // "retry" = failed before the loader wrote anything → a fresh install, not a loader resume.
      // "recover" writes stock: through the waiting loader if the unit is already in update mode,
      // otherwise a full install (running → loader → write).
      const throughLoader = mode === "rollback" || (mode === "resume" && pending?.kind === "resume") || (mode === "recover" && seen.inUpdateMode);
      // A device already in update mode reports a generic loader identity with no board family, so the
      // model guard above cannot run on this path — warn before writing so the wrong board can't be bricked.
      const loaderWarn = throughLoader ? " Can’t verify the board model in update mode — keep only the target board connected." : "";
      // Short confirm. Fail-safes (journal / vault / package checks) stay.
      const answer = await askConfirm(
        `${verb} ${src.name} → ${seen.id}? Leave USB connected until it restarts.${staleNote} ${riskNote}${loaderWarn}`,
        yesLabel,
      );
      if (!answer) { flog.add("cancel"); status("Cancelled. Nothing was written."); return; }

      flog.add("confirm", { product: pkg.product, mode: mode === "deploy" ? "install" : mode });
      journal.begin({ fwId: src.fwId, name: src.name, product: pkg.product, sha256: pkg.sha256, previous: seen.id, resume: throughLoader });
      started = true;
      if (!throughLoader) {
        status(`Installing ${src.name} (${pkg.product}) — keep the ${DEV_NAME} plugged in and switched on…`);
        await up.install(pkg.image, pkg.product, onStep);
      } else {
        const id = await up.resume(pkg.image, pkg.product, onStep);
        if (!id) throw Object.assign(new Error("the update loader went away"), { code: "lost" });
      }
      try { journal.advance("done"); } catch {}
      await rememberPackage(src, pkg);
      await pruneVault();
      flog.add("done", { product: pkg.product });
      status(`✓ Installed ${src.name}. The ${DEV_NAME} restarted and reports ${pkg.product}. Package kept on this computer for future Roll back.`);
      statusEl.title = "";
    } catch (e) {
      if (started) {
        if (e && e.code === "badreq") journal.bumpBadreq();
        else journal.fail(e && e.code);
      }
      const { code } = failure(e);
      // A user-initiated Stop is not a failure: show a calm, neutral line (no ✗) and point at Finish.
      if (code === "aborted") status(`■ Stopped. The ${DEV_NAME} is safe in update mode — press Finish interrupted install to resume.`);
      flog.add("fail", { code, mode: mode === "deploy" ? "install" : mode });
      const UNREACHABLE = ["downloadmode", "notfound", "noport", "nomidi", "badreqlimit", "vaultmissing", "norollback"];
      if (UNREACHABLE.includes(code) || pendingRecovery(journal.read())) recoveryEl.open = true;
      if ((code === "downloadmode" || code === "vaultmissing" || code === "norollback" || code === "badreqlimit") && advancedEl) advancedEl.open = true;
    } finally {
      busy = false; lockApp(false);
      activeUpdater = null;
      stopBtn.hidden = true; stopBtn.disabled = false;
      flashBtn.disabled = false;
      resumeBtn.disabled = false;
      if (resume2Btn) resume2Btn.disabled = false;
      rollbackBtn.disabled = false;
      if (rollbackTop) rollbackTop.disabled = false;
      if (recoverStockBtn) recoverStockBtn.disabled = false;
      box.removeAttribute("aria-busy");
      if (deviceLab) deviceLab.disabled = false;
      prog.removeAttribute("active");
      showPending();
      // after a flash the device re-enumerates; update the indicator from the list (no probe of the
      // just-rebooted unit). A manual SCAN confirms the new firmware's identity.
      if (midiAccess) setTimeout(() => updatePresence(), 1200);
    }
  }

  // closing the window mid-install interrupts it; ask first (the desktop app shows a dialog)
  // Any write in progress (OTA or native recovery) cancels unload — this is what main's
  // will-prevent-unload hooks into to block a menu/programmatic reload during the lock.
  addEventListener("beforeunload", (e) => { if (busy) { e.preventDefault(); e.returnValue = ""; } });

  flashBtn.onclick = () => doFlash("deploy");
  resumeBtn.onclick = (e) => { e.preventDefault(); doFlash("resume"); };
  // Recover to stock: look at the connected board, pick its bundled factory package, and flash it —
  // through the loader if it is stuck in update mode, or a full install if it is still running.
  if (recoverStockBtn) recoverStockBtn.onclick = async () => {
    if (busy) return;
    const canMidi = !!navigator.requestMIDIAccess;
    const hasEngine = nativeRecoveryOk && !!nativeRecov;
    // Never a dead end: when the unit won't answer over USB-MIDI (black screen, renamed port, or
    // already in ROM download mode), recover to the bundled factory stock the low-level way. This
    // routes the bundled stock package through the tested download-mode recovery, so there is always
    // a way back even with no previous in-app install to roll back to.
    const downloadModeStock = async (lead) => {
      if (!hasEngine) {
        failure(Object.assign(new Error("not reachable over USB-MIDI"), { code: canMidi ? "notfound" : "midiaccess" }));
        recoveryEl.open = true; return;
      }
      const stocks = cat.firmwares.filter((f) => f.stock && f.package);
      if (!stocks.length) { status(`No bundled stock firmware for the ${DEV_NAME} yet.`); return; }
      let stockId = stocks.length === 1 ? stocks[0].id : null;
      if (!stockId) {
        const labelOf = (f) => ((f.build || f.name || "").toString().replace(/stock firmware/i, "").replace(/[()]/g, "").trim() || f.name);
        const pick = await askConfirm(
          `${lead}Recover to factory stock the low-level way: this forces ROM download mode, saves a full flash backup to your Documents first, then writes and verifies (needs administrator). Which board is it? A wrong pick is refused and the backup is kept.`,
          labelOf(stocks[0]), labelOf(stocks[1]));
        stockId = pick === true ? stocks[0].id : pick === "alt" ? stocks[1].id : null;
      }
      if (!stockId) { status("Recovery cancelled — nothing was written."); return; }
      sel.value = stockId;
      recoveryEl.open = true;
      nativeRecov.click();   // the tested download-mode recovery flow, with the bundled stock
    };
    if (!canMidi) { await downloadModeStock(""); return; }
    try {
      status(`Looking for the ${DEV_NAME} to recover…`);
      const access = await ensureAccess();
      try { window.FM1MidiRelease?.(); } catch {}
      const seen = await new Updater(access).detect();
      if (!seen.found) {
        await downloadModeStock(`The ${DEV_NAME} isn't answering over USB-MIDI — it may be black-screen or already in download mode. `);
        return;
      }
      // In the update loader the unit reports a generic identity that can't name the board family, so
      // recover-to-stock cannot safely pick an image over MIDI. Route to the native download-mode
      // engine, which reads the real chip/model from a full backup and refuses a cross-family write
      // before anything is written (Windows only; otherwise downloadModeStock points at the help panel).
      if (seen.inUpdateMode) {
        await downloadModeStock(`The ${DEV_NAME} is in update mode, which can't report its board model over USB-MIDI. `);
        return;
      }
      const id = stockRecoveryId(seen.model || seen.id);
      if (!id) { status(`No bundled stock firmware for ${seen.id} yet. Pick a firmware from the list to install.`); return; }
      recoverTarget = id;
      doFlash("recover");
    } catch (e) { failure(e); }
  };
  // Stop a running flash: abort the serve loop at the next packet. The device stays in the
  // update loader, so no USB unplug is needed and the install can be finished later.
  stopBtn.onclick = () => {
    if (!activeUpdater) return;
    activeUpdater.abort();
    stopBtn.disabled = true;
    status(`Stopping… letting the current packet finish. The ${DEV_NAME} stays safe in update mode.`);
  };
  rollbackBtn.onclick = () => doFlash("rollback");
  if (rollbackTop) rollbackTop.onclick = () => doFlash("rollback");

  // Recovery grid: this app's own actions only (check, finish, roll back, copy info). External
  // tools are described, and offered by name, in Advanced recovery.
  const rescanBtn = box.querySelector("#inst-rescan");
  if (rescanBtn) rescanBtn.onclick = () => refreshConn();
  if (resume2Btn) resume2Btn.onclick = () => doFlash("resume");

  // Screen black or not found: find out what the computer sees, then give one next step. Looks
  // only: the USB-MIDI identity query (which every check already sends) and, on the desktop app,
  // Windows' list of USB devices. Nothing is written and nothing is retried.
  const triageBtn = box.querySelector("#inst-triage-check");
  const triageOut = box.querySelector("#inst-triage-result");
  function usbSummary(u) {
    if (!u) return null;
    if (!u.ok) return u.unsupported ? "not available on this system" : "Windows did not answer";
    if (!u.devices.length) return "no JieLi USB device";
    // the normal-firmware USB id is not independently confirmed (sources disagree), so say so
    const label = (m) => m === "running" ? "normal mode? (id not confirmed)" : m === "other" ? "unknown mode" : m;
    return u.devices.map((d) => `${d.id} ${label(d.mode)}${d.status && d.status !== "OK" ? ` (${d.status})` : ""}`).join(", ");
  }
  function triageVerdict(seen, usb) {
    const has = (m) => !!usb?.ok && usb.devices.some((d) => d.mode === m);
    const jieli = !!usb?.ok && usb.devices.length > 0;
    if (seen?.found && seen.inUpdateMode) return `Found, waiting in update mode.\nAn install did not finish. Press Finish interrupted install with the same firmware, or Roll back. Do not switch the ${DEV_NAME} off first.`;
    if (seen?.found) return `Found and answering: ${seen.id}.\nIts firmware starts and answers over USB, so a black screen here is most likely a firmware or display problem. Next: install a firmware you know works (for example the official one) with Install.`;
    if (seen?.code === "busy") return "Found, but another app is using its MIDI port.\nClose DAWs and MIDI tools, then check again.";
    if (has("download")) return "Detected in the chip's download mode (Windows shows a disk called “WL82 UBOOT1.00”).\nThis app cannot install in this mode. If Windows offers to format the disk, press Cancel. A separate tool can work with it: see the recovery buttons below.";
    if (has("update")) return "Detected as the update loader, but it did not answer over MIDI.\nClose other MIDI apps, replug the cable, and check again. Do not switch it off.";
    if (jieli) return `A JieLi USB device is present (${usbSummary(usb)}) but did not answer as an ${DEV_NAME}.\nClose other MIDI apps, replug the cable and check again. If it stays like this, see the recovery buttons below.`;
    if (usb && !usb.ok) return `Not found over USB-MIDI. The Windows USB check is not available here.\nIf Windows shows a disk called “WL82 UBOOT1.00”, the ${DEV_NAME} is in download mode: see the recovery buttons below. Otherwise follow the steps below.`;
    if (!usb) return `Not found over USB-MIDI.\nIf the computer shows a disk called “WL82 UBOOT1.00”, the ${DEV_NAME} is in download mode: see the recovery buttons below. Otherwise follow the steps below.`;
    return `Not detected: no ${DEV_NAME} on USB-MIDI and no JieLi USB device.\nThis alone does not mean the ${DEV_NAME} is broken. Follow the steps below, checking again after each one. If nothing ever appears, stop: installing again cannot reach it.`;
  }
  if (triageBtn) triageBtn.onclick = async () => {
    if (busy || scanning) { triageOut.textContent = "An install or check is running. Wait for it to finish."; return; }
    triageBtn.disabled = true;
    triageOut.textContent = "Checking…";
    let seen = null, usb = null;
    try {
      try { await ensureAccess(); try { window.FM1MidiRelease?.(); } catch {} seen = await new Updater(midiAccess).detect(); }
      catch (e) { seen = { found: false, code: (e && e.code) || "error" }; }
      lastSeen = seen;
      if (window.FM1Desktop?.usbCheck) { try { usb = await window.FM1Desktop.usbCheck(); } catch { usb = { ok: false, devices: [] }; } }
      lastUsb = usb;
      const _verdict = triageVerdict(seen, usb);
      triageOut.textContent = _verdict;
      // Won't answer the normal installer? Open Advanced recovery so the Recovery-flash button is right there.
      if (advancedEl && /did not answer|download mode|Advanced recovery/i.test(_verdict)) advancedEl.open = true;
      if (advancedEl && usb?.ok && usb.devices.some((d) => d.mode === "download")) advancedEl.open = true;
      const quiet = !seen?.found && !(usb?.ok && usb.devices.length);
      box.querySelector("#inst-triage-steps").open = quiet;
      flog.add("usb-check", { code: seen?.found ? (seen.inUpdateMode ? "update" : "running") : (usb?.ok && usb.devices.some((d) => d.mode === "download") ? "download" : (quiet ? "none" : "other")) });
    } finally { triageBtn.disabled = false; }
  };
  const copyBtn = box.querySelector("#inst-copy");
  if (copyBtn) copyBtn.onclick = async () => {
    const text = troubleshootingText({ journal: journal.read(), log: flog.read(), seen: lastSeen, usb: lastUsb ? { summary: usbSummary(lastUsb) } : null, app: window.FM1Desktop ? "FM-1 Emulator desktop" : "FM-1 Emulator web" });
    flog.add("copy-info");
    try { await navigator.clipboard.writeText(text); status("Troubleshooting info copied. It has no file paths or serial numbers."); }
    catch { status("Could not copy automatically. The info is in the box below; select it and copy."); const pre = document.createElement("textarea"); pre.readOnly = true; pre.value = text; pre.rows = 8; pre.style.width = "100%"; triageOut.after(pre); pre.select(); }
  };

  // an install that did not finish last time (window closed, crash, cable pulled): say so on open.
  // Recovery stays collapsed — open it only when the user expands it (or a live install fails).
  recoveryEl.open = false;
  {
    const p = showPending();
    if (p) {
      const j = p.journal;
      const age = p.stale ? ` This record is ${Math.max(1, Math.round(journalAgeMs(j) / 3600000))} h old.` : "";
      if (p.badreqBlocked) status(`Finish is blocked for ${j.name} after ${BADREQ_LIMIT} bad-request failures. Use Roll back${p.rollback ? ` to ${p.rollback.name}` : ""} or Recovery flash. Keep the ${DEV_NAME} powered.${age}`);
      else if (p.kind === "retry") status(`An install of ${j.name} stopped before the firmware was written. Press Finish interrupted install (or Install) to try again.${age}`);
      else if (p.kind === "restart") status(`${j.name} was written but the ${DEV_NAME} had not restarted yet. Switch it off and on, then press Check.${age}`);
      else status(`An install of ${j.name} did not finish. Keep the ${DEV_NAME} switched on, reconnect it, and press Finish interrupted install${p.rollback ? `, or roll back to ${p.rollback.name}` : ""}. If its screen is black and nothing is found, see Screen black or not found?${age}`);
    }
  }

  // Do not open MIDI on startup: claiming Bluetooth (or a saved port) blocks USB Check on Windows.
  // Press Check when the FM-1 is on USB — that is the only path that opens SysEx and probes the device.
}
