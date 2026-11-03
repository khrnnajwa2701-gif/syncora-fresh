const lines = [
  { d: 'M0 150 C 240 90, 420 210, 720 150 S 1200 90, 1440 160', opacity: 1, lead: true },
  { d: 'M0 195 C 260 135, 440 255, 720 195 S 1220 135, 1440 205', opacity: 0.55 },
  { d: 'M0 240 C 280 180, 460 300, 720 240 S 1240 180, 1440 250', opacity: 0.35 },
  { d: 'M0 285 C 300 225, 480 345, 720 285 S 1260 225, 1440 295', opacity: 0.22 },
  { d: 'M0 330 C 320 270, 500 390, 720 330 S 1280 270, 1440 340', opacity: 0.12 },
];

const particles = [
  [212, 118, 3],
  [538, 170, 2],
  [918, 118, 3],
  [1268, 122, 2],
];

export function ContourBackground() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 400"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-64 w-full md:h-80"
    >
      {lines.map((line, index) => (
        <path
          key={line.d}
          d={line.d}
          pathLength="1"
          strokeWidth="1.5"
          opacity={line.opacity}
          className={`contour-line ${line.lead ? 'contour-lead' : ''}`}
          style={{ animationDelay: `${index * 120}ms` }}
        />
      ))}
      {particles.map(([cx, cy, r]) => (
        <circle key={cx} cx={cx} cy={cy} r={r} fill="var(--accent)" opacity="0.7" />
      ))}
    </svg>
  );
}
