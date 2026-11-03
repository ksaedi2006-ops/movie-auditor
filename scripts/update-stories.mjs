#!/usr/bin/env node
// Runs in the weekly refresh, right after the catalog is rebuilt. Compares
// the new public/movies.json with the snapshot saved last time and writes a
// short "what changed" story to data/stories.json. build-pages.mjs turns the
// stories into /stories pages and an Atom feed. The first run has nothing to
// compare against, so it writes a baseline story about the biggest gaps
// between critics and audiences instead.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(ROOT, "data");
const MAX_STORIES = 52;
const MIN_VOTES = 10000;
const MIN_MOVE = 0.2;

const readJson = async (file, fallback) => {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return fallback;
  }
};

const catalog = JSON.parse(await readFile(join(ROOT, "public", "movies.json"), "utf8"));
const movies = catalog.movies;
const date = String(catalog.generatedAt).slice(0, 10);
const stories = await readJson(join(DATA, "stories.json"), []);
const snapshot = await readJson(join(DATA, "snapshot.json"), null);

if (stories[0]?.date === date) {
  console.log(`Story for ${date} already exists; nothing to do.`);
  process.exit(0);
}

const pretty = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const score = (v) => (v == null ? "-" : v.toFixed(1));
const label = (m) => `${m.title} (${m.year})`;
const byVotes = (a, b) => (b.imdbVotes ?? 0) - (a.imdbVotes ?? 0);

let story;
if (!snapshot) {
  const gapped = movies
    .filter((m) => m.imdb != null && m.metacritic != null && m.imdbVotes >= MIN_VOTES)
    .map((m) => ({ m, gap: Math.round(m.imdb * 10 - m.metacritic) }));
  const criticsHigher = gapped.filter((x) => x.gap <= -15).sort((a, b) => a.gap - b.gap).slice(0, 8);
  const audiencesHigher = gapped.filter((x) => x.gap >= 15).sort((a, b) => b.gap - a.gap).slice(0, 8);
  story = {
    date,
    slug: date,
    title: `Where critics and audiences disagree most, ${pretty}`,
    summary: `A snapshot of the widest gaps between IMDb audience scores and Metacritic critic scores among films with ${MIN_VOTES.toLocaleString("en-US")}+ IMDb votes.`,
    sections: [
      {
        heading: "Critics rated higher than audiences",
        text: `Widest gap: ${label(criticsHigher[0].m)}, ${score(criticsHigher[0].m.imdb)} on IMDb against ${Math.round(criticsHigher[0].m.metacritic)} on Metacritic.`,
        ids: criticsHigher.map((x) => x.m.id),
      },
      {
        heading: "Audiences rated higher than critics",
        text: `Widest gap: ${label(audiencesHigher[0].m)}, ${score(audiencesHigher[0].m.imdb)} on IMDb against ${Math.round(audiencesHigher[0].m.metacritic)} on Metacritic.`,
        ids: audiencesHigher.map((x) => x.m.id),
      },
    ],
  };
} else {
  const before = snapshot.films;
  const added = movies.filter((m) => !(String(m.id) in before)).sort(byVotes);
  const movers = movies
    .filter((m) => {
      const old = before[String(m.id)];
      return old && old[0] != null && m.imdb != null && Math.abs(m.imdb - old[0]) >= MIN_MOVE;
    })
    .map((m) => ({ m, was: before[String(m.id)][0], delta: m.imdb - before[String(m.id)][0] }))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 8);

  if (added.length === 0 && movers.length === 0) {
    console.log("No new films and no IMDb moves since the last snapshot; no story this week.");
    process.exit(0);
  }

  const sections = [];
  if (added.length) {
    const top = added.slice(0, 10);
    sections.push({
      heading: "New in the catalog",
      text: `${added.length} ${added.length === 1 ? "film joined" : "films joined"} the catalog since the last refresh. The most-voted newcomer is ${label(top[0])}.`,
      ids: top.map((m) => m.id),
    });
  }
  if (movers.length) {
    sections.push({
      heading: "Biggest IMDb score moves",
      text: `${movers.length} films moved by ${MIN_MOVE.toFixed(1)} points or more on IMDb since the last refresh.`,
      bullets: movers.map(({ m, was }) => `${label(m)}: ${score(was)} to ${score(m.imdb)}`),
      ids: movers.map(({ m }) => m.id),
    });
  }
  const parts = [
    added.length && `${added.length} new ${added.length === 1 ? "film" : "films"}`,
    movers.length && `${movers.length} big IMDb ${movers.length === 1 ? "move" : "moves"}`,
  ].filter(Boolean);
  story = {
    date,
    slug: date,
    title: `Catalog update, ${pretty}: ${parts.join(" and ")}`,
    summary: `What changed in the Movie Auditor catalog this week: ${parts.join(" and ")}.`,
    sections,
  };
}

stories.unshift(story);
await mkdir(DATA, { recursive: true });
await writeFile(join(DATA, "stories.json"), JSON.stringify(stories.slice(0, MAX_STORIES), null, 1) + "\n");

const films = {};
for (const m of movies) films[m.id] = [m.imdb ?? null, m.metacritic ?? null];
await writeFile(join(DATA, "snapshot.json"), JSON.stringify({ generatedAt: catalog.generatedAt, films }) + "\n");
console.log(`Wrote story "${story.title}" and a snapshot of ${movies.length} films.`);
