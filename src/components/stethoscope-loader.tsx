type Props = {
  label?: string;
  /** Fill the whole screen (for pages that have no layout around them). */
  fullscreen?: boolean;

  /** A smaller block for use inside a page, for example while a PDF downloads. */
  compact?: boolean;
};

export function StethoscopeLoader({ label = "Loading…", fullscreen = false, compact = false }: Props) {
  return (
    <div
      className={`steth-loader${fullscreen ? " steth-loader--full" : ""}${compact ? " steth-loader--compact" : ""}`}
      role="status"
      aria-live="polite"
    >
      <svg
        className="steth-icon"
        viewBox="0 0 120 120"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {/* ear tips */}
        <circle cx="36" cy="12" r="4" fill="currentColor" stroke="none" />
        <circle cx="84" cy="12" r="4" fill="currentColor" stroke="none" />
        {/* tubing */}
        <path d="M36 16 V38 a24 24 0 0 0 48 0 V16" />
        <path d="M60 62 V82" />
        {/* chest piece */}
        <g className="steth-chest">
          <circle cx="60" cy="97" r="14" />
          <circle cx="60" cy="97" r="5" fill="currentColor" stroke="none" />
        </g>
      </svg>

      <svg
        className="steth-ecg"
        viewBox="0 0 200 40"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path
          pathLength={1}
          d="M0 20 H62 L68 20 L74 6 L82 34 L88 20 H112 L118 13 L124 20 H200"
        />
      </svg>

      <p className="steth-label">{label}</p>
    </div>
  );
}