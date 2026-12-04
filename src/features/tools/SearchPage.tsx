import { useMemo, useState } from 'react';
import { Link } from 'react-router';

import { CompanyMark, LoadError, Skeleton } from '@/components/bits';
import { useTitle } from '@/components/useTitle';
import { useSearchInsights } from './api';
import {
  SEARCH_FILLS_IN,
  SEARCH_FOOTNOTE,
  SEARCH_GROUP_EMPTY,
  SEARCH_GUIDANCE,
  SEARCH_QUIET_ACTIONS,
  SEARCH_RANGES,
  SEARCH_STRIP_DAYS,
  searchDefaultPlace,
  searchFunnel,
  searchGroupApps,
  searchGroups,
  searchHearing,
  searchHero,
  searchMode,
  searchQuiet,
  searchQuietCard,
  searchSources,
  searchWeeks,
  withReviewed,
  type SearchModel,
  type SearchQuietAction,
  type SearchQuietItem,
} from './lib/search';
import { QuietReview, useQuietReview } from './QuietReview';
import type { Place, SearchRange } from './types';
import { AppRow, Footnote, onRadioKeys, onTabKeys, radioTab, SectionHeader, ToolHead, ToolHero, useToast } from './ui';
import styles from './tools.module.css';
import own from './Search.module.css';

const SHOWN = 5;
/** The hearing-back strip's row height: one dot per row, stacked when replies land close together. */
const ROW = 18;
const PRO_INSIGHTS = ['How far they get', 'Reply times', 'What works', 'Any time range'] as const;

/** Your search (Tools → Insights): the harbour, then what's happening, how it's going and what to try. */
export function SearchPage() {
  useTitle('Your search');
  const [range, setRange] = useState<SearchRange>('all');
  const { data: loaded, error, isPending, refetch } = useSearchInsights(range);
  const review = useQuietReview();
  const toast = useToast();
  const [picked, setPicked] = useState<Place | null>(null);
  const [reviewing, setReviewing] = useState<SearchQuietItem[] | null>(null);
  const now = useMemo(() => new Date(), []);
  const model = useMemo<SearchModel | null>(
    () => (loaded ? { data: withReviewed(loaded, review.reviewed, now), now, offline: false } : null),
    [loaded, review.reviewed, now],
  );
  const mode = model ? searchMode(model) : null;
  const locked = !!model?.data.locked;
  // Hidden while there's too little to filter, unless a narrower range is what left it that way.
  const showRange = !!mode && !locked && (range !== 'all' || (mode !== 'nothing' && mode !== 'early'));

  const rangeIndex = SEARCH_RANGES.findIndex((r) => r.key === range);
  const rangePicker = showRange && (
    <div className={own.range} role="radiogroup" aria-label="Range" onKeyDown={onRadioKeys}>
      {SEARCH_RANGES.map((r, index) => (
        <button
          key={r.key}
          type="button"
          role="radio"
          aria-checked={r.key === range}
          tabIndex={radioTab(index, rangeIndex)}
          className={own.rangeOption}
          onClick={() => setRange(r.key as SearchRange)}>
          {r.short}
        </button>
      ))}
    </div>
  );

  if (!model) {
    return (
      <div className={`page ${styles.page}`}>
        <ToolHead title="Your search" />
        {isPending ? <Skeleton height={200} /> : <LoadError error={error} onRetry={() => refetch()} />}
      </div>
    );
  }

  const hero = searchHero(model);
  const place = picked ?? searchDefaultPlace(model);

  return (
    <div className={`page ${styles.page}`}>
      <ToolHead title="Your search" action={rangePicker} />
      <ToolHero scene="search" focus="80% 55%" label={hero.label} headline={hero.headline} line={hero.line} />
      {mode === 'nothing' ? (
        <section className="section">
          <SectionHeader title="How this fills in" />
          <p className={styles.body}>{SEARCH_FILLS_IN}</p>
          <Link to="/applications/new" className="btn btn-primary" style={{ alignSelf: 'flex-start' }}>
            Add an application
          </Link>
        </section>
      ) : (
        <>
          <RightNow model={model} place={place} onSelect={setPicked} onReview={setReviewing} />
          {locked ? (
            <section className="section">
              <h2 className={own.part}>How it’s going</h2>
              <div className={own.locked}>
                <span className="row-title">Full insights are part of Nudj Pro</span>
                <span className={styles.body}>See how far your applications get, how long replies take and which sources work best, over any range.</span>
                <span className={own.chips}>
                  {PRO_INSIGHTS.map((chip) => (
                    <span key={chip} className={own.chip}>{chip}</span>
                  ))}
                </span>
                <Link to="/upgrade" className="btn btn-primary" style={{ alignSelf: 'flex-start' }}>
                  Try Nudj Pro
                </Link>
              </div>
            </section>
          ) : (
            <div className={styles.cols}>
              <HowItsGoing model={model} />
              <WhatToTry model={model} />
            </div>
          )}
          <Footnote>{SEARCH_FOOTNOTE}</Footnote>
        </>
      )}
      {reviewing && (
        <QuietReview<SearchQuietItem, SearchQuietAction>
          items={reviewing}
          choices={() => [...SEARCH_QUIET_ACTIONS]}
          doneWord={(action) => ({ follow: 'followed up', wait: 'kept waiting', close: 'closed' })[action]}
          eyebrow={(index, total) => `GONE QUIET · ${index + 1} OF ${total}`}
          onChoose={(item, action) => review.choose({ slug: item.slug, company: item.company_name, action })}
          onDone={(slugs) => slugs.length && toast({ message: `${slugs.length} reviewed`, action: { label: 'Undo', onClick: () => review.undo(slugs) } })}
          onClose={() => setReviewing(null)}
        />
      )}
    </div>
  );
}

