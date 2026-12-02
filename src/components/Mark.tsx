/** The Nudj mark: a dot and a line on a rounded square. */
export function Mark({ size = 32, ground = '#0F7A5A', ink = '#FFFFFF' }: { size?: number; ground?: string; ink?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
      <rect width="36" height="36" rx="10" fill={ground} />
      <rect x="6" y="20.5" width="17" height="5" rx="2.5" fill={ink} />
      <circle cx="25.5" cy="14" r="5.5" fill={ink} />
    </svg>
  );
}
