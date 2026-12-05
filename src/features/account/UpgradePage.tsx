import { Link, useNavigate } from 'react-router';

import { useAuth } from '@/auth/auth';
import { Skeleton } from '@/components/bits';
import { BackIcon, ChevronIcon } from '@/components/icons';
import { useTitle } from '@/components/useTitle';
import { APP_STORE_URL, CONTACT_EMAIL } from '@/site';
import type { User } from '@/types/auth';
import { CheckIcon, MailIcon, SparklesIcon } from './icons';
import { everyoneHasPro, isPro, planSummary } from './model';
import accountStyles from './account.module.css';
import styles from './Upgrade.module.css';

/*
 * The Nudj Pro paywall, as the app's (adapty/PROMPT.md: band, three benefits, two plans, terms),
 * with the landing page's prices. There's no web checkout yet, so Pro is bought in the app; it works here too.
 * For a Pro account it's the plan page: renewal and how to manage it.
 */

type PlanId = 'quarterly' | 'monthly';
const PLANS: { id: PlanId; name: string; price: string; period: string; line: string; terms: string; ribbon?: string }[] = [
  // $14.99 / 3 = $5.00 a month: 17% less than three monthly payments ($17.97), as on the landing page.
  { id: 'quarterly', name: 'Every 3 months', price: '$14.99', period: '3 months', line: '$5.00 a month', terms: '$14.99 every 3 months. Renews automatically until you cancel.', ribbon: 'SAVE 17%' },
  { id: 'monthly', name: 'Monthly', price: '$5.99', period: 'month', line: 'Cancel anytime', terms: '$5.99 every month. Renews automatically until you cancel.' },
];

export function UpgradePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  useTitle('Nudj Pro');
  // Back where they came from (a limit, Profile), or Profile when opened directly.
  const close = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/profile', { replace: true }));

  if (!user) return <div className={`page ${styles.page}`}><Skeleton height={420} /></div>;
  const limit = user.subscription?.applications_limit ?? null;
  const used = user.subscription?.applications_used ?? 0;
  const pro = isPro(user);

  return (
    <div className={`page ${styles.page}`}>
      <button type="button" className={accountStyles.back} onClick={close}>
        <BackIcon size={18} /> Back
      </button>
      <div className={styles.band}>
        <p className={styles.kicker}>
          <span className={styles.spark}><SparklesIcon size={13} /></span> NUDJ PRO
        </p>
        <h1 className={styles.headline}>{pro ? 'You’re on Nudj Pro' : <>Track every job,<br />prep every interview</>}</h1>
      </div>

      {pro ? (
        <ProPlan user={user} />
      ) : everyoneHasPro(user) ? (
        <div className="card empty">
          <p style={{ margin: '0 0 12px' }}>Every Pro feature is free for everyone right now. There’s nothing to upgrade.</p>
          <Link to="/" className="btn btn-secondary">Back to Today</Link>
        </div>
      ) : (
        <div className={styles.columns}>
          <div className={styles.why}>
            {limit != null && limit > 0 && (
              <div className={styles.usage}>
                <span>
                  You’ve used <strong>{Math.min(used, limit)} of {limit}</strong> free applications
                </span>
                <div className={styles.track} data-full={used >= limit || undefined}>
                  <div className={styles.fill} style={{ width: `${Math.min(1, used / limit) * 100}%` }} />
                </div>
              </div>
            )}
            <Benefits limit={limit} />
          </div>

          <div className={styles.buy}>
            <a className={`btn btn-primary ${styles.cta}`} href={APP_STORE_URL} target="_blank" rel="noreferrer">Get Nudj Pro in the app</a>
            <p className={styles.terms}>Subscribing on the web is coming soon. Pro you get in the app works here too, as soon as you refresh.</p>
            <p className={styles.links}>
              <Link to="/terms-of-use">Terms</Link> · <Link to="/privacy-policy">Privacy</Link>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function Benefits({ limit, done }: { limit: number | null; done?: boolean }) {
  const benefits = [
    ['Unlimited applications', limit && !done ? `Free stops at ${limit}. Track every job you apply for.` : 'Track every job you apply for.'],
    ['Interview prep notes', 'Questions to ask, stories to tell, what to bring.'],
    ['Search insights', 'How far you get, reply times and what works.'],
  ];
  return (
    <ul className={styles.benefits}>
      {benefits.map(([title, line]) => (
        <li key={title}>
          <span className={styles.tick}><CheckIcon /></span>
          <span>
            <strong>{title}</strong>
            <span>{line}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Where a subscription is managed: the store it was bought in, or (Stripe, the web) by email for now. */
function manageLine(store: string | null) {
  if (store === 'app_store') return 'To change or cancel it, go to Subscriptions in your iPhone’s Settings.';
  if (store === 'play_store') return 'To change or cancel it, go to Subscriptions in Google Play.';
  return null;
}

/**
 * Which web plan this is. The API doesn't say, so: from how far off the renewal is
 * (a monthly plan always renews within ~31 days). Store purchases are priced by the store, so no plan is shown.
 */
function webPlan(user: User) {
  const sub = user.subscription;
  if (sub?.store && sub.store !== 'stripe') return null;
  if (!sub?.expires_at || !sub.will_renew) return null;
  const days = (new Date(sub.expires_at).getTime() - Date.now()) / 86_400_000;
  return PLANS.find((p) => p.id === (days > 40 ? 'quarterly' : 'monthly'))!;
}

const PRO_LINKS = [
  { to: '/applications', title: 'Unlimited applications', line: 'Track every job you apply for.' },
  { to: '/tools/interviews', title: 'Interview prep notes', line: 'Questions to ask, stories to tell, what to bring.' },
  { to: '/tools/search', title: 'Search insights', line: 'How far you get, reply times and what works.' },
];

function ProPlan({ user }: { user: User }) {
  const summary = planSummary(user, null);
  const store = user.subscription?.store ?? null;
  const manage = manageLine(store);
  const plan = webPlan(user);
  return (
    <div className={styles.columns}>
      <div className={styles.why}>
        <h2 className="label">Included in your plan</h2>
        <ul className={styles.proLinks}>
          {PRO_LINKS.map((l) => (
            <li key={l.to}>
              <Link to={l.to} className={`card ${styles.proLink}`}>
                <span className={styles.tick}><CheckIcon /></span>
                <span>
                  <strong>{l.title}</strong>
                  <span>{l.line}</span>
                </span>
                <ChevronIcon className={styles.chev} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <div className={styles.side}>
        <div className={`card ${styles.already}`}>
          <div className={styles.planLine}>
            <strong>Nudj Pro</strong>
            {summary.status && <span className={styles.status} data-tone={summary.status.tone}>{summary.status.text}</span>}
          </div>
          {plan && <span className={styles.planPrice}>{plan.name} · {plan.price}</span>}
          {summary.sub && <span className="muted">{summary.sub}</span>}
          {manage ? (
            <span className="muted">{manage}</span>
          ) : (
            <>
              <a className="btn btn-secondary" href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('My Nudj Pro subscription')}`}>
                <MailIcon size={18} /> Email us to change or cancel
              </a>
              <span className={styles.manageNote}>Opens your email app. We’ll sort it out by reply.</span>
            </>
          )}
        </div>
        {/* The price is on the card above: no need to say it twice. */}
        <p className={styles.terms}>Renews automatically until you cancel. Pro stays until the end of the period.</p>
        <p className={styles.links}>
          <Link to="/terms-of-use">Terms</Link> · <Link to="/privacy-policy">Privacy</Link>
        </p>
      </div>
    </div>
  );
}