function RightNow({
  model,
  place: wanted,
  onSelect,
  onReview,
}: {
  model: SearchModel;
  place: Place;
  onSelect: (place: Place) => void;
  onReview: (items: SearchQuietItem[]) => void;
}) {
  const groups = searchGroups(model);
  // A tab emptied by a narrower range falls back to the first with something in it.
  const picked = groups.find((g) => g.place === wanted);
  const group = picked && picked.count > 0 ? picked : (groups.find((g) => g.count > 0) ?? groups[0]);
  const place = group.place;
  const rows = searchGroupApps(model, place);
  const quiet = searchQuiet(model);
  const [all, setAll] = useState<Place | null>(null);
  const expanded = all === place;
  const shown = expanded ? rows : rows.slice(0, SHOWN);
  const card = searchQuietCard(quiet);

  return (
    <section className="section">
      <h2 className={own.part}>Right now</h2>
      <div className={own.switch} role="tablist" aria-label="Right now" onKeyDown={onTabKeys}>
        {groups.map((g) => (
          <button
            key={g.place}
            type="button"
            role="tab"
            aria-selected={g.place === group.place}
            tabIndex={g.place === group.place ? 0 : -1}
            // Nothing to show: not a tab to open (unless it's the one open).
            disabled={g.count === 0 && g.place !== group.place}
            className={own.segment}
            onClick={() => onSelect(g.place)}>
            <span className={own.segmentTop}>
              <span className={own.dot} style={{ background: g.color }} />
              <span className={own.segmentCount}>{g.count}</span>
            </span>
            <span className={own.segmentLabel}>{g.label}</span>
          </button>
        ))}
      </div>
      <div className={own.rightNow}>
        <div className="section" style={{ minWidth: 0 }}>
          <p className={styles.body}>{group.sub}</p>
          {rows.length === 0 ? (
            <p className={styles.body}>{SEARCH_GROUP_EMPTY[place]}</p>
          ) : (
            <div className="card">
              {shown.map((row) => (
                <AppRow
                  key={row.slug}
                  company={row.company}
                  role={row.role}
                  meta={row.line && <span style={{ color: row.tone === 'green' ? '#1F7A57' : undefined }}>{row.line}</span>}
                  to={`/applications/${row.slug}`}
                  trailing={row.status ? <span className={`${styles.tag} ${row.tone === 'amber' ? own.amber : ''}`}>{row.status}</span> : undefined}
                />
              ))}
            </div>
          )}
          {rows.length > SHOWN && (
            <button type="button" className={`btn-link ${styles.showAll}`} onClick={() => setAll(expanded ? null : place)}>
              {expanded ? 'Show less' : `Show all ${rows.length}`}
            </button>
          )}
        </div>
        {/* Gone quiet's own card, only on its tab: on a phone, just the button under the list. */}
        {quiet.length > 0 && place === 'horizon' && (
            <div className={own.quiet}>
              <div className={own.quietHead}>
                <span className={own.tiles} aria-hidden="true">
                  {card.tiles.map((company) => (
                    <span key={company} className={own.tileRing}>
                      <CompanyMark name={company} size={32} />
                    </span>
                  ))}
                  {card.extra > 0 && <span className={`${own.tileRing} ${own.more}`}>+{card.extra}</span>}
                </span>
                <span className="row-main">
                  <span className="row-title">{card.title}</span>
                  <span className="row-sub">{card.names}</span>
                </span>
              </div>
              <p className={`${styles.body} ${own.quietExplain}`}>{card.explain}</p>
              <button type="button" className="btn btn-primary" onClick={() => onReview(quiet)}>
                Go through them
              </button>
            </div>
        )}
      </div>
    </section>
  );
}

