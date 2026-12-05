import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { Link } from 'react-router';

import { Logo } from './Logo';
import styles from './AuthScene.module.css';

/*
 * The scene beside Log in: one of the tools' scenes, picked by today's date and lit by the
 * time of day, as on the app's Log in and Sign up (nudj-expo src/components/auth-heroes.tsx).
 * The pictures are the app's own scenes, captured from its web build at each time of day.
 */

export type AuthHeroId = 'ghosted' | 'followups' | 'interviews' | 'share' | 'goal' | 'tidy' | 'search';
type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

/**
 * Each scene's log-in line and headline accent, as in the app, and where its subject sits in the picture:
 * `subject`, the stretch across the picture (fractions) to keep in view; when it can't all fit it is centred, or
 * with `start`, shown from its left end. And
 * `top`/`bottom`, the band down the picture (fractions) that must stay in view.
 * The picture is cropped to fill its space; the crop above and below the band is shared in proportion to the
 * room each side has, so the subject is never cut off while it fits.
 * `keep` (optional) drops a plain strip from the picture's bottom first: only its top `keep` share is used, so a
 * picture with a lot of flat ground fills its space with the scene instead (`keepPhone` on phones). `size` is then
 * its pixel size.
 */
type Hero = {
  name: string; login: string; signup: [title: string, accent: string, line: string]; accent: string;
  subject: [left: number, right: number]; start?: boolean; top: number; bottom: number;
  keep?: number; keepPhone?: number; size?: [width: number, height: number];
};
const HEROES: Record<AuthHeroId, Hero> = {
  ghosted: { name: 'Ghosted', login: 'See who’s written back while you were away.', signup: ['Know when they’ve', 'gone quiet.', 'Track every job application in one place.'], accent: '#9FE8C9', subject: [0.26, 0.96], start: true, top: 0.14, bottom: 0.54, keep: 0.57, keepPhone: 0.6, size: [2400, 1946] },
  followups: { name: 'Follow-ups', login: 'See what’s due a nudge today.', signup: ['Follow up at the', 'right moment.', 'Nudj tells you when an application is due a nudge.'], accent: '#FFD8B5', subject: [0.33, 0.96], top: 0.18, bottom: 0.86 },
  interviews: { name: 'Interviews', login: 'Pick up your interview prep.', signup: ['Walk in', 'ready.', 'Every interview, its time and its prep, in one place.'], accent: '#FFE3A3', subject: [0.64, 0.99], top: 0.3, bottom: 0.92 },
  share: { name: 'Share jobs', login: 'Saw a job? Share it straight to Nudj.', signup: ['Save a job from', 'any app.', 'Tap Share, then Nudj. The title and company fill in for you.'], accent: '#9FE8C9', subject: [0.13, 0.94], top: 0.12, bottom: 0.64, keep: 0.67, keepPhone: 0.7, size: [2400, 2443] },
  goal: { name: 'Weekly goal', login: 'See how far up the trail you are this week.', signup: ['Keep your search', 'moving.', 'Set a weekly goal and light the trail as you apply.'], accent: '#FFE6A6', subject: [0.2, 0.8], top: 0.17, bottom: 0.74 },
  tidy: { name: 'Tidy up', login: 'See what needs tidying since last time.', signup: ['Keep every application', 'tidy.', 'Nudj spots duplicates and gaps, and lines them up to fix one at a time.'], accent: '#FFE6B0', subject: [0.08, 0.88], top: 0.14, bottom: 0.64, keep: 0.67, keepPhone: 0.7, size: [2400, 2443] },
  search: { name: 'Your search', login: 'Your harbour, as you left it.', signup: ['Your search,', 'at a glance.', 'Each application you send is a boat, from first send to offer.'], accent: '#FFE3B3', subject: [0.6, 0.99], top: 0.3, bottom: 0.8 },
};

