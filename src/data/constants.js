export const GENRES = [
  "Action",
  "Comedy",
  "Drama",
  "Horror",
  "Sci-Fi",
  "Thriller",
  "Romance",
  "Animation",
  "Documentary",
  "Crime",
  "Fantasy",
  "Mystery",
  "War",
  "Western",
  "Musical",
];

// TMDB genre id -> name (subset relevant to GENRES above; TMDB has no
// direct "Sci-Fi"/"Musical" split, so Science Fiction/TV Movie/Music map in)
export const TMDB_GENRE_MAP = {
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

export const MIN_YEAR = 1900;
export const MAX_YEAR = 2029;

export const SORT_COLUMNS = [
  { key: "imdb", label: "IMDb Rating", shortLabel: "IMDb" },
  { key: "rtCritic", label: "RT Tomatometer", shortLabel: "Tomato" },
  { key: "metacritic", label: "Metacritic", shortLabel: "Meta" },
  { key: "tmdb", label: "TMDB Rating", shortLabel: "TMDB" },
];

export const REVERSE_GENRE_MAP = Object.fromEntries(
  Object.entries(TMDB_GENRE_MAP).map(([id, name]) => [name, Number(id)]),
);

export const DEFAULT_STATE = {
  yearStart: MIN_YEAR,
  yearEnd: MAX_YEAR,
  sort: "imdb",
  genres: [],
  search: "",
};
