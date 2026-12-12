#!/usr/bin/env node
// Piano roll (v1.1.6): the pure step/quantize model is exercised for real by
// extracting it from the shipped module; the DOM wiring is pattern-checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const text = (f) => readFileSync(resolve(root, f), "utf8");
const src = text("site/emulator/pianoroll.js");

const m = src.match(/\/\/ === pure model \(unit-tested by ci\/pianoroll-tests\.mjs\) ===([\s\S]*?)\/\/ === end pure model ===/);
assert.ok(m, "pure model section is marked for extraction");
const model = new Function(`${m[1]}; return { STEPS_PER_BAR, stepMs, stepAt, lenSteps, cellAt, noteCovers };`)();

let n = 0;
const eq = (a, b, msg) => { assert.equal(a, b, msg); n++; };

// Tempo math: at 120 BPM a 16th step is 125 ms; at 60 BPM, 250 ms.
eq(model.STEPS_PER_BAR, 16, "16 steps per bar");
eq(model.stepMs(120), 125, "step is 125 ms at 120 BPM");
eq(model.stepMs(60), 250, "step is 250 ms at 60 BPM");
eq(model.stepMs(0), 125, "missing tempo falls back to 120 BPM");
eq(model.stepMs(9999), model.stepMs(300), "tempo is clamped");

// Step mapping wraps around the loop.
eq(model.stepAt(0, 120, 32), 0, "time zero is step zero");
eq(model.stepAt(124, 120, 32), 0, "just before the second step");
eq(model.stepAt(125, 120, 32), 1, "second step at 125 ms");
eq(model.stepAt(125 * 32, 120, 32), 0, "wraps after a full 2-bar loop");
eq(model.stepAt(125 * 33, 120, 32), 1, "wrap keeps the remainder");

// Held-note lengths quantize to whole steps, minimum one.
eq(model.lenSteps(10, 120, 32), 1, "a tap is one step");
eq(model.lenSteps(300, 120, 32), 2, "300 ms at 120 BPM is two steps");
eq(model.lenSteps(99999, 120, 32), 32, "length clamps to the loop");

// Grid hit-testing.
assert.deepEqual(model.cellAt(0, 16, 800, 16, 10, 32, 36), { step: 0, row: 0 }); n++;
assert.deepEqual(model.cellAt(799, 375, 800, 16, 10, 32, 36), { step: 31, row: 35 }); n++;
eq(model.cellAt(10, 5, 800, 16, 10, 32, 36), null, "the ruler is not a cell");
eq(model.cellAt(900, 100, 800, 16, 10, 32, 36), null, "outside the grid is no cell");

// Note coverage drives click-to-delete.
eq(model.noteCovers({ p: 60, s: 4, l: 3 }, 60, 6), true, "inside the note");
eq(model.noteCovers({ p: 60, s: 4, l: 3 }, 60, 7), false, "past the note's end");
eq(model.noteCovers({ p: 60, s: 4, l: 3 }, 61, 5), false, "another pitch");

// Wiring: SMK-only, mounted under the plugin bay, pluggable via the page's own
// MIDI paths, collapsible and persisted.
assert.match(src, /dataset\.device !== "smk37"/, "piano roll is SMK-37 only");
assert.match(src, /insertAdjacentElement\("afterend", wrap\)/, "roll mounts directly under the plugin bay");
assert.match(src, /window\.FM1\.midi/, "playback goes through FM1.midi (emulator + MIDI out)");
assert.match(src, /window\.FM1\.onMidi/, "recording taps FM1.onMidi");
assert.match(src, /fm1\.roll\.v1/, "pattern persists in localStorage");
assert.match(src, /fm1\.roll\.open/, "open state persists");
assert.match(src, /roll-toggle/, "roll is user-summoned via its toggle");
const html = text("site/emulator/smk37/index.html");
assert.match(html, /pianoroll\.js\?v=\d+/, "SMK page loads the piano roll");
assert.doesNotMatch(text("site/emulator/index.html"), /pianoroll\.js/, "FM-1 page does not load the piano roll");

console.log(`PASS: ${n} pianoroll tests`);
