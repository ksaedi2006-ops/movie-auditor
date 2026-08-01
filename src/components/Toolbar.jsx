import { GENRES, MIN_YEAR, MAX_YEAR } from "../data/constants";
import { Logo } from "./Logo";
import { YearRangeSlider } from "./YearRangeSlider";

export function Toolbar({ state, setState }) {
  function handleYearRangeChange(yearStart, yearEnd) {
    setState((s) => ({ ...s, yearStart, yearEnd }));
  }

  function handleGenreClick(genre) {
    setState((s) => ({
      ...s,
      genres: s.genres.includes(genre)
        ? s.genres.filter((g) => g !== genre)
        : [...s.genres, genre],
    }));
  }

  function handleSearchChange(e) {
    setState((s) => ({ ...s, search: e.target.value }));
  }

  return (
    <div className="toolbar">
      <Logo />

      <div className="toolbar-group">
        <span className="toolbar-group-label">Year</span>
        <YearRangeSlider
          min={MIN_YEAR}
          max={MAX_YEAR}
          start={state.yearStart}
          end={state.yearEnd}
          onChange={handleYearRangeChange}
        />
      </div>

      <div className="toolbar-group">
        <span className="toolbar-group-label">Genre</span>
        <div className="genre-chips">
          {GENRES.map((genre) => (
            <button
              key={genre}
              className={`genre-chip ${state.genres.includes(genre) ? "active" : ""}`}
              onClick={() => handleGenreClick(genre)}
            >
              {genre}
            </button>
          ))}
        </div>
      </div>

      <div className="toolbar-group search-group">
        <span className="toolbar-group-label">Search</span>
        <input
          type="text"
          className="search-input"
          placeholder="Title, cast, or director…"
          value={state.search}
          onChange={handleSearchChange}
        />
      </div>
    </div>
  );
}
