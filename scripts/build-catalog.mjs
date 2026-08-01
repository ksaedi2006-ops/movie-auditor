#!/usr/bin/env node
// Builds a static, pre-merged TMDB+OMDb movie catalog and writes it to
// public/movies.json. Runs on a schedule (see .github/workflows), never in
// the browser — this is the whole point: visitors load one static JSON file
// instead of every browser calling TMDB/OMDb directly, so neither API key
// ships to the client and the shared OMDb quota is spent once per build,
// not once per visitor.
import { writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Accepts either bare names (CI secrets) or the VITE_-prefixed names already
// used in local .env files, so the same file works in both places.
const TMDB_API_KEY = process.env.TMDB_API_KEY || process.env.VITE_TMDB_API_KEY;
const OMDB_API_KEY = process.env.OMDB_API_KEY || process.env.VITE_OMDB_API_KEY;

if (!TMDB_API_KEY || !OMDB_API_KEY) {
  console.error("Missing TMDB_API_KEY or OMDB_API_KEY in environment.");
  process.exit(1);
}

const TMDB_BASE = "https://api.themoviedb.org/3";
const OMDB_BASE = "https://www.omdbapi.com/";
const PAGES_PER_ERA = 40; // 40 pages * 20/page = up to 800 movies per era
const CONCURRENCY = 10;
const ENRICH_RETRY_DELAY_MS = 800;

// Finer-grained than the UI's decade buttons (which group everything before
// 1960 into one "Pre-1960" bucket) so the older, thinner eras still get a
// real, dedicated sampling pass instead of being crowded out by modern
// blockbusters in one giant vote_count.desc query.
const ERAS = [
  { start: 2020, end: 2029 },
  { start: 2010, end: 2019 },
  { start: 2000, end: 2009 },
  { start: 1990, end: 1999 },
  { start: 1980, end: 1989 },
  { start: 1970, end: 1979 },
  { start: 1960, end: 1969 },
  { start: 1950, end: 1959 },
  { start: 1940, end: 1949 },
  { start: 1930, end: 1939 },
  { start: 1900, end: 1929 },
];

// Kept in sync with src/data/constants.js's TMDB_GENRE_MAP by hand — this
// script runs standalone in CI, outside the Vite/browser build graph.
const TMDB_GENRE_MAP = {
  28: "Action",
  35: "Comedy",
  18: "Drama",
  27: "Horror",
  878: "Sci-Fi",
  53: "Thriller",
  10749: "Romance",
  16: "Animation",
  99: "Documentary",
  80: "Crime",
  14: "Fantasy",
  9648: "Mystery",
  10752: "War",
  37: "Western",
  10402: "Musical",
};

function toGenreNames(genreIds) {
  return (genreIds ?? []).map((id) => TMDB_GENRE_MAP[id]).filter(Boolean);
}

async function tmdbFetch(path, params = {}) {
  const url = new URL(`${TMDB_BASE}${path}`);
  url.searchParams.set("api_key", TMDB_API_KEY);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`TMDB ${res.status}: ${path}`);
  return res.json();
}

async function fetchEraPage(era, page) {
  const data = await tmdbFetch("/discover/movie", {
    sort_by: "vote_count.desc",
    include_adult: false,
    "primary_release_date.gte": `${era.start}-01-01`,
    "primary_release_date.lte": `${era.end}-12-31`,
    page,
  });
  return { results: data.results ?? [], totalPages: data.total_pages ?? 1 };
}

async function fetchEra(era) {
  const first = await fetchEraPage(era, 1);
  const pageCount = Math.min(PAGES_PER_ERA, first.totalPages);
  const rest = await Promise.all(
    Array.from({ length: pageCount - 1 }, (_, i) => fetchEraPage(era, i + 2)),
  );
  const movies = [first, ...rest].flatMap((p) => p.results);
  console.log(
    `  ${era.start}-${era.end}: ${movies.length} movies (${pageCount}/${first.totalPages} pages)`,
  );
  return movies;
}

// /movie/{id} already returns imdb_id at the top level, so appending
// credits gets us cast/director in the same request that used to fetch
// external_ids alone — no extra call, just more of the response used.
const CAST_LIMIT = 6;

async function fetchMovieCredits(tmdbId) {
  const data = await tmdbFetch(`/movie/${tmdbId}`, {
    append_to_response: "credits",
  });
  const director =
    data.credits?.crew?.find((c) => c.job === "Director")?.name ?? null;
  const cast = (data.credits?.cast ?? [])
    .slice(0, CAST_LIMIT)
    .map((c) => c.name);
  return { imdbId: data.imdb_id ?? null, director, cast };
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRatingValue(value) {
  if (!value || value === "N/A") return null;
  const num = parseFloat(value);
  return Number.isNaN(num) ? null : num;
}

async function fetchOmdbOnce(imdbId) {
  const url = new URL(OMDB_BASE);
  url.searchParams.set("apikey", OMDB_API_KEY);
  url.searchParams.set("i", imdbId);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`OMDb ${res.status}`);
  const json = await res.json();
  if (json.Response === "False") return null;
  const rt = json.Ratings?.find((r) => r.Source === "Rotten Tomatoes")?.Value;
  const imdbVotes =
    json.imdbVotes && json.imdbVotes !== "N/A"
      ? parseInt(json.imdbVotes.replace(/,/g, ""), 10)
      : null;
  return {
    imdb: parseRatingValue(json.imdbRating),
    imdbVotes,
    rtCritic: rt ? parseInt(rt, 10) : null,
    metacritic: parseRatingValue(json.Metascore),
  };
}

