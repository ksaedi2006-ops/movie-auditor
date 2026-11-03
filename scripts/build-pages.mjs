#!/usr/bin/env node
// Runs after `vite build`. Turns public/movies.json into static, crawlable
// ranking pages (best of a year / decade / genre, a director's films, an
// actor's films) written into dist/, plus a sitemap that lists all of them.
// The interactive app is a client-rendered single page, so on its own search
// engines see almost nothing; these pages give every common "best X movies"
// search something real to land on, and each links into the app.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const DIST = join(ROOT, "dist");
const SITE = "https://movieauditor.org";

const MIN_YEAR_FILMS = 20;
const MIN_DECADE_FILMS = 50;
const MIN_DIRECTOR_FILMS = 4;
const MIN_ACTOR_FILMS = 8;
const CAP = { year: 50, decade: 100, genre: 100, director: 60, actor: 60 };

const catalog = JSON.parse(
  await readFile(join(ROOT, "public", "movies.json"), "utf8"),
);
const movies = catalog.movies;
const lastmod = String(catalog.generatedAt).slice(0, 10);

// ---------- helpers ----------
const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const jsonLd = (obj) =>
  JSON.stringify(obj).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");

function slugify(s) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Same idea as src/data/deriveMovies.js: rank by the weighted score, never
// by the raw one. IMDb first, falling back to TMDB for the few without it.
const rankScore = (m) => m.imdbWeighted ?? m.tmdbWeighted ?? -1;
const byRank = (a, b) => rankScore(b) - rankScore(a);

const fmt = {
  imdb: (v) => (v == null ? "-" : v.toFixed(1)),
  tmdb: (v) => (v == null ? "-" : v.toFixed(1)),
  rt: (v) => (v == null ? "-" : `${Math.round(v)}%`),
  meta: (v) => (v == null ? "-" : String(Math.round(v))),
};

const appLink = (params) => {
  const q = new URLSearchParams(params).toString();
  return q ? `/?${q}` : "/";
};

function stats(list) {
  const withImdb = list.filter((m) => m.imdb != null);
  const avg = withImdb.length
    ? withImdb.reduce((s, m) => s + m.imdb, 0) / withImdb.length
    : null;
  let split = null;
  for (const m of list) {
    if (m.imdb == null || m.metacritic == null) continue;
    const gap = Math.abs(m.imdb * 10 - m.metacritic);
    if (!split || gap > split.gap) split = { m, gap };
  }
  return { avg, split: split && split.gap >= 15 ? split.m : null };
}

const CAVEAT =
  "Our catalog covers roughly the 8,800 most-rated films on TMDB, so lesser-known titles may be missing. Order uses a confidence-weighted IMDb score so a perfect score from a handful of votes does not beat a well-established classic; the scores shown are the raw ones.";

// ---------- page template ----------
function renderPage({ path, title, description, h1, intro, list, related, crumbs, openIn, showGap = false, note = CAVEAT }) {
  const url = SITE + path;
  const rows = list
    .map((m, i) => {
      const q = encodeURIComponent(m.title);
      return `<tr>
<td class="n">${i + 1}</td>
<td class="t"><a href="/?q=${q}">${esc(m.title)}</a> <span class="y">'${m.year}</span></td>
<td class="g">${esc(m.genres.join(" / ") || "-")}</td>
<td class="s">${fmt.imdb(m.imdb)}</td>
<td class="s">${fmt.rt(m.rtCritic)}</td>
<td class="s">${fmt.meta(m.metacritic)}</td>
<td class="s">${fmt.tmdb(m.tmdb)}</td>
<td class="d">${esc(m.director ?? "-")}</td>${showGap ? `\n<td class="s">${m.gap > 0 ? "+" : ""}${m.gap}</td>` : ""}
</tr>`;
    })
    .join("\n");

  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: crumbs.map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: c.name,
        item: SITE + c.path,
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: h1,
      itemListElement: list.map((m, i) => ({
        "@type": "ListItem",
        position: i + 1,
        item: {
          "@type": "Movie",
          name: m.title,
          dateCreated: String(m.year),
          ...(m.director ? { director: { "@type": "Person", name: m.director } } : {}),
        },
      })),
    },
  ];

  const relatedHtml = related
    .filter((grp) => grp.links.length > 0)
    .map(
      (grp) =>
        `<section><h2>${esc(grp.heading)}</h2><p class="links">${grp.links
          .map((l) => `<a href="${l.path}">${esc(l.name)}</a>`)
          .join(" ")}</p></section>`,
    )
    .join("\n");

  const crumbHtml = crumbs
    .map((c, i) =>
      i === crumbs.length - 1
        ? `<span>${esc(c.name)}</span>`
        : `<a href="${c.path}">${esc(c.name)}</a>`,
    )
    .join(" &rsaquo; ");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<link rel="canonical" href="${url}" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Movie Auditor" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:url" content="${url}" />
