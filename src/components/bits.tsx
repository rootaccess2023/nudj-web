import type { ReactNode } from 'react';

import { ApiError } from '@/api/client';
import { STAGE_LABELS } from '@/lib/format';
import type { JobApplicationStage } from '@/types/job-application';

// Each company gets one of the app's soft tile colours, picked from its name so it never changes.
const TILES = [
  ['#EDE7FB', '#5B3FB0'],
  ['#FDE7EF', '#A3285A'],
  ['#FDF0E1', '#9A5A12'],
  ['#E3F4F5', '#1D6B73'],
  ['#EEF3DF', '#55691C'],
  ['#E6F2FB', '#1F5F99'],
];

export function CompanyMark({ name, size = 40 }: { name: string; size?: number }) {
  const sum = [...name].reduce((n, c) => n + c.charCodeAt(0), 0);
  const [bg, fg] = TILES[sum % TILES.length];
  return (
    <span
      aria-hidden="true"
      style={{
        width: size, height: size, flex: 'none', borderRadius: size * 0.3, background: bg, color: fg,
        display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: size * 0.42,
      }}>
      {name.trim()[0]?.toUpperCase()}
    </span>
  );
}

const STAGE_COLORS: Record<JobApplicationStage, [string, string]> = {
  draft: ['var(--fill)', 'var(--text-2)'],
  applied: ['var(--check-in-light)', 'var(--check-in)'],
  assessment: ['#F1ECFB', '#5B3FB0'],
  interview: ['#E9EDFB', '#2E3E8C'],
  offer: ['var(--primary-light)', 'var(--primary)'],
  rejected: ['var(--fill)', 'var(--text-2)'],
  withdrawn: ['var(--fill)', 'var(--text-2)'],
};

export function StagePill({ stage }: { stage: JobApplicationStage }) {
  const [bg, fg] = STAGE_COLORS[stage];
  return (
    <span className="pill" style={{ background: bg, color: fg }}>
      <span style={{ width: 6, height: 6, borderRadius: 3, background: 'currentColor' }} />
      {STAGE_LABELS[stage]}
    </span>
  );
}

/** A round tinted tile holding a row's icon. */
export function IconTile({ children, tone = 'green' }: { children: ReactNode; tone?: 'green' | 'blue' | 'violet' | 'grey' | 'red' }) {
  const colors = {
    green: ['var(--primary-light)', 'var(--primary)'],
    blue: ['var(--check-in-light)', 'var(--check-in)'],
    violet: ['#F1ECFB', '#5B3FB0'],
    grey: ['var(--fill)', 'var(--text-2)'],
    red: ['var(--error-light)', 'var(--error-text)'],
  }[tone];
  return (
    <span style={{ width: 40, height: 40, flex: 'none', borderRadius: 12, background: colors[0], color: colors[1], display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {children}
    </span>
  );
}

export function Skeleton({ height = 64 }: { height?: number }) {
  return <div className="skeleton" style={{ height }} aria-hidden="true" />;
}

export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const message = error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
  return (
    <div className="card empty" role="alert">
      <p style={{ margin: '0 0 12px' }}>{message}</p>
      <button type="button" className="btn btn-secondary" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
