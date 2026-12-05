import { useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';

import { useApplication } from '@/api/queries';
import { LoadError, Skeleton } from '@/components/bits';
import type { Application } from './model';
import { ConfirmDialog } from './ui';

/** The application a dialog route is about (:slug), and how to close back to it. */
export function useTarget() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const query = useApplication(slug);
  const application = query.data?.job_application as Application | undefined;
  const close = () => navigate(`/applications/${slug}`);
  return { slug, query, application, close, navigate };
}

/** A dialog's body while its application loads, can't load, or is archived (read-only). */
export function TargetState({ query, archivedMessage, children }: {
  query: ReturnType<typeof useApplication>;
  archivedMessage: string;
  children: (application: Application) => ReactNode;
}) {
  if (query.isPending) return <Skeleton height={180} />;
  if (query.error) return <LoadError error={query.error} onRetry={() => query.refetch()} />;
  const application = query.data.job_application as Application;
  if (application.archived_at) {
    return (
      <div className="empty" style={{ padding: '16px 0' }}>
        <p style={{ margin: '0 0 4px', fontWeight: 700, color: 'var(--text)' }}>This application is archived</p>
        <p style={{ margin: 0 }}>{archivedMessage}</p>
      </div>
    );
  }
  return children(application);
}

/** Closing with changes asks first (the app's discard alert). */
export function useDiscard(dirty: boolean, close: () => void, title: string, message: string) {
  const [asking, setAsking] = useState(false);
  return {
    requestClose: () => (dirty ? setAsking(true) : close()),
    confirm: asking ? (
      <ConfirmDialog title={title} message={message} confirm="Discard" onConfirm={close} onCancel={() => setAsking(false)} />
    ) : null,
  };
}

const pad = (n: number) => String(n).padStart(2, '0');
/** A Date as a datetime-local input's value (local time), or ''. */
export const toLocalInput = (d: Date | null) =>
  d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` : '';
export const toDateInput = (d: Date | null) => toLocalInput(d).slice(0, 10);
/** A datetime-local (or date) input's value as a Date, or null. */
export function fromInput(value: string): Date | null {
  if (!value) return null;
  const d = new Date(value.length === 10 ? `${value}T12:00` : value);
  return Number.isNaN(d.getTime()) ? null : d;
}
