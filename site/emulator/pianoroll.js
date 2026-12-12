// Piano roll for the SMK-37 page (v1.1.6, Brik's spec): an FL Studio / Ableton-style
// step piano roll summoned under the plugin bay, spanning the bay's width at the very
// bottom of the deck. It is pluggable in the page's own sense: notes go out through
// FM1.midi (the Keys path — emulator plus whatever real SMK-37 is picked as MIDI out,
// subject to the A/B setting) and recording listens on FM1.onMidi (every byte that
// reaches the device: panel keys, computer keys, hardware MIDI in). Nothing here talks
// to hardware directly, so it can never fight the Install panel for the USB port.
(function () {
  "use strict";
  if (document.documentElement.dataset.device !== "smk37") return;

  // === pure model (unit-tested by ci/pianoroll-tests.mjs) ===
  const STEPS_PER_BAR = 16; // 16th notes
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  // Milliseconds per 16th step at a tempo.
  const stepMs = (bpm) => 60000 / clamp(bpm || 120, 20, 300) / 4;
  // Map an elapsed time to a (possibly wrapped) step index.
  const stepAt = (elapsedMs, bpm, totalSteps) => {
    const s = Math.floor(elapsedMs / stepMs(bpm));
    return totalSteps > 0 ? ((s % totalSteps) + totalSteps) % totalSteps : 0;
  };
  // Note length in steps from a held duration, at least one step, at most the loop.
  const lenSteps = (heldMs, bpm, totalSteps) =>
    clamp(Math.round(heldMs / stepMs(bpm)), 1, Math.max(1, totalSteps || 1));
  // Hit test helpers shared by drawing and pointer handling.
  const cellAt = (x, y, w, rowsTop, rowH, totalSteps, rowCount) => {
    const step = Math.floor((x / w) * totalSteps);
    const row = Math.floor((y - rowsTop) / rowH);
    if (step < 0 || step >= totalSteps || row < 0 || row >= rowCount) return null;
    return { step, row };
  };
  const noteCovers = (n, pitch, step) => n.p === pitch && step >= n.s && step < n.s + n.l;
  // === end pure model ===

  const LS_KEY = "fm1.roll.v1";
  const ROWS = 36; // three octaves on screen; the view shifts by octave
  let basePitch = 48; // C3 at the bottom row's window start (window shows basePitch..basePitch+35)
  let bars = 2;
  let drawLen = 1; // steps for newly drawn notes
  let notes = []; // { p: midi pitch, s: start step, l: length steps, v: velocity }
  try {
    const saved = JSON.parse(localStorage.getItem(LS_KEY) || "null");
    if (saved && Array.isArray(saved.notes)) {
      notes = saved.notes.filter((n) => n && n.p >= 0 && n.p <= 127 && n.s >= 0 && n.l >= 1);
      if ([1, 2, 4].includes(saved.bars)) bars = saved.bars;
      if ([1, 2, 4, 8].includes(saved.len)) drawLen = saved.len;
      if (Number.isFinite(saved.base)) basePitch = clamp(saved.base, 12, 84);
    }
  } catch { /* private mode: start empty */ }
  const save = () => {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ v: 1, bars, len: drawLen, base: basePitch, notes })); } catch {}
  };
  const totalSteps = () => bars * STEPS_PER_BAR;
  const bpm = () => (window.FM1Transport && window.FM1Transport.getBpm && window.FM1Transport.getBpm()) || 120;

  function ready(fn) {
    const t = setInterval(() => {
      const deck = document.querySelector(".player .deck");
      const bay = deck && deck.querySelector(".fm1-bay");
      if (deck && bay && window.FM1) { clearInterval(t); fn(deck, bay); }
    }, 150);
    setTimeout(() => clearInterval(t), 20000);
  }

  ready((deck, bay) => {
    if (document.getElementById("fm1-roll")) return;
    const css = document.createElement("style");
    css.id = "fm1-roll-css";
    css.textContent = `
      #fm1-roll{position:relative;margin:14px auto 0;width:100%;max-width:var(--panel-w,860px);z-index:3}
      .fm1-fitted #fm1-roll{max-width:100%}
      #fm1-roll .roll-bar{display:flex;align-items:center;gap:6px;padding:3px 6px;border-radius:6px;border:1px solid var(--ui-line,#2a2c31);background:var(--ui-surface,#16181c)}
      #fm1-roll .roll-brand{font:600 8px 'Space Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:#8a909a;margin-right:2px}
      #fm1-roll .roll-toggle{margin-left:auto;min-width:0;padding:2px 8px;border-radius:2px;cursor:pointer;line-height:1.2;
        font:600 10.5px 'Space Grotesk',sans-serif;letter-spacing:.02em;color:var(--dim,#9aa3ad);background:transparent;border:1px solid transparent}
      #fm1-roll .roll-toggle:hover{background:#2a2c33}
      #fm1-roll .roll-body{margin-top:8px;border:1px solid var(--ui-line,#2a2c31);border-radius:10px;background:var(--ui-pop,#0c0d0f);padding:8px}
      #fm1-roll .roll-tools{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px}
      #fm1-roll .roll-tools button,#fm1-roll .roll-tools select{font:600 11.5px 'Space Grotesk',sans-serif;background:var(--ui-surface,#17181b);
        border:1px solid var(--ui-line,#2a2c31);color:var(--ui-text,#e9edf2);border-radius:7px;padding:4px 10px;cursor:pointer;line-height:1.25}
      #fm1-roll .roll-tools button:active{transform:translateY(1px)}
      #fm1-roll .roll-tools button[aria-pressed="true"]{background:var(--amber,#d8d8d8);color:var(--ui-on-accent,#180a02);border-color:transparent}
      #fm1-roll #roll-rec[aria-pressed="true"]{background:#c0392b;color:#fff}
      #fm1-roll .roll-status{font:11px 'Space Mono',monospace;color:var(--dim,#9aa3ad);margin-left:auto}
      #fm1-roll canvas{display:block;width:100%;border-radius:6px;background:#0a0b0d;touch-action:none;cursor:crosshair}`;
    document.head.appendChild(css);

    const wrap = document.createElement("section");
    wrap.id = "fm1-roll";
    wrap.setAttribute("aria-label", "Piano roll");
    wrap.innerHTML = `
      <div class="roll-bar">
        <span class="roll-brand">Piano roll</span>
        <span class="roll-status" id="roll-count"></span>
        <button type="button" class="roll-toggle" id="roll-toggle" aria-expanded="false">▸ Show piano roll</button>
      </div>
      <div class="roll-body" id="roll-body" hidden>
        <div class="roll-tools">
          <button type="button" id="roll-play" aria-pressed="false" title="Play or stop the loop">▶ Play</button>
          <button type="button" id="roll-rec" aria-pressed="false" title="Record what you play (panel keys, computer keys, MIDI in) into the roll">● Rec</button>
          <label>Bars <select id="roll-bars" aria-label="Loop length in bars">
            <option value="1">1</option><option value="2">2</option><option value="4">4</option></select></label>
          <label>Note <select id="roll-len" aria-label="Length of drawn notes">
            <option value="1">16th</option><option value="2">8th</option><option value="4">quarter</option><option value="8">half</option></select></label>
          <button type="button" id="roll-oct-dn" title="Shift the view down an octave">Oct −</button>
          <button type="button" id="roll-oct-up" title="Shift the view up an octave">Oct +</button>
          <button type="button" id="roll-clear" title="Remove every note">Clear</button>
          <span class="roll-status" id="roll-status">Click the grid to draw · click a note to delete it</span>
        </div>
        <canvas id="roll-canvas" height="376"></canvas>
      </div>`;
    bay.insertAdjacentElement("afterend", wrap);

    const body = wrap.querySelector("#roll-body");
    const toggle = wrap.querySelector("#roll-toggle");
    const count = wrap.querySelector("#roll-count");
    const canvas = wrap.querySelector("#roll-canvas");
    const ctx = canvas.getContext("2d");
    const playBtn = wrap.querySelector("#roll-play");
    const recBtn = wrap.querySelector("#roll-rec");
    const status = wrap.querySelector("#roll-status");
    wrap.querySelector("#roll-bars").value = String(bars);
    wrap.querySelector("#roll-len").value = String(drawLen);

    const isOpen = () => { try { return localStorage.getItem("fm1.roll.open") === "1"; } catch { return false; } };
    const applyOpen = () => {
      const open = isOpen();
      body.hidden = !open;
      toggle.textContent = open ? "▾ Hide" : "▸ Show piano roll";
      toggle.setAttribute("aria-expanded", String(open));
      if (open) { resize(); draw(); }
    };
    toggle.onclick = () => {
      try { localStorage.setItem("fm1.roll.open", isOpen() ? "0" : "1"); } catch {}
      applyOpen();
      window.dispatchEvent(new Event("resize"));
    };

    // ---- drawing -------------------------------------------------------------
    const RULER = 16, ROWH = 10;
    let viewW = 0;
    const pitchOfRow = (row) => basePitch + (ROWS - 1 - row);
    const rowOfPitch = (p) => basePitch + ROWS - 1 - p;
    const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
    function resize() {
      const w = canvas.clientWidth || wrap.clientWidth || 800;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round((RULER + ROWS * ROWH) * dpr);
      canvas.style.height = `${RULER + ROWS * ROWH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      viewW = w;
    }
    function draw(playStep = -1) {
      if (body.hidden || !viewW) return;
      const w = viewW, steps = totalSteps();
      const cs = getComputedStyle(document.documentElement);
      const amber = (cs.getPropertyValue("--amber") || "#d8a03c").trim() || "#d8a03c";
      ctx.clearRect(0, 0, w, RULER + ROWS * ROWH);
      // ruler
      ctx.fillStyle = "#141519"; ctx.fillRect(0, 0, w, RULER);
      ctx.font = "600 8px 'Space Mono',monospace"; ctx.fillStyle = "#8a909a";
      for (let b = 0; b < bars; b++) ctx.fillText(String(b + 1), (b * STEPS_PER_BAR / steps) * w + 3, 11);
      // rows
      for (let r = 0; r < ROWS; r++) {
        const p = pitchOfRow(r), y = RULER + r * ROWH;
        const black = [1, 3, 6, 8, 10].includes(p % 12);
        ctx.fillStyle = black ? "#101114" : "#17181c";
        ctx.fillRect(0, y, w, ROWH);
        if (p % 12 === 0) { ctx.fillStyle = "#8a909a"; ctx.fillText(`${NAMES[0]}${Math.floor(p / 12) - 1}`, 2, y + ROWH - 2); }
        ctx.fillStyle = "rgba(255,255,255,.045)"; ctx.fillRect(0, y + ROWH - 1, w, 1);
      }
      // columns
      for (let s = 0; s <= steps; s++) {
        const x = (s / steps) * w;
        ctx.fillStyle = s % STEPS_PER_BAR === 0 ? "rgba(255,255,255,.20)" : s % 4 === 0 ? "rgba(255,255,255,.10)" : "rgba(255,255,255,.04)";
        ctx.fillRect(x, RULER, 1, ROWS * ROWH);
      }
      if (playStep >= 0) {
        ctx.fillStyle = "rgba(255,255,255,.08)";
        ctx.fillRect((playStep / steps) * w, RULER, w / steps, ROWS * ROWH);
      }
      // notes
      for (const n of notes) {
        const row = rowOfPitch(n.p);
        if (row < 0 || row >= ROWS) continue;
        const x = (n.s / steps) * w, nw = Math.max(3, (n.l / steps) * w - 1);
        const y = RULER + row * ROWH + 1;
        ctx.fillStyle = amber;
        ctx.globalAlpha = 0.45 + 0.55 * ((n.v || 100) / 127);
        ctx.beginPath(); ctx.roundRect(x, y, nw, ROWH - 2, 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    const syncCount = () => { count.textContent = notes.length ? `${notes.length} note${notes.length === 1 ? "" : "s"} · ${bars} bar${bars === 1 ? "" : "s"}` : ""; };

    // ---- playback --------------------------------------------------------------
    let playing = false, schedTimer = 0, raf = 0;
    let startCtx = 0, nextStep = 0, nextTime = 0;
    const sounding = new Map(); // pitch -> off time (ctx seconds)
    const nowS = () => (window.FM1 && window.FM1.context && window.FM1.context()) ? window.FM1.context().currentTime : performance.now() / 1000;
    const send = (bytes) => { try { window.FM1 && window.FM1.midi(bytes); } catch {} };
    const noteOn = (p, v) => send([0x90, p & 0x7f, v & 0x7f]);
    const noteOff = (p) => send([0x80, p & 0x7f, 0]);
    function schedule() {
      const ahead = nowS() + 0.12, sd = stepMs(bpm()) / 1000, steps = totalSteps();
      while (nextTime < ahead) {
        const at = nextTime, step = nextStep;
        const delay = Math.max(0, (at - nowS()) * 1000);
        for (const n of notes) {
          if (n.s !== step) continue;
          const p = n.p, v = n.v || 100, offDelay = delay + n.l * sd * 1000;
          setTimeout(() => { if (playing) noteOn(p, v); }, delay);
          setTimeout(() => { if (playing) noteOff(p); }, offDelay);
          sounding.set(p, at + n.l * sd);
        }
        nextStep = (step + 1) % steps;
        nextTime += sd;
      }
    }
    function playhead() {
      if (!playing) return;
      const elapsed = (nowS() - startCtx) * 1000;
      draw(stepAt(elapsed, bpm(), totalSteps()));
      raf = requestAnimationFrame(playhead);
    }
    function start() {
      if (playing) return;
      playing = true;
      playBtn.textContent = "■ Stop"; playBtn.setAttribute("aria-pressed", "true");
      startCtx = nowS() + 0.06; nextStep = 0; nextTime = startCtx;
      schedTimer = setInterval(schedule, 25); schedule();
      playhead();
      status.textContent = recArmed ? "Recording — play the keys, panel or MIDI in" : "Playing — notes go to the emulator and the picked MIDI out";
    }
    function stop() {
      if (!playing) return;
      playing = false;
      playBtn.textContent = "▶ Play"; playBtn.setAttribute("aria-pressed", "false");
      clearInterval(schedTimer); cancelAnimationFrame(raf);
      for (const p of sounding.keys()) noteOff(p);
      sounding.clear();
      send([0xb0, 123, 0]);
      flushPending();
      draw();
      status.textContent = "Click the grid to draw · click a note to delete it";
    }
    playBtn.onclick = () => (playing ? stop() : start());

    // ---- recording ---------------------------------------------------------------
    let recArmed = false;
    const pendingOn = new Map(); // pitch -> { stepFloat, t }
    const posFloat = () => ((nowS() - startCtx) * 1000) / stepMs(bpm());
    function flushPending() {
      if (!playing) { pendingOn.clear(); return; }
      const steps = totalSteps();
      for (const [p, on] of pendingOn) {
        const s = ((Math.floor(on.stepFloat) % steps) + steps) % steps;
        notes.push({ p, s, l: 1, v: on.v });
      }
      pendingOn.clear();
      if (notes.length) { save(); syncCount(); }
    }
    if (window.FM1 && window.FM1.onMidi) {
      window.FM1.onMidi((bytes) => {
        if (!recArmed || !playing || !bytes || bytes.length < 3) return;
        const st = bytes[0] & 0xf0, p = bytes[1], v = bytes[2];
        if (st === 0x90 && v > 0) {
          pendingOn.set(p, { stepFloat: posFloat(), v });
        } else if (st === 0x80 || (st === 0x90 && v === 0)) {
          const on = pendingOn.get(p);
          if (!on) return;
          pendingOn.delete(p);
          const steps = totalSteps();
          const startStep = stepAt(on.stepFloat * stepMs(bpm()), bpm(), steps);
          let len = lenSteps((posFloat() - on.stepFloat) * stepMs(bpm()), bpm(), steps);
          notes.push({ p, s: startStep, l: len, v: on.v });
          notes.sort((a, b) => a.s - b.s || a.p - b.p);
          save(); syncCount(); draw(stepAt((nowS() - startCtx) * 1000, bpm(), steps));
        }
      });
    }
    recBtn.onclick = () => {
      recArmed = !recArmed;
      recBtn.setAttribute("aria-pressed", String(recArmed));
      if (recArmed && !playing) start();
      status.textContent = recArmed ? "Recording — play the keys, panel or MIDI in" : "Click the grid to draw · click a note to delete it";
    };

    // ---- editing ---------------------------------------------------------------
    let drag = null; // { note, startStep }
    const posOf = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    canvas.addEventListener("pointerdown", (e) => {
      const { x, y } = posOf(e);
      const cell = cellAt(x, y, viewW, RULER, ROWH, totalSteps(), ROWS);
      if (!cell) return;
      const pitch = pitchOfRow(cell.row);
      const hit = notes.findIndex((n) => noteCovers(n, pitch, cell.step));
      if (hit >= 0) { // click a note: delete it
        notes.splice(hit, 1); save(); syncCount(); draw(); return;
      }
      const n = { p: pitch, s: cell.step, l: Math.min(drawLen, totalSteps() - cell.step), v: 100 };
      notes.push(n); notes.sort((a, b) => a.s - b.s || a.p - b.p);
      drag = { note: n, startStep: cell.step };
      canvas.setPointerCapture(e.pointerId);
      noteOn(pitch, 100); setTimeout(() => noteOff(pitch), 160); // audition through the same path
      save(); syncCount(); draw();
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const { x } = posOf(e);
      const step = Math.floor((x / viewW) * totalSteps());
      drag.note.l = clamp(step - drag.startStep + 1, 1, totalSteps() - drag.startStep);
      draw();
    });
    const endDrag = () => { if (drag) { drag = null; save(); draw(); } };
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);

    wrap.querySelector("#roll-bars").onchange = (e) => { bars = Number(e.target.value) || 2; save(); syncCount(); draw(); };
    wrap.querySelector("#roll-len").onchange = (e) => { drawLen = Number(e.target.value) || 1; save(); };
    wrap.querySelector("#roll-oct-dn").onclick = () => { basePitch = clamp(basePitch - 12, 12, 84); save(); draw(); };
    wrap.querySelector("#roll-oct-up").onclick = () => { basePitch = clamp(basePitch + 12, 12, 84); save(); draw(); };
    wrap.querySelector("#roll-clear").onclick = () => { notes = []; save(); syncCount(); draw(); };

    if (window.ResizeObserver) new ResizeObserver(() => { if (!body.hidden) { resize(); draw(); } }).observe(wrap);
    window.addEventListener("resize", () => { if (!body.hidden) { resize(); draw(); } });
    document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });

    syncCount();
    applyOpen();

    window.FM1PianoRoll = {
      notes: () => notes.slice(),
      isPlaying: () => playing,
      start, stop,
      _model: { STEPS_PER_BAR, stepMs, stepAt, lenSteps, cellAt, noteCovers },
    };
  });
})();
