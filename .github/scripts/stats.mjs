import { mkdir, writeFile } from "node:fs/promises";

const owner = process.env.GITHUB_REPOSITORY_OWNER;
const token = process.env.GITHUB_TOKEN;

const headers = {
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "profile-stats",
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
};

async function api(path) {
  const res = await fetch(`https://api.github.com${path}`, { headers });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${path}`);
  return res.json();
}

const repos = [];
for (let page = 1; ; page++) {
  const batch = await api(`/users/${owner}/repos?type=owner&per_page=100&page=${page}`);
  repos.push(...batch);
  if (batch.length < 100) break;
}

// Count my own projects: no forks, and not the profile repo itself.
const mine = repos.filter((r) => !r.fork && r.name.toLowerCase() !== owner.toLowerCase());

const totals = {};
for (const r of mine) {
  const langs = await api(`/repos/${owner}/${r.name}/languages`);
  for (const [name, bytes] of Object.entries(langs)) {
    totals[name] = (totals[name] || 0) + bytes;
  }
}

const sum = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
const top = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 5);
const projects = mine.length;
const langCount = Object.keys(totals).length;
const date = new Date().toISOString().slice(0, 10);

const colors = ["#DDAFC2", "#BDA9D8", "#E9D99F", "#B9CDBB", "#C5D6E8"];
const esc = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const rows = top
  .map(([name, bytes], i) => {
    const pct = (bytes / sum) * 100;
    const y = 72 + i * 32;
    const w = Math.max(6, Math.round(pct * 3));
    return `<text x="400" y="${y + 13}" class="tx" font-size="14">${esc(name)}</text>
<rect x="520" y="${y}" width="${w}" height="16" rx="8" fill="${colors[i]}"/>
<text x="${520 + w + 10}" y="${y + 13}" class="sb" font-size="12">${pct.toFixed(1)}%</text>`;
  })
  .join("\n");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 250" width="900" height="250" role="img" aria-label="${projects} projects and ${langCount} languages">
<style>
:root{--bg:#FBF6F2;--tx:#5A4A42;--sb:#7A6A62;--ln:#E4D8D2}
@media (prefers-color-scheme:dark){:root{--bg:#1F1A26;--tx:#F4EAF0;--sb:#BBAEBB;--ln:#3A3244}}
text{font-family:Georgia,'Times New Roman',serif}
.bg{fill:var(--bg)}.tx{fill:var(--tx)}.sb{fill:var(--sb)}.ln{fill:none;stroke:var(--ln);stroke-width:1.5}
</style>
<rect class="bg" width="900" height="250" rx="22"/>
<rect class="ln" x="1" y="1" width="898" height="248" rx="21"/>
<circle cx="120" cy="100" r="54" fill="#DDAFC2" fill-opacity=".38"/>
<circle cx="270" cy="100" r="54" fill="#BDA9D8" fill-opacity=".38"/>
<text x="120" y="114" text-anchor="middle" class="tx" font-size="40" font-weight="700">${projects}</text>
<text x="120" y="176" text-anchor="middle" class="sb" font-size="13" letter-spacing="3">PROJECTS</text>
<text x="270" y="114" text-anchor="middle" class="tx" font-size="40" font-weight="700">${langCount}</text>
<text x="270" y="176" text-anchor="middle" class="sb" font-size="13" letter-spacing="3">LANGUAGES</text>
<text x="40" y="226" class="sb" font-size="11">updated ${date} · public repos only</text>
<text x="400" y="50" class="sb" font-size="12" letter-spacing="4">MOST USED LANGUAGES</text>
${rows}
</svg>`;

await mkdir("dist", { recursive: true });
await writeFile("dist/stats.svg", svg);
console.log(`stats.svg written: ${projects} projects, ${langCount} languages`);
