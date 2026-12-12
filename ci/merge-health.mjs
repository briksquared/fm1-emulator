// Merge ci/out/smk-audit results into site/emulator/boot-health.json.
// Ids shared with the FM-1 catalog (juicy, vector37 — different bytes there) are
// skipped: the shared health file's entry for those ids describes the FM-1
// package, and overwriting it would mislabel the FM-1 page.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const healthPath = resolve(root, "site/emulator/boot-health.json");
const health = JSON.parse(readFileSync(healthPath, "utf8"));
const report = JSON.parse(readFileSync(resolve(root, "ci/out/smk-audit/report.json"), "utf8"));
const fm1Ids = new Set(JSON.parse(readFileSync(resolve(root, "site/emulator/firmwares.json"), "utf8")).firmwares.map((f) => f.id));
let added = 0, skipped = [];
for (const r of report.results) {
  if (fm1Ids.has(r.id)) { skipped.push(r.id); continue; }
  health.entries[r.id] = { status: r.status };
  added++;
}
const counts = {};
for (const e of Object.values(health.entries)) counts[e.status] = (counts[e.status] || 0) + 1;
health.counts = counts;
health.checked = "2026-12-12";
writeFileSync(healthPath, JSON.stringify(health, null, 2) + "\n");
console.log(`health merged: +${added} SMK entries, skipped shared ids [${skipped.join(", ")}], totals:`, JSON.stringify(counts), "entries:", Object.keys(health.entries).length);
