// Serverless proxy for the detail-panel's live TMDB lookup. Runs on Vercel's
// Node runtime, never in the browser, so TMDB_API_KEY (no VITE_ prefix - see
// scripts/build-catalog.mjs for the same convention) is never bundled into
// client JS. The catalog itself (public/movies.json) is still a static,
// build-time-only file; this endpoint is the one thing that still needs a
// live TMDB call, for the synopsis/cast/trailer/providers shown on tap.
export default async function handler(req, res) {
  const id = req.query.id;
  // Extra parameters are rejected too: each new query string is a cache miss,
  // so they would let anyone force unlimited calls to TMDB.
  if (!id || !/^\d{1,9}$/.test(String(id)) || Object.keys(req.query).length > 1) {
    return res.status(400).json({ error: "Invalid movie id" });
  }

  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "Server misconfigured" });
  }

  const url = new URL(`https://api.themoviedb.org/3/movie/${id}`);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("append_to_response", "credits,videos,watch/providers");

  let tmdbRes;
  try {
    tmdbRes = await fetch(url);
  } catch {
    return res.status(502).json({ error: "Upstream request failed" });
  }

  if (!tmdbRes.ok) {
    return res.status(tmdbRes.status).json({ error: "TMDB request failed" });
  }

  const data = await tmdbRes.json();
  // Detail data is essentially static per movie - cache at the edge so a
  // popular title doesn't re-hit TMDB (and the rate limit) on every click.
  res.setHeader(
    "Cache-Control",
    "public, max-age=3600, stale-while-revalidate=86400",
  );
  return res.status(200).json(data);
}