const pct = (share: number) => `${Math.max(share > 0 ? 2 : 0, Math.round(share * 1000) / 10)}%`;

function HowItsGoing({ model }: { model: SearchModel }) {
  const funnel = searchFunnel(model.data);
  const weeks = searchWeeks(model.data, model.now);
  const maxReplies = Math.max(0, ...weeks.weeks.map((w) => w.replies));

  return (
    <div className={styles.col}>
      <h2 className={own.part}>How it’s going</h2>
      {funnel.show && (
        <section className="section">
          <SectionHeader title="How far they get" />
          <div className={own.chart} role="img" aria-label={funnel.spoken}>
            {funnel.steps.map((step) => (
              <div key={step.label} className={own.funnelRow}>
                <span className={own.funnelLabel}>{step.label}</span>
                <span className={own.track}>{step.count > 0 && <span className={own.grow} style={{ width: pct(step.share), background: step.color }} />}</span>
                <span className={own.count}>{step.count}</span>
              </div>
            ))}
          </div>
          <p className={styles.body}>{funnel.line}</p>
        </section>
      )}
      {weeks.show && (
        <section className="section">
          <SectionHeader title={weeks.title} />
          <div className={own.chart}>
            <div className={own.weeks} role="img" aria-label={weeks.spoken}>
              {weeks.weeks.map((week) => (
                <div key={week.start} className={`${own.week} ${week.current ? own.weekNow : ''}`}>
                  <span className={own.weekCount}>{week.sent}</span>
                  <span className={own.weekBarBox}>
                    {week.sent > 0 && <span className={own.weekBar} style={{ height: Math.max(4, (week.sent / weeks.max) * 64) }} />}
                  </span>
                  <span className={own.weekDots} style={{ minHeight: Math.max(1, Math.min(maxReplies, 4)) * 9 + 6 }}>
                    {Array.from({ length: week.replies }, (_, d) => (
                      <span key={d} className={own.weekDot} />
                    ))}
                  </span>
                  <span className={own.weekLabel}>{week.current ? 'Now' : week.label}</span>
                </div>
              ))}
            </div>
            <div className={own.legend} aria-hidden="true">
              <span><span className={own.legendBar} /> Sent</span>
              <span><span className={own.weekDot} /> First replies (under each week)</span>
            </div>
          </div>
          <p className={styles.body}>{weeks.line}</p>
        </section>
      )}
    </div>
  );
}

