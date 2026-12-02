import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router';

import { Mark } from '@/components/Mark';
import { CONTACT_EMAIL, LEGAL_UPDATED } from '@/site';
import styles from './Legal.module.css';

/*
 * Privacy Policy and Terms. Written from what the app and API do on main (Dec 2026):
 * update them when a new service, data type or plan is added.
 * TODO(launch): have both reviewed for the countries you sell in.
 */

const Email = () => <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} · Nudj`;
    window.scrollTo(0, 0);
  }, [title]);

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <div className={styles.topInner}>
          <Link to="/" className={styles.brand} aria-label="Nudj home"><Mark /><span>nudj</span></Link>
          <Link to="/" className={styles.back}>← Back to home</Link>
        </div>
      </header>
      <main className={styles.main}>
        <h1>{title}</h1>
        <p className={styles.updated}>Last updated {LEGAL_UPDATED}</p>
        {children}
      </main>
      <footer className={styles.foot}>
        <span>© 2026 Nudj</span>
        <Link to="/privacy">Privacy Policy</Link>
        <Link to="/terms">Terms of Use</Link>
        <a href={`mailto:${CONTACT_EMAIL}`}>Contact</a>
      </footer>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        Nudj helps you keep track of your job applications. This policy explains what information Nudj collects, why, who it
        is shared with and the choices you have. Nudj is made by Paulo Oliver (“we”, “us”). Questions go to <Email />.
      </p>
      <p><strong>The short version:</strong> we use your information to run Nudj for you. We don’t sell it, we don’t show ads,
        and you can delete your account and its data from the app at any time.</p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Your account:</strong> your name, email address and password (stored only as a secure hash). If you sign in
          with Apple or Google, we receive your name, your email address (or Apple’s private relay address) and an account
          identifier from them.</li>
        <li><strong>What you add:</strong> your job applications and everything on them: company, role, location, links, the
          job post, stages, dates, interviews, prep checklists and notes, and the messages you draft.</li>
        <li><strong>Your settings:</strong> your weekly goal, reminder time, time zone, notification choices and how your search is going.</li>
        <li><strong>Your device:</strong> a push notification token, so we can send the reminders you ask for, and the app version.</li>
        <li><strong>How the app is used:</strong> events such as “application added” or “paywall viewed”, linked to a random
          account ID, never your name or email. We use them to see which parts of Nudj help and which need work.</li>
        <li><strong>Crash reports:</strong> technical details when something goes wrong, so we can fix it.</li>
        <li><strong>Your plan:</strong> whether you have Nudj Pro and when it renews. Payment is handled by Apple or Google:
          we never see your card details.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To run Nudj: store your applications, plan your next steps, and send the reminders and emails you ask for
          (for example, password resets).</li>
        <li>To read a job post you share or paste: Nudj opens that link to fill in the company, role and location.</li>
        <li>To draft messages when you ask: see “Message drafts” below.</li>
        <li>To provide Nudj Pro and check your subscription.</li>
        <li>To fix bugs, prevent abuse and improve the app.</li>
      </ul>

      <h2>Message drafts</h2>
      <p>
        When you ask Nudj to draft a message, the details it needs (the application’s company, role, stage and dates, and
        anything you type in for that message) are sent to OpenAI, which writes the draft. Under OpenAI’s terms for its API,
        that information isn’t used to train their models. Nudj never sends a message for you: you copy it or open it in
        your own mail app.
      </p>

      <h2>Your calendar</h2>
      <p>
        If you turn on Calendar sync, Nudj adds your interviews and deadlines to a separate “Nudj” calendar on your phone. It
        needs calendar access to do that, but it doesn’t read or change your other events. Turn it off in Profile at any time.
      </p>

      <h2>Who we share it with</h2>
      <p>We share information only with the services that help us run Nudj, and only what each one needs:</p>
      <ul>
        <li><strong>OpenAI:</strong> writing message drafts.</li>
        <li><strong>Adapty:</strong> managing Nudj Pro subscriptions.</li>
        <li><strong>Apple and Google:</strong> sign-in, purchases and push notifications.</li>
        <li><strong>Expo:</strong> delivering push notifications.</li>
        <li><strong>Mixpanel:</strong> usage analytics.</li>
        <li><strong>Sentry:</strong> crash reports.</li>
        <li><strong>Resend:</strong> sending account emails.</li>
        <li><strong>Our hosting provider:</strong> storing the data that runs Nudj.</li>
      </ul>
      <p>
        These services may process information outside your country. We may also share information if the law requires it, or
        to protect Nudj and the people who use it. We don’t sell your information or share it for advertising.
      </p>

      <h2>How long we keep it</h2>
      <p>
        We keep your information while you have an account. When you delete your account in the app (Profile → Delete
        account), we delete your account and everything in it, and ask Adapty to delete your subscription profile. We keep an
        anonymous record of the deletion (when, why if you tell us, and how many applications you had) that can’t be linked
        back to you. Backups and service logs are cleared on their normal cycle.
      </p>

      <h2>Your choices and rights</h2>
      <ul>
        <li>See and edit your information in the app.</li>
        <li>Delete your account and its data from Profile.</li>
        <li>Turn notifications, Calendar sync and each reminder on or off.</li>
        <li>Ask us for a copy of your information, or to correct or delete it, at <Email />.</li>
      </ul>
      <p>Depending on where you live, you may have other rights, such as objecting to some uses or complaining to your data
        protection authority. Write to us and we’ll help.</p>

      <h2>Security</h2>
      <p>Your information travels over encrypted connections, passwords are hashed, and the app keeps your sign-in in your
        phone’s secure storage. No system is perfect, but we work to keep your information safe.</p>

      <h2>Children</h2>
      <p>Nudj is for people looking for work and isn’t meant for anyone under 16. If you think a child has given us
        information, contact us and we’ll delete it.</p>

      <h2>Changes</h2>
      <p>If we change this policy, we’ll update the date at the top. For important changes we’ll tell you in the app or by email.</p>

      <h2>Contact</h2>
      <p>Questions or requests: <Email />.</p>
    </LegalPage>
  );
}

export function TermsPage() {
  return (
    <LegalPage title="Terms of Use">
      <p>
        These terms cover your use of the Nudj app and website. By using Nudj you agree to them. Nudj is made by Paulo
        Oliver (“we”, “us”). Questions go to <Email />.
      </p>

      <h2>Your account</h2>
      <p>You need an account to use Nudj. Keep your sign-in details safe and let us know if you think someone else has used
        your account. You must be at least 16.</p>

      <h2>Your content</h2>
      <p>
        What you add to Nudj (applications, notes, messages) stays yours. You give us permission to store and process it only
        to run Nudj for you, as described in the <Link to="/privacy">Privacy Policy</Link>.
      </p>

      <h2>Message drafts</h2>
      <p>
        Nudj can draft messages for you. Drafts are suggestions: read them before you send them, because they can be wrong
        or miss something. Nudj never sends messages for you, and you’re responsible for what you send.
      </p>

      <h2>Free plan and Nudj Pro</h2>
      <ul>
        <li>The free plan includes up to 50 active applications and a limited number of message drafts each month. Archived
          applications don’t count toward the limit.</li>
        <li>Nudj Pro is a subscription bought through the App Store (or Google Play, when available). It renews automatically
          at the end of each period unless you cancel at least 24 hours before it renews.</li>
        <li>Manage or cancel your subscription in your App Store or Google Play account settings. Deleting the app or your
          Nudj account doesn’t cancel it.</li>
        <li>Refunds are handled by Apple or Google under their policies.</li>
        <li>We may change prices or what each plan includes. A price change applies from your next renewal, and the store
          will tell you before it does.</li>
      </ul>

      <h2>Fair use</h2>
      <p>Don’t misuse Nudj: no breaking the law with it, interfering with how it works, getting into other people’s accounts,
        scraping it, or sending automated requests to it. We may suspend or close accounts that do.</p>

      <h2>No guarantees</h2>
      <p>
        Nudj helps you organise your job search; it can’t promise a job, an interview or a reply. We work to keep Nudj running
        and accurate, but it’s provided “as is”, and reminders, drafts or job details may sometimes be late, missing or wrong.
      </p>

      <h2>Liability</h2>
      <p>
        To the extent the law allows, we aren’t liable for indirect or consequential losses (such as a missed opportunity),
        and our total liability is limited to what you paid us for Nudj in the 12 months before the claim. Nothing in these
        terms limits rights you have under consumer law that can’t be excluded.
      </p>

      <h2>Ending your use</h2>
      <p>You can stop using Nudj and delete your account at any time in the app. We may stop offering Nudj, or parts of it;
        if we do, we’ll give you notice where we can.</p>

      <h2>Changes</h2>
      <p>We may update these terms. We’ll change the date at the top, and tell you about important changes in the app or by
        email. If you keep using Nudj after that, the new terms apply.</p>

      <h2>Apple</h2>
      <p>
        If you use Nudj on iPhone, Apple’s Standard Licensed Application End User License Agreement also applies. Apple isn’t
        responsible for Nudj or for supporting it.
      </p>

      <h2>Contact</h2>
      <p>Questions about these terms: <Email />.</p>
    </LegalPage>
  );
}
