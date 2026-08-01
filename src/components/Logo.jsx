// Horizontal lockup: a clapperboard mark (auditing subject) with a
// magnifying glass overlapping its top-right corner (the "audit"), sized to
// sit inline with the wordmark at toolbar height.
export function Logo() {
  return (
    <div className="logo">
      <svg
        className="logo-mark"
        viewBox="0 0 34 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <pattern
            id="logo-stripes"
            width="5"
            height="5"
            patternTransform="rotate(45)"
            patternUnits="userSpaceOnUse"
          >
            <rect width="5" height="5" fill="var(--accent)" />
            <rect width="2.5" height="5" fill="var(--bg)" />
          </pattern>
        </defs>

        <rect x="1" y="9" width="21" height="13" rx="1.5" fill="var(--swatch-b)" />
        <rect
          x="1"
          y="9"
          width="21"
          height="13"
          rx="1.5"
          stroke="var(--hairline)"
        />
        <rect x="1" y="2" width="19" height="6" rx="1.2" fill="url(#logo-stripes)" />

        <circle cx="26" cy="7" r="5.5" fill="var(--bg)" stroke="var(--accent)" strokeWidth="2" />
        <line
          x1="29.9"
          y1="10.9"
          x2="33"
          y2="14"
          stroke="var(--accent)"
          strokeWidth="2.25"
          strokeLinecap="round"
        />
      </svg>
      <span className="logo-text">
        <span className="logo-text-primary">Movie</span>{" "}
        <span className="logo-text-accent">Auditor</span>
      </span>
    </div>
  );
}
