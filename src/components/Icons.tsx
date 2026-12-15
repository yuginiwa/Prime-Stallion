const glyphs = {
  play: 'M7 4l12 8-12 8z',
  pause: 'M8 5v14M16 5v14',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  close: 'M5 5l14 14M19 5L5 19',
  plus: 'M4 12h16M12 4v16',
  menu: 'M2 6h20M2 12h20M2 18h20',
  search: 'M17 17l5 5M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  down: 'M5 9l7 7 7-7',
  copy: 'M9 9h12v13H9zM5 16H3V2h12v3',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
} as const;

export type IconName = keyof typeof glyphs;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={glyphs[name]} />
    </svg>
  );
}
