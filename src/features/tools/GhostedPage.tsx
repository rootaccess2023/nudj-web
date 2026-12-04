import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { LoadError, Skeleton } from '@/components/bits';
import { Dialog } from '@/components/Dialog';
import { ChevronIcon, GhostIcon } from '@/components/icons';
import { useTitle } from '@/components/useTitle';
import { useGhosted } from './api';
import {
  GH_CALM,
  GH_FOOTNOTE,
  GH_HOW,
  GH_RULES,
  GH_SHARE,
  GH_TEXT,
  ghActions,
  ghComeback,
  ghCopy,
  ghDate,
  ghHero,
  ghLiveNote,
  ghMode,
  ghReason,
  ghRows,
  ghShare,
  ghTip,
  ghToast,
  ghWithReviewed,
  type GhAction,
  type GhRow,
  type GhSharePeriod,
} from './lib/ghosted';
import { QuietReview, useQuietReview, type Reviewed, type ReviewItem } from './QuietReview';
import type { CameBackRow, ClosedRow, Ghosted } from './types';
import { Footnote, onRadioKeys, radioTab, SectionHeader, ToolHead, ToolHero, useToast } from './ui';
import { timeOfDay } from './lib/dates';
import styles from './tools.module.css';
import own from './Ghosted.module.css';

type GhReviewItem = ReviewItem & { row: GhRow };

/** The greenhouse with its faded ghost painted out: for when nothing has gone quiet either. */
const CALM = import.meta.glob<string>('./art/ghosted-*-calm.webp', { eager: true, query: '?url', import: 'default' });

/**
 * Ghosted (Tools → Insights): the greenhouse, then what came back, how many are still live,
 * the review, the ghosted and fading lists, the calm line, what was closed this month and sharing.
 */
