import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { Link } from 'react-router';

import appStoreBadge from '@/assets/landing/badges/app-store.svg';
import googlePlayBadge from '@/assets/landing/badges/google-play.png';
// Each tool's clip: the real app doing that tool's one thing (recorded from Prototype v5, invented companies).
import clipInterviews from '@/assets/landing/clips/clip-interviews.mp4';
import posterInterviews from '@/assets/landing/clips/poster-interviews.webp';
import clipMessages from '@/assets/landing/clips/clip-messages.mp4';
import posterMessages from '@/assets/landing/clips/poster-messages.webp';
import clipGoal from '@/assets/landing/clips/clip-goal.mp4';
import posterGoal from '@/assets/landing/clips/poster-goal.webp';
import clipSearch from '@/assets/landing/clips/clip-search.mp4';
import posterSearch from '@/assets/landing/clips/poster-search.webp';
import clipGhosted from '@/assets/landing/clips/clip-ghosted.mp4';
import posterGhosted from '@/assets/landing/clips/poster-ghosted.webp';
import clipTidy from '@/assets/landing/clips/clip-tidy.mp4';
import posterTidy from '@/assets/landing/clips/poster-tidy.webp';
import clipShare from '@/assets/landing/clips/clip-share.mp4';
import posterShare from '@/assets/landing/clips/poster-share.webp';
import checkinIcon from '@/assets/landing/icons/checkin.svg';
import closedIcon from '@/assets/landing/icons/closed.svg';
import followupIcon from '@/assets/landing/icons/followup.svg';
import ghostedIcon from '@/assets/landing/icons/ghosted.svg';
import goalIcon from '@/assets/landing/icons/goal.svg';
import interviewIcon from '@/assets/landing/icons/interview.svg';
import noteIcon from '@/assets/landing/icons/note.svg';
import qrCode from '@/assets/landing/icons/qr.svg';
import searchIcon from '@/assets/landing/icons/search.svg';
import tidyIcon from '@/assets/landing/icons/tidy.svg';
import stepFocus from '@/assets/landing/step-focus.webp';
import stepShare from '@/assets/landing/step-share.webp';
import stepTicked from '@/assets/landing/step-ticked.webp';
import todayShot from '@/assets/landing/today.webp';
import webTodayShot from '@/assets/landing/web-today.webp';
import { Mark } from '@/components/Mark';
import { CONTACT_EMAIL } from '@/site';
import styles from './Landing.module.css';

/*
 * The signed-out home page (/): light and quiet, one accent, white cards.
 * Screens are the real app with invented company names.
 * Google Play is coming soon.
 */
/** No country in the path, so Apple sends each visitor to their own storefront. */
const APP_STORE_URL = 'https://apps.apple.com/app/id6825964182';
/** The web app isn't live yet: while false, the Web section and every Log in link stay hidden. */
const WEB_APP_LIVE = false;
/**
 * What the desktop QR code (qr.svg) encodes. Change both together:
 *   npx qrcode@1.5.4 --type svg --error M --qzone 0 -o src/assets/landing/icons/qr.svg "<url>"  (then set its stroke to #0e2a22)
 * Once Android is out and the site is live, switch to https://nudj.app/get (the redirect in vercel.json).
 */
const DOWNLOAD_URL = APP_STORE_URL;

/*
 * Proof band: shown only once there's something real to put in it.
 * Fill these from the store listings and real reviews (with permission).
 */
const RATING: { score: string; count: string } | null = null;
const QUOTES: { text: string; name: string; role: string }[] = [];
const PRESS: { name: string; logo: string }[] = [];
const HAS_PROOF = !!RATING || QUOTES.length > 0 || PRESS.length > 0;

// Each step shows one whole piece of the app, never a cut-off screen.

