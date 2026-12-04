import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';

import { useApplications, useFollowUps } from '@/api/queries';
import addLinkArt from '@/assets/tools/add-link.jpg';
import ghostedArt from '@/assets/tools/ghosted.jpg';
import interviewsArt from '@/assets/tools/interviews.jpg';
import messagesArt from '@/assets/tools/messages.jpg';
import searchArt from '@/assets/tools/search.jpg';
import weeklyGoalArt from '@/assets/tools/weekly-goal.jpg';
import { useGhosted, useInterviews, useIsPro, useSearchInsights, useTidyUp, useWeeklyGoal } from '@/features/tools/api';
import { ghTile } from '@/features/tools/lib/ghosted';
import { goalState, summaryFor, tileLabels } from '@/features/tools/lib/goal';
import { interviewsTile, toInterviewsModel } from '@/features/tools/lib/interviews';
import { searchTile } from '@/features/tools/lib/search';
import { tidyTile } from '@/features/tools/lib/tidy';
import { scenePicture } from '@/features/tools/ui';
import { useTitle } from '@/components/useTitle';
import styles from './Tools.module.css';

/**
 * Tools: the app's three tabs (Apply, Active, Insights), all at once since there's room. Tile
 * shapes follow the app: tall or wide for tools used often, short for occasional ones (two short
 * tiles stack to one tall). Each tile shows its tool's scene and live line, and opens the tool.
 */
export function ToolsPage() {
  useTitle('Tools');
  return (
    <div className={`page ${styles.page}`}>
      <header>
        <h1 className="page-title">Tools</h1>
        <p className="page-sub" style={{ margin: 0 }}>
          Everything that keeps your search moving, in one place.
        </p>
      </header>

      <Section id="apply" title="Apply" line="Get applications out the door">
        <div className={`${styles.cell} ${styles.tall}`}>
          <WeeklyGoalTile />
        </div>
        <div className={styles.cell}>
          <Tile
            to="/tools/share-jobs"
            art={scenePicture('share')}
            focus="30% 30%"
            light
            chip="HOW TO"
            name="Share jobs to Nudj"
            headline="Skip the typing"
            label="Share jobs to Nudj. Skip the typing. Works with LinkedIn, Indeed, SEEK and more. Opens a guide."
          />
        </div>
        <div className={styles.cell}>
          <Tile to="/applications/new" art={addLinkArt} focus="50% 40%" light chip="QUICK ADD" name="Add application" headline="Paste a job link" label="Add application. Paste a job link or type it in." />
        </div>
      </Section>

      <Section id="active" title="Active" line="Applications in motion" rows={styles.mid}>
        <div className={styles.cell}>
          <InterviewsTile />
        </div>
        <div className={styles.cell}>
          <MessagesTile />
        </div>
      </Section>

      <Section id="insights" title="Insights" line="How your search is going">
        <div className={`${styles.cell} ${styles.wide}`}>
          <SearchTile />
        </div>
        <div className={styles.cell}>
          <GhostedTile />
        </div>
        <div className={styles.cell}>
          <TidyTile />
        </div>
      </Section>
    </div>
  );
}

function Section({ id, title, line, rows = '', children }: { id: string; title: string; line: string; rows?: string; children: ReactNode }) {
  return (
    <section className="section" aria-labelledby={`tools-${id}`}>
      <h2 id={`tools-${id}`} className="label" style={{ justifyContent: 'flex-start' }}>
        {title} <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>{line}</span>
      </h2>
      <div className={`${styles.grid} ${rows}`}>{children}</div>
    </section>
  );
}

type TileProps = {
  to: string;
  art: string;
  focus: string;
  name: string;
  headline?: ReactNode;
  status?: string;
  chip?: string;
  label?: string;
  statusColor?: string;
  /** A pale scene: darkened a little so the words read. */
  light?: boolean;
};

function Tile({ to, art, focus, name, headline, status, chip, label, statusColor, light }: TileProps) {
  const location = useLocation();
  return (
    // Add application opens as a dialog over Tools.
    <Link to={to} state={to === '/applications/new' ? { background: location } : undefined} className={styles.tile} aria-label={label} data-light={light || undefined}>
      <img src={art} alt="" className={styles.art} style={{ objectPosition: focus }} />
      <span className={styles.shade} aria-hidden="true" />
      {chip && <span className={styles.chip}>{chip}</span>}
      <span className={styles.text}>
        <span className={styles.name}>{name}</span>
        {headline && <span className={styles.headline}>{headline}</span>}
        {status && (
          <span className={styles.status} style={statusColor ? { color: statusColor, opacity: 1 } : undefined}>
            {status}
          </span>
        )}
      </span>
    </Link>
  );
}