export function GhostedPage() {
  useTitle('Ghosted');
  const { data: loaded, error, isPending, refetch } = useGhosted();
  const demo = useSearchParams()[0].has('demo');
  const review = useQuietReview();
  const toast = useToast();
  const [reviewing, setReviewing] = useState<GhReviewItem[] | null>(null);
  const [sharing, setSharing] = useState(false);
  const now = useMemo(() => new Date(), []);
  const data = useMemo(() => (loaded ? ghWithReviewed(loaded, review.reviewed, now) : null), [loaded, review.reviewed, now]);

  if (isPending || error || !data) {
    return (
      <div className={`page ${styles.page}`}>
        <ToolHead title="Ghosted" />
        {isPending ? <Skeleton height={200} /> : <LoadError error={error} onRetry={() => refetch()} />}
      </div>
    );
  }

  const soft = data.soft_mode;
  const mode = ghMode(data);
  const rows = ghRows(data);
  const hero = ghHero({ data, now, offline: false });
  const toItem = (row: GhRow): GhReviewItem => ({
    slug: row.slug,
    company_name: row.company_name,
    job_title: row.job_title,
    review: ghReason(row),
    tip: ghTip(row, now, soft),
    row,
  });
  /** The review's items, from the first, or starting at `from` and going round. */
  const openReview = (from?: GhRow) => {
    const list = rows.review;
    const at = from ? Math.max(0, list.findIndex((r) => r.slug === from.slug)) : 0;
    setReviewing([...list.slice(at), ...list.slice(0, at)].map(toItem));
  };

  function onDone(slugs: string[]) {
    if (!slugs.length) return;
    const first = review.reviewed.get(slugs[0]);
    const message = slugs.length === 1 && first ? toastFor(first, soft) : ghToast.reviewed(slugs.length);
    toast({ message, action: { label: 'Undo', onClick: () => review.undo(slugs) } });
  }

  return (
    <div className={`page ${styles.page}`}>
      <ToolHead title="Ghosted" />
      <ToolHero
        scene="ghosted"
        focus="60% 26%"
        // The drawing has three ghosts and a faded one: with no ghosts, show the scene from below them,
        // keeping the faded one only while something has gone quiet.
        artClass={data.ghosted.length === 0 ? own.ghostsAway : undefined}
        art={data.ghosted.length === 0 && data.fading.length === 0 ? CALM[`./art/ghosted-${timeOfDay()}-calm.webp`] : undefined}
        label={
          <>
            {hero.label}
            {demo && <span className={styles.heroChip}>DEMO DATA</span>}
          </>
        }
        headline={hero.headline}
        line={hero.line}
      />
      {mode === 'nothing' ? (
        <section className="section">
          <SectionHeader title="How it works" />
          <div className="card">
            {GH_HOW.map(([title, text]) => (
              <div key={title} className="row" style={{ cursor: 'default' }}>
                <span className="row-main">
                  <span className="row-title">{title}</span>
                  <span className="row-sub">{text}</span>
                </span>
              </div>
            ))}
          </div>
          <CalmLine />
          <Link to="/applications/new" className="btn btn-primary" style={{ alignSelf: 'flex-start' }}>
            Add an application
          </Link>
        </section>
      ) : (
        <>
          {data.came_back.length > 0 && <CameBack rows={data.came_back} now={now} />}
          <StillLive data={data} />
          {mode === 'lists' && (
            <>
              {/* The walkthrough saves taps from two up; one application is just its row below. */}
              {rows.review.length >= 2 && (
                <div className={own.reviewCard}>
                  <h2 className={own.reviewTitle}>{ghCopy('reviewTitle', soft, rows.review.length)}</h2>
                  <p className={styles.body}>{ghCopy('reviewSub', soft)}</p>
                  <button type="button" className="btn btn-primary" onClick={() => openReview()}>
                    Go through {rows.review.length}
                  </button>
                </div>
              )}
              <GhostList title={soft ? 'Gone silent' : 'Ghosted'} sub={ghCopy('ghostedSub', soft)} rows={rows.ghosted} onOpen={openReview} />
              <GhostList title={soft ? 'Quiet' : 'Gone quiet'} sub={ghCopy('fadingSub', soft)} rows={rows.fading} onOpen={openReview} />
            </>
          )}
          <CalmLine />
          <ClosedThisMonth rows={data.closed_this_month} />
          <button type="button" className={`card ${own.share}`} onClick={() => setSharing(true)}>
            {!soft && (
              <span className={own.ghostTile}>
                <GhostIcon />
              </span>
            )}
            <span className="row-main">
              <span className="row-title">{ghCopy('shareCta', soft)}</span>
              {!soft && <span className="row-sub">{GH_TEXT.shareNote}</span>}
            </span>
            <ChevronIcon className="chev" />
          </button>
          <Footnote>{GH_FOOTNOTE}</Footnote>
        </>
      )}
      {reviewing && (
        <QuietReview<GhReviewItem, GhAction>
          items={reviewing}
          choices={(item) => ghActions(item.row)}
          doneWord={(action) => DONE_WORDS[action]}
          eyebrow={(index, total, item) =>
            `${item.row.status === 'ghosted' ? (soft ? 'GONE SILENT' : 'GHOSTED') : soft ? 'QUIET' : 'GONE QUIET'} · ${index + 1} OF ${total}`
          }
          onChoose={(item, action) => review.choose({ slug: item.slug, company: item.company_name, action })}
          onDone={onDone}
          onClose={() => setReviewing(null)}
        />
      )}
      {sharing && <ShareDialog data={data} now={now} onClose={() => setSharing(false)} />}
    </div>
  );
}

/** What each review choice did, for the line on the next card and the summary. */
const DONE_WORDS: Record<GhAction, string> = { close: 'closed', replied: 'replied', nudge: 'nudged', wait: 'kept waiting' };

function toastFor(choice: Reviewed, soft: boolean): string {
  if (choice.action === 'close') return ghToast.close(choice.company, soft);
  if (choice.action === 'replied') return ghToast.replied(choice.company, soft);
  if (choice.action === 'nudge' || choice.action === 'follow') return ghToast.nudge(choice.company);
  return ghToast.wait(choice.company);
}

function CameBack({ rows, now }: { rows: CameBackRow[]; now: Date }) {
  return (
    <div className={own.stack}>
      {rows.map((row) => {
        const { title, line } = ghComeback(row, now, false);
        return (
          <Link key={row.slug} to={`/applications/${row.slug}`} className={own.cameBack}>
            <span className={own.flower} aria-hidden="true">✿</span>
            <span className="row-main">
              <span className="row-title">{title}</span>
              <span className="row-sub">{line}</span>
            </span>
            <ChevronIcon className="chev" />
          </Link>
        );
      })}
    </div>
  );
}

