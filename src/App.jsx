import { useEffect, useMemo, useState } from "react";
import { DEFAULT_STATE } from "./data/constants";
import { stateFromUrl, urlFromState } from "./data/urlState";
import { useCatalog } from "./data/useCatalog";
import { deriveMovies } from "./data/deriveMovies";
import { Toolbar } from "./components/Toolbar";
import { MovieTable } from "./components/MovieTable";
import { MovieDetailPanel } from "./components/MovieDetailPanel";
import "./App.css";

const REVEAL_STEP = 100;

function App() {
  const [state, setState] = useState(() => stateFromUrl(window.location.search));
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [revealCount, setRevealCount] = useState(REVEAL_STEP);
  const { movies, loading, error } = useCatalog();

  // Keep the address bar in sync with the filters so any view is a shareable
  // link. replaceState (not pushState) so typing in search doesn't fill the
  // back button with one history entry per keystroke.
  //
  // Best-effort and debounced: dragging the year slider fires dozens of state
  // changes a second, and Safari throws a SecurityError past ~100
  // replaceState calls per 30 seconds. An uncaught throw in an effect
  // unmounts the whole app, so skip no-op writes, wait for the drag to
  // settle, and never let URL syncing take the page down.
  useEffect(() => {
    const next = urlFromState(state);
    const id = setTimeout(() => {
      const current = window.location.search || window.location.pathname;
      if (next === current) return;
      try {
        window.history.replaceState(null, "", next);
      } catch {
        // Sharing the URL is a nicety; the app works without it.
      }
    }, 250);
    return () => clearTimeout(id);
  }, [state]);

  const visibleMovies = useMemo(
    () => deriveMovies(movies, state),
    [movies, state],
  );

  // The whole catalog is already loaded locally, so a filter/decade/genre
  // change doesn't need a network round trip - just reset how much of the
  // freshly-filtered list is rendered. Sort changes don't need a reset:
  // re-sorting an already-revealed set is instant either way.
  useEffect(() => {
    setRevealCount(REVEAL_STEP);
  }, [state.yearStart, state.yearEnd, state.genres, state.search]);

  const shownMovies = visibleMovies.slice(0, revealCount);
  const hasMore = revealCount < visibleMovies.length;

  function handleSort(key) {
    setState((s) => ({ ...s, sort: key }));
  }

  function handleClear() {
    setState({ ...DEFAULT_STATE });
  }

  function handleLoadMore() {
    setRevealCount((c) => Math.min(c + REVEAL_STEP, visibleMovies.length));
  }

  return (
    <main className="card">
      <Toolbar state={state} setState={setState} />

      {error ? (
        <div className="status-message">Couldn't load movies: {error}</div>
      ) : loading ? (
        <div className="status-message">Loading films…</div>
      ) : (
        <MovieTable
          movies={shownMovies}
          sort={state.sort}
          onSort={handleSort}
          hasMore={hasMore}
          onLoadMore={handleLoadMore}
          onClear={handleClear}
          onSelectMovie={setSelectedMovie}
        />
      )}

      <div className="credits">
        <span>
          This product uses the TMDB API but is not endorsed or certified by
          TMDB. Additional data from OMDb.
        </span>
        <a className="credits-link" href="/best">
          Browse rankings
        </a>
      </div>

      <MovieDetailPanel
        movie={selectedMovie}
        sort={state.sort}
        onClose={() => setSelectedMovie(null)}
      />
    </main>
  );
}

export default App;