<meta property="og:image" content="${SITE}/og-image.png" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600;700&family=JetBrains+Mono:wght@400;700&display=swap" rel="stylesheet" />
<style>${CSS}</style>
<script type="application/ld+json">${jsonLd(ld[0])}</script>
<script type="application/ld+json">${jsonLd(ld[1])}</script>
<script defer src="/_vercel/insights/script.js"></script>
</head>
<body>
<header class="top"><a class="brand" href="/">Movie <span>Auditor</span></a><nav><a href="/best">Rankings</a><a href="${openIn}">Open interactive table</a></nav></header>
<main>
<p class="crumbs">${crumbHtml}</p>
<h1>${esc(h1)}</h1>
<p class="intro">${intro}</p>
<p><a class="cta" href="${openIn}">Filter, sort and search this list live</a></p>
<div class="scroll"><table>
<thead><tr><th>#</th><th>Movie</th><th>Genre</th><th>IMDb</th><th>Tomato</th><th>Meta</th><th>TMDB</th><th>Director</th>${showGap ? "<th>Gap</th>" : ""}</tr></thead>
<tbody>
${rows}
</tbody></table></div>
<p class="note">${esc(note)}</p>
${relatedHtml}
</main>
<footer>This product uses the TMDB API but is not endorsed or certified by TMDB. Additional data from OMDb. <a href="/">Movie Auditor</a></footer>
</body>
</html>
`;
}

const CSS = `
:root{--bg:#0a0a0a;--text:#ededed;--dim:#7e7e7e;--accent:#c9a227;--line:rgba(255,255,255,.08)}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.55 "IBM Plex Sans",system-ui,sans-serif}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
.top{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:14px 20px;border-bottom:1px solid var(--line);flex-wrap:wrap}
.brand{font-weight:700;font-size:17px;color:var(--text)}.brand span{color:var(--accent)}
.top nav{display:flex;gap:18px;font-size:13px}
main{max-width:1000px;margin:0 auto;padding:20px}
.crumbs{font-size:12px;color:var(--dim);margin:0 0 6px}.crumbs a{color:var(--dim)}
h1{font-size:26px;line-height:1.25;margin:4px 0 10px}
h2{font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:var(--dim);margin:26px 0 8px}
.intro{color:#cfcfcf;max-width:760px}
.cta{display:inline-block;border:1px solid var(--accent);border-radius:4px;padding:6px 12px;font-size:13px;margin:4px 0 16px}
.scroll{overflow-x:auto;border-top:1px solid var(--line)}
table{border-collapse:collapse;width:100%;min-width:720px;font-size:13px}
th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--dim);padding:8px 10px 8px 0;font-weight:600}
td{padding:9px 10px 9px 0;border-top:1px solid var(--line);vertical-align:top}
td.n{color:var(--dim);width:32px}td.t a{color:var(--text);font-weight:600}td.t a:hover{color:var(--accent)}
.y,td.g,td.d{color:var(--dim)}
td.s{font-family:"JetBrains Mono",monospace;white-space:nowrap}
.note{font-size:12px;color:var(--dim);max-width:760px;margin-top:18px}
.links{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:13px;margin:0}
footer{max-width:1000px;margin:30px auto 0;padding:16px 20px 30px;border-top:1px solid var(--line);font-size:12px;color:var(--dim)}
@media(max-width:600px){h1{font-size:21px}main{padding:14px}table{min-width:0}th:nth-child(3),td.g,th:nth-child(8),td.d{display:none}td.s{padding-right:6px}th{padding-right:6px}}
`;

// ---------- collect pages ----------
const urls = new Set(["/"]);
const written = [];
const usedSlugs = { director: new Map(), actor: new Map() };

async function emit(page) {
  const file = join(DIST, page.path.replace(/^\//, ""), "index.html");
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, renderPage(page));
  urls.add(page.path);
  written.push(page.path);
}

function describe(prefix, list, n) {
  const top = list[0];
  const bit = top ? ` #1: ${top.title} (IMDb ${fmt.imdb(top.imdb)}).` : "";
  const d = `${prefix} Scores from IMDb, Rotten Tomatoes, Metacritic and TMDB side by side.${bit}`;
  return d.length > 158 ? d.slice(0, 155) + "..." : d;
}