async function fetchOmdb(imdbId) {
  try {
    return await fetchOmdbOnce(imdbId);
  } catch {
    await delay(ENRICH_RETRY_DELAY_MS);
    try {
      return await fetchOmdbOnce(imdbId);
    } catch {
      return null;
    }
  }
}

async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: limit }, worker));
  return results;
}

async function enrichMovie(raw) {
  const base = {
    id: raw.id,
    title: raw.title,
    year: raw.release_date ? parseInt(raw.release_date.slice(0, 4), 10) : null,
    genres: toGenreNames(raw.genre_ids),
    tmdb: raw.vote_average ?? null,
    votes: raw.vote_count ?? 0,
    posterPath: raw.poster_path ?? null,
    director: null,
    cast: [],
    imdb: null,
    imdbVotes: null,
    rtCritic: null,
    metacritic: null,
  };

  try {
    const { imdbId, director, cast } = await fetchMovieCredits(raw.id);
    const withCredits = { ...base, director, cast };
    if (!imdbId) return withCredits;
    const omdb = await fetchOmdb(imdbId);
    if (!omdb) return withCredits;
    return { ...withCredits, ...omdb };
  } catch {
    return base;
  }
}

// Solves the "100% from 4 reviews" problem WITHOUT hiding any movie or
// touching any displayed score: every raw rating stays exactly as-fetched
// (visible in movie.tmdb/imdb/rtCritic/metacritic), but each also gets a
// same-named `${key}Weighted` field used only for sort order. That field
// pulls thin-sample scores toward the year's mean (IMDb's own Top 250 uses
// the same idea — see the "Chaos Class" case: a real, well-voted 9.2 that
// still doesn't crack IMDb's public list because their formula down-weights
// it). Weighting is computed per release year, not globally, because
// expected vote counts differ hugely by era — one global confidence
// constant would over-smooth old films that never had a modern-sized
// audience to begin with.
//
// The confidence signal (v) uses each source's own real vote count where
// we have one, not a single TMDB-based proxy for everything: TMDB's own
// vote_count for the tmdb score, and IMDb's vote count (the largest, most
// general-audience sample we have) for imdb/rtCritic/metacritic — TMDB's
// count can be off by orders of magnitude from a title's real audience
// size (confirmed: a 174-TMDB-vote movie had 43,579 real IMDb votes).
const WEIGHTED_SYSTEMS = [
  { key: "tmdb", voteField: "votes" },
  { key: "imdb", voteField: "imdbVotes" },
  { key: "rtCritic", voteField: "imdbVotes" },
  { key: "metacritic", voteField: "imdbVotes" },
];

function median(sortedNums) {
  return sortedNums[Math.floor(sortedNums.length / 2)];
}

function applyBayesianWeighting(movies) {
  const byYear = new Map();
  for (const m of movies) {
    if (!byYear.has(m.year)) byYear.set(m.year, []);
    byYear.get(m.year).push(m);
  }

  for (const yearMovies of byYear.values()) {
    for (const { key, voteField } of WEIGHTED_SYSTEMS) {
      const withScore = yearMovies.filter(
        (m) => m[key] != null && m[voteField] != null,
      );
      if (withScore.length === 0) continue;

      const mean =
        withScore.reduce((sum, m) => sum + m[key], 0) / withScore.length;
      const m_const = median(
        [...withScore.map((mv) => mv[voteField])].sort((a, b) => a - b),
      );

      for (const movie of withScore) {
        const v = movie[voteField];
        movie[`${key}Weighted`] =
          (v / (v + m_const)) * movie[key] + (m_const / (v + m_const)) * mean;
      }
    }
  }

  return movies;
}

async function main() {
  console.log(`Fetching TMDB catalog across ${ERAS.length} eras...`);
  const eraResults = [];
  for (const era of ERAS) {
    eraResults.push(await fetchEra(era));
  }

  const seen = new Map();
  for (const movie of eraResults.flat()) {
    if (movie.release_date && movie.title && !seen.has(movie.id)) {
      seen.set(movie.id, movie);
    }
  }
  const rawMovies = [...seen.values()];
  console.log(`\n${rawMovies.length} unique movies to enrich via OMDb...`);

  let done = 0;
  const enriched = await mapWithConcurrency(rawMovies, CONCURRENCY, async (raw) => {
    const result = await enrichMovie(raw);
    done += 1;
    if (done % 250 === 0) console.log(`  enriched ${done}/${rawMovies.length}`);
    return result;
  });

  const movies = applyBayesianWeighting(enriched);
  console.log(`\nComputed per-year Bayesian-weighted sort scores for ${movies.length} movies`);

  const outPath = join(__dirname, "..", "public", "movies.json");
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(
    outPath,
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      count: movies.length,
      movies,
    }),
  );

  console.log(`\nWrote ${movies.length} movies to public/movies.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
