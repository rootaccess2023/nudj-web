import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { useApplications } from '@/api/queries';
import { CompanyMark, Skeleton } from '@/components/bits';
import { Dialog } from '@/components/Dialog';
import { ChevronIcon, CloseIcon } from '@/components/icons';
import { useTitle } from '@/components/useTitle';
import { STAGE_LABELS } from '@/lib/format';
import type { JobApplication } from '@/types/job-application';
import { MessagesPage } from '@/pages/Messages';
import { shortDay } from './followups';
import { writeRoute } from './kinds';
import styles from './messages.module.css';

/** Past this many, a search field helps. */
const SEARCH_FROM = 8;
/** Listed last, under "Older". */
const OLDER: JobApplication['stage'][] = ['draft', 'rejected', 'withdrawn'];
const news = (a: JobApplication) => a.last_news_at ?? a.updated_at;

/**
 * Messages' Write a message (`/messages/new`), over Messages: which
 * application it's for, then that application's Write a message. For what
 * Messages doesn't list: a recruiter's email, a withdrawal, an older rejection.
 */
export function NewMessagePage() {
  useTitle('Write a message');
  const navigate = useNavigate();
  const apps = useApplications();
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  // Most recent news first; ones not applied to, rejected or withdrawn under "Older".
  const open = (apps.data ?? []).filter((a) => !a.archived_at).sort((a, b) => news(b).localeCompare(news(a)));
  const q = query.trim().toLowerCase();
  const shown = q ? open.filter((a) => `${a.company_name} ${a.job_title}`.toLowerCase().includes(q)) : open;
  const live = shown.filter((a) => !OLDER.includes(a.stage));
  const older = shown.filter((a) => OLDER.includes(a.stage));
  const twice = new Set(open.map((a) => a.company_name).filter((c, i, all) => all.indexOf(c) !== i));
  const row = (a: JobApplication) => (
    <Link key={a.slug} className="row" replace to={writeRoute(a.slug, { company: a.company_name })}>
      <CompanyMark name={a.company_name} />
      <span className="row-main">
        <span className="row-title">{a.company_name}</span>
        <span className="row-sub">
          {a.job_title} · {STAGE_LABELS[a.stage]}
          {twice.has(a.company_name) && a.applied_at && ` · applied ${shortDay(new Date(a.applied_at))}`}
        </span>
      </span>
      <ChevronIcon className="chev" />
    </Link>
  );

  return (
    <>
      <MessagesPage />
      <Dialog title="Write a message" onClose={() => navigate('/messages')}>
        <span className={styles.pickMarker} hidden />
        {!apps.data ? (
          <Skeleton height={200} />
        ) : !open.length ? (
          <div className="empty">
            <p style={{ margin: 0, fontWeight: 700, color: 'var(--text)' }}>No applications yet</p>
            <p style={{ margin: 0 }}>Messages are written for an application. Add one first.</p>
          </div>
        ) : (
          <>
            {/* Stays put while the list filters or scrolls, so the search is always in reach. */}
            <div className={styles.pickHead}>
              <p style={{ margin: 0 }}>Which application is it for?</p>
              {open.length > SEARCH_FROM && (
                <div className={styles.search}>
                  <input
                    ref={searchRef}
                    className="input"
                    type="search"
                    autoFocus
                    aria-label="Search applications"
                    placeholder="Company or role"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {query && (
                    <button
                      type="button"
                      className={styles.searchClear}
                      aria-label="Clear search"
                      onClick={() => {
                        setQuery('');
                        searchRef.current?.focus();
                      }}>
                      <CloseIcon size={16} />
                    </button>
                  )}
                </div>
              )}
            </div>
            {shown.length ? (
              // Rows run edge to edge and the dialog's body scrolls them: no card scrolling inside the dialog.
              <div className={styles.pickList}>
                {live.length > 0 && older.length > 0 && <p className={`${styles.divider} ${styles.dividerFirst}`}>Active</p>}
                {live.map(row)}
                {older.length > 0 && (
                  <>
                    <p className={styles.divider}>Older</p>
                    {older.map(row)}
                  </>
                )}
              </div>
            ) : (
              <p className="muted" style={{ margin: 0 }}>No application matches “{query.trim()}”.</p>
            )}
          </>
        )}
      </Dialog>
    </>
  );
}