function introText({ lead, total, list }) {
  const { avg, split } = stats(list);
  const top = list[0];
  let t = `${lead} `;
  if (top)
    t += `Top of the list is <strong>${esc(top.title)}</strong> (${top.year}), at ${fmt.imdb(top.imdb)} on IMDb. `;
  if (avg != null) t += `The average IMDb score across this list is ${avg.toFixed(1)}. `;
  if (split)
    t += `Biggest split between audiences and critics: <strong>${esc(split.title)}</strong>, ${fmt.imdb(split.imdb)} on IMDb against ${fmt.meta(split.metacritic)} on Metacritic.`;
  return t.trim();
}

const GENRES = [...new Set(movies.flatMap((m) => m.genres))].sort();
const byYear = new Map();
for (const m of movies) {
  if (!byYear.has(m.year)) byYear.set(m.year, []);
  byYear.get(m.year).push(m);
}
const yearList = [...byYear.keys()]
  .filter((y) => byYear.get(y).length >= MIN_YEAR_FILMS)
  .sort((a, b) => a - b);

const decades = new Map();
for (const m of movies) {
  const d = Math.floor(m.year / 10) * 10;
  if (!decades.has(d)) decades.set(d, []);
  decades.get(d).push(m);
}
const decadeList = [...decades.keys()]
  .filter((d) => decades.get(d).length >= MIN_DECADE_FILMS)
  .sort((a, b) => a - b);

const genreLink = (g) => ({ path: `/best/${slugify(g)}`, name: g });
const yearLink = (y) => ({ path: `/best/${y}`, name: String(y) });
const decadeLink = (d) => ({ path: `/best/${d}s`, name: `${d}s` });
const HOME = { name: "Movie Auditor", path: "/" };
const RANKINGS = { name: "Rankings", path: "/best" };

// ---------- cross-linking data ----------
// People pages are registered up front so year, decade and genre pages can
// link down to them, and they can link sideways to each other. Slugs are
// claimed in the same order as before, so existing URLs do not change.
const directorPages = new Map();
for (const [name, films] of groupPeople((m) => (m.director ? [m.director] : []), MIN_DIRECTOR_FILMS)) {
  const slug = claimSlug("director", name);
  if (slug) directorPages.set(name, { name, path: `/director/${slug}`, films });
}
const actorPages = new Map();
for (const [name, films] of groupPeople((m) => m.cast, MIN_ACTOR_FILMS)) {
  const slug = claimSlug("actor", name);
  if (slug) actorPages.set(name, { name, path: `/actor/${slug}`, films });
}

const personLink = (p) => ({ path: p.path, name: p.name });

function topN(counter, n) {
  return [...counter.entries()]
    .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
    .slice(0, n);
}

function profileOf(films) {
  const dec = new Map();
  const gen = new Map();
  for (const m of films) {
    const d = Math.floor(m.year / 10) * 10;
    dec.set(d, (dec.get(d) || 0) + 1);
    for (const g of m.genres) gen.set(g, (gen.get(g) || 0) + 1);
  }
  return { decades: topN(dec, 3).map(([d]) => d), genres: topN(gen, 3).map(([g]) => g) };
}
for (const p of [...directorPages.values(), ...actorPages.values()]) p.profile = profileOf(p.films);

// Decade + genre combinations ("Best horror movies of the 1980s").
const MIN_COMBO_FILMS = 25;
const CAP_COMBO = 50;
const combos = [];
const comboByKey = new Map();
for (const d of decadeList)
  for (const g of GENRES) {
    const films = decades.get(d).filter((m) => m.genres.includes(g));
    if (films.length < MIN_COMBO_FILMS) continue;
    const combo = { d, g, films, path: `/best/${slugify(g)}-${d}s` };
    combos.push(combo);
    comboByKey.set(`${g}|${d}`, combo);
  }
