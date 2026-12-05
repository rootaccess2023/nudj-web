import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate, useParams } from 'react-router';

import { useApplications } from '@/api/queries';
import { CompanyMark, LoadError, Skeleton, StagePill } from '@/components/bits';
import { BriefcaseIcon, ChevronIcon, CloseIcon, DoorIcon, GhostIcon, MailIcon, PlusIcon, SearchIcon, TodayIcon } from '@/components/icons';
import { useTitle } from '@/components/useTitle';
import { useArchiveActions, useArchived, useEntitlements } from '@/features/applications/data';
import {
  compareImportance, emptyTabCopy, GROUP_HEADINGS, lastAppliedLine, listModel, matchesQuery, nextStepLine, quietNames, rightLabel,
  TAB_LABELS, TABS, toListed, usageMeter, type ApplicationGroup, type ApplicationTab, type GroupModel, type ListModel, type Listed,
} from '@/features/applications/model';
import { ArchiveIcon, DownIcon, EditIcon } from '@/features/applications/ui';
import { ApplicationDetail } from '@/pages/ApplicationDetail';
import styles from './Applications.module.css';

/** Rows per page in a tab before "Show more". */
const PAGE_SIZE = 20;

/**
 * Applications: the list (the app's Applications tab), and the open
 * application beside it (/applications/:slug). On narrow screens only one shows.
 * `pane` puts another view of the open application there (its job post).
 */
export function ApplicationsPage({ pane }: { pane?: ReactNode }) {
  const { slug } = useParams();
  const { data, error, isPending, refetch } = useApplications();
  const listed = useMemo(() => (data ?? []).map((a) => toListed(a)), [data]);
  const model = useMemo(() => listModel(listed), [listed]);
  const none = !!data && data.length === 0;
  // The open application (or the page in the pane) names the tab itself.
  useTitle(slug || pane ? undefined : 'Applications');

  return (
    <div className={`${styles.split} ${slug || pane ? styles.hasOpen : ''} ${none && !slug && !pane ? styles.isEmpty : ''}`}>
      <section className={styles.list} aria-label="Applications">
        {isPending ? (
          <div className={styles.listBody}>
            <Head />
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} height={80} />)}
          </div>
        ) : error ? (
          <div className={styles.listBody}>
            <Head />
            <LoadError error={error} onRetry={() => refetch()} />
          </div>
        ) : (
          <List applications={listed} model={model} />
        )}
      </section>

      <section className={styles.pane} aria-label="Application">
        {pane ?? (slug ? <ApplicationDetail key={slug} slug={slug} /> : data && !none ? <UpNext model={model} /> : null)}
      </section>
    </div>
  );
}

/** The list's heading; focus lands here when the open application or the last row in view goes away. */
export const LIST_HEADING = 'applications-heading';
const focusListHeading = () => requestAnimationFrame(() => document.getElementById(LIST_HEADING)?.focus());

function Head({ sub, add = true, children }: { sub?: string | null; add?: boolean; children?: ReactNode }) {
  const location = useLocation();
  useEffect(() => {
    if ((location.state as { focus?: string } | null)?.focus === 'list') focusListHeading();
  }, [location.state]);
  return (
    <div className={styles.head}>
      <div className="page-head">
        <div>
          <h1 id={LIST_HEADING} tabIndex={-1} className="page-title">Applications</h1>
          {sub && <p className="page-sub" style={{ margin: 0 }}>{sub}</p>}
        </div>
        {/* Wide screens have Add application in the sidebar. */}
        {add && (
          <Link to="/applications/new" state={{ background: location }} className={`btn btn-secondary ${styles.headAdd}`}>
            <PlusIcon size={18} /> Add
          </Link>
        )}
      </div>
      {children}
    </div>
  );
}

