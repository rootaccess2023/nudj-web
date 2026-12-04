import { useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';

import { useApplications } from '@/api/queries';
import { CompanyMark, LoadError, Skeleton, StagePill } from '@/components/bits';
import { BackIcon, PlusIcon } from '@/components/icons';
import { useTitle } from '@/components/useTitle';
import { useArchiveActions, useArchived, useEntitlements } from './data';
import { agoPhrase, daysBetween, listModel, parseDate, toListed, type Application } from './model';
import { ArchiveIcon, EditIcon, Menu, MoreIcon } from './ui';
import styles from './applications.module.css';

const Back = () => (
  <Link to="/applications" className={styles.pageBack}>
    <BackIcon size={18} /> Applications
  </Link>
);

/**
 * After a row goes, focus moves to the row below (or above), else the page heading,
 * so keyboard users carry on from where they were. Call `remember` before removing.
 */
function useFocusAfterRemove() {
  const list = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  return {
    list,
    heading,
    remember(slug: string) {
      const rows = [...(list.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [])];
      const at = rows.findIndex((r) => r.dataset.row === slug);
      const next = (rows[at + 1] ?? rows[at - 1])?.dataset.row;
      return () =>
        requestAnimationFrame(() => {
          const target = next && list.current?.querySelector<HTMLElement>(`[data-row="${next}"] a`);
          (target || heading.current)?.focus();
        });
    },
  };
}

/** Closed: rejected and withdrawn applications, most recent first, and the way to the Archive. `?for=limit` comes from a full free plan. */
export function ClosedPage() {
  const { data, error, isPending, refetch } = useApplications();
  const { archive } = useArchiveActions();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const forLimit = params.get('for') === 'limit';
  const [archivedOne, setArchivedOne] = useState(false);
  const { list, heading, remember } = useFocusAfterRemove();
  useTitle('Closed');
  const closed = useMemo(() => listModel((data ?? []).map((a) => toListed(a))).closed, [data]);

  function doArchive(a: Application) {
    const refocus = remember(a.slug);
    archive(a).then((ok) => ok && setArchivedOne(true));
    refocus();
  }

  return (
    <div className={`page ${styles.narrow}`}>
      <Back />
      <header>
        <h1 ref={heading} tabIndex={-1} className="page-title">Closed</h1>
        {closed.length > 0 && <p className="page-sub" style={{ margin: 0 }}>Rejected and withdrawn. Open one to log an update if they get back to you.</p>}
      </header>
      {forLimit &&
        (archivedOne ? (
          <div className={`${styles.notice} ${styles.limitNotice}`}>
            <span style={{ flex: 1 }}>That frees a slot on your free plan.</span>
            <Link to="/applications/new" state={{ background: location }} className="btn btn-primary"><PlusIcon size={18} /> Add application</Link>
          </div>
        ) : (
          <p className={`${styles.notice} ${styles.noticeWarning}`} style={{ margin: 0 }}>
            Your free plan is full. Archive one you’re done with to add a new application. Nothing is deleted.
          </p>
        ))}
      {isPending ? (
        <Skeleton height={200} />
      ) : error ? (
        <LoadError error={error} onRetry={() => refetch()} />
      ) : closed.length === 0 ? (
        <div className="card empty">
          <p style={{ margin: '0 0 4px', fontWeight: 700, color: 'var(--text)' }}>Nothing closed</p>
          <p style={{ margin: 0 }}>Rejected and withdrawn applications move here.</p>
        </div>
      ) : (
        <div className="card" ref={list}>
          {closed.map((a) => (
            <div key={a.slug} data-row={a.slug} className={`row ${styles.closedItem}`} style={{ cursor: 'default' }}>
              <Link to={`/applications/${a.slug}`} className={styles.closedRow} style={{ flex: 1, minWidth: 0, color: 'inherit', textDecoration: 'none' }}>
                <CompanyMark name={a.company_name} />
                <span className="row-main">
                  <span className="row-title">{a.company_name}</span>
                  <span className="row-sub">{a.job_title}</span>
                  <span className="row-sub" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 2, whiteSpace: 'nowrap' }}>
                    <StagePill stage={a.stage} /> {a.lastNewsDaysAgo != null && agoPhrase(a.lastNewsDaysAgo)}
                  </span>
                </span>
              </Link>
              {/* Archive is one tap: the toast has Undo. On phones the two actions fold into a menu. */}
              <span className={styles.closedActions}>
                <Link to={`/applications/${a.slug}/update`} className={styles.restore} aria-label={`Log update for ${a.company_name}`}>Log update</Link>
                <button type="button" className={styles.restore} onClick={() => doArchive(a)} aria-label={`Archive ${a.company_name}`}>Archive</button>
              </span>
              <span className={styles.closedMenu}>
                <Menu
                  label={`Actions for ${a.company_name}`}
                  items={[
                    { label: 'Log update', icon: <EditIcon size={18} />, onSelect: () => navigate(`/applications/${a.slug}/update`) },
                    { label: 'Archive', icon: <ArchiveIcon size={18} />, destructive: true, onSelect: () => doArchive(a) },
                  ]}>
                  <MoreIcon />
                </Menu>
              </span>
            </div>
          ))}
        </div>
      )}
      <Link to="/applications/archive" className="btn btn-secondary" style={{ alignSelf: 'center' }}>
        <ArchiveIcon size={18} /> View archive
      </Link>
    </div>
  );
}