/** STILL LIVE: the count against the healthy range (marked and labelled), a note, and Open Weekly goal when it's low. */
function StillLive({ data }: { data: Ghosted }) {
  const live = data.live_count;
  const [lo, hi] = data.healthy_live;
  const note = ghLiveNote(live, data.healthy_live, data.soft_mode);
  const max = Math.max(hi + 5, live + 2);
  const pct = (n: number) => `${Math.min(100, (n / max) * 100)}%`;
  return (
    <section className="section">
      <SectionHeader title="Still live" />
      <div className={own.stack} role="img" aria-label={`${live} still live. Healthy: ${lo} to ${hi}. ${note.text}`}>
        <span className={own.liveLabel}>{GH_TEXT.healthy(live, lo, hi)}</span>
        <span className={own.scale}>
          <span className={own.track}>
            <span className={own.band} style={{ left: pct(lo), width: `${((hi - lo) / max) * 100}%` }} />
          </span>
          <span className={own.marker} style={{ left: pct(live) }}>
            <span className={own.markerCount}>{live}</span>
          </span>
          <span className={own.tickMark} style={{ left: pct(lo) }}>
            {lo}
          </span>
          <span className={own.tickMark} style={{ left: pct(hi) }}>
            {hi}
          </span>
        </span>
        <span className={own.legend} aria-hidden="true">
          <span className={own.legendBand} /> Healthy range
          <span className={own.legendDot} /> You
        </span>
      </div>
      <p className={styles.body}>{note.text}</p>
      {note.low && (
        <Link to="/tools/weekly-goal" className={styles.pill} style={{ alignSelf: 'flex-start', textDecoration: 'none' }}>
          Open Weekly goal
        </Link>
      )}
    </section>
  );
}

function GhostList({ title, sub, rows, onOpen }: { title: string; sub: string; rows: GhRow[]; onOpen: (row: GhRow) => void }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  const shown = all ? rows : rows.slice(0, GH_RULES.rowsBeforeMore);
  const more = rows.length - shown.length;
  return (
    <section className="section">
      <SectionHeader title={`${title} · ${rows.length}`} />
      <p className={styles.body}>{sub}</p>
      <div className="card">
        {shown.map((row) => (
          <button key={row.slug} type="button" className="row" onClick={() => onOpen(row)}>
            <span className={own.ghostTile}>
              <span className={row.status === 'fading' ? own.quietIcon : undefined} style={{ display: 'flex' }}>
                <GhostIcon />
              </span>
            </span>
            <span className="row-main">
              <span className="row-title">{row.company_name}</span>
              <span className="row-sub">{row.job_title}</span>
              <span className={styles.rowMeta}>{ghReason(row)}</span>
            </span>
            <ChevronIcon className="chev" />
          </button>
        ))}
      </div>
      {more > 0 && (
        <button type="button" className={`btn-link ${styles.showAll}`} onClick={() => setAll(true)}>
          Show {more} more
        </button>
      )}
    </section>
  );
}

function CalmLine() {
  return (
    <p className={own.calm}>
      <span aria-hidden="true">☾</span> {GH_CALM}
    </p>
  );
}

function ClosedThisMonth({ rows }: { rows: ClosedRow[] }) {
  const [open, setOpen] = useState(false);
  if (!rows.length) return null;
  return (
    <div className="card">
      <button type="button" className="row" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="row-main row-title">{rows.length} closed this month</span>
        <ChevronIcon className="chev" style={{ transform: open ? 'rotate(-90deg)' : 'rotate(90deg)' }} />
      </button>
      {open &&
        rows.map((row) => (
          <div key={row.slug} className="row" style={{ cursor: 'default', minHeight: 48 }}>
            <span className="row-main">{row.company_name}</span>
            <span className="muted">{ghDate(new Date(row.archived_at))}</span>
          </div>
        ))}
    </div>
  );
}