/** Hearing back: when replies come, on a 0–4 week strip. In the right column, under What works. */
function HearingBack({ model }: { model: SearchModel }) {
  const hearing = searchHearing(model);
  const { strip } = hearing;
  const rows = Math.max(1, ...strip.dots.map((d) => d.row + 1));
  return (
    <section className="section">
      <SectionHeader title="Hearing back" />
      <p className={own.lead}>{hearing.lead}</p>
      {hearing.sub && <p className={styles.body}>{hearing.sub}</p>}
      {strip.dots.length > 0 && (
        <>
          <div className={own.strip} style={{ height: 18 + rows * ROW + 4 + 22 }} role="img" aria-label={strip.spoken}>
            <span className={own.quietZone} style={{ left: `${(21 / SEARCH_STRIP_DAYS) * 100}%`, height: rows * ROW + 8 }}>
              quiet
            </span>
            <span className={own.axis} style={{ top: 18 + rows * ROW + 4 }} />
            {[
              [0, '0'],
              [7, '1 wk'],
              [14, '2 wk'],
              [21, '3 wk'],
              [28, '4 wk+'],
            ].map(([day, label], i, all) => (
              <span
                key={label}
                className={own.tickLabel}
                style={{
                  top: 18 + rows * ROW + 8,
                  left: `${((day as number) / SEARCH_STRIP_DAYS) * 100}%`,
                  transform: i === 0 ? 'none' : i === all.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)',
                }}>
                {label}
              </span>
            ))}
            {strip.median !== null && (
              <span className={own.median} style={{ left: `${(Math.min(strip.median, SEARCH_STRIP_DAYS) / SEARCH_STRIP_DAYS) * 100}%`, height: rows * ROW + 16 }}>
                <span>usually {strip.median}d</span>
              </span>
            )}
            {strip.dots.map((dot, i) => (
              <span
                key={`${dot.slug}-${i}`}
                className={own.stripDot}
                style={{ left: `calc(${dot.x * 100}% - 6px)`, top: 18 + rows * ROW - (dot.row + 1) * ROW + 1, background: dot.kind === 'no' ? '#9AA7A1' : '#2E9C74' }}
              />
            ))}
          </div>
          <div className={own.legend} aria-hidden="true">
            <span><span className={own.legendDot} style={{ background: '#2E9C74' }} /> Moved forward</span>
            <span><span className={own.legendDot} style={{ background: '#9AA7A1' }} /> A no</span>
          </div>
        </>
      )}
      {hearing.note && <p className={styles.body}>{hearing.note}</p>}
      <p className={own.guidance}>{SEARCH_GUIDANCE}</p>
    </section>
  );
}

function WhatToTry({ model }: { model: SearchModel }) {
  const sources = searchSources(model.data);
  const addSources = (
    <Link to="/applications" className={styles.pill} style={{ textDecoration: 'none' }}>
      Add sources
    </Link>
  );
  return (
    <div className={styles.col}>
      <h2 className={own.part}>What to try</h2>
      <section className="section">
        <SectionHeader title="What works" />
        {sources.waitingFor ? (
          <p className={styles.body}>{sources.waitingFor}</p>
        ) : sources.allMissing ? (
          <div className={`card ${styles.cardPad}`}>
            <span className="row-title">Where did you find each job?</span>
            <span className={styles.body}>Add a source to your applications (LinkedIn, a referral, a company site) to see which gets the most replies.</span>
            <span>{addSources}</span>
          </div>
        ) : (
          <>
            {sources.ranked.map((source) => (
              <div key={source.key} className={own.source} role="img" aria-label={source.spoken}>
                <span className={own.sourceHead}>
                  <span className="row-title">{source.name}</span>
                  <span className={own.sourceLine}>{source.line}</span>
                </span>
                <span className={own.sourceBar}>
                  <span className={own.sourceBarLabel}>Replied</span>
                  <span className={own.track} style={{ height: 10 }}>
                    {source.replied > 0 && <span className={own.grow} style={{ width: pct(source.replyShare), background: '#7FB3D6' }} />}
                  </span>
                </span>
                <span className={own.sourceBar}>
                  <span className={own.sourceBarLabel}>Interview</span>
                  <span className={own.track} style={{ height: 10 }}>
                    {source.interviews > 0 && <span className={own.grow} style={{ width: pct(source.interviewShare), background: '#2E9C74' }} />}
                  </span>
                </span>
              </div>
            ))}
            {sources.few.length > 0 && (
              <div>
                <span className="row-title">Too few to compare yet</span>
                <p className={styles.body}>{sources.few.map((g) => `${g.name} (${g.line})`).join(', ')}</p>
              </div>
            )}
            {sources.none && (
              <div className={own.noneRow}>
                <span className={styles.body} style={{ flex: 1 }}>
                  {sources.none.sent === 1 ? '1 application has no source' : `${sources.none.sent} applications have no source`}
                </span>
                {addSources}
              </div>
            )}
          </>
        )}
      </section>
      <HearingBack model={model} />
    </div>
  );
}
