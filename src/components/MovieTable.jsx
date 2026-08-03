import { SORT_COLUMNS } from "../data/constants";
import { tmdbPosterPath } from "../data/tmdb";
import { SourceIcon } from "./SourceIcon";

function renderScore(movie, sortKey) {
  const value = movie[sortKey];
  if (value == null) return "—";
  if (sortKey === "tmdb" || sortKey === "imdb") return value.toFixed(1);
  if (sortKey === "rtCritic") return `${Math.round(value)}%`;
  return Math.round(value);
}

const SCROLL_THRESHOLD_PX = 300;

export function MovieTable({
  movies,
  sort,
  onSort,
  hasMore,
  onLoadMore,
  onClear,
  onSelectMovie,
}) {
  function handleScroll(e) {
    if (!hasMore) return;
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop - clientHeight < SCROLL_THRESHOLD_PX) {
      onLoadMore();
    }
  }

  return (
    // Columns have fixed, non-shrinking widths (see .col-* in App.css), so on
    // viewports too narrow to fit them all this wrapper scrolls horizontally
    // as a single unit - header and rows stay column-aligned - instead of
    // squeezing text unreadably or breaking the layout.
    <div className="table-scroll">
      <div className="header-row">
        <div className="col-rank">#</div>
        <div className="col-title">Title</div>
        <div className="col-genre">Genre</div>
        {SORT_COLUMNS.map((col) => (
          <div className="col-score" key={col.key}>
            <button
              className={`header-cell ${sort === col.key ? "active" : ""}`}
              onClick={() => onSort(col.key)}
            >
              <SourceIcon source={col.key} />
              {col.shortLabel}
            </button>
          </div>
        ))}
        <div className="col-credits">Director / Cast</div>
        <div className="col-more" aria-hidden="true" />
      </div>

      <div className="row-list" onScroll={handleScroll}>
        {movies.length === 0 ? (
          <div className="status-message">
            No films match these filters. <button className="clear-link" onClick={onClear}>Clear filters</button>
          </div>
        ) : (
          movies.map((movie, i) => (
            <div
              className="movie-row"
              key={`${movie.title}-${movie.year}-${i}`}
              onClick={() => onSelectMovie(movie)}
            >
              <div className="col-rank rank-cell">{i + 1}</div>
              <div className="col-title title-cell">
                {tmdbPosterPath(movie.posterPath) ? (
                  <img
                    className="poster-swatch"
                    src={tmdbPosterPath(movie.posterPath)}
                    alt=""
                    loading="lazy"
                  />
                ) : (
                  <div
                    className="poster-swatch"
                    style={{
                      background: i % 2 === 0 ? "var(--swatch-a)" : "var(--swatch-b)",
                    }}
                  />
                )}
                <span>
                  <span className="title-text">{movie.title}</span>{" "}
                  <span className="title-year">'{movie.year}</span>
                </span>
              </div>
              <div className="col-genre genre-cell">
                {movie.genres.join(" · ") || "—"}
              </div>
              {SORT_COLUMNS.map((col) => (
                <div
                  className={`col-score score-cell ${sort === col.key ? "active" : ""}`}
                  key={col.key}
                >
                  {renderScore(movie, col.key)}
                </div>
              ))}
              <div className="col-credits credits-cell">
                <div className="credits-director" title={movie.director ?? undefined}>
                  {movie.director ?? "—"}
                </div>
                {movie.cast.length > 0 && (
                  <div className="credits-cast" title={movie.cast.join(", ")}>
                    {movie.cast.join(", ")}
                  </div>
                )}
              </div>
              <div className="col-more" aria-hidden="true">
                ›
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