const comboLink = (c) => ({ path: c.path, name: `${c.g} of the ${c.d}s` });

// Where critics and audiences disagree: IMDb (x10) against Metacritic.
const MIN_SPLIT_VOTES = 10000;
const MIN_SPLIT_GAP = 15;
const MIN_SPLIT_GENRE_FILMS = 10;
const CAP_SPLIT = 60;
const splitPool = movies
  .filter((m) => m.imdb != null && m.metacritic != null && m.imdbVotes >= MIN_SPLIT_VOTES)
  .map((m) => ({ ...m, gap: Math.round(m.imdb * 10 - m.metacritic) }));
const splitKinds = {
  critics: {
    slug: "critics-higher",
    pick: (m) => m.gap <= -MIN_SPLIT_GAP,
    sort: (a, b) => a.gap - b.gap,
    phrase: "Critics Rated Higher Than Audiences",
    short: "critics rate higher than audiences",
    lead: "is higher with critics than with audiences",
  },
  audiences: {
    slug: "audiences-higher",
    pick: (m) => m.gap >= MIN_SPLIT_GAP,
    sort: (a, b) => b.gap - a.gap,
    phrase: "Audiences Rated Higher Than Critics",
    short: "audiences rate higher than critics",
    lead: "is higher with audiences than with critics",
  },
};
const splitLinks = Object.values(splitKinds).map((k) => ({
  path: `/split/${k.slug}`,
  name: `Movies ${k.phrase}`,
}));
const SPLIT_NOTE = `Gap is IMDb score times 10 minus Metacritic score, in points. Only films with at least ${MIN_SPLIT_VOTES.toLocaleString("en-US")} IMDb votes and both scores are included, and only gaps of ${MIN_SPLIT_GAP} points or more. This list is ordered by the size of the gap, not by quality. Scores shown are the raw ones.`;

