export function deriveMovies(movies, state) {
  let result = movies.filter(
    (m) => m.year >= state.yearStart && m.year <= state.yearEnd,
  );

  if (state.genres.length > 0) {
    result = result.filter((m) =>
      m.genres.some((g) => state.genres.includes(g)),
    );
  }

  const query = state.search.trim().toLowerCase();
  if (query) {
    result = result.filter(
      (m) =>
        m.title.toLowerCase().includes(query) ||
        m.director?.toLowerCase().includes(query) ||
        m.cast.some((name) => name.toLowerCase().includes(query)),
    );
  }

  // Rank by the Bayesian-weighted score (computed per release year at build
  // time), not the raw one - pulls thin-sample ratings toward that year's
  // mean so a high score from a handful of votes doesn't outrank a broadly-
  // agreed-on classic. The weighted value is sort-only; every displayed
  // number (movie[sortKey]) is always the untouched raw score.
  const sortKey = `${state.sort}Weighted`;
  result = [...result].sort((a, b) => {
    const aVal = a[sortKey];
    const bVal = b[sortKey];
    if (aVal == null && bVal == null) return 0;
    if (aVal == null) return 1;
    if (bVal == null) return -1;
    return bVal - aVal;
  });

  return result;
}
