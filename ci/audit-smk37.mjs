// Boot every bundled SMK-37 package in an isolated WASM instance and inspect its
// LCD and audio output — the SMK-37 counterpart of ci/audit-firmwares.mjs. Results
// feed site/emulator/boot-health.json: a non-"ok" status becomes a warn label in
// the gallery, never a removal (Brik's standing rule: label, don't pull).
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const emulator = resolve(here, "../site/emulator");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

if (!isMainThread) {
  const { entry, module, seconds, clock } = workerData;
  const result = { id: entry.id, name: entry.name, package: entry.package };
  try {
    const bytes = readFileSync(resolve(emulator, entry.package));
    result.packageHash = sha256(bytes);
    const jitSource = readFileSync(resolve(emulator, "jit.js")).toString("base64");
    const { jitImports } = await import(`data:text/javascript;base64,${jitSource}`);
    let machine;
    machine = new WebAssembly.Instance(module, { env: jitImports(() => machine) }).exports;
    machine.fm1_jit(0, 16);
    machine.fm1_ahead(1024);
    const pointer = machine.fm1_alloc(bytes.length);
    new Uint8Array(machine.memory.buffer, pointer, bytes.length).set(bytes);
    if (machine.fm1_boot_fwsc(pointer, bytes.length, 0, 0, clock) !== 0) {
      throw new Error("package boot rejected");
    }
    const resourceSource = readFileSync(resolve(emulator, "package-resources.js")).toString("base64");
    const { applyPackageResources } = await import(`data:text/javascript;base64,${resourceSource}`);
    result.resourceBytes = applyPackageResources(machine, bytes);
    machine.fm1_usb_plug();

    const total = 44100 * seconds;
    const marks = [0.4, 0.6, 0.8, 1.0];
    const samples = [];
    let mark = 0, peak = 0, played = false;
    const started = performance.now();
    for (let frame = 0; frame < total; frame += 128) {
      // SMK-37 firmwares are keyboard instruments: most sit silent until played.
      // Halfway through the boot window, play a C-major triad into the device so
      // "silent" means silent *when played*, not just idle at boot.
      if (!played && frame >= total * 0.5) {
        played = true;
        for (const k of [12, 16, 19]) machine.fm1_key(k, 1);
        for (const b of [0x90, 60, 100, 0x90, 64, 100, 0x90, 67, 100]) machine.fm1_midi(b);
      }
      if (played && frame >= total * 0.9) {
        for (const k of [12, 16, 19]) machine.fm1_key(k, 0);
      }
      machine.fm1_render(128, 4_000_000);
      const lp = machine.fm1_out_l(), rp = machine.fm1_out_r();
      const l = new Float32Array(machine.memory.buffer, lp, 128);
      const r = new Float32Array(machine.memory.buffer, rp, 128);
      for (let i = 0; i < 128; i++) {
        const a = Math.abs(l[i]), b = Math.abs(r[i]);
        if (a > peak) peak = a;
        if (b > peak) peak = b;
      }
      if (mark < marks.length && frame >= total * marks[mark]) {
        const lcd = new Uint16Array(machine.memory.buffer, machine.fm1_lcd(), 240 * 240);
        samples.push(new Set(lcd).size);
        mark += 1;
      }
    }
    result.wallMs = Math.round(performance.now() - started);
    result.peak = peak;
    result.colorsSamples = samples;
    result.colorsMax = samples.length ? Math.max(...samples) : 0;
    result.halted = Boolean(machine.fm1_halted());
    result.board = machine.fm1_board();
    // Same status vocabulary as site/emulator/boot-health.json.
    result.status = result.halted ? "halts"
      : result.colorsMax < 2 ? "blank"
      : peak <= 0.0001 ? "silent"
      : "ok";
  } catch (error) {
    result.error = String(error);
    result.status = "error";
  }
  parentPort.postMessage(result);
} else {
  const args = process.argv.slice(2);
  const outIndex = args.indexOf("--out");
  if (outIndex < 0 || !args[outIndex + 1]) {
    throw new Error("usage: node ci/audit-smk37.mjs --out DIRECTORY [--seconds N] [--timeout N] [ID ...]");
  }
  const output = resolve(args[outIndex + 1]);
  args.splice(outIndex, 2);
  const option = (name, fallback) => {
    const index = args.indexOf(name);
    if (index < 0) return fallback;
    const value = Number(args[index + 1]);
    args.splice(index, 2);
    if (!Number.isFinite(value) || value <= 0) throw new Error(`invalid ${name}`);
    return value;
  };
  const seconds = option("--seconds", 3);
  const timeout = option("--timeout", 60);
  const clock = option("--clock", 100);
  mkdirSync(output, { recursive: true });
  const catalog = JSON.parse(readFileSync(resolve(emulator, "smk37", "firmwares.json"))).firmwares;
  const entries = catalog.filter((firmware) => firmware.package && (!args.length || args.includes(firmware.id)));
  const module = new WebAssembly.Module(readFileSync(resolve(emulator, "fm1_web.wasm")));
  const results = [];
  let next = 0;

  async function run() {
    while (next < entries.length) {
      const entry = entries[next++];
      const result = await new Promise((finishPromise) => {
        const worker = new Worker(new URL(import.meta.url), {
          workerData: { entry, module, seconds, clock },
        });
        let done = false;
        const finish = (value) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          finishPromise(value);
        };
        const timer = setTimeout(() => {
          worker.terminate();
          finish({ id: entry.id, status: "slow", error: `${timeout}-second audit timeout` });
        }, timeout * 1000);
        worker.once("message", finish);
        worker.once("error", (error) => finish({ id: entry.id, status: "error", error: String(error) }));
        worker.once("exit", (code) => {
          if (!done) finish({ id: entry.id, status: "error", error: `worker exited ${code}` });
        });
      });
      results.push(result);
      console.log(`audited ${results.length}/${entries.length}: ${result.id} -> ${result.status}`);
    }
  }

  await Promise.all([run(), run(), run()]);
  const health = {};
  for (const r of results) health[r.id] = { status: r.status };
  writeFileSync(resolve(output, "report.json"), JSON.stringify({ count: results.length, seconds, clock, results }, null, 2));
  writeFileSync(resolve(output, "health.json"), JSON.stringify(health, null, 2));
  const byStatus = {};
  for (const r of results) byStatus[r.status] = (byStatus[r.status] || 0) + 1;
  console.log(JSON.stringify({ count: results.length, byStatus }));
}