/** Loading or failed: the tile's scene, its name and a line. */
function StateTile({ state, ...tile }: { to: string; art: string; focus: string; name: string; light?: boolean; state: 'loading' | 'error' }) {
  return <Tile {...tile} status={state === 'loading' ? 'Loading…' : 'Couldn’t load'} />;
}

function WeeklyGoalTile() {
  const { data, isPending } = useWeeklyGoal();
  const common = { to: '/tools/weekly-goal', art: weeklyGoalArt, focus: '50% 55%', name: 'Weekly goal' };
  if (!data) return <StateTile {...common} state={isPending ? 'loading' : 'error'} />;
  const state = goalState(data, false);
  const summary = summaryFor(state);
  const { chip, status } = tileLabels(state, summary);
  return (
    <Tile
      {...common}
      chip={chip.text}
      headline={
        state.set ? (
          <span className={styles.count}>
            {state.sent}
            <span className={styles.of}> / {state.target}</span>
          </span>
        ) : (
          'Set a goal'
        )
      }
      status={status.text}
      statusColor={status.color}
      label={state.set ? `Weekly goal. ${summary.dayLabel}. ${summary.headline}. ${summary.pace}` : `Weekly goal. Set a goal. ${status.text}.`}
    />
  );
}

function InterviewsTile() {
  const { data, isPending } = useInterviews();
  const common = { to: '/tools/interviews', art: interviewsArt, focus: '70% 45%', name: 'Interviews' };
  if (!data) return <StateTile {...common} state={isPending ? 'loading' : 'error'} />;
  const tile = interviewsTile(toInterviewsModel(data, new Date()));
  return <Tile {...common} chip={tile.chip || undefined} headline={tile.title} status={tile.sub} label={tile.spoken} />;
}

function MessagesTile() {
  const { data, isPending } = useFollowUps();
  const applications = useApplications();
  const common = { to: '/messages', art: messagesArt, focus: '80% 40%', name: 'Messages' };
  if (!data) return <StateTile {...common} state={isPending ? 'loading' : 'error'} />;
  const toSend = data.nudges.length;
  // No applications yet: nothing was ever due, so not "All sent".
  if (!toSend && applications.data?.length === 0)
    return (
      <Tile {...common} headline="Nothing to send yet" status="Messages show up after you apply" label="Messages. Nothing to send yet. Messages show up after you apply." />
    );
  const headline = toSend ? data.nudges[0].company_name : 'All sent';
  const status = toSend ? (toSend === 1 ? 'A message to send' : `And ${toSend - 1} more to send`) : 'Nothing due';
  return (
    <Tile
      {...common}
      chip={toSend ? `${toSend} TO SEND` : undefined}
      headline={headline}
      status={status}
      label={toSend ? `Messages. ${toSend} to send. ${headline}, ${status.charAt(0).toLowerCase()}${status.slice(1)}.` : `Messages. ${headline}. ${status}.`}
    />
  );
}

function SearchTile() {
  const { data, isPending } = useSearchInsights('all');
  const common = { to: '/tools/search', art: searchArt, focus: '80% 72%', name: 'Your search' };
  if (!data) return <StateTile {...common} state={isPending ? 'loading' : 'error'} />;
  const tile = searchTile({ data, now: new Date(), offline: false });
  return <Tile {...common} chip={tile.chip || undefined} headline={tile.headline} status={tile.status} label={tile.spoken} />;
}

function GhostedTile() {
  const { data, isPending } = useGhosted();
  const common = { to: '/tools/ghosted', art: ghostedArt, focus: '60% 20%', name: 'Ghosted', light: true };
  if (!data) return <StateTile {...common} state={isPending ? 'loading' : 'error'} />;
  // The same words as the Ghosted page: ghosts, then those gone quiet (not ghosts yet).
  const tile = ghTile({ data, now: new Date(), offline: false });
  const quiet = data.fading.length;
  const status = (data.came_back.length || data.ghosted.length) && quiet ? `${quiet} gone quiet · ${tile.status}` : tile.status;
  return <Tile {...common} chip={tile.chip || undefined} headline={tile.headline} status={status} label={`Ghosted. ${tile.headline}. ${status}.`} />;
}

function TidyTile() {
  const { data, isPending } = useTidyUp();
  const isPro = useIsPro();
  const applications = useApplications();
  const common = { to: '/tools/tidy-up', art: scenePicture('tidy'), focus: '55% 60%', name: 'Tidy up', light: true };
  if (!data) return <StateTile {...common} state={isPending ? 'loading' : 'error'} />;
  // No applications: the page's own words, not "All tidy".
  if (applications.data?.length === 0)
    return <Tile {...common} headline="Nothing to tidy yet" status="Add a few applications" label="Tidy up. Nothing to tidy yet. Add a few applications." />;
  const tile = tidyTile(data, isPro);
  return <Tile {...common} headline={tile.headline} status={tile.line} label={tile.spoken} />;
}
