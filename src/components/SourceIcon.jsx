// Small badge icons for each rating source's column header. These are
// simplified marks built from each site's real brand color and a
// recognizable glyph/shape (not traced copies of their logo artwork) —
// enough to read at a glance as "TMDB", "IMDb", "Rotten Tomatoes",
// "Metacritic" without reproducing copyrighted logo files.
const ICONS = {
  tmdb: (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
      <circle cx="10" cy="10" r="10" fill="#01b4e4" />
      <text
        x="10"
        y="14"
        textAnchor="middle"
        fontSize="11"
        fontWeight="700"
        fontFamily="Arial, sans-serif"
        fill="#0d253f"
      >
        T
      </text>
    </svg>
  ),
  imdb: (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
      <rect x="1" y="1" width="18" height="18" rx="3" fill="#f5c518" />
      <text
        x="10"
        y="14.5"
        textAnchor="middle"
        fontSize="12"
        fontWeight="800"
        fontFamily="Arial, sans-serif"
        fill="#000000"
      >
        I
      </text>
    </svg>
  ),
  rtCritic: (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
      <circle cx="10" cy="11" r="8" fill="#fa320a" />
      <path
        d="M6.5 5.2c1-1.4 2.4-2 3.5-2s2.5.6 3.5 2c-1.2-.5-2.3-.7-3.5-.7s-2.3.2-3.5.7z"
        fill="#3ba757"
      />
    </svg>
  ),
  metacritic: (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
      <rect x="1" y="1" width="18" height="18" rx="3" fill="#54a72a" />
      <text
        x="10"
        y="14.5"
        textAnchor="middle"
        fontSize="11"
        fontWeight="700"
        fontFamily="Georgia, serif"
        fill="#ffffff"
      >
        M
      </text>
    </svg>
  ),
};

export function SourceIcon({ source }) {
  return ICONS[source] ?? null;
}