/** The share card: this month or this year, company names hidden unless turned on. Share, save as a picture or copy the words. */
function ShareDialog({ data, now, onClose }: { data: Ghosted; now: Date; onClose: () => void }) {
  const toast = useToast();
  const [period, setPeriod] = useState<GhSharePeriod>('year');
  const [names, setNames] = useState(false);
  const [copied, setCopied] = useState(false);
  const card = ghShare(data, now, { period, names });
  const shown = card.names.slice(0, 5);
  const more = card.count - shown.length;
  const text = `${card.headline}\n${card.sub}${names && shown.length ? `\n${shown.join(', ')}${more > 0 ? ` and ${more} more` : ''}` : ''}\n${card.brand}`;
  const canShare = typeof navigator !== 'undefined' && !!navigator.share;
  const periods = ['month', 'year'] as const;

  async function share() {
    try {
      await navigator.share({ text });
    } catch {
      // Cancelled.
    }
  }
  function download() {
    const url = shareImage(card, names ? shown : [], more);
    if (!url) return toast({ message: 'Couldn’t make the picture. Copy the text instead.', tone: 'error' });
    const link = document.createElement('a');
    link.href = url;
    link.download = `nudj-ghosted-${period}.png`;
    link.click();
    toast({ message: 'Picture saved' });
  }

  return (
    <Dialog
      title={ghCopy('shareCta', data.soft_mode)}
      onClose={onClose}
      footer={
        <div className={own.shareActions}>
          <button type="button" className={`btn btn-secondary ${own.copy}`} onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true), () => setCopied(false))}>
            {copied ? '✓ Copied' : 'Copy text'}
          </button>
          <button type="button" className={`btn ${canShare ? 'btn-secondary' : 'btn-primary'}`} onClick={download}>
            Save picture
          </button>
          {canShare && (
            <button type="button" className="btn btn-primary" onClick={share}>
              Share
            </button>
          )}
        </div>
      }>
      <div className={own.periods} role="radiogroup" aria-label="Period" onKeyDown={onRadioKeys}>
        {periods.map((p, index) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={period === p}
            tabIndex={radioTab(index, periods.indexOf(period))}
            className={own.period}
            onClick={() => {
              setPeriod(p);
              setCopied(false);
            }}>
            {p === 'month' ? 'This month' : 'This year'}
          </button>
        ))}
      </div>
      <div className={own.shareCard}>
        <span className={own.sharePeriod}>{card.period}</span>
        <span className={own.shareHeadline}>{card.headline}</span>
        <span className={own.shareSub}>{card.sub}</span>
        {card.count > 0 &&
          (names ? (
            <span className={own.shareNames}>
              {shown.map((n, i) => (
                <span key={i}>{n}</span>
              ))}
              {more > 0 && <span>+{more} more</span>}
            </span>
          ) : (
            <span className={own.shareHidden}>
              {card.count} {card.count === 1 ? 'company' : 'companies'} · names hidden
            </span>
          ))}
        <span className={own.shareBrand}>{card.brand}</span>
      </div>
      <label className={own.toggle}>
        <input
          type="checkbox"
          role="switch"
          checked={names}
          onChange={(e) => {
            setNames(e.target.checked);
            setCopied(false);
          }}
        />{' '}
        Show company names
      </label>
    </Dialog>
  );
}

/** The share card drawn as a PNG (a data URL), or null when the browser can't draw. */
function shareImage(card: ReturnType<typeof ghShare>, names: string[], more: number): string | null {
  const canvas = document.createElement('canvas');
  const [w, h] = [1080, 1080];
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const bg = ctx.createLinearGradient(0, 0, w, h);
  GH_SHARE.background.forEach((color, i) => bg.addColorStop(i / (GH_SHARE.background.length - 1), color));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const font = (size: number, weight = 800) => `${weight} ${size}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  /** Wraps `text` to the width, from `y`; returns the next line's y. */
  const wrap = (text: string, y: number, size: number, weight: number, color: string) => {
    ctx.font = font(size, weight);
    ctx.fillStyle = color;
    let line = '';
    for (const word of text.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > w - 160 && line) {
        ctx.fillText(line, 80, y);
        y += size * 1.25;
        line = word;
      } else line = next;
    }
    ctx.fillText(line, 80, y);
    return y + size * 1.25;
  };
  let y = wrap(card.period, 200, 40, 700, 'rgba(255,255,255,0.8)');
  y = wrap(card.headline, y + 40, 84, 800, '#ffffff');
  y = wrap(card.sub, y + 10, 48, 600, '#9fe8c9');
  const named = names.length ? `${names.join(' · ')}${more > 0 ? ` · +${more} more` : ''}` : `${card.count} ${card.count === 1 ? 'company' : 'companies'} · names hidden`;
  if (card.count > 0) wrap(named, y + 30, 36, 500, 'rgba(255,255,255,0.85)');
  wrap(card.brand, h - 100, 34, 700, 'rgba(255,255,255,0.7)');
  try {
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}
