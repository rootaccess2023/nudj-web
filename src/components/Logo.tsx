/** The nudj wordmark: the mark (a line and a dot) and the name. */
export function Logo({ size = 22, color = 'var(--primary)' }: { size?: number; color?: string }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: Math.round(size * 0.27), color }}>
      <svg width={size + 2} height={size + 2} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 15h9" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="18" cy="9" r="2.6" fill="currentColor" />
      </svg>
      <span style={{ fontSize: size, fontWeight: 800, letterSpacing: -0.4 }}>nudj</span>
    </span>
  );
}
