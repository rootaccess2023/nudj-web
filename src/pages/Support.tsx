import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import { Mark } from '@/components/Mark';
import { CONTACT_EMAIL } from '@/site';
import legal from './Legal.module.css';
import styles from './Support.module.css';

/*
 * Support: common questions, linked from the app (Profile › Help & support) and the App Store
 * listing. Written from what the app does on nudj-v5 (Dec 2026): when a screen, setting or plan
 * changes, change the answer here too. The API's /support redirects here.
 */

type Question = { id: string; q: string; a: ReactNode };
type Topic = { id: string; title: string; questions: Question[] };

const Email = () => <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
/** Where something is in the app, e.g. Profile › Account. */
const Path = ({ children }: { children: ReactNode }) => <span className={styles.path}>{children}</span>;

const TOPICS: Topic[] = [
  { id: 'signing-in', title: 'Signing in', questions: [
    { id: 'forgot-password', q: 'I forgot my password', a: (<>
      <p>On the log in screen, tap <Path>Forgot password?</Path> and enter the email you signed up with. We’ll send a link
        to choose a new password. It works for 2 hours, and opens in the Nudj app if it’s on your phone.</p>
      <p>Choosing a new password signs you out of Nudj on your other devices. No email? Check your spam folder, then ask for
        another link.</p>
      <p>If you signed up with Apple or Google, you don’t have a password: use the same button again.</p>
    </>) },
    { id: 'already-registered', q: '“This email is already registered”', a: (<>
      <p>Your email already has a Nudj account that signs in another way: with a password, Apple or Google. The message says
        which one. Sign in that way and everything is there.</p>
    </>) },
    { id: 'add-password', q: 'I signed up with Apple or Google. Can I use a password too?', a: (<>
      <p>Yes. Go to <Path>Profile › Account › Add a password</Path> and confirm with Apple or Google. You can then log in
        with your email and password as well, and change your email. Apple or Google keeps working.</p>
    </>) },
    { id: 'change-email', q: 'How do I change my email?', a: (<>
      <p>Go to <Path>Profile › Account › Email</Path>, enter the new address and your password. We send a link to the new
        address, and it changes once you open it. Until then you keep logging in with the old one, and you can cancel the
        change.</p>
      <p>Signed up with Apple or Google? Add a password first (see above).</p>
    </>) },
  ] },
  { id: 'applications', title: 'Adding applications', questions: [
    { id: 'add', q: 'How do I add an application?', a: (<>
      <p>Tap <Path>+</Path> and choose:</p>
      <ul>
        <li><strong>Paste a job link:</strong> Nudj fills in the details from the job page.</li>
        <li><strong>Add it yourself:</strong> type the company and the role.</li>
        <li><strong>Share jobs to Nudj:</strong> add jobs straight from LinkedIn or your browser (below).</li>
      </ul>
    </>) },
    { id: 'share', q: 'How do I share a job from LinkedIn or my browser?', a: (<>
      <p>Open the job, tap <Path>Share</Path> and choose Nudj. On LinkedIn for iPhone, Share is behind <Path>⋯</Path>. It
        works from LinkedIn, Indeed, your browser and most careers sites (Greenhouse, Lever, Workday and others).</p>
      <p>To keep Nudj at the front of the share sheet:</p>
      <ul>
        <li><strong>iPhone:</strong> scroll the row of apps to the end, tap More, then Edit, add Nudj to Favorites and drag
          it to the top.</li>
        <li><strong>Android:</strong> touch and hold Nudj in the share sheet and tap Pin.</li>
      </ul>
      <p>There’s a step-by-step guide in the app: <Path>Tools › Share jobs to Nudj</Path>.</p>
    </>) },
    { id: 'empty-details', q: 'The job’s details stayed empty', a: (<>
      <p>Some sites don’t let Nudj open the page, and some apps (like Glassdoor and SEEK) share only the link. Open the job
        in your browser and share it from there. On iPhone, Safari gives the most details. You can always fill in the
        details yourself.</p>
      <p>Nudj needs a link to the job, so it can’t read a screenshot, a PDF or text without a link.</p>
    </>) },
    { id: 'closed', q: 'Where did a rejected application go?', a: (<>
      <p>Rejected and withdrawn applications move to <Path>Closed</Path>. Tap one to log an update if they get back to you.
        Applications you archive are in the archive, where you can restore them.</p>
    </>) },
  ] },
  { id: 'reminders', title: 'Reminders and follow-ups', questions: [
    { id: 'no-reminders', q: 'I’m not getting reminders', a: (<>
      <ul>
        <li>Check that notifications are on for Nudj in your phone’s Settings. If they’re off, Profile shows
          <Path> Open Settings</Path>.</li>
        <li>Check <Path>Profile › Reminders &amp; calendar</Path>: the daily reminder must be on, with the things you want
          reminding about.</li>
        <li>Nudj sends at most one reminder a day, and only when something needs you. With nothing due, there’s no
          reminder.</li>
        <li>Reminders stop on a phone you’ve signed out of, until you sign back in.</li>
      </ul>
    </>) },
    { id: 'reminder-settings', q: 'How do I change when reminders come?', a: (<>
      <p>In <Path>Profile › Reminders &amp; calendar › Daily reminder</Path>, choose the time (any hour from 6 AM to
        10 PM) and what it covers: follow-ups, interviews and deadlines (the day before and on the day), and applications
        gone quiet.</p>
      <p>There’s also a weekly recap on Sunday evenings, and, if you set a weekly goal, a Friday check-in when you’re
        behind. Both can be turned off in Profile.</p>
    </>) },
    { id: 'follow-ups', q: 'When does Nudj suggest a follow-up?', a: (<>
      <p>A week after you apply, if you haven’t followed up in the last week, and within a few days of an interview.</p>
    </>) },
    { id: 'gone-quiet', q: 'What does “gone quiet” mean?', a: (<>
      <p>An application with no news for 3 weeks. Nudj asks what to do: follow up, keep waiting (it asks again in 3 weeks)
        or close it, which moves it to your archive.</p>
    </>) },
  ] },
  { id: 'calendar', title: 'Calendar sync', questions: [
    { id: 'calendar-what', q: 'What does calendar sync do?', a: (<>
      <p>It keeps your upcoming interviews and deadlines in a calendar called Nudj on your phone, with a reminder an hour
        before interviews and the day before deadlines. When something moves, is cancelled or done in Nudj, your calendar
        changes too. Turn it on in <Path>Profile › Reminders &amp; calendar</Path>.</p>
      <p>On iPhone the Nudj calendar is in iCloud when you use it, so it shows on your other Apple devices. On Android it
        stays on the phone.</p>
    </>) },
    { id: 'calendar-access', q: 'Why does Nudj need full access to my calendar?', a: (<>
      <p>To move and remove the events it added. Nudj only ever touches its own calendar: it never reads or changes your
        other events.</p>
    </>) },
    { id: 'calendar-off', q: 'It says calendar access is off', a: (<>
      <p>Access was turned off in your phone’s Settings. Tap <Path>Calendar sync</Path> in Profile and choose
        <Path> Open Settings</Path> to allow it again, or turn sync off.</p>
    </>) },
    { id: 'calendar-remove', q: 'How do I remove the Nudj calendar?', a: (<>
      <p>Turn calendar sync off in Profile. The Nudj calendar is removed from your phone, and nothing changes in Nudj.
        Signing out removes it too.</p>
    </>) },
  ] },
  { id: 'messages-prep', title: 'Messages and interview prep', questions: [
    { id: 'write-message', q: 'How does Write a message work?', a: (<>
      <p>Nudj writes thank-yous, follow-ups and replies from what you’ve logged on the application. You edit the draft and
        send it yourself, then mark it sent. Drafts are written by OpenAI with the application’s details, so leave out
        anything private. Writing needs a connection, and there’s a daily limit.</p>
      <p>Prefer your own words? Choose <Path>Write it yourself</Path>.</p>
    </>) },
    { id: 'prep', q: 'What’s interview prep?', a: (<>
      <p>Each interview gets a checklist and notes: questions to ask, stories to tell and what to bring. For a later round
        you can reuse an earlier round’s questions and stories. If an interview is cancelled your prep is kept, and moves
        with it if it’s rescheduled.</p>
    </>) },
  ] },
  { id: 'pro', title: 'Nudj Pro', questions: [
    { id: 'pro-what', q: 'What do I get with Nudj Pro?', a: (<>
      <p>Pro removes the free plan’s limits and includes everything Nudj does, like unlimited applications, interview prep
        notes, your full search insights and written messages. <Path>Profile › Your plan</Path> shows what your plan
        includes.</p>
    </>) },
    { id: 'cancel', q: 'How do I cancel or change my subscription?', a: (<>
      <p>Go to <Path>Profile › Your plan › Manage subscription</Path>, or manage it in your App Store or Google Play
        account. Pro stays on until the end of the period you’ve paid for.</p>
      <p>Deleting your Nudj account doesn’t cancel the subscription: cancel it first.</p>
    </>) },
    { id: 'restore', q: 'I have Pro but the app doesn’t show it', a: (<>
      <p>Go to <Path>Profile › Your plan › Restore purchases</Path>, signed in to the same Apple ID or Google account
        you bought it with. Still missing? Email us with the date you bought it.</p>
    </>) },
    { id: 'pro-ends', q: 'What happens when Pro ends?', a: (<>
      <p>Everything you’ve added stays. If you have more applications than the free plan holds, you can keep using them
        all; to add new ones, archive some you’re done with or renew Pro.</p>
    </>) },
  ] },
  { id: 'account', title: 'Your account and data', questions: [
    { id: 'delete', q: 'How do I delete my account?', a: (<>
      <p>Tap <Path>Delete account</Path> at the bottom of Profile, then confirm with your password, Apple or Google. Your
        account and all your applications are deleted straight away, and this can’t be undone.</p>
      <p>Can’t use the app? Email <Email /> from your account’s address with the subject “Delete my account”.</p>
    </>) },
    { id: 'export', q: 'Can I download my data?', a: (<>
      <p>Not from the app yet. Email <Email /> from your account’s address and we’ll help.</p>
    </>) },
    { id: 'sign-out', q: 'What happens when I sign out?', a: (<>
      <p>Your applications stay saved to your account. On that phone, reminders stop and the Nudj calendar is removed until
        you sign back in.</p>
    </>) },
    { id: 'offline', q: 'Does Nudj work offline?', a: (<>
      <p>Partly. You can see what Nudj last synced, and some changes, like ticking things off and prep notes, are saved
        on your phone and sync when you’re back online. Others need a connection, and say so.</p>
    </>) },
  ] },
];

