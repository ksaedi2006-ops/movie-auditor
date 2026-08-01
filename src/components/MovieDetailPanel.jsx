import { useEffect, useState } from "react";
import { fetchMovieDetails, tmdbPosterPath } from "../data/tmdb";
import { SORT_COLUMNS } from "../data/constants";

function formatScore(value, key) {
  if (value == null) return "—";
  return key === "tmdb" || key === "imdb" ? value.toFixed(1) : Math.round(value);
}

export function MovieDetailPanel({ movie, sort, onClose }) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!movie) return;
    let cancelled = false;

    setDetails(null);
    setError(null);
    setLoading(true);

    fetchMovieDetails(movie.id)
      .then((data) => {
        if (!cancelled) setDetails(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message ?? "Failed to load details");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [movie]);

  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  if (!movie) return null;

  const providers = details?.providers;
  const hasProviders =
    providers &&
    (providers.flatrate.length > 0 ||
      providers.rent.length > 0 ||
      providers.buy.length > 0);

  return (
    <div className="detail-backdrop" onClick={onClose}>
      <div className="detail-panel" onClick={(e) => e.stopPropagation()}>
        <button className="detail-close" onClick={onClose} aria-label="Close">
          ×
        </button>

        <div className="detail-header">
          {tmdbPosterPath(movie.posterPath, "w185") ? (
            <img
              className="detail-poster"
              src={tmdbPosterPath(movie.posterPath, "w185")}
              alt=""
            />
          ) : (
            <div className="detail-poster detail-poster-placeholder" />
          )}
          <div>
            <h2 className="detail-title">{movie.title}</h2>
            <div className="detail-meta">
              <span className="title-year">'{movie.year}</span>
              {details?.runtime ? <span> · {details.runtime} min</span> : null}
            </div>
            {details?.directors?.length > 0 && (
              <div className="detail-director">
                Directed by{" "}
                <span className="detail-director-name">
                  {details.directors.join(", ")}
                </span>
              </div>
            )}
            <div className="detail-genres">{movie.genres.join(" · ") || "—"}</div>
          </div>
        </div>

        <div className="detail-scores">
          {SORT_COLUMNS.map((col) => (
            <div className="detail-score" key={col.key}>
              <div className="detail-score-label">{col.label}</div>
              <div className={`detail-score-value ${sort === col.key ? "active" : ""}`}>
                {formatScore(movie[col.key], col.key)}
              </div>
            </div>
          ))}
        </div>

        {error ? (
          <div className="status-message">Couldn't load details: {error}</div>
        ) : loading ? (
          <div className="status-message">Loading details…</div>
        ) : (
          <>
            {details.overview && (
              <section className="detail-section">
                <h3 className="detail-section-title">Synopsis</h3>
                <p className="detail-overview">{details.overview}</p>
              </section>
            )}

            {details.trailerKey && (
              <section className="detail-section">
                <h3 className="detail-section-title">Trailer</h3>
                <div className="detail-trailer">
                  <iframe
                    src={`https://www.youtube.com/embed/${details.trailerKey}`}
                    title="Trailer"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              </section>
            )}

            {details.cast.length > 0 && (
              <section className="detail-section">
                <h3 className="detail-section-title">Cast</h3>
                <div className="detail-cast">
                  {details.cast.map((c) => (
                    <div className="detail-cast-member" key={c.name}>
                      {tmdbPosterPath(c.profilePath, "w92") ? (
                        <img
                          className="detail-cast-photo"
                          src={tmdbPosterPath(c.profilePath, "w92")}
                          alt=""
                        />
                      ) : (
                        <div className="detail-cast-photo detail-cast-photo-placeholder" />
                      )}
                      <div className="detail-cast-name">{c.name}</div>
                      <div className="detail-cast-character">{c.character}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="detail-section">
              <h3 className="detail-section-title">Where to Watch</h3>
              {hasProviders ? (
                <>
                  <div className="detail-providers">
                    {[...providers.flatrate, ...providers.rent, ...providers.buy]
                      .filter(
                        (p, i, arr) =>
                          arr.findIndex((x) => x.provider_name === p.provider_name) === i,
                      )
                      .map((p) => (
                        <img
                          key={p.provider_name}
                          className="detail-provider-logo"
                          src={tmdbPosterPath(p.logo_path, "w45")}
                          alt={p.provider_name}
                          title={p.provider_name}
                        />
                      ))}
                  </div>
                  <p className="detail-providers-attribution">
                    Streaming availability (US) via JustWatch.
                  </p>
                </>
              ) : (
                <p className="detail-overview">Not currently available to stream.</p>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