/** The crop's vertical position: the room above the band, as a share of all the room outside it. */
function focusY(h: Hero) {
  const keep = h.keep ?? 1;
  const [top, bottom] = [h.top / keep, h.bottom / keep];
  return Math.round((top / (top + 1 - bottom)) * 100);
}

/**
 * Where the crop sits across (0–1, as object-position), so that `subject` is centred in the visible part.
 * `shown` is the share of the picture's width that fits the space.
 */
function focusX(hero: Hero, shown: number) {
  if (shown >= 1) return 0.5;
  const [left, right] = hero.subject;
  const fits = right - left <= shown;
  const from = fits || !hero.start ? (left + right) / 2 - shown / 2 : left;
  const x = from / (1 - shown);
  return Math.min(1, Math.max(0, x));
}

/** The picture, cropped to fill its space around the scene's subject (and, with `keep`, without its bottom strip). */
function Picture({ hero, src }: { hero: Hero; src: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [fx, setFx] = useState(0.5);
  // How much of the picture's width shows depends on the space, so the crop is worked out from its size.
  useLayoutEffect(() => {
    const frame = ref.current;
    const picture = frame?.firstElementChild as HTMLElement | null;
    if (!frame || !picture) return;
    const measure = () => {
      const { width, height } = frame.getBoundingClientRect();
      if (!width || !height) return;
      let drawn = picture.getBoundingClientRect().width; // the crop box is sized by CSS
      if (picture instanceof HTMLImageElement) {
        if (!picture.naturalWidth) return;
        drawn = Math.max(width, (height * picture.naturalWidth) / picture.naturalHeight);
      }
      setFx(focusX(hero, width / drawn));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    picture.addEventListener('load', measure);
    return () => {
      observer.disconnect();
      picture.removeEventListener('load', measure);
    };
  }, [hero, src]);

  if (!hero.keep || !hero.size) {
    return (
      <div ref={ref} className={styles.frame}>
        <img className={styles.picture} src={src} alt="" style={{ objectPosition: `${fx * 100}% ${focusY(hero)}%` }} />
      </div>
    );
  }
  const [width, height] = hero.size;
  const vars = {
    ['--pw' as string]: width,
    ['--ph' as string]: height,
    ['--keep' as string]: hero.keep,
    ['--keep-phone' as string]: hero.keepPhone,
    ['--fx' as string]: fx,
    ['--fy' as string]: focusY(hero) / 100,
  };
  return (
    <div ref={ref} className={styles.frame}>
      <div className={styles.cropBox} style={vars}>
        <img className={styles.cropped} src={src} alt="" />
      </div>
    </div>
  );
}

/** Recovery pages (forgot, reset, a dead link): one calm line, whichever scene is showing. */
const RECOVERY: [title: string, accent: string, line: string] = ['Back in', 'a minute.', 'We’ll get you back to your search.'];

/** Each picture's [sky, ground]: the colours along its top and bottom edges, to extend it. */
const EDGES: Record<AuthHeroId, Record<TimeOfDay, [string, string]>> = {
  ghosted: { morning: ['#E2EDE6', '#1D4650'], afternoon: ['#D7EDF1', '#1C444E'], evening: ['#DFA58D', '#1C3C48'], night: ['#2B5349', '#10272D'] },
  followups: { morning: ['#F6D2BA', '#48201A'], afternoon: ['#F2C7AC', '#451F19'], evening: ['#D7988C', '#2C1420'], night: ['#6E3D38', '#281614'] },
  interviews: { morning: ['#5F6CB0', '#252E68'], afternoon: ['#5768B2', '#242E69'], evening: ['#4A3D86', '#231E54'], night: ['#2E3A80', '#212A5F'] },
  share: { morning: ['#99C2CA', '#1E4D58'], afternoon: ['#91BCC6', '#1B4853'], evening: ['#9A95B1', '#2A3558'], night: ['#3A4962', '#1D2840'] },
  goal: { morning: ['#CCE2E2', '#15563F'], afternoon: ['#C0E2EC', '#15563F'], evening: ['#9F95A4', '#123F30'], night: ['#29423C', '#0A2C22'] },
  tidy: { morning: ['#DFC399', '#6B4A22'], afternoon: ['#DBBD90', '#65451F'], evening: ['#C29A91', '#4A3042'], night: ['#453B32', '#29221D'] },
  search: { morning: ['#DCEAE5', '#267A69'], afternoon: ['#D0EAEF', '#22786A'], evening: ['#CFA193', '#275E57'], night: ['#294E45', '#12403A'] },
};

const PICTURES = import.meta.glob<string>('../assets/auth/*.webp', { eager: true, query: '?url', import: 'default' });
const picture = (id: AuthHeroId, tod: TimeOfDay) => PICTURES[`../assets/auth/${id}-${tod}.webp`];

/* ---------- Which scene: by the date (a copy of the app's heroForDate) ---------- */

const ORDER: AuthHeroId[] = ['ghosted', 'followups', 'interviews', 'share', 'goal', 'tidy', 'search'];
const DAY_MS = 86_400_000;

/** The week's order: a shuffle seeded by the week, so it's random but every scene shows once a week. */
function weekOrder(week: number): AuthHeroId[] {
  let seed = (week * 2654435761) >>> 0;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const list = [...ORDER];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Today's scene: the same as the app's all day (local date). Weeks start on Monday; Monday never repeats the Sunday before. */
export function heroForDate(date: Date): AuthHeroId {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
  // 1 Jan 1970 was a Thursday: +3 makes Monday the first day of the week.
  const week = Math.floor((day + 3) / 7);
  const weekday = (day + 3) % 7;
  const order = weekOrder(week);
  if (order[0] === weekOrder(week - 1)[6]) [order[0], order[1]] = [order[1], order[0]];
  return order[weekday];
}

/** As in the app: morning 5–11, afternoon 11–17, evening 17–20, night 20–5. */
function timeOfDay(date: Date): TimeOfDay {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 20) return 'evening';
  return 'night';
}

/** `?hero=goal` pins a scene, as in the app's previews. */
function pinned(): AuthHeroId | null {
  const id = new URLSearchParams(window.location.search).get('hero');
  return id && id in HEROES ? (id as AuthHeroId) : null;
}

/**
 * A log-in, sign-up or reset page: today's scene beside the form (on phones, above it, with the form on a sheet).
 * The form side picks up the scene's colours. Picked once, so it doesn't change while open.
 */
export function AuthLayout({ kind, children }: { kind: 'login' | 'signup' | 'recovery'; children: ReactNode }) {
  const [{ id, tod }] = useState(() => {
    const now = new Date();
    return { id: pinned() ?? heroForDate(now), tod: timeOfDay(now) };
  });
  const [sky, ground] = EDGES[id][tod];
  const hero = HEROES[id];
  const [title, accent, line] = kind === 'signup' ? hero.signup : kind === 'recovery' ? RECOVERY : ['Welcome', 'back.', hero.login];

  return (
    <div className={styles.screen} data-kind={kind} style={{ ['--sky' as string]: sky, ['--ground' as string]: ground }}>
      <div className={styles.scene} data-hero={id} data-tod={tod}>
        {/* Phones show the logo in the form's sheet instead (AuthHeading). */}
        <Link to="/" className={styles.logo} aria-label="Nudj home">
          <Logo size={26} color="#fff" />
        </Link>
        <div className={styles.art}>
          <Picture key={`${id}-${tod}`} hero={hero} src={picture(id, tod)} />
        </div>
        <div className={styles.copy}>
          <p className={styles.title}>
            {title} <span style={{ color: hero.accent }}>{accent}</span>
          </p>
          <p className={styles.line}>{line}</p>
        </div>
      </div>
      <main id="main" tabIndex={-1} className={styles.side}>
        <div className={styles.form}>{children}</div>
      </main>
    </div>
  );
}