/** The stage tabs: all of them always in view (they wrap rather than scroll); arrow keys move between them. */
function StageTabs({ tab, searching, counts, onSelect }: {
  tab: ApplicationTab;
  searching: boolean;
  counts: Record<ApplicationTab, number>;
  onSelect: (tab: ApplicationTab) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const active = searching ? null : tab;
  const tabs = TABS.filter((t) => t !== 'draft' || counts.draft > 0 || tab === 'draft');
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const at = tabs.indexOf((document.activeElement as HTMLElement | null)?.dataset.tab as ApplicationTab);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined || at < 0) return;
    e.preventDefault();
    const target = tabs[(next + tabs.length) % tabs.length];
    onSelect(target);
    ref.current?.querySelector<HTMLElement>(`[data-tab="${target}"]`)?.focus();
  }

  return (
    <div ref={ref} className={styles.tabs} role="tablist" aria-label="Filter by stage" onKeyDown={onKeyDown}>
      {tabs.map((t) => (
        <button
          key={t}
          type="button"
          role="tab"
          data-tab={t}
          aria-selected={active === t}
          tabIndex={(active ?? 'all') === t ? 0 : -1}
          className={styles.tab}
          onClick={() => onSelect(t)}>
          {TAB_LABELS[t]}
          <span className={styles.count}>{counts[t]}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Every application, grouped by how far along it is: the urgent line (All
 * only), then Offer, Interview, Assessment, Applied and Not applied yet, and
 * "Closed" at the end. A tab shows one group. Searching shows one list across every stage.
 */
function List({ applications, model }: { applications: Listed[]; model: ListModel }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { slug: openSlug } = useParams();
  const { archive } = useArchiveActions();
  const [tab, setTab] = useState<ApplicationTab>('all');
  const [query, setQuery] = useState('');
  const [pages, setPages] = useState(1);
  const [urgentOpen, setUrgentOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<ReadonlySet<ApplicationGroup>>(new Set());
  const searchRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closedRef = useRef<HTMLAnchorElement>(null);
  // Closed, Archive or a closed application open on the right: its row comes into view, as an open row does.
  const closedPath = ['/applications/closed', '/applications/archive'].includes(location.pathname);
  const closedSlug = applications.some((a) => a.slug === openSlug && a.group === 'closed');
  useEffect(() => {
    if (closedPath || closedSlug) closedRef.current?.scrollIntoView({ block: 'center' });
  }, [closedPath, closedSlug]);

  // The open application is in view: open its group when it's among the hidden "waiting to hear" rows.
  useEffect(() => {
    const group = model.groups.find((g) => g.hiddenWaiting.some((a) => a.slug === openSlug));
    // Follows the route (an application opened by link), so it can't happen in an event handler.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (group) setOpenGroups((current) => (current.has(group.group) ? current : new Set(current).add(group.group)));
  }, [openSlug, model]);

  const searching = query.trim().length > 0;
  const results = useMemo(() => (searching ? applications.filter((a) => matchesQuery(a, query)).sort(compareImportance) : []), [applications, query, searching]);
  const noApplications = applications.length === 0;
  const archived = useArchived(noApplications);

  const select = (next: ApplicationTab) => {
    setTab(next);
    setPages(1);
    setQuery('');
  };
  const toggleGroup = (group: ApplicationGroup) =>
    setOpenGroups((current) => {
      const next = new Set(current);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });

  const row = (a: Listed, showStage = false) => (
    <Row
      key={a.slug}
      application={a}
      showStage={showStage}
      selected={a.slug === openSlug}
      onUpdate={() => navigate(`/applications/${a.slug}/update`)}
      onArchive={(button) => {
        // Focus moves on to the row below (or above), or the heading when none is left.
        const rows = rowLinks(bodyRef.current);
        const at = rows.indexOf(button.closest(`.${styles.rowWrap}`)?.querySelector('a') as HTMLAnchorElement);
        const neighbours = [rows[at + 1], rows[at - 1]].filter((r) => r && r.dataset.row !== a.slug);
        archive(a);
        if (a.slug === openSlug) navigate('/applications');
        requestAnimationFrame(() => {
          const target = neighbours.find((r) => r.isConnected);
          if (target) target.focus();
          else focusListHeading();
        });
      }}
    />
  );

  function renderGroup(group: GroupModel, inTab: boolean) {
    // A stage's own tab shows all of it; All folds long groups.
    const open = inTab || openGroups.has(group.group);
    // While the urgent card is open, its rows show there and not again here.
    const above = !inTab && urgentOpen ? group.rows.filter((a) => model.urgent.items.includes(a)).length : 0;
    const base = (open ? group.rows : group.visible).filter((a) => !above || !model.urgent.items.includes(a));
    if (!base.length && !group.quiet.length && !group.hiddenWaiting.length) return null;
    const shown = inTab ? base.slice(0, pages * PAGE_SIZE) : base;
    const more = base.length - shown.length;
    const hidden = group.hiddenWaiting.length;
    return (
      <div key={group.group} className="section">
        {/* In its own tab the tab already names the group. */}
        <h2 className="label">
          {inTab ? <span>Urgent first</span> : `${GROUP_HEADINGS[group.group]} · ${group.count}${above ? ` · ${above} above` : ''}`}
        </h2>
        <div className="card">
          {shown.map((a) => row(a))}
          {group.quiet.length > 0 && (
            <Link to="/tools/ghosted" className="row">
              <span className={styles.ghost}><GhostIcon /></span>
              <span className="row-main">
                <span className="row-title">{group.quiet.length} gone quiet</span>
                <span className="row-sub">{quietNames(group.quiet)} · no reply in 3+ weeks</span>
              </span>
              <span className={styles.decide}>Decide ›</span>
            </Link>
          )}
          {more > 0 ? (
            <button type="button" className={styles.footer} onClick={() => setPages(pages + 1)}>Show more ({more})</button>
          ) : (
            hidden > 0 && !inTab && (
              <button type="button" className={styles.footer} onClick={() => toggleGroup(group.group)} aria-expanded={open}>
                {open ? 'Show less' : `+${hidden} waiting to hear`}
                <DownIcon style={open ? { transform: 'rotate(180deg)' } : undefined} />
              </button>
            )
          )}
        </div>
      </div>
    );
  }

  function renderAll() {
    const urgent = model.urgent;
    // Closed, or a closed application, is open on the right.
    const closedOpen = ['/applications/closed', '/applications/archive'].includes(location.pathname) || model.closed.some((a) => a.slug === openSlug);
    const overdue = urgent.overdue > 0;
    return (
      <>
        {urgent.items.length > 0 && (
          <div className={`card ${styles.urgent} ${overdue ? styles.urgentOverdue : ''}`}>
            <button type="button" className={styles.urgentLine} onClick={() => setUrgentOpen(!urgentOpen)} aria-expanded={urgentOpen}>
              <span style={{ flex: 1 }}>
                {overdue && <strong className={styles.overdueText}>{urgent.overdue} overdue</strong>}
                {overdue && urgent.dueToday > 0 && ' · '}
                {urgent.dueToday > 0 && <span className={overdue ? undefined : styles.todayText}>{urgent.dueToday} due today</span>}
              </span>
              <DownIcon style={urgentOpen ? { transform: 'rotate(180deg)' } : undefined} />
            </button>
            {urgentOpen && <div className={styles.urgentList}>{urgent.items.map((a) => row(a, true))}</div>}
          </div>
        )}
        <UsageMeter active={applications.length - model.closed.length} closed={model.closed.length} />
        {model.groups.length === 0 && model.closed.length > 0 && <Empty allClosed />}
        {model.groups.map((g) => renderGroup(g, false))}
        <div className="section">
          <h2 className="label">{model.closed.length > 0 ? `Closed · ${model.closed.length}` : 'Closed'}</h2>
          <div className="card">
            <Link ref={closedRef} to="/applications/closed" className={`row ${closedOpen ? styles.selectedRow : ''}`} aria-current={closedOpen ? 'true' : undefined}>
              <span className={styles.closedIcon}><ArchiveIcon /></span>
              <span className="row-main">
                <span className="row-title">Rejected and withdrawn</span>
                <span className="row-sub">{model.closed.length > 0 ? quietNames(model.closed) : 'Nothing closed yet'}</span>
              </span>
              <ChevronIcon className="chev" />
            </Link>
          </div>
        </div>
      </>
    );
  }

  function renderTab(current: Exclude<ApplicationTab, 'all'>) {
    const group = model.groups.find((g) => g.group === current);
    if (group) return renderGroup(group, true);
    const copy = emptyTabCopy(current, model.counts);
    return (
      <div className="card empty">
        <p style={{ margin: '0 0 6px', fontWeight: 700, color: 'var(--text)' }}>{copy.title}</p>
        <p style={{ margin: '0 0 16px' }}>{copy.line}</p>
        {copy.next ? (
          <button type="button" className="btn btn-secondary" onClick={() => select(copy.next!.tab)}>{copy.next.label}</button>
        ) : (
          <Link to="/applications/new" state={{ background: location }} className="btn btn-secondary">Add application</Link>
        )}
      </div>
    );
  }

  function renderSearch() {
    const term = query.trim();
    return (
      <div className="section">
        <p className="muted" style={{ margin: 0, fontSize: 14 }} aria-live="polite">
          {results.length > 0 && `${results.length} result${results.length === 1 ? '' : 's'} across all stages`}
        </p>
        {results.length ? (
          <div className="card">{results.map((a) => row(a, true))}</div>
        ) : (
          <div className={`card ${styles.searchEmpty}`}>
            <p>No applications match “{term}” in any stage.</p>
            <Link to={`/applications/new?company=${encodeURIComponent(term)}`} state={{ background: location }} className="btn btn-primary">
              <PlusIcon size={18} /> Add “{term}” as an application
            </Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <Head sub={noApplications ? null : lastAppliedLine(applications)} add={!noApplications}>
        {/* A new account has nothing to filter or search yet. */}
        {!noApplications && (
          <>
            <StageTabs tab={tab} searching={searching} counts={model.counts} onSelect={select} />
            <label className={styles.search}>
              <SearchIcon />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && query && (e.preventDefault(), setQuery(''))}
                placeholder="Search company or role"
                aria-label="Search applications"
              />
              {query && (
                <button
                  type="button"
                  className={styles.clear}
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery('');
                    searchRef.current?.focus();
                  }}>
                  <CloseIcon size={16} />
                </button>
              )}
            </label>
          </>
        )}
      </Head>
      <span id="row-keys" hidden>Right arrow for Log update and Archive</span>
      <div ref={bodyRef} className={styles.listBody}>
        {noApplications ? (
          archived.isPending ? null : <Empty archived={archived.data?.length ?? 0} />
        ) : searching ? (
          renderSearch()
        ) : tab === 'all' ? (
          renderAll()
        ) : (
          renderTab(tab)
        )}
      </div>
    </>
  );
}

/** Every row's link in the list, top to bottom. */
const rowLinks = (root: HTMLElement | null) => [...(root?.querySelectorAll<HTMLAnchorElement>('a[data-row]') ?? [])];

/**
 * One application, three lines: company (and when it's due), role, then the
 * stage (where groups don't say it) and the next step. Log update and Archive
 * show on hover (the app's swipe actions) as small icon buttons, so the step keeps its width.
 * Keyboard: one Tab stop per row; Up and Down move between rows, Right reaches the actions.
 */
function Row({ application: a, showStage, selected, onUpdate, onArchive }: {
  application: Listed;
  showStage: boolean;
  selected: boolean;
  onUpdate: () => void;
  onArchive: (button: HTMLElement) => void;
}) {
  const right = rightLabel(a);
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: 'center' });
  }, [selected]);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const focus = document.activeElement as HTMLElement | null;
    if (!focus) return;
    const stops = [ref.current, ...e.currentTarget.querySelectorAll<HTMLElement>('button')].filter(Boolean) as HTMLElement[];
    const at = stops.indexOf(focus);
    if (at < 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const next = stops[at + (e.key === 'ArrowRight' ? 1 : -1)];
      if (!next) return;
      e.preventDefault();
      next.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const rows = rowLinks(e.currentTarget.closest<HTMLElement>(`.${styles.listBody}`));
      const next = rows[rows.indexOf(ref.current!) + (e.key === 'ArrowDown' ? 1 : -1)];
      if (!next) return;
      e.preventDefault();
      next.focus();
    }
  }

  return (
    <div className={styles.rowWrap} onKeyDown={onKeyDown}>
      <NavLink ref={ref} to={`/applications/${a.slug}`} data-row={a.slug} className={`row ${selected ? styles.selected : ''}`}
        aria-describedby="row-keys">
        <CompanyMark name={a.company_name} />
        <span className="row-main">
          <span className={styles.titleLine}>
            <span className="row-title">{a.company_name}</span>
            {right && <span className={`${styles.right} ${styles[right.tone]}`}>{right.text}</span>}
          </span>
          <span className="row-sub">{a.job_title}</span>
          <span className={styles.stepLine}>
            {showStage && <StagePill stage={a.stage} />}
            <span>{nextStepLine(a)}</span>
          </span>
        </span>
      </NavLink>
      <span className={styles.rowActions}>
        <button type="button" tabIndex={-1} onClick={onUpdate} aria-label={`Log update for ${a.company_name}`} title="Log update">
          <EditIcon size={16} />
        </button>
        <button type="button" tabIndex={-1} onClick={(e) => onArchive(e.currentTarget)} className={styles.rowArchive}
          aria-label={`Archive ${a.company_name}`} title="Archive">
          <ArchiveIcon size={16} />
        </button>
      </span>
    </div>
  );
}