// Directors and actors from a ranked list who have their own page.
function peopleOn(list, limit = 12) {
  const out = [];
  const seen = new Set();
  for (const m of list) {
    const d = m.director && directorPages.get(m.director);
    if (d && !seen.has(d.path)) {
      seen.add(d.path);
      out.push(personLink(d));
      if (out.length >= limit) break;
    }
  }
  return out;
}
function actorsOn(list, limit = 12) {
  const out = [];
  const seen = new Set();
  for (const m of list) {
    for (const c of m.cast.slice(0, 2)) {
      const a = actorPages.get(c);
      if (a && !seen.has(a.path)) {
        seen.add(a.path);
        out.push(personLink(a));
      }
    }
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}
const peopleGroups = (list) => [
  { heading: "Directors on this list", links: peopleOn(list) },
  { heading: "Actors on this list", links: actorsOn(list) },
];

function similarTo(p, pool, limit = 8) {
  const [g] = p.profile.genres;
  const [d] = p.profile.decades;
  return [...pool.values()]
    .filter((o) => o !== p && o.profile.genres[0] === g && Math.abs(o.profile.decades[0] - d) <= 10)
    .sort(
      (a, b) =>
        Math.abs(a.films.length - p.films.length) - Math.abs(b.films.length - p.films.length) ||
        a.name.localeCompare(b.name),
    )
    .slice(0, limit)
    .map(personLink);
}

function countLinks(counts, pages, min, limit = 8) {
  return topN(counts, counts.size)
    .filter(([name, n]) => n >= min && pages.has(name))
    .slice(0, limit)
    .map(([name]) => personLink(pages.get(name)));
}

function personRelated(p, kind) {
  const [g0] = p.profile.genres;
  const [d0] = p.profile.decades;
  const combo = comboByKey.get(`${g0}|${d0}`);
  const where = [
    ...p.profile.decades.filter((d) => decadeList.includes(d)).map(decadeLink),
    ...p.profile.genres.map(genreLink),
    ...(combo ? [comboLink(combo)] : []),
  ];
  const groups = [{ heading: "Where they fit", links: where }];
  if (kind === "director") {
    const cast = new Map();
    for (const m of p.films) for (const c of m.cast.slice(0, 4)) cast.set(c, (cast.get(c) || 0) + 1);
    groups.push({ heading: "Actors in their films", links: countLinks(cast, actorPages, 2) });
    groups.push({ heading: "Similar directors", links: similarTo(p, directorPages) });
    groups.push({ heading: "Browse", links: [{ path: "/directors", name: "All directors" }, { path: "/best", name: "All rankings" }] });
  } else {
    const dirs = new Map();
    const costars = new Map();
    for (const m of p.films) {
      if (m.director) dirs.set(m.director, (dirs.get(m.director) || 0) + 1);
      for (const c of m.cast.slice(0, 6)) if (c !== p.name) costars.set(c, (costars.get(c) || 0) + 1);
    }
    groups.push({ heading: "Directors they have worked with", links: countLinks(dirs, directorPages, 1) });
    groups.push({ heading: "Frequent co-stars", links: countLinks(costars, actorPages, 3) });
    groups.push({ heading: "Similar actors", links: similarTo(p, actorPages) });
    groups.push({ heading: "Browse", links: [{ path: "/actors", name: "All actors" }, { path: "/best", name: "All rankings" }] });
  }
  return groups;
}

// years
for (const y of yearList) {
  const all = byYear.get(y).slice().sort(byRank);
  const list = all.slice(0, CAP.year);
  const idx = yearList.indexOf(y);
  const near = [yearList[idx - 1], yearList[idx + 1]].filter(Boolean).map(yearLink);
  const dec = Math.floor(y / 10) * 10;
  await emit({
    path: `/best/${y}`,
    title: `Best Movies of ${y}, Ranked | Movie Auditor`,
    description: describe(`The ${list.length} best movies of ${y}, ranked.`, list),
    h1: `Best Movies of ${y}, Ranked by IMDb, Rotten Tomatoes, Metacritic and TMDB`,
    intro: introText({
      lead: `${all.length} films from ${y} are in our catalog; the ${list.length} best are ranked below.`,
      list,
    }),
    list,
    crumbs: [HOME, RANKINGS, { name: String(y), path: `/best/${y}` }],
    related: [
      { heading: "More years", links: near },
      ...(decades.has(dec) && decadeList.includes(dec)
        ? [{ heading: "This decade", links: [decadeLink(dec)] }]
        : []),
      { heading: "By genre", links: GENRES.map(genreLink) },
      ...peopleGroups(list),
      { heading: "Critics vs audiences", links: splitLinks },
    ],
    openIn: appLink({ y: String(y) }),
  });
}

// decades
for (const d of decadeList) {
  const all = decades.get(d).slice().sort(byRank);
  const list = all.slice(0, CAP.decade);
  await emit({
    path: `/best/${d}s`,
    title: `Best Movies of the ${d}s, Ranked | Movie Auditor`,
    description: describe(`The ${list.length} best movies of the ${d}s, ranked.`, list),
    h1: `Best Movies of the ${d}s, Ranked by IMDb, Rotten Tomatoes, Metacritic and TMDB`,
    intro: introText({
      lead: `${all.length} films from the ${d}s are in our catalog; the ${list.length} best are ranked below.`,
      list,
    }),
    list,
    crumbs: [HOME, RANKINGS, { name: `${d}s`, path: `/best/${d}s` }],
    related: [
      {
        heading: "Years in this decade",
        links: yearList.filter((y) => Math.floor(y / 10) * 10 === d).map(yearLink),
      },
      { heading: "Other decades", links: decadeList.filter((x) => x !== d).map(decadeLink) },
      { heading: "By genre", links: GENRES.map(genreLink) },
      { heading: `Genres in the ${d}s`, links: combos.filter((c) => c.d === d).map(comboLink) },
      ...peopleGroups(list),
      { heading: "Critics vs audiences", links: splitLinks },
    ],
    openIn: appLink({ y: `${d}-${d + 9}` }),
  });
}

// genres
for (const g of GENRES) {
  const all = movies.filter((m) => m.genres.includes(g)).sort(byRank);
  const list = all.slice(0, CAP.genre);
  await emit({
    path: `/best/${slugify(g)}`,
    title: `Best ${g} Movies of All Time, Ranked | Movie Auditor`,
    description: describe(`The ${list.length} best ${g.toLowerCase()} movies, ranked.`, list),
    h1: `Best ${g} Movies of All Time, Ranked by IMDb, Rotten Tomatoes, Metacritic and TMDB`,
    intro: introText({
      lead: `${all.length} ${g.toLowerCase()} films are in our catalog; the ${list.length} best are ranked below.`,
      list,
    }),
    list,
    crumbs: [HOME, RANKINGS, { name: g, path: `/best/${slugify(g)}` }],
    related: [
      { heading: "Other genres", links: GENRES.filter((x) => x !== g).map(genreLink) },
      { heading: "By decade", links: decadeList.map(decadeLink) },
      { heading: `${g} by decade`, links: combos.filter((c) => c.g === g).map(comboLink) },
      ...peopleGroups(list),
      { heading: "Critics vs audiences", links: splitLinks },
    ],
    openIn: appLink({ g }),
  });
}

// decade + genre combinations
for (const c of combos) {
  const all = c.films.slice().sort(byRank);
  const list = all.slice(0, CAP_COMBO);
  const g = c.g;
  await emit({
    path: c.path,
    title: `Best ${g} Movies of the ${c.d}s, Ranked | Movie Auditor`,
    description: describe(`The ${list.length} best ${g.toLowerCase()} movies of the ${c.d}s, ranked.`, list),
    h1: `Best ${g} Movies of the ${c.d}s, Ranked by IMDb, Rotten Tomatoes, Metacritic and TMDB`,
    intro: introText({
      lead: `${all.length} ${g.toLowerCase()} films from the ${c.d}s are in our catalog; the ${list.length} best are ranked below.`,
      list,
    }),
    list,
    crumbs: [
      HOME,
      RANKINGS,
      { name: `${c.d}s`, path: `/best/${c.d}s` },
      { name: g, path: c.path },
    ],
    related: [
      { heading: `All ${g.toLowerCase()} movies`, links: [genreLink(g)] },
      { heading: `All movies of the ${c.d}s`, links: [decadeLink(c.d)] },
      { heading: `${g} in other decades`, links: combos.filter((x) => x.g === g && x.d !== c.d).map(comboLink) },
      { heading: `Other genres in the ${c.d}s`, links: combos.filter((x) => x.d === c.d && x.g !== g).map(comboLink) },
      ...peopleGroups(list),
    ],
    openIn: appLink({ y: `${c.d}-${c.d + 9}`, g }),
  });
}

// critics vs audiences
function splitList(kind, genre) {
  return splitPool
    .filter((m) => kind.pick(m) && (!genre || m.genres.includes(genre)))
    .sort(kind.sort);
}
const splitPath = (kind, genre) =>
  genre ? `/split/${kind.slug}-${slugify(genre)}` : `/split/${kind.slug}`;
const splitCounts = new Map();
for (const kind of Object.values(splitKinds))
  for (const genre of [null, ...GENRES]) {
    const n = splitList(kind, genre).length;
    if (genre ? n >= MIN_SPLIT_GENRE_FILMS : n > 0) splitCounts.set(splitPath(kind, genre), n);
  }
for (const kind of Object.values(splitKinds)) {
  const variants = [{ genre: null }, ...GENRES.map((genre) => ({ genre }))];
  for (const { genre } of variants) {
    const path = splitPath(kind, genre);
    if (!splitCounts.has(path)) continue;
    const all = splitList(kind, genre);
    const list = all.slice(0, CAP_SPLIT);
    const top = list[0];
    const label = genre ? `${genre} Movies` : "Movies";
    const other = kind === splitKinds.critics ? splitKinds.audiences : splitKinds.critics;
    const otherPath = splitPath(other, genre);
    await emit({
      path,
      title: `${label} ${kind.phrase} | Movie Auditor`,
      description: describe(
        `${all.length} ${genre ? genre.toLowerCase() + " " : ""}movies where ${kind.short}, ranked by the gap.`,
        list,
      ).replace(/ #1: .*$/, ` Widest gap: ${top.title}.`),
      h1: `${label} ${kind.phrase}`,
      intro:
        `${all.length} ${genre ? genre.toLowerCase() + " " : ""}films in our catalog have at least ${MIN_SPLIT_VOTES.toLocaleString("en-US")} IMDb votes and a score that ${kind.lead} by ${MIN_SPLIT_GAP} points or more. ` +
        `The widest gap: <strong>${esc(top.title)}</strong> (${top.year}), ${fmt.imdb(top.imdb)} on IMDb against ${fmt.meta(top.metacritic)} on Metacritic.`,
      list,
      showGap: true,
      note: SPLIT_NOTE,
      crumbs: [
        HOME,
        RANKINGS,
        { name: "Critics vs audiences", path: "/split" },
        { name: `${label} ${kind.phrase}`, path },
      ],
      related: [
        {
          heading: "The other side",
          links: splitCounts.has(otherPath) ? [{ path: otherPath, name: `${label} ${other.phrase}` }] : [],
        },
        ...(genre ? [{ heading: "Best of this genre", links: [genreLink(genre)] }] : []),
        ...peopleGroups(list),
      ],
      openIn: appLink(genre ? { g: genre } : {}),
    });
  }
}

// people (directors and actors)
function groupPeople(getNames, min) {
  const map = new Map();
  for (const m of movies)
    for (const name of getNames(m)) {
      if (!map.has(name)) map.set(name, []);
      map.get(name).push(m);
    }
  return [...map.entries()]
    .filter(([, l]) => l.length >= min)
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
}

function claimSlug(kind, name) {
  const base = slugify(name);
  if (!base) return null;
  const used = usedSlugs[kind];
  let slug = base;
  for (let i = 2; used.has(slug) && used.get(slug) !== name; i++) slug = `${base}-${i}`;
  used.set(slug, name);
  return slug;
}

const directorIndex = [];
for (const p of directorPages.values()) {
  const { name, films, path } = p;
  const all = films.slice().sort(byRank);
  const list = all.slice(0, CAP.director);
  const years = films.map((m) => m.year);
  directorIndex.push({ path, name, count: films.length });
  await emit({
    path,
    title: `${name} Movies Ranked, Best to Worst | Movie Auditor`,
    description: describe(`Every ${name} film in our catalog, ranked best to worst.`, list),
    h1: `${name} Movies Ranked: IMDb, Rotten Tomatoes, Metacritic and TMDB`,
    intro: introText({
      lead: `${name} directed ${films.length} films in our catalog, from ${Math.min(...years)} to ${Math.max(...years)}.`,
      list,
    }),
    list,
    crumbs: [HOME, RANKINGS, { name: "Directors", path: "/directors" }, { name, path }],
    related: personRelated(p, "director"),
    openIn: appLink({ q: name }),
  });
}

const actorIndex = [];
for (const p of actorPages.values()) {
  const { name, films, path } = p;
  const all = films.slice().sort(byRank);
  const list = all.slice(0, CAP.actor);
  const years = films.map((m) => m.year);
  actorIndex.push({ path, name, count: films.length });
  await emit({
    path,
    title: `${name} Movies Ranked, Best to Worst | Movie Auditor`,
    description: describe(`${name}'s best movies in our catalog, ranked.`, list),
    h1: `${name} Movies Ranked: IMDb, Rotten Tomatoes, Metacritic and TMDB`,
    intro: introText({
      lead: `${name} appears in the billed cast of ${films.length} films in our catalog, from ${Math.min(...years)} to ${Math.max(...years)}.`,
      list,
    }),
    list,
    crumbs: [HOME, RANKINGS, { name: "Actors", path: "/actors" }, { name, path }],
    related: personRelated(p, "actor"),
    openIn: appLink({ q: name }),
  });
}

// index pages: every generated page is reachable in two clicks from the app
function indexPage({ path, title, h1, intro, groups, crumbs }) {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(intro)}" />
<link rel="canonical" href="${SITE + path}" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
<meta property="og:title" content="${esc(title)}" /><meta property="og:description" content="${esc(intro)}" /><meta property="og:url" content="${SITE + path}" /><meta property="og:image" content="${SITE}/og-image.png" />
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600;700&display=swap" rel="stylesheet" />
<style>${CSS}</style><script defer src="/_vercel/insights/script.js"></script></head>
<body><header class="top"><a class="brand" href="/">Movie <span>Auditor</span></a><nav><a href="/best">Rankings</a><a href="/">Open interactive table</a></nav></header>
<main><p class="crumbs">${crumbs.map((c, i) => (i === crumbs.length - 1 ? `<span>${esc(c.name)}</span>` : `<a href="${c.path}">${esc(c.name)}</a>`)).join(" &rsaquo; ")}</p>
<h1>${esc(h1)}</h1><p class="intro">${esc(intro)}</p>
${groups.map((g) => `<section><h2>${esc(g.heading)}</h2><p class="links">${g.links.map((l) => `<a href="${l.path}">${esc(l.name)}</a>`).join(" ")}</p></section>`).join("\n")}
</main><footer>This product uses the TMDB API but is not endorsed or certified by TMDB. Additional data from OMDb. <a href="/">Movie Auditor</a></footer></body></html>
`;
  return html;
}

async function emitIndex(page) {
  const file = join(DIST, page.path.replace(/^\//, ""), "index.html");
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, indexPage(page));
  urls.add(page.path);
  written.push(page.path);
}

const byName = (a, b) => a.name.localeCompare(b.name);
await emitIndex({
  path: "/best",
  title: "Best Movies Ranked by Year, Decade and Genre | Movie Auditor",
  h1: "Best Movies, Ranked Across IMDb, Rotten Tomatoes, Metacritic and TMDB",
  intro: "Browse ranked lists of the best movies by year, decade, genre, director and actor, with all four rating sources side by side.",
  crumbs: [HOME, RANKINGS],
  groups: [
    { heading: "By decade", links: decadeList.map(decadeLink) },
    { heading: "By genre", links: GENRES.map(genreLink) },
    { heading: "By year", links: yearList.slice().reverse().map(yearLink) },
    { heading: "People", links: [{ path: "/directors", name: "All directors" }, { path: "/actors", name: "All actors" }] },
    { heading: "Critics vs audiences", links: [{ path: "/split", name: "Where critics and audiences disagree" }] },
  ],
});
{
  const hubLinks = (kind) =>
    [null, ...GENRES]
      .filter((genre) => splitCounts.has(splitPath(kind, genre)))
      .map((genre) => ({
        path: splitPath(kind, genre),
        name: genre ? `${genre}` : `All genres (${splitCounts.get(splitPath(kind, null))} films)`,
      }));
  await emitIndex({
    path: "/split",
    title: "Where Critics and Audiences Disagree: IMDb vs Metacritic | Movie Auditor",
    h1: "Where Critics and Audiences Disagree",
    intro: `Movies with the widest gap between IMDb audience scores and Metacritic critic scores, at least ${MIN_SPLIT_GAP} points apart, from films with ${MIN_SPLIT_VOTES.toLocaleString("en-US")} or more IMDb votes. Two lists: ${splitKinds.critics.phrase.toLowerCase()}, and ${splitKinds.audiences.phrase.toLowerCase()}.`,
    crumbs: [HOME, RANKINGS, { name: "Critics vs audiences", path: "/split" }],
    groups: [
      { heading: `Movies ${splitKinds.critics.phrase}`, links: hubLinks(splitKinds.critics) },
      { heading: `Movies ${splitKinds.audiences.phrase}`, links: hubLinks(splitKinds.audiences) },
    ],
  });
}
await emitIndex({
  path: "/directors",
  title: "Movie Directors Ranked by Their Films' Ratings | Movie Auditor",
  h1: "Directors, With Every Film Ranked",
  intro: `${directorIndex.length} directors with ${MIN_DIRECTOR_FILMS} or more films in our catalog. Pick one to see their films ranked best to worst.`,
  crumbs: [HOME, RANKINGS, { name: "Directors", path: "/directors" }],
  groups: [{ heading: "A to Z", links: directorIndex.slice().sort(byName) }],
});
await emitIndex({
  path: "/actors",
  title: "Actors and Their Best Movies, Ranked | Movie Auditor",
  h1: "Actors, With Their Films Ranked",
  intro: `${actorIndex.length} actors billed in ${MIN_ACTOR_FILMS} or more films in our catalog. Pick one to see their films ranked best to worst.`,
  crumbs: [HOME, RANKINGS, { name: "Actors", path: "/actors" }],
  groups: [{ heading: "A to Z", links: actorIndex.slice().sort(byName) }],
});

// sitemap
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...urls]
  .sort()
  .map((p) => `  <url><loc>${SITE}${p === "/" ? "/" : p}</loc><lastmod>${lastmod}</lastmod></url>`)
  .join("\n")}
</urlset>
`;
await writeFile(join(DIST, "sitemap.xml"), sitemap);

console.log(
  `Wrote ${written.length} static pages (${yearList.length} years, ${decadeList.length} decades, ${GENRES.length} genres, ${directorIndex.length} directors, ${actorIndex.length} actors, ${combos.length} decade+genre, ${splitCounts.size + 1} critics-vs-audiences) and a ${urls.size}-URL sitemap.`,
);
