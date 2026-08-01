const API_KEY = import.meta.env.VITE_TMDB_API_KEY;
const BASE_URL = "https://api.themoviedb.org/3";

async function tmdbFetch(path, params = {}) {
  const url = new URL(`${BASE_URL}${path}`);
  url.searchParams.set("api_key", API_KEY);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`TMDB request failed: ${res.status} ${path}`);
  }
  return res.json();
}

export function tmdbPosterPath(posterPath, size = "w92") {
  return posterPath ? `https://image.tmdb.org/t/p/${size}${posterPath}` : null;
}

// Pulls everything the detail slide-over needs in one request: synopsis,
// cast, a trailer, and streaming providers (JustWatch data via TMDB).
export async function fetchMovieDetails(tmdbId) {
  const data = await tmdbFetch(`/movie/${tmdbId}`, {
    append_to_response: "credits,videos,watch/providers",
  });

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