/** The open pane before an application is chosen: what's due, and what's coming up. */
function UpNext({ model }: { model: ListModel }) {
  const due = model.urgent.items;
  const coming = model.groups
    .flatMap((g) => g.rows)
    .filter((a) => !a.isOverdue && !a.isDueToday && rightLabel(a))
    .sort(compareImportance)
    .slice(0, 4);
  const active = model.counts.all;
  const stages = (['offer', 'interview', 'assessment', 'applied'] as const)
    .filter((t) => model.counts[t] > 0)
    .map((t) => `${model.counts[t]} ${t === 'applied' ? 'applied' : `${TAB_LABELS[t].toLowerCase()}${model.counts[t] === 1 ? '' : 's'}`}`)
    .join(', ');
  const urgentLine = [model.urgent.overdue && `${model.urgent.overdue} overdue`, model.urgent.dueToday && `${model.urgent.dueToday} due today`]
    .filter(Boolean)
    .join(' · ');

  const item = (a: Listed) => {
    const right = rightLabel(a);
    return (
      <Link key={a.slug} to={`/applications/${a.slug}`} className="row">
        <CompanyMark name={a.company_name} />
        <span className="row-main">
          <span className={styles.titleLine}>
            <span className="row-title">{a.company_name}</span>
            {right && <span className={`${styles.right} ${styles[right.tone]}`}>{right.text}</span>}
          </span>
          <span className="row-sub">{nextStepLine(a)}</span>
        </span>
        <ChevronIcon className="chev" />
      </Link>
    );
  };

  return (
    <div className={styles.upNext}>
      <header>
        <h2 className={styles.upNextTitle}>Up next</h2>
        <p className="muted" style={{ margin: 0 }}>
          {urgentLine || 'Nothing due today'}. {active} active: {stages}. Choose one on the left for its timeline and details.
        </p>
      </header>
      {due.length > 0 && (
        <section className="section">
          <h3 className="label">Due now</h3>
          <div className="card">{due.map(item)}</div>
        </section>
      )}
      {coming.length > 0 && (
        <section className="section">
          <h3 className="label">Coming up</h3>
          <div className="card">{coming.map(item)}</div>
        </section>
      )}
      {!due.length && !coming.length && (
        <div className="card empty">
          <p style={{ margin: '0 0 4px', fontWeight: 700, color: 'var(--text)' }}>You’re all caught up</p>
          <p style={{ margin: 0 }}>Nothing has a date coming up. Open an application to log news or set a reminder.</p>
        </div>
      )}
    </div>
  );
}

