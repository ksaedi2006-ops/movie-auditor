// TMDB image URLs are keyless and publicly servable, so this stays a plain
// client-side URL builder - no API key needed for posters.
export function tmdbPosterPath(posterPath, size = "w92") {
  return posterPath ? `https://image.tmdb.org/t/p/${size}${posterPath}` : null;
}

// Pulls everything the detail slide-over needs in one request: synopsis,
// cast, a trailer, and streaming providers (JustWatch data via TMDB). Routed
// through api/movie-details.js (a Vercel serverless function) instead of
// calling TMDB directly, so the API key stays server-side - see that file
// for why.
export async function fetchMovieDetails(tmdbId) {
  const res = await fetch(`/api/movie-details?id=${tmdbId}`);
  if (!res.ok) {
    throw new Error(`Movie details request failed: ${res.status}`);
  }
  const data = await res.json();

  const cast = (data.credits?.cast ?? [])
    .slice(0, 8)
    .map((c) => ({
      name: c.name,
      character: c.character,
      profilePath: c.profile_path,
    }));

  const directors = (data.credits?.crew ?? [])
    .filter((c) => c.job === "Director")
    .map((c) => c.name);

  const trailer = (data.videos?.results ?? []).find(
    (v) => v.site === "YouTube" && v.type === "Trailer" && v.official,
  ) ?? (data.videos?.results ?? []).find(
    (v) => v.site === "YouTube" && v.type === "Trailer",
  );

  const usProviders = data["watch/providers"]?.results?.US;

  return {
    overview: data.overview || null,
    runtime: data.runtime || null,
    directors,
    cast,
    trailerKey: trailer?.key ?? null,
    providers: {
      flatrate: usProviders?.flatrate ?? [],
      rent: usProviders?.rent ?? [],
      buy: usProviders?.buy ?? [],
    },
  };
}
