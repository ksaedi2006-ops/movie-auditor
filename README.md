# Movie Auditor

Compare how IMDb, Rotten Tomatoes, Metacritic and TMDB rate the same movie, side by side, in one dense, sortable table.

**Live:** https://movieauditor.org

## What it does

- Ranks about 8,800 movies by any of four rating sources (IMDb, Tomatometer, Metacritic, TMDB). Click a column header to re-sort.
- Filters by release year range (custom dual-handle slider, click the track to jump to a single year), genre (multi-select), and free-text search across title, cast and director. All filters combine.
- Click any row for a detail panel: synopsis, runtime, director, trailer, cast, and US streaming availability.

## How it works

**Static catalog, no per-visitor API cost.** A build script (`scripts/build-catalog.mjs`) pulls movies from TMDB era by era, enriches each with IMDb, Rotten Tomatoes and Metacritic scores from OMDb, and writes one file, `public/movies.json`. The browser loads that single file. A GitHub Action rebuilds it weekly. Visitors never trigger TMDB or OMDb calls for the list, so the free API quotas are spent once per refresh, not once per visitor.

**Bayesian-weighted ranking, raw scores displayed.** A 100% score from 4 reviews should not outrank a 95% from 400,000. For each rating source the sort uses

```
WR = (v / (v + m)) * R + (m / (v + m)) * C
```

where `R` is the movie's score, `v` its vote count, `m` the median vote count for that source and release year, and `C` the mean score for that source and release year. It is computed per release year because audience sizes differ a lot between eras. Displayed scores are always the untouched raw numbers; only the order is weighted. I used IMDb's public Top 250 as a sanity check while tuning it, since IMDb's own chart uses the same idea.

**One serverless function.** The detail panel needs live data (trailer, cast photos, providers). `api/movie-details.js` is a small Vercel function that validates the movie id, calls TMDB with the API key held server-side, and returns the result with edge caching.

## Stack

Vite, React 19, plain CSS (no UI framework), IBM Plex Sans and JetBrains Mono. Deployed on Vercel. No database, no accounts, no cookies.

## Security notes

- API keys are server-side only. An earlier version used a `VITE_`-prefixed TMDB key in client code, which Vite inlines into the public bundle. That was caught, and detail lookups now go through `api/movie-details.js`. The live bundle contains no keys, and neither key has ever been committed to git.
- Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) are set in `vercel.json`.
- Dependencies audit clean, and nothing in the UI uses `dangerouslySetInnerHTML`; all dynamic text goes through React's escaping.

## Run it locally

```bash
npm install
cp .env.example .env     # add your own TMDB_API_KEY and OMDB_API_KEY
npm run build:catalog    # optional: regenerate public/movies.json
npm run dev              # table, filters, search
npx vercel dev           # use this instead if you want the detail panel (needs /api)
```

The build also writes about 3,700 static pages into `dist/`. Vercel's free plan caps file uploads at 5,000 a day, so deploy as one archive: `npx vercel deploy --prod --archive=tgz`. After a deploy, `npm run indexnow` tells Bing and other IndexNow engines about every URL in the sitemap. Each weekly refresh also writes a short story to `data/stories.json` (`scripts/update-stories.mjs`), which the build turns into `/stories` pages and an Atom feed.

## Project layout

```
api/movie-details.js        serverless TMDB proxy for the detail panel
scripts/build-catalog.mjs   builds public/movies.json (TMDB + OMDb, weighting)
src/data/deriveMovies.js    filter, search and sort pipeline
src/components/             table, toolbar, year slider, detail panel
.github/workflows/          weekly catalog refresh, uptime check
```

## Credits

This product uses the TMDB API but is not endorsed or certified by TMDB. Additional ratings data from OMDb. Streaming availability via JustWatch (through TMDB).