const HELPS = [
  { icon: <TodayIcon size={20} />, title: 'Reminders on Today', line: 'Follow-ups and deadlines, on the day they’re due.' },
  { icon: <MailIcon width={20} height={20} />, title: 'Follow-ups drafted', line: 'A short, polite note, ready when you need it.' },
  { icon: <DoorIcon size={20} />, title: 'Interview prep', line: 'A checklist and notes for each interview.' },
];

/** Nothing active: a new account, one that archived everything, or everything closed. */
function Empty({ archived = 0, allClosed = false }: { archived?: number; allClosed?: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [link, setLink] = useState('');
  return (
    <div className={`card ${styles.empty}`}>
      <div className={styles.emptyText}>
        <span className={styles.emptyArt} aria-hidden="true"><BriefcaseIcon size={26} /></span>
        <strong>{allClosed ? 'Everything here is closed' : archived > 0 ? 'Nothing active right now' : 'No applications yet'}</strong>
        <span className="muted">
          {allClosed
            ? 'Add your next one: the closed ones are below.'
            : archived > 0
              ? 'Add a new one, or restore one from your archive.'
              : 'Add one you’ve applied to, or one you’re about to.'}
        </span>
      </div>
      <div className={styles.emptyActions}>
        <Link to="/applications/new" state={{ background: location }} className="btn btn-primary">
          <PlusIcon size={18} /> Add application
        </Link>
        <span className={styles.or}>or</span>
        <form
          className={styles.paste}
          onSubmit={(e) => {
            e.preventDefault();
            navigate(`/applications/new${link.trim() ? `?link=${encodeURIComponent(link.trim())}` : ''}`, { state: { background: location } });
          }}>
          <input className="input" type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste a job link" aria-label="Job post link" />
          <button type="submit" className="btn btn-secondary">Fill it in</button>
        </form>
        <span className="muted" style={{ fontSize: 13.5 }}>Nudj reads the company and role from the job post.</span>
      </div>
      {!allClosed && archived === 0 && (
        <ul className={styles.helps} aria-label="How Nudj helps">
          {HELPS.map(({ icon, title, line }) => (
            <li key={title}>
              <span className={styles.helpIcon} aria-hidden="true">{icon}</span>
              <span><strong>{title}</strong><span className="muted">{line}</span></span>
            </li>
          ))}
        </ul>
      )}
      {archived > 0 && (
        <Link to="/applications/archive" className="row">
          <span className={styles.closedIcon}><ArchiveIcon /></span>
          <span className="row-main">
            <span className="row-title">Archive</span>
            <span className="row-sub">{archived} archived {archived === 1 ? 'application' : 'applications'}</span>
          </span>
          <ChevronIcon className="chev" />
        </Link>
      )}
    </div>
  );
}

/** Free users near the limit: "20 of 25 free applications ⌄", opening to the bar, Archive closed and Pro. */
function UsageMeter({ active, closed }: { active: number; closed: number }) {
  const { showMeter, used, limit } = useEntitlements();
  const [open, setOpen] = useState(false);
  if (!showMeter || limit === null) return null;
  const meter = usageMeter({ used, limit, active, closed });
  return (
    <div className={`${styles.meter} ${meter.full ? styles.meterFull : ''}`}>
      <button type="button" className={styles.urgentLine} onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className={styles.proTile}>P</span>
        <span style={{ flex: 1 }}>
          {meter.line.before}
          <strong>{meter.line.bold}</strong>
          {meter.line.after}
        </span>
        <DownIcon style={open ? { transform: 'rotate(180deg)' } : undefined} />
      </button>
      {open && (
        <div className={`card ${styles.meterList}`}>
          <div className={styles.meterSummary}>
            <div className={styles.meterTrack}><div style={{ width: `${meter.progress * 100}%` }} /></div>
            <span className="row-sub">{meter.breakdown}</span>
          </div>
          {meter.archive && (
            <Link to={meter.full ? '/applications/closed?for=limit' : '/applications/closed'} className="row">
              <span className={styles.closedIcon}><ArchiveIcon /></span>
              <span className="row-main"><span className="row-title">{meter.archive.title}</span><span className="row-sub">{meter.archive.sub}</span></span>
              <ChevronIcon className="chev" />
            </Link>
          )}
          <Link to="/upgrade" className="row">
            <span className={styles.proTile} style={{ width: 40, height: 40 }}>P</span>
            <span className="row-main"><span className="row-title">{meter.upgrade.title}</span><span className="row-sub">{meter.upgrade.sub}</span></span>
            <ChevronIcon className="chev" />
          </Link>
        </div>
      )}
    </div>
  );
}