/** The three ways to add a job, listed on step 1 so nobody has to click to find them. Share leads. */
const WAYS = [
  { label: 'Share', icon: <><path d="M12 3v12" /><path d="M7.5 7.5 12 3l4.5 4.5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></> },
  { label: 'Paste a link', icon: <><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" /><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" /></> },
  { label: 'Type it in', icon: <><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></> },
];
const STEPS = [
  { title: 'Add a job your way', text: 'Share from LinkedIn, Indeed, SEEK, Glassdoor or your browser, and the company, role and location come through.', img: stepShare, alt: 'A job shared from LinkedIn: Senior Product Designer at Pinecrest, Sydney, hybrid, read from the page.' },
  { title: 'Open Today for your plan', text: 'The one thing that matters most sits on top, with what to do next.', img: stepFocus, alt: 'Today’s Focus: prepare for your Ledgerly interview, video at 2:00 PM, 4 of 7 prep steps done.' },
  { title: 'Do it, tick it off', text: 'Mark it done and Nudj plans the next step, so every application keeps moving.', img: stepTicked, alt: 'The follow-up with Northlight, ticked off.' },
];

type Tool = { name: string; line: string; tone: string; icon: string; bg: string; shot: string; clip: string; top: string; alt: string; title: string; text: string; ticks: string[] };

// Each tool's panel: a calm tint of its colour family with a soft glow behind the phone
// (the scene artwork is already inside the phone, in the screen's header).
const INDIGO = 'radial-gradient(closest-side at 50% 58%, rgba(63, 69, 181, 0.2), rgba(63, 69, 181, 0)), #EEF0FF';
const MINT = 'radial-gradient(closest-side at 50% 58%, rgba(15, 122, 90, 0.2), rgba(15, 122, 90, 0)), #E9F5EF';
const BLUE = 'radial-gradient(closest-side at 50% 58%, rgba(47, 111, 168, 0.2), rgba(47, 111, 168, 0)), #E8F1F9';
const SLATE = 'radial-gradient(closest-side at 50% 58%, rgba(79, 102, 96, 0.18), rgba(79, 102, 96, 0)), #EDF1F3';

const TOOLS: Tool[] = [
  { name: 'Interviews', icon: interviewIcon, line: 'Prep, notes and the call link', tone: '#3F45B5', bg: INDIGO, shot: posterInterviews, clip: clipInterviews, top: '#5764AD',
    alt: 'Interview prep for Ledgerly: two items get ticked off, 4 of 7 becomes 6 of 7, then your notes.',
    title: 'Walk in ready.', text: 'Log an interview and Nudj builds a prep checklist for its format. Your notes and the call link sit on the same screen.',
    ticks: ['Interviews, take-homes and offer deadlines on one list', 'The saved job post, one tap away', 'A thank-you note is ready the day after'] },
  { name: 'Messages', icon: followupIcon, line: 'Follow-ups, drafted for you', tone: '#0F7A5A', bg: MINT, shot: posterMessages, clip: clipMessages, top: '#F5CFB7',
    alt: 'Messages: Write it on a follow-up to Inkwell, and Nudj drafts it.',
    title: 'The follow-up is half written.', text: 'When a thank-you or a follow-up is due, Nudj drafts one. The gaps only you can fill are marked, so it still sounds like you.',
    ticks: ['Thank-yous, follow-ups and replies to offers', 'Copy it or open it in Mail. Nudj never sends for you', 'Mark it sent and the next nudge moves on'] },
  { name: 'Weekly goal', icon: goalIcon, line: 'A pace you can keep', tone: '#0F7A5A', bg: MINT, shot: posterGoal, clip: clipGoal, top: 'linear-gradient(90deg, #E6EAE0, #AAD9E9)',
    alt: 'Weekly goal: choose 3 a week, and the week shows 2 of 3 sent, on pace, with the jobs not applied for yet and those counted.',
    title: 'Keep a steady pace.', text: 'Pick how many applications to send each week. Each one moves you up the mountain.',
    ticks: ['See at a glance whether you’re on pace', 'Saved roles, ready to send', 'Pause it when you need a break'] },
  { name: 'Your search', icon: searchIcon, line: 'What’s working', tone: '#2F6FA8', bg: BLUE, shot: posterSearch, clip: clipSearch, top: 'linear-gradient(90deg, #EEECDD, #C9E7F2)',
    alt: 'Your search: In progress, Waiting, No and Gone quiet, each with its applications.',
    title: 'See what’s working.', text: 'Where every application stands, which sources lead to replies, and how your search has moved over time.',
    ticks: ['In progress, waiting, closed and gone quiet', 'Which job sites get you interviews', 'Your response rate as it changes'] },
  { name: 'Ghosted', icon: ghostedIcon, line: 'When companies go quiet', tone: '#4F6660', bg: SLATE, shot: posterGhosted, clip: clipGhosted, top: 'linear-gradient(90deg, #F1EFDD, #D2ECF6)',
    alt: 'Ghosted: the applications that went quiet, each with a ghost, then deciding on Quillworks: close it, they replied, or keep waiting.',
    title: 'Let quiet ones go.', text: 'Silence is common in hiring and says nothing about you. Nudj spots the quiet ones, so you can nudge once more or close the loop.',
    ticks: ['Fading and ghosted, kept apart', 'One last follow-up, or close it in a tap', 'Your energy goes to the live ones'] },
  { name: 'Tidy up', icon: tidyIcon, line: 'Duplicates and old stages', tone: '#0F7A5A', bg: MINT, shot: posterTidy, clip: clipTidy, top: '#FFFFFF',
    alt: 'Tidy up: Acme Senior Engineer and Sr. Engineer are the same job; Merge, keep one, and they become one application.',
    title: 'Keep your list honest.', text: 'Finds the job you saved twice, stages that are out of date and details that are missing, and fixes each in a tap.',
    ticks: ['Merges duplicates and keeps both sets of notes', 'Spots interviews that never got an outcome', 'An honest list means an honest response rate'] },
  { name: 'Share jobs', icon: noteIcon, line: 'Add a job in two taps', tone: '#0F7A5A', bg: MINT, shot: posterShare, clip: clipShare, top: '#FFFFFF',
    alt: 'The Share jobs guide, scrolling through its steps and the apps you can share from.',
    title: 'Save a job in two taps.', text: 'A short guide for each job app you use, so sharing becomes the fastest way to add an application.',
    ticks: ['LinkedIn, Indeed, SEEK, Glassdoor and any browser', 'The company, role and location come through', 'The whole job post is saved with it'] },
];

// Each one wears the app's own tool icon.
const SMALL = [
  { title: 'The whole job post, kept', text: 'Reread it before the interview, even after the ad comes down.', icon: noteIcon },
  { title: 'Daily reminders', text: 'One a day, at the time you choose, only when something needs you.', icon: followupIcon },
  { title: 'Calendar sync', text: 'Interviews and deadlines in a Nudj calendar on your phone.', icon: interviewIcon },
  { title: 'Heard back?', text: 'Nudj asks whether a company replied, so every status stays true.', icon: checkinIcon },
  { title: 'Weekly recap', text: 'A short look back every Sunday: sent, replied, next.', icon: goalIcon },
  { title: 'Archive', text: 'Finished ones move out of the way and stop counting toward the free plan.', icon: closedIcon },
];

const FREE = [
  '50 active applications (archived ones don’t count)',
  'Today’s plan and daily reminders',
  'Interviews with prep checklists',
  'Messages: 10 drafts a month',
  'Weekly goal, Ghosted and Your search',
  'Tidy up: duplicates and missing details',
  'Share jobs from any app',
];
const PRO = ['Unlimited applications', 'Full Your search insights', 'Interview prep notes', 'No monthly cap on message drafts', 'Tidy up’s full check: stage mismatches, interview outcomes and Fix all'];

const FAQ = [
  ['Is Nudj free?', 'Yes. The free plan tracks up to 50 active applications with every tool included. Archive the ones you’re done with to free up room, or upgrade to Pro for unlimited applications.'],
  ['Which job sites does it work with?', 'Any of them. Share a job from the LinkedIn, Indeed, SEEK or Glassdoor app, or from your browser, and Nudj fills in what it can. You can also paste a link or type the details in yourself.'],
  ['Does Nudj send emails for me?', 'No. Nudj drafts the message and you send it yourself: copy it into LinkedIn, or open it in your mail app. When you mark it sent, Nudj plans the next step.'],
  ['What happens when a company stops replying?', 'After a while without news, the application moves to Ghosted. You can send one last follow-up, keep waiting, or close it and move on.'],
  ['Will it fill my phone with notifications?', 'No. You get at most one daily reminder, at the time you pick, and only on days something is due. The Sunday recap and the Friday goal check-in each have their own switch in Profile.'],
];

function Ticks({ items, color = '#0F7A5A', light }: { items: string[]; color?: string; light?: boolean }) {
  return (
    <ul className={`${styles.ticks} ${light ? styles.ticksLight : ''}`}>
      {items.map((t) => (
        <li key={t}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
          {t}
        </li>
      ))}
    </ul>
  );
}

/**
 * A phone around an app screenshot. The screenshots start at the app's own header, so the screen
 * gets the room a real phone has above it (with the camera notch), painted in `top`: the colour
 * along the screenshot's top edge, so it reads as one screen.
 */
function Phone({ src, alt, top = '#FFFFFF', className, overlay, children, video, videoRef }: {
  src: string; alt: string; top?: string; className?: string; overlay?: ReactNode; children?: ReactNode;
  /** A clip to play in place of the screenshot, which stays as its still. */
  video?: string; videoRef?: RefObject<HTMLVideoElement | null>;
}) {
  const ownRef = useRef<HTMLVideoElement>(null);
  const ref = videoRef ?? ownRef;
  const liveTop = useClipTop(video, ref);

  return (
    <div className={`${styles.phone} ${className ?? ''}`}>
      <div className={styles.screen} style={{ background: (video && liveTop) || top }}>
        {/* `overlay` sits on the screenshot itself, placed in % of it. */}
        <div className={styles.shot}>
          {video ? (
            <video ref={ref} key={video} src={video} poster={src} aria-label={alt} muted loop playsInline autoPlay preload="auto" />
          ) : (
            <img src={src} alt={alt} />
          )}
          {overlay}
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * The colour above a clip's screen follows the clip: its top edge is sampled as it plays, so the
 * room under the notch is white over a white screen and matches a coloured header. White if the
 * frame can't be read.
 */
function useClipTop(video: string | undefined, el: RefObject<HTMLVideoElement | null>) {
  const [sample, setSample] = useState<{ video: string; colour: string } | null>(null);

  useEffect(() => {
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = 390;
    canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const at = (d: Uint8ClampedArray, x: number) => `rgb(${d[x * 4]}, ${d[x * 4 + 1]}, ${d[x * 4 + 2]})`;
    const id = window.setInterval(() => {
      const v = el.current;
      if (!ctx || !v || v.readyState < 2 || !v.videoWidth) return;
      try {
        ctx.drawImage(v, 0, 0, v.videoWidth, 1, 0, 0, canvas.width, 1);
        const d = ctx.getImageData(0, 0, canvas.width, 1).data;
        setSample({ video, colour: `linear-gradient(90deg, ${at(d, 2)}, ${at(d, canvas.width - 3)})` });
      } catch {
        setSample({ video, colour: '#FFFFFF' });
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [video, el]);

  return sample && sample.video === video ? sample.colour : null;
}

/** A key word in the hero's sentence, wearing its tool icon. */
function Chip({ icon, tone, children }: { icon: string; tone: string; children: ReactNode }) {
  return (
    <span className={`${styles.chip} ${tone}`}>
      <img src={icon} alt="" width={20} height={20} />
      {children}
    </span>
  );
}

/** Apple's official badge, and Google Play's marked Coming soon (not a link until the Android app is out). */
function StoreBadges({ small }: { small?: boolean }) {
  const height = small ? 40 : 48;
  return (
    <div className={styles.badges}>
      <a className={styles.badge} href={APP_STORE_URL}>
        <img src={appStoreBadge} alt="Download on the App Store" height={height} />
      </a>
      <span className={styles.soon} aria-label="Google Play: coming soon">
        <img src={googlePlayBadge} alt="" height={height} />
        <span className={styles.soonTag}>Coming soon</span>
      </span>
    </div>
  );
}

/** The seven tools as tabs: one panel at a time, arrow keys move between them. */
function ToolTabs() {
  const [index, setIndex] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const tool = TOOLS[index];
  // The selected tool's clip loops; reduced motion gets its still only. Only the shown clip loads,
  // and not until the section is about to scroll into view.
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setNear(true);
      observer.disconnect();
    }, { rootMargin: '400px 0px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const video = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(false);
  function select(i: number) {
    setIndex(i);
    setPaused(false);
  }

  function togglePlay() {
    const v = video.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setPaused(false);
    } else {
      v.pause();
      setPaused(true);
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (index + step + TOOLS.length) % TOOLS.length;
    select(next);
    tabs.current[next]?.focus();
  }

  return (
    <div className={styles.toolBox} ref={box}>
      <div className={styles.tabs} role="tablist" aria-label="Tools" onKeyDown={onKeyDown}>
        {TOOLS.map((t, i) => (
          <button
            key={t.name}
            ref={(el) => { tabs.current[i] = el; }}
            id={`tool-tab-${i}`}
            className={styles.tab}
            type="button"
            role="tab"
            aria-selected={i === index}
            aria-controls="tool-panel"
            tabIndex={i === index ? 0 : -1}
            onClick={() => select(i)}
          >
            <img src={t.icon} alt="" width={44} height={44} />
            <span>
              <span className={styles.tabName}>{t.name}</span>
              <span className={styles.tabLine}>{t.line}</span>
            </span>
          </button>
        ))}
      </div>
      <div id="tool-panel" className={styles.panel} role="tabpanel" aria-labelledby={`tool-tab-${index}`}>
        {/* Keyed by tool, so each switch replays the text's entrance. */}
        <div key={tool.name} className={styles.panelCopy}>
          <p className={styles.eyebrow} style={{ color: tool.tone }}>{tool.name}</p>
          <h3>{tool.title}</h3>
          <p className={styles.body}>{tool.text}</p>
          <Ticks items={tool.ticks} />
        </div>
        <div className={styles.panelArt} style={{ background: tool.bg }}>
          <Phone src={tool.shot} alt={tool.alt} top={tool.top} className={styles.panelPhone} video={still || !near ? undefined : tool.clip} videoRef={video} />
          {!still && (
            <button type="button" className={styles.playToggle} onClick={togglePlay} aria-label={paused ? `Play the ${tool.name} clip` : `Pause the ${tool.name} clip`}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                {paused ? <path d="M7 4.5v15l12-7.5z" /> : <path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" />}
              </svg>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The hero's sequence after the headline: when the ball turns gold, a gold spark arcs from it to
 * the phone, the notification drops in, stays 4 s and closes, the follow-up it asked for is ticked
 * off in Today, then the phone pops with a glow once.
 * When the phone sits below the text (phones), there's no arc: the rest starts when the phone
 * scrolls into view. Reduced motion: nothing runs; the page rests on its final state (row ticked).
 */
const SPARK_AT = 1350; // just after the ball turns gold (see .dot in the CSS)
const NOTE_FOR = 4000;
const NOTE_CLOSE = 500;
const TICK_AFTER_CLOSE = 400;
const POP_AFTER_TICK = 800;

function useHeroSequence() {
  const heroRef = useRef<HTMLElement>(null);
  const sparkRef = useRef<HTMLSpanElement>(null);
  const [noteShown, setNoteShown] = useState(false);
  const [ticked, setTicked] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    const hero = heroRef.current;
    const spark = sparkRef.current;
    const dot = hero?.querySelector<HTMLElement>(`.${styles.dot}`);
    const screen = hero?.querySelector<HTMLElement>(`.${styles.screen}`);
    if (!hero || !spark || !dot || !screen || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const timers: number[] = [];
    const later = (ms: number, fn: () => void) => { timers.push(window.setTimeout(fn, ms)); };
    const showNote = () => {
      setNoteShown(true);
      later(NOTE_FOR, () => setNoteShown(false));
      later(NOTE_FOR + NOTE_CLOSE + TICK_AFTER_CLOSE, () => setTicked(true));
      later(NOTE_FOR + NOTE_CLOSE + TICK_AFTER_CLOSE + POP_AFTER_TICK, () => setPulse(true));
    };

    let observer: IntersectionObserver | undefined;
    const stacked = screen.getBoundingClientRect().top > dot.getBoundingClientRect().bottom + 40;
    if (stacked) {
      observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        observer?.disconnect();
        later(300, showNote);
      }, { threshold: 0.6 });
      observer.observe(screen);
    } else {
      later(SPARK_AT, () => {
        // An arc over the gap, from the dot's centre to just under the phone's notch.
        const h = hero.getBoundingClientRect();
        const a = dot.getBoundingClientRect();
        const b = screen.getBoundingClientRect();
        const [x0, y0] = [a.left + a.width / 2 - h.left, a.top + a.height / 2 - h.top];
        const [x1, y1] = [b.left + b.width / 2 - h.left, b.top + 56 - h.top];
        const [cx, cy] = [(x0 + x1) / 2, Math.min(y0, y1) - 140];
        const frames = Array.from({ length: 13 }, (_, i) => {
          const t = i / 12;
          const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1;
          const y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1;
          return { transform: `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${1 - 0.4 * t})`, opacity: t < 0.85 ? 1 : 0 };
        });
        spark.animate(frames, { duration: 750, easing: 'cubic-bezier(0.45, 0, 0.25, 1)', fill: 'both' }).onfinish = showNote;
      });
    }
    return () => {
      timers.forEach(clearTimeout);
      observer?.disconnect();
    };
  }, []);

  return { heroRef, sparkRef, noteShown, ticked, pulse };
}

export function LandingPage() {
  useEffect(() => { document.title = 'Nudj: every application, followed through'; }, []);
  const { heroRef, sparkRef, noteShown, ticked, pulse } = useHeroSequence();
  return (
    <div className={styles.page}>
      <header className={styles.nav}>
        <div className={`${styles.wrap} ${styles.navInner}`}>
          <Link to="/" className={styles.brand} aria-label="Nudj home">
            <Mark />
            <span>nudj</span>
          </Link>
          <nav aria-label="Main" className={styles.navLinks}>
            <a href="#tools">Tools</a>
            {WEB_APP_LIVE && <a href="#web">Web</a>}
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
            {WEB_APP_LIVE && <Link to="/login">Log in</Link>}
          </nav>
          <a className={styles.navCta} href="#get">Get Nudj</a>
        </div>
      </header>

      <main>
        <section id="top" className={styles.hero} ref={heroRef}>
          <span ref={sparkRef} className={styles.spark} aria-hidden="true" />
          <div className={`${styles.wrap} ${styles.heroGrid}`}>
            <div className={styles.heroCopy}>
              <h1 className={styles.heroTitle}>
                Every application,{' '}
                {/* The logo in motion: a green ball rolls out the bar, then turns gold at the end. */}
                <span className={styles.mark}>
                  <span className={styles.pill}>followed through</span>
                  <span className={styles.dot} aria-hidden="true" />
                </span>
              </h1>
              <p className={styles.heroLead}>
                Nudj tells you when to <Chip icon={followupIcon} tone={styles.chipGreen}>follow up</Chip>, gets you ready for the{' '}
                <Chip icon={interviewIcon} tone={styles.chipIndigo}>interview</Chip>, and keeps a{' '}
                <Chip icon={goalIcon} tone={styles.chipGreen}>weekly pace</Chip> you can stick to.
              </p>
              <StoreBadges />
              <p className={styles.heroSmall}>Free for your first 50 applications · On iPhone now, Android soon</p>
            </div>
            <div className={styles.heroArt}>
              <span className={`${styles.heroGlow} ${pulse ? styles.glowPulse : ''}`} aria-hidden="true" />
              <Phone src={todayShot} alt="Nudj’s Today screen: prepare for an interview at 2:00 PM, an overdue follow-up, and 2 of 5 sent this week." className={`${styles.heroPhone} ${pulse ? styles.pop : ''}`}
                overlay={
                  // Placed over the "Follow up with the hiring team" row's circle in today.webp.
                  <>
                    <span className={`${styles.tickRow} ${ticked ? styles.tickRowDone : ''}`} aria-hidden="true" />
                    <span className={`${styles.tick} ${ticked ? styles.tickDone : ''}`} aria-hidden="true">
                      <svg viewBox="0 0 24 24"><path d="M6.5 12.5l3.8 3.8 7.2-8" /></svg>
                    </span>
                  </>
                }
              >
                {/* The nudge arrives the way it does on a phone: a banner dropping in under the notch. */}
                <div className={`${styles.note} ${noteShown ? styles.noteShown : ''}`}>
                  <Mark size={30} />
                  <div>
                    <p className={styles.noteTitle}>Nudj<span>now</span></p>
                    <p className={styles.noteText}><strong>Time to follow up.</strong> It’s been a week since you applied to Northlight.</p>
                  </div>
                </div>
              </Phone>
            </div>
          </div>
        </section>

        <section id="how" aria-labelledby="how-title" className={styles.wrap}>
          <h2 id="how-title" className={styles.srOnly}>How it works</h2>
          <ol className={styles.steps}>
            {STEPS.map((s, i) => (
              <li key={s.title} className={styles.card}>
                <div className={styles.stage}>
                  <img src={s.img} alt={s.alt} />
                </div>
                <div className={styles.stepText}>
                  <span className={styles.stepNo}>{i + 1}</span>
                  <h3>{s.title}</h3>
                  {i === 0 && (
                    <ul className={styles.ways} aria-label="Ways to add a job">
                      {WAYS.map((w) => (
                        <li key={w.label}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{w.icon}</svg>
                          {w.label}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className={styles.small}>{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section id="tools" className={`${styles.wrap} ${styles.section}`}>
          <div className={styles.head}>
            <h2 className={styles.h2}>A tool for each part of the search.</h2>
            <p className={styles.sub}>All seven are in the free app.</p>
          </div>
          <ToolTabs />
        </section>

        {HAS_PROOF && (
          <section aria-label="What people say" className={`${styles.wrap} ${styles.section}`}>
            {RATING && (
              <p className={styles.rating}>
                <strong>{RATING.score}</strong> <span aria-label={`${RATING.score} out of 5 stars`}>★★★★★</span> App Store · {RATING.count} ratings
              </p>
            )}
            {QUOTES.length > 0 && (
              <div className={styles.quotes}>
                {QUOTES.map((q) => (
                  <figure key={q.name} className={styles.card}>
                    <blockquote>“{q.text}”</blockquote>
                    <figcaption>{q.name} · {q.role}</figcaption>
                  </figure>
                ))}
              </div>
            )}
            {PRESS.length > 0 && (
              <div className={styles.press}>
                <p className={styles.eyebrowMuted}>As featured in</p>
                {PRESS.map((pr) => <img key={pr.name} src={pr.logo} alt={pr.name} height={28} />)}
              </div>
            )}
          </section>
        )}

        {WEB_APP_LIVE && (
        <section id="web" className={`${styles.wrap} ${styles.section}`}>
          <div className={`${styles.card} ${styles.webCard}`}>
            <div className={styles.webCopy}>
              <p className={styles.eyebrowMuted}>Included, not extra</p>
              <h2 className={styles.h2s}>Nudj on the web, too.</h2>
              <p className={styles.body}>The same applications on any laptop. Log in with your account and Today, your applications, messages and tools are all there.</p>
              <Link to="/login" className={styles.textLink}>Log in on the web →</Link>
            </div>
            <div className={styles.webArt}>
              <img src={webTodayShot} alt="Nudj on the web: Today’s plan with an interview at 2:00 PM, an overdue follow-up and what’s coming up." />
            </div>
          </div>
        </section>
        )}

        <section className={`${styles.wrap} ${styles.section}`}>
          <div className={styles.head}>
            <h2 className={styles.h2}>The small things, taken care of.</h2>
          </div>
          <div className={styles.smallGrid}>
            {SMALL.map((s) => (
              <div key={s.title} className={styles.smallItem}>
                <img src={s.icon} alt="" width={48} height={48} />
                <div>
                  <h3>{s.title}</h3>
                  <p className={styles.small}>{s.text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section id="pricing" className={`${styles.wrap} ${styles.section}`}>
          <div className={styles.head}>
            <h2 className={styles.h2}>Start free. Upgrade when your search grows.</h2>
          </div>
          <div className={styles.plans}>
            <div className={`${styles.card} ${styles.plan}`}>
              <h3>Free</h3>
              <p className={styles.price}>$0</p>
              <Ticks items={FREE} />
              <a className={`${styles.btn} ${styles.btnSoft}`} href="#get">Download free</a>
            </div>
            <div className={`${styles.card} ${styles.plan} ${styles.planPro} ${styles.planTagged}`}>
              <span className={styles.tag}>Best for a full search</span>
              <h3>Pro · 3 months</h3>
              <p className={styles.price}>$14.99<span> / 3 months</span></p>
              {/* $14.99 / 3 = $5.00 a month: 17% less than three monthly payments ($17.97). */}
              <p className={styles.per}>About <strong>$5.00 a month</strong>, 17% less than monthly.</p>
              <Ticks items={PRO} color="#F2C14E" light />
              <a className={`${styles.btn} ${styles.btnGold}`} href="#get">Try Pro in the app</a>
            </div>
            <div className={`${styles.card} ${styles.plan}`}>
              <h3>Pro · Monthly</h3>
              <p className={styles.price}>$5.99<span> / month</span></p>
              <p className={styles.per}>Pay as you go.</p>
              <Ticks items={['Everything in Pro', 'Billed every month', 'Cancel any time from your store account']} />
              <a className={`${styles.btn} ${styles.btnSoft}`} href="#get">Go monthly in the app</a>
            </div>
          </div>
        </section>

        <section id="faq" className={`${styles.wrap} ${styles.section}`}>
          <div className={styles.head}>
            <h2 className={styles.h2}>Good to know.</h2>
          </div>
          <div className={`${styles.card} ${styles.faq}`}>
            {FAQ.map(([q, a], i) => (
              <details key={q} open={i === 0}>
                <summary>
                  {q}
                  <svg className={styles.plus} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0F7A5A" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section id="get" className={`${styles.wrap} ${styles.section}`}>
          <div className={`${styles.card} ${styles.cta}`}>
            <h2 className={styles.h2}>Your next follow-up is waiting.</h2>
            <p className={styles.sub}>Add the jobs you’ve already applied for. In a minute, Today shows who to follow up with first.</p>
            <StoreBadges />
            <div className={styles.scan}>
              <img src={qrCode} alt={`QR code for ${DOWNLOAD_URL}`} width={88} height={88} />
              <p><strong>On your computer?</strong> Scan with your phone’s camera to get Nudj.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`${styles.wrap} ${styles.footInner}`}>
          <div className={styles.footBrand}>
            <span className={styles.brand}><Mark ground="#FFFFFF" ink="#0F7A5A" /><span>nudj</span></span>
            <p>Every application, followed through. Track your job search, follow up on time and walk into interviews ready.</p>
            <StoreBadges small />
          </div>
          <nav aria-label="Footer" className={styles.footCols}>
            <div>
              <p>Product</p>
              <a href="#tools">Tools</a>
              <a href="#pricing">Pricing</a>
              {WEB_APP_LIVE && <Link to="/login">Web app</Link>}
            </div>
            <div>
              <p>Help</p>
              <a href="#faq">FAQ</a>
              <a href={`mailto:${CONTACT_EMAIL}`}>Help and support</a>
            </div>
            <div>
              <p>Legal</p>
              <Link to="/privacy-policy">Privacy policy</Link>
              <Link to="/terms-of-use">Terms of use</Link>
            </div>
          </nav>
          <p className={styles.copyright}>© 2026 Nudj. Made by Paulo Oliver. Companies shown in the app screens are invented examples.</p>
        </div>
      </footer>
    </div>
  );
}