/** The topic whose heading was last scrolled past, for the contents' highlight. */
function useCurrentTopic(ids: string[]) {
  const [current, setCurrent] = useState(ids[0]);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setCurrent(visible[0].target.id);
      },
      { rootMargin: '-80px 0px -70% 0px' },
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [ids]);
  return current;
}

export function SupportPage() {
  const [ids] = useState(() => TOPICS.map((t) => t.id));
  const current = useCurrentTopic(ids);

  useEffect(() => {
    document.title = 'Support · Nudj';
    // A link to one question (/support#forgot-password) lands on it; otherwise the top.
    const target = window.location.hash && document.getElementById(window.location.hash.slice(1));
    if (target) target.scrollIntoView();
    else window.scrollTo(0, 0);
  }, []);

  const contents = (
    <ol className={legal.tocList}>
      {TOPICS.map((t, i) => (
        <li key={t.id}>
          <a href={`#${t.id}`} aria-current={current === t.id ? 'location' : undefined}>
            <span className={legal.tocNum}>{i + 1}</span>
            {t.title}
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className={legal.page}>
      <header className={legal.top}>
        <div className={legal.topInner}>
          <Link to="/" className={legal.brand} aria-label="Nudj home"><Mark /><span>nudj</span></Link>
          <Link to="/" className={legal.back}>← Back to home</Link>
        </div>
      </header>

      <section className={legal.hero}>
        <div className={legal.heroInner}>
          <p className={legal.eyebrow}>Support</p>
          <h1>How can we help?</h1>
          <p className={legal.intro}>
            Answers to what people ask most. Can’t find yours? Write to us: we usually reply within a day, often sooner.
          </p>
          <div className={styles.contactTop}>
            <a className={styles.primary} href={`mailto:${CONTACT_EMAIL}`}>Email {CONTACT_EMAIL}</a>
          </div>
        </div>
      </section>

      <div className={legal.layout}>
        <aside className={legal.toc} aria-label="Topics">
          <p className={legal.tocTitle}>Topics</p>
          {contents}
        </aside>

        <main className={legal.main}>
          {/* Phones: the topics sit above the questions, folded. */}
          <details className={legal.tocMobile}>
            <summary>Topics</summary>
            {contents}
          </details>

          {TOPICS.map((t, i) => (
            <section key={t.id} id={t.id} className={legal.section}>
              <h2><span className={legal.num}>{i + 1}.</span> {t.title}</h2>
              {t.questions.map((question) => (
                <div key={question.id} id={question.id} className={styles.q}>
                  <h3>{question.q}</h3>
                  {question.a}
                </div>
              ))}
            </section>
          ))}

          <div className={legal.contact}>
            <div>
              <h2>Still stuck?</h2>
              <p>Write to us and a real person will reply. In the app you can also use <strong>Profile › Send feedback</strong>.</p>
            </div>
            <a className={legal.contactBtn} href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          </div>

          <p className={legal.related}>
            See also our <Link to="/privacy-policy">Privacy Policy</Link> and <Link to="/terms-of-use">Terms of Use</Link>.
          </p>
        </main>
      </div>

      <footer className={legal.foot}>
        <div className={legal.footInner}>
          <span>© 2026 Nudj</span>
          <Link to="/support">Support</Link>
          <Link to="/privacy-policy">Privacy Policy</Link>
          <Link to="/terms-of-use">Terms of Use</Link>
          <a href={`mailto:${CONTACT_EMAIL}`}>Contact</a>
        </div>
      </footer>
    </div>
  );
}
