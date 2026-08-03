import { useEffect, useState } from "react";

// Loads the pre-built, static catalog (public/movies.json) once. No TMDB or
// OMDb calls happen in the browser at all - the catalog is merged and
// enriched ahead of time by scripts/build-catalog.mjs on a weekly schedule,
// so every visitor shares one file instead of each paying for their own
// live TMDB/OMDb requests.
export function useCatalog() {
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    fetch("/movies.json")
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load catalog: ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (!cancelled) setMovies(data.movies ?? []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message ?? "Failed to load catalog");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { movies, loading, error };
}
