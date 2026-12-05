import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import { Dialog } from '@/components/Dialog';
import { useTitle } from '@/components/useTitle';
import { JOB_APPLICATION_STAGES, type JobApplicationStage } from '@/types/job-application';
import { errorMessage, postUpdate, undoUpdate, useRefresh } from './data';
import { TargetState, useTarget } from './dialog';
import { stageLabel, STATUS_DESCRIPTIONS, type Application } from './model';
import { showToast } from './toast';
import { CheckIcon, radioKeys, SheetContext } from './ui';
import styles from './applications.module.css';

/** After moving here, the date is the next thing worth recording. */
const DATE_FOLLOW_UP: Partial<Record<JobApplicationStage, { question: string; type: string }>> = {
  interview: { question: 'Add the interview date? It’ll go on Today.', type: 'interview_scheduled' },
  offer: { question: 'Add the response deadline? It’ll go on Today.', type: 'offer_received' },
};

type Moved = { stage: JobApplicationStage; eventSlug: string; undo: () => void };

/**
 * Change status in one click, recorded as a "stage changed" update so the
 * timeline stays consistent. The toast offers Undo.
 */
export function StatusDialog() {
  const { query, close } = useTarget();
  const [moved, setMoved] = useState<Moved | null>(null);
  useTitle('Change status');
  // However the "Add a date?" step is left, the move keeps its Undo in a toast.
  const leave = () => {
    if (moved) showToast({ message: `Moved to ${stageLabel(moved.stage)}`, action: { label: 'Undo', onPress: moved.undo } });
    close();
  };
  return (
    <Dialog title="Change status" onClose={leave}>
      <TargetState query={query} archivedMessage="Archived applications are read-only.">
        {(application) => <StatusList application={application} close={close} moved={moved} setMoved={setMoved} leave={leave} />}
      </TargetState>
    </Dialog>
  );
}

function StatusList({ application, close, moved, setMoved, leave }: {
  application: Application;
  close: () => void;
  moved: Moved | null;
  setMoved: (moved: Moved) => void;
  leave: () => void;
}) {
  const navigate = useNavigate();
  const refresh = useRefresh();
  const [saving, setSaving] = useState<JobApplicationStage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const list = useRef<HTMLDivElement>(null);
  // The dialog opened while this loaded: start on the current stage.
  useEffect(() => list.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus(), []);
  const base = `/applications/${application.slug}`;

  async function choose(stage: JobApplicationStage) {
    if (inFlight.current || stage === application.stage) return;
    inFlight.current = true;
    setSaving(stage);
    setError(null);
    try {
      const { application_event: event } = await postUpdate(application.slug, { type: 'stage_changed', stage });
      refresh();
      const undo = () =>
        undoUpdate(application.slug, event.slug)
          .then(() => {
            refresh();
            showToast({ message: `Back to ${stageLabel(application.stage)}` });
          })
          .catch((e) => showToast({ message: errorMessage(e), tone: 'error' }));
      if (DATE_FOLLOW_UP[stage]) setMoved({ stage, eventSlug: event.slug, undo });
      else {
        close();
        showToast({ message: `Moved to ${stageLabel(stage)}`, action: { label: 'Undo', onPress: undo } });
      }
    } catch (e) {
      setError(errorMessage(e));
      inFlight.current = false;
      setSaving(null);
    }
  }

  const followUp = moved && DATE_FOLLOW_UP[moved.stage];
  if (moved && followUp) {
    return (
      <>
        <SheetContext application={{ ...application, stage: moved.stage }} showStage />
        <div style={{ textAlign: 'center', padding: '8px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <span style={{ color: 'var(--primary)' }}><CheckIcon size={28} /></span>
          <strong style={{ fontSize: 18 }}>Moved to {stageLabel(moved.stage)}</strong>
          <span className="muted">{followUp.question}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              // The date form keeps the move's Undo in view (and offers it in a toast if left without saving).
              navigate(`${base}/update?type=${followUp.type}&from=status&moved=${encodeURIComponent(moved.eventSlug)}`, { replace: true });
            }}>
            Add date
          </button>
          <button type="button" className="btn btn-secondary" onClick={leave}>Not now</button>
          <button type="button" className="btn-link" onClick={() => { close(); moved.undo(); }}>Undo</button>
        </div>
      </>
    );
  }

  return (
    <>
      <SheetContext application={application} showStage />
      {/* Arrow keys move between stages; Enter or Space picks one (it saves at once). */}
      <div ref={list} className="card" role="radiogroup" aria-label="Status" onKeyDown={(e) => radioKeys(e, false)}>
        {JOB_APPLICATION_STAGES.map((stage) => {
          const current = stage === application.stage;
          return (
            <button key={stage} type="button" role="radio" aria-checked={current} tabIndex={current ? 0 : -1} className="row" style={{ minHeight: 60 }}
              disabled={!!saving} onClick={() => choose(stage)} data-autofocus={current || undefined}>
              <span className="row-main">
                <span className="row-title" style={current ? { color: 'var(--primary)', fontWeight: 700 } : undefined}>{stageLabel(stage)}</span>
                <span className="row-sub">{STATUS_DESCRIPTIONS[stage]}</span>
              </span>
              {saving === stage ? <span className="muted">Saving…</span> : current ? <span style={{ color: 'var(--primary)' }}><CheckIcon /></span> : null}
            </button>
          );
        })}
      </div>
      {error && <p className="form-error">{error}</p>}
      <p className={styles.hint}>Saved to the timeline</p>
    </>
  );
}
