// One-command stats snapshot for briksquared/fm1-emulator.
// Usage: node tools/fm1-stats.mjs
// Reads public repo + release data. Set GITHUB_TOKEN to also pull traffic
// (views/clones) and draft releases; without it those sections say so.
const REPO = "briksquared/fm1-emulator";
const token = process.env.GITHUB_TOKEN || "";
const headers = { "User-Agent": "fm1-stats", Accept: "application/vnd.github+json" };
if (token) headers.Authorization = `Bearer ${token}`;

async function api(path) {
  const r = await fetch(`https://api.github.com/repos/${REPO}${path}`, { headers });
  if (!r.ok) return { error: r.status };
  return r.json();
}

const repo = await api("");
if (repo.error) { console.log(`repo lookup failed: HTTP ${repo.error}`); process.exit(1); }
console.log(`# ${REPO} — stats snapshot ${new Date().toISOString()}`);
console.log(`stars ${repo.stargazers_count} · forks ${repo.forks_count} · watchers ${repo.subscribers_count} · open issues ${repo.open_issues_count} · size ${(repo.size / 1024).toFixed(1)} MiB`);

const releases = await api("/releases?per_page=20");
if (Array.isArray(releases)) {
  let grand = 0;
  for (const rel of releases) {
    const total = rel.assets.reduce((a, x) => a + x.download_count, 0);
    grand += total;
    console.log(`\n${rel.tag_name}${rel.draft ? " (draft)" : ""} — ${total} downloads`);
    for (const a of rel.assets) console.log(`  ${a.name}: ${a.download_count}`);
  }
  console.log(`\nALL RELEASES: ${grand} downloads`);
} else {
  console.log(`releases lookup failed: HTTP ${releases.error}`);
}

if (token) {
  for (const kind of ["views", "clones"]) {
    const t = await api(`/traffic/${kind}`);
    console.log(t.error ? `traffic/${kind}: HTTP ${t.error}` : `traffic/${kind} (14d): count ${t.count}, uniques ${t.uniques}`);
  }
} else {
  console.log("traffic (views/clones): needs GITHUB_TOKEN — skipped");
}
