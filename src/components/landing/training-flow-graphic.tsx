export function TrainingFlowGraphic() {
  return (
    <svg
      aria-hidden="true"
      className="mt-12 h-auto w-full text-primary-foreground"
      focusable="false"
      viewBox="0 0 1200 360"
    >
      <g fill="none" stroke="currentColor" strokeOpacity="0.28" strokeWidth="2">
        <path d="M20 70 H330 L430 180 H690" />
        <path d="M20 140 H360 L430 180 H690" />
        <path d="M20 220 H360 L430 180 H690" />
        <path d="M20 290 H330 L430 180 H690" />
        <path d="M690 180 H790 L850 120 H1030" />
        <path d="M690 180 H790 L850 240 H1030" />
      </g>
      <g fill="currentColor">
        {[70, 140, 220, 290].map((y) => (
          <circle cx="20" cy={y} key={y} r="6" />
        ))}
        <circle cx="430" cy="180" r="10" />
        <circle cx="690" cy="180" r="10" />
        <rect height="88" opacity="0.12" rx="8" width="132" x="1030" y="76" />
        <rect height="88" opacity="0.12" rx="8" width="132" x="1030" y="196" />
      </g>
      <path
        d="M1048 120 H1140 M1048 240 H1140"
        stroke="currentColor"
        strokeOpacity="0.72"
        strokeWidth="4"
      />
    </svg>
  );
}
