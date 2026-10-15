import { DEFAULT_STATE, GENRES, MAX_YEAR, MIN_YEAR, SORT_COLUMNS } from "./constants";

// Filter state lives in the URL so any view is a shareable link, e.g.
//   /?y=1990-1999&g=Horror&s=metacritic
//   /?q=christopher%20nolan
// Everything read from the URL is untrusted: years are clamped, genres and
// the sort key are checked against fixed lists, and the search text is
// length-capped. Defaults are omitted so the plain homepage stays "/".
const MAX_QUERY_LENGTH = 100;

const clampYear = (n) => Math.min(MAX_YEAR, Math.max(MIN_YEAR, n));

export function stateFromUrl(search) {
  const params = new URLSearchParams(search);
  const state = { ...DEFAULT_STATE };

  const y = params.get("y");
  const match = y && /^(\d{4})(?:-(\d{4}))?$/.exec(y);
  if (match) {
    const start = clampYear(Number(match[1]));
    const end = clampYear(Number(match[2] ?? match[1]));
    state.yearStart = Math.min(start, end);
    state.yearEnd = Math.max(start, end);
  }

  const g = params.get("g");
  if (g) {
    const wanted = g.split(",").map((s) => s.trim().toLowerCase());
    state.genres = GENRES.filter((name) => wanted.includes(name.toLowerCase()));
  }

  const s = params.get("s");
  if (SORT_COLUMNS.some((col) => col.key === s)) state.sort = s;

  const q = params.get("q");
  if (q) state.search = q.slice(0, MAX_QUERY_LENGTH);

  return state;
}

export function urlFromState(state) {
  const params = new URLSearchParams();

  if (state.yearStart !== DEFAULT_STATE.yearStart || state.yearEnd !== DEFAULT_STATE.yearEnd) {
    params.set(
      "y",
      state.yearStart === state.yearEnd
        ? String(state.yearStart)
        : `${state.yearStart}-${state.yearEnd}`,
    );
  }
  if (state.genres.length > 0) params.set("g", state.genres.join(","));
  if (state.sort !== DEFAULT_STATE.sort) params.set("s", state.sort);
  if (state.search.trim()) params.set("q", state.search);

  const query = params.toString();
  return query ? `?${query}` : window.location.pathname;
}
