import { useEffect } from 'react';

import { useAuth } from '@/auth/auth';
import { formatShortDay, timeOfDay, todayGreeting } from './dates';
import styles from './today.module.css';

// The Weekly goal mountain at the four times of day (the app's scene, saved as pictures). Same
// glob as AuthScene's, so the build shares the files rather than inlining them twice.
const PICTURES = import.meta.glob<string>('../../assets/auth/goal-*.webp', { eager: true, query: '?url', import: 'default' });

const NIGHT_PAGE = '#eef3f1';

/** "Today", the greeting and date, over the time of day's scene. */
export function TodayHeader({ now }: { now: Date }) {
  const { user } = useAuth();
  const tod = timeOfDay(now);
  const dark = tod === 'evening' || tod === 'night';
  // At night the page dims a little, so the dark scene doesn't sit on a bright page.
  useEffect(() => {
    if (tod !== 'night') return;
    document.body.style.backgroundColor = NIGHT_PAGE;
    return () => {
      document.body.style.backgroundColor = '';
    };
  }, [tod]);
  return (
    <header className={`${styles.header} ${styles[`header_${tod}`]} ${dark ? styles.headerDark : ''}`}>
      <img className={styles.headerArt} src={PICTURES[`../../assets/auth/goal-${tod}.webp`]} alt="" />
      <div className={styles.headerText}>
        <h1 className={styles.headerTitle}>Today</h1>
        <p className={styles.headerSub}>
          {todayGreeting(now, user?.first_name)}
          <span className={styles.headerSep}> · </span>
          <span className={styles.headerDate}>{formatShortDay(now)}</span>
        </p>
      </div>
    </header>
  );
}
