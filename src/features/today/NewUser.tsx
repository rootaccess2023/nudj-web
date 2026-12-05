import { useLocation } from 'react-router';

import { useAuth } from '@/auth/auth';
import { StartHereFocusCard } from './FocusCards';
import { FinishSetupCard } from './GetStarted';
import { PlanHeading } from './PlanParts';
import { NavRow, TaskCard } from './Rows';
import { HowItWorksCard, ThisWeekCard } from './WeekCards';
import styles from './today.module.css';

/**
 * Today with no applications: a new account (the Get started checklist leads),
 * or one that archived them all (`hadApplications`: step 1 stays ticked).
 */
export function NewUserToday({ hadApplications, now }: { hadApplications: boolean; now: Date }) {
  const { user } = useAuth();
  const location = useLocation();
  const gettingStarted = !user?.get_started_completed;
  return (
    <div className={styles.columns}>
      <div className={styles.mainCol}>
        <div className={styles.plan}>
          {/* No count beside the heading: the Get started card says it. */}
          <PlanHeading label={null} done={[]} undoableId={null} onUndo={() => {}} />
          {gettingStarted ? (
            // The only card here, so its button stays solid.
            <FinishSetupCard hasApplication={hadApplications} outlined={false} />
          ) : (
            <>
              <StartHereFocusCard again={hadApplications} primary={{ label: 'Add application', to: '/applications/new', state: { background: location, returnTo: '/' } }} />
              <TaskCard>
                <NavRow
                  icon={
                    <span className={styles.shareTile} aria-hidden="true">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
                      </svg>
                    </span>
                  }
                  title="Or save jobs from your browser"
                  detail="From LinkedIn or any job site"
                  to="/tools/share-jobs"
                />
              </TaskCard>
            </>
          )}
        </div>
      </div>
      <div className={styles.sideCol}>
        <ThisWeekCard later={[]} now={now} gettingStarted={gettingStarted} />
        {!hadApplications && <HowItWorksCard />}
      </div>
    </div>
  );
}