/** Archived applications, most recently archived first: open one (read-only) or restore it. */
export function ArchivePage() {
  const { data, error, isPending, refetch } = useArchived();
  const { restore } = useArchiveActions();
  const { isPro, limit } = useEntitlements();
  const [restoring, setRestoring] = useState<string | null>(null);
  const { list, heading, remember } = useFocusAfterRemove();
  useTitle('Archive');
  const empty = !!data && data.length === 0;

  async function handleRestore(a: Application) {
    setRestoring(a.slug);
    const refocus = remember(a.slug);
    if (await restore(a)) refocus();
    setRestoring(null);
  }

  return (
    <div className={`page ${styles.narrow}`}>
      <Back />
      <header>
        <h1 ref={heading} tabIndex={-1} className="page-title">Archive</h1>
        {!empty && (
          <p className="page-sub" style={{ margin: 0 }}>
            Open one to read its history, or restore it to put it back in your lists.
            {!isPro && limit !== null ? ' Archived applications don’t count toward your free plan.' : ''}
          </p>
        )}
      </header>
      {isPending ? (
        <Skeleton height={200} />
      ) : error ? (
        <LoadError error={error} onRetry={() => refetch()} />
      ) : data.length === 0 ? (
        <div className="card empty">
          <p style={{ margin: '0 0 4px', fontWeight: 700, color: 'var(--text)' }}>Nothing archived</p>
          <p style={{ margin: 0 }}>When you archive an application, it moves here. You can restore it any time.</p>
        </div>
      ) : (
        <div className="card" ref={list}>
          {data.map((a) => {
            const at = parseDate(a.archived_at);
            const ago = at ? agoPhrase(-daysBetween(new Date(), at)) : null;
            return (
              <div key={a.slug} data-row={a.slug} className="row" style={{ cursor: 'default' }}>
                <Link to={`/applications/${a.slug}`} className={styles.closedRow} style={{ flex: 1, minWidth: 0, color: 'inherit', textDecoration: 'none' }}>
                  <CompanyMark name={a.company_name} />
                  <span className="row-main">
                    <span className="row-title">{a.company_name}</span>
                    <span className="row-sub">{a.job_title}</span>
                    <span className="row-sub" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 2, whiteSpace: 'nowrap' }}>
                      <StagePill stage={a.stage} /> {ago && <span aria-label={`Archived ${ago}`}>{ago}</span>}
                    </span>
                  </span>
                </Link>
                <button type="button" className={styles.restore} disabled={restoring !== null} onClick={() => handleRestore(a)} aria-label={`Restore ${a.company_name}`}>
                  {restoring === a.slug ? 'Restoring…' : 'Restore'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
