import { useRef } from "react";

// Dual-handle range slider replacing the old year dropdown + decade button
// row. Custom pointer-driven handles (not native <input type="range">
// thumbs) — native dual-range sliders rely on a CSS trick that shrinks the
// clickable area down to a ~12px thumb, which is too small to grab
// reliably. These handles use pointer capture, so once you press down on
// one, every subsequent move is tracked even if the cursor drifts off the
// (small, but forgiving) visual dot — dragging can't "lose" the handle.
//
// Drag either handle to build a custom range. Click anywhere on the bare
// track to jump both handles to that exact year at once — the fast path
// for "I want one specific year." Arrow keys nudge a focused handle ±1 year.
export function YearRangeSlider({ min, max, start, end, onChange }) {
  const trackRef = useRef(null);
  const dragRef = useRef(null); // "start" | "end" | null

  function yearFromClientX(clientX) {
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = (clientX - rect.left) / rect.width;
    const year = Math.round(min + ratio * (max - min));
    return Math.min(max, Math.max(min, year));
  }

  function handleTrackClick(e) {
    if (e.target !== e.currentTarget) return; // ignore clicks that hit a handle
    const year = yearFromClientX(e.clientX);
    onChange(year, year);
  }

  function handlePointerDown(which, e) {
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = which;
    e.target.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e) {
    if (!dragRef.current) return;
    const year = yearFromClientX(e.clientX);
    if (dragRef.current === "start") {
      onChange(Math.min(year, end), end);
    } else {
      onChange(start, Math.max(year, start));
    }
  }

  function handlePointerUp() {
    dragRef.current = null;
  }

  function handleKeyDown(which, e) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const delta = e.key === "ArrowLeft" ? -1 : 1;
    if (which === "start") {
      onChange(Math.min(Math.max(start + delta, min), end), end);
    } else {
      onChange(start, Math.max(Math.min(end + delta, max), start));
    }
  }

  const startPct = ((start - min) / (max - min)) * 100;
  const endPct = ((end - min) / (max - min)) * 100;

  const label =
    start === min && end === max
      ? "All Time"
      : start === end
        ? `${start}`
        : `${start} – ${end}`;

  return (
    <div className="year-slider">
      <div
        className="year-slider-track"
        ref={trackRef}
        onClick={handleTrackClick}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <div className="year-slider-rail" />
        <div
          className="year-slider-range"
          style={{ left: `${startPct}%`, width: `${endPct - startPct}%` }}
        />
        <div
          className="year-slider-handle"
          style={{ left: `${startPct}%` }}
          onPointerDown={(e) => handlePointerDown("start", e)}
          onKeyDown={(e) => handleKeyDown("start", e)}
          role="slider"
          tabIndex={0}
          aria-label="Start year"
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={start}
        >
          <span className="year-slider-handle-dot" />
        </div>
        <div
          className="year-slider-handle"
          style={{ left: `${endPct}%` }}
          onPointerDown={(e) => handlePointerDown("end", e)}
          onKeyDown={(e) => handleKeyDown("end", e)}
          role="slider"
          tabIndex={0}
          aria-label="End year"
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={end}
        >
          <span className="year-slider-handle-dot" />
        </div>
      </div>
      <span className="year-slider-label">{label}</span>
    </div>
  );
}
