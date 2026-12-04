import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';

import { CompanyMark } from '@/components/bits';
import { LinkIcon } from '@/components/icons';
import { useTitle } from '@/components/useTitle';
import { FIND_NUDJ, NOT_SUPPORTED, SETUP_STEPS, SHARE_FLOWS, SHARE_SOURCE_GROUPS, SMALL_PRINT, timeline, type ShareFlow } from './lib/share';
import { ToolHead, ToolHero } from './ui';
import styles from './tools.module.css';
import own from './Share.module.css';

const TICK_MS = 100;

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Share jobs to Nudj (Tools → Apply): the share guide. On the phone, a job is shared to Nudj from
 * the job app or the browser; this page shows how (the same demo as the app), putting Nudj first
 * in the share sheet, where sharing works and what isn't supported. On a computer, pasting the
 * job's link does the same, so that's offered first.
 */
export function ShareJobsPage() {
  useTitle('Share jobs to Nudj');
  const location = useLocation();
  return (
    <div className={`page ${styles.page}`}>
      <ToolHead title="Share jobs to Nudj" />
      <ToolHero scene="share" focus="50% 34%" artClass={own.heroArt} label="Guide · free" headline="Add jobs without typing" line="Share a job from LinkedIn, Indeed or your browser, and Nudj fills it in." />

      <div className={own.web}>
        <span className={own.webIcon} aria-hidden="true">
          <LinkIcon size={20} />
        </span>
        <div className="row-main">
          <span className="row-title">On a computer? Paste the job’s link</span>
          <span className="row-sub">Nudj reads the job page and fills in the company, role and location, the same as sharing from your phone.</span>
        </div>
        {/* Opens Add application over this guide, so it's still here after. */}
        <Link to="/applications/new" state={{ background: location }} className="btn btn-primary">
          Add from a link
        </Link>
      </div>

      <div className={styles.cols}>
        <div className={`${styles.col} ${own.sticky}`}>
          <Section label="How it works">
            <FlowsDemo />
          </Section>
        </div>
        <div className={styles.col}>
          <Section label="Put Nudj first in your share sheet">
            <div className="card">
              {SETUP_STEPS.map((text, i) => (
                <div key={text} className={own.row}>
                  <span className={own.number}>{i + 1}</span>
                  <span className={own.rowPlain}>{text}</span>
                </div>
              ))}
            </div>
          </Section>

          <Section label="Where you can share from">
            {SHARE_SOURCE_GROUPS.map((group) => (
              <div key={group.label} className={own.group}>
                <h3 className={own.groupLabel}>{group.label}</h3>
                <div className="card">
                  {group.sources.map((source) => (
                    <div key={source.name} className={own.row}>
                      <CompanyMark name={source.name} size={28} />
                      <div className={own.rowText}>
                        <span className={own.rowTitle}>{source.name}</span>
                        {source.via && (
                          <span className={own.chips}>
                            <span className={own.chipLabel}>In the app</span>
                            <span className={`${own.chip} ${own.linkOnly}`}>Link only</span>
                          </span>
                        )}
                        <span className={own.chips}>
                          {source.via && <span className={own.chipLabel}>{source.via}</span>}
                          {source.fills.map((fill) => (
                            <span key={fill} className={own.chip}>
                              ✓ {fill}
                            </span>
                          ))}
                          {source.soon && <span className={`${own.chip} ${own.soon}`}>{source.soon}</span>}
                        </span>
                        <span className={own.rowBody}>{source.how}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </Section>

          <Section label="Not supported">
            <div className={own.notRow}>
              {NOT_SUPPORTED.map((label) => (
                <div key={label} className={own.notCard}>
                  <span className={own.greyTile} aria-hidden="true">
                    {label === 'Screenshots' ? '▣' : label === 'PDFs' ? '▤' : '≡'}
                  </span>
                  <span className={own.notLabel}>{label}</span>
                </div>
              ))}
            </div>
            <p className={styles.footnote}>Nudj needs a link to the job, so it can’t read a screenshot or a file.</p>
          </Section>

          <div className={own.smallPrint}>
            <p className={styles.footnote}>
              <b>Tip:</b> {SMALL_PRINT.tip}
            </p>
            <p className={styles.footnote}>{SMALL_PRINT.screenshots}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="section">
      <h2 className="label">{label}</h2>
      {children}
    </section>
  );
}

/**
 * A tab per way in, the flow's screenshots playing on a clock with a tap ring and caption, and
 * its steps (choosing one jumps there and pauses). With reduced motion it opens paused.
 */
function FlowsDemo() {
  const [flowIndex, setFlowIndex] = useState(0);
  const flow = SHARE_FLOWS[flowIndex];
  const { starts, total } = useMemo(() => timeline(flow), [flow]);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden');

  useEffect(() => {
    const onChange = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  useEffect(() => {
    if (!playing || !visible) return;
    const timer = setInterval(() => setTime((t) => (t + TICK_MS / 1000 < total ? t + TICK_MS / 1000 : 0)), TICK_MS);
    return () => clearInterval(timer);
  }, [playing, visible, total]);

  const step = Math.max(0, starts.filter((start) => time >= start).length - 1);
  const progress = Math.min(1, (time - starts[step]) / flow.steps[step].seconds);

  const pickFlow = (index: number) => {
    setFlowIndex(index);
    setTime(0);
    setPlaying(!reducedMotion());
  };
  const goToStep = (index: number) => {
    setTime(starts[index]);
    setPlaying(false);
  };

  return (
    <div className={own.demo}>
      <div className={own.tabs} role="tablist" aria-label="Ways to share">
        {SHARE_FLOWS.map((f, index) => (
          <button key={f.id} type="button" role="tab" aria-selected={index === flowIndex} className={own.tab} onClick={() => pickFlow(index)}>
            {f.tab}
          </button>
        ))}
      </div>
      <div className={own.sites}>
        <span className={own.logos}>
          {flow.apps.length === 0 ? <span className={own.browser} aria-hidden="true">◎</span> : flow.apps.map((app) => <CompanyMark key={app} name={app} size={28} />)}
        </span>
        <span className={own.sitesText}>{flow.sites}</span>
      </div>

      <Player flow={flow} step={step} progress={progress} playing={playing} onTogglePlay={() => setPlaying((p) => !p)} />

      <ol className={own.steps}>
        {flow.steps.map((s, index) => (
          <li key={s.text}>
            <button type="button" className={own.step} aria-current={index === step ? 'step' : undefined} onClick={() => goToStep(index)}>
              <span className={own.stepNumber}>{index + 1}</span>
              <span className={own.stepBody}>
                <span className={own.stepText}>{s.text}</span>
                {s.findNudj && <span className={own.stepHint}>{FIND_NUDJ}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>

      {flow.fallback && (
        <div className={own.fallback}>
          <span aria-hidden="true" className={own.info}>
            i
          </span>
          <div className={own.fallbackBody}>
            <p>{flow.fallback.text}</p>
            <button type="button" className="btn-link" onClick={() => pickFlow(SHARE_FLOWS.findIndex((f) => f.id === flow.fallback?.flow))}>
              {flow.fallback.label}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The flow's screenshots, story-style: a bar per step, the picture, where to tap and the caption. */
function Player({ flow, step, progress, playing, onTogglePlay }: { flow: ShareFlow; step: number; progress: number; playing: boolean; onTogglePlay: () => void }) {
  const current = flow.steps[step];
  return (
    <div className={own.frame}>
      <div className={own.band}>
        <button type="button" className={own.play} onClick={onTogglePlay} aria-label={playing ? 'Pause the demo' : 'Play the demo'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <div className={own.bars} aria-hidden="true">
          {flow.steps.map((s, index) => (
            <span key={s.text} className={own.bar}>
              <span className={own.fill} style={{ width: `${index < step ? 100 : index === step ? Math.round(progress * 100) : 0}%` }} />
            </span>
          ))}
        </div>
      </div>
      {/* The steps below say the same to a screen reader. */}
      <div className={own.shotBox} aria-hidden="true">
        <img key={`${flow.id}-${step}`} src={current.image} alt="" className={own.shot} />
        {current.tap && <span key={`tap-${flow.id}-${step}`} className={own.tap} style={{ left: `${current.tap.x * 100}%`, top: `${current.tap.y * 100}%` }} />}
      </div>
      {/* Under the picture, so it never covers what it points at. */}
      <p className={own.caption} aria-hidden="true">
        {step + 1} · {current.text}
      </p>
    </div>
  );
}
