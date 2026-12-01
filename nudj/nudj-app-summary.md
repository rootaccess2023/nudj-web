# Nudj: what's built so far

Nudj is a mobile **job-search tracker**. Users log the jobs they apply to, record what happens (interviews, assessments, offers, rejections, follow-ups), and the app tells them what to do next on a "Today" screen (it calls these suggestions **nudges**).

Status: MVP, single developer. Being prepared for TestFlight / App Store (iOS first; iPhone only).

---

## 1. Tech stack and architecture

**Two repos:**

| Repo | Stack | Hosting |
| --- | --- | --- |
| `nudj-expo` (mobile app) | Expo SDK 57, React Native 0.86, React 19, TypeScript, Expo Router (file-based routing), native tabs (`expo-router/unstable-native-tabs`), React Compiler enabled | Built with EAS Build; distributed via ad hoc preview builds and TestFlight |
| `nudj-rails` (backend) | Rails 8.1 API + PostgreSQL, Devise + devise-jwt, ActiveAdmin, Solid Cache/Queue | Railway (one `production` environment only) |

**How they talk:** a JSON REST API under `/api/v1`, authenticated with a Bearer JWT. The app stores the JWT in SecureStore (iOS Keychain / Android Keystore). Every request sends an `X-Time-Zone` header with the device's IANA time zone, so the server knows what "today" means for nudges.

**Environments (app):**
- `.env.development.local` (gitignored): local Rails at `http://127.0.0.1:3000`
- `.env.development`: Railway (fallback for `expo start`)
- `.env.production`: Railway (EAS builds, `eas update`)
- EAS build profiles: `development` (dev client), `preview` (ad hoc internal), `testflight` (store build, auto-submit), `production` (store)

**Design system:** custom, no UI library. Green brand (`#0F7A5A`), light theme only (status bar hard-coded dark; **no dark mode**). Tokens in `src/constants/theme.ts` (colors, spacing, radius, typography, minimum touch target).

---

## 2. Data model (Rails / Postgres)

Public IDs are 8-character **slugs**; numeric IDs are never exposed.

**User**: `email`, `encrypted_password` (blank for Apple/Google-only users), `first_name`, `last_name`, `slug`.
- Has many job applications and social identities (deleting the user deletes both).

**SocialIdentity**: `provider` (`apple` | `google`), `provider_uid` (the provider's `sub`), `provider_email`. Unique on (provider, provider_uid).

**JobApplication**: belongs to a user.
- `company_name`, `job_title`, `stage`, `source`, `job_url`, `applied_at`, `next_action` (free text), `next_action_at` (datetime), `notes`, `archived_at` (soft delete).
- **Stages:** `draft`, `applied`, `assessment`, `interview`, `offer`, `rejected`, `withdrawn`.

**ApplicationEvent** (the timeline): belongs to a job application.
- `event_type`, `title`, `notes`, `occurred_at` (when it happened), `scheduled_at` (future interview time or deadline), `metadata` (JSON, e.g. `{from, to}` stage).
- **Event types:** `application_created`, `application_submitted`, `stage_changed`, `assessment_received`, `interview_scheduled`, `interview_completed`, `follow_up_sent`, `offer_received`, `rejected`, `note_added`, `withdrawn`.

**JwtDenylist**: revoked tokens (logout). **AdminUser**: ActiveAdmin-only login, separate from app users.

**Not in the data model:** contacts/recruiters, companies as their own entity, salary fields, documents (CV, cover letter), tags, reminders/notifications, interview rounds as structured data, user settings/preferences.

---

## 3. API endpoints (all under `/api/v1`)

**Auth**
| Method | Path | What it does |
| --- | --- | --- |
| POST | `/auth/signup` | Email/password signup → `{ user, token }` |
| POST | `/auth/login` | Email/password login → `{ user, token }` |
| DELETE | `/auth/logout` | Revokes the JWT (denylist) |
| GET | `/auth/me` | Current user |
| POST | `/auth/google` | Verifies a Google ID token; signs in or creates the account |
| POST | `/auth/apple` | Verifies an Apple ID token + nonce; signs in or creates the account |
| DELETE | `/auth/account` | Permanently deletes the account (needs re-authentication; see section 4) |

Rate limits: 10 requests / 3 minutes on login, signup, social and account deletion (returns 429 with a user-facing message).

**Job applications**
| Method | Path | What it does |
| --- | --- | --- |
| GET | `/job-applications` | Active applications, sorted by `next_action_at` (soonest first, empty last). `?archived=true` returns archived ones (**the app doesn't use this yet**) |
| POST | `/job-applications` | Create |
| GET | `/job-applications/:slug` | Show |
| PATCH | `/job-applications/:slug` | Edit plain fields (doesn't create timeline events) |
| DELETE | `/job-applications/:slug` | **Archive** (soft delete). Archived apps are read-only (API returns 409 on changes). **No unarchive endpoint.** |
| GET | `/job-applications/:slug/events` | Timeline, oldest first |
| POST | `/job-applications/:slug/updates` | Record a structured update (creates an event **and** changes the application; see section 5) |

**Today / feed**
| Method | Path | What it does |
| --- | --- | --- |
| GET | `/dashboard` | Everything the Today screen needs: `nudges`, `upcoming` (max 5 future interviews/deadlines), `summary` counts |
| GET | `/nudges` | Nudges only (exists, **unused by the app**) |
| GET | `/activity` | Latest 50 events across all the user's applications (archived included), newest first. **No pagination.** |

Errors are `{ error, code?, errors? }`; field validation errors map onto form fields in the app.

---

## 4. Authentication (fully implemented)

- **Email + password** signup (first name, last name, email, password ≥ 8 chars, confirmation) and login. Client-side validation plus server field errors shown under the inputs.
- **Sign in with Apple** (iOS only, when the device supports it). Uses a SHA-256 nonce; Rails verifies the token signature, issuer, audience, expiry and nonce. The name is captured on first authorization.
- **Sign in with Google** (native account picker via `@react-native-google-signin/google-signin`). Rails verifies the ID token against allowed client IDs. The Google session isn't kept on the device.
- Social buttons appear on both Login and Signup (same flow signs in or signs up).
- **No account linking:** if an Apple/Google email matches an existing Nudj account, the server returns 409 and the app says "X already has a Nudj account. Log in with <existing method>." Accounts are never merged.
- **Sessions:** JWT valid 30 days, stored in SecureStore. On launch the app checks the stored token against `/auth/me`:
  - valid → straight into the app
  - rejected (401) → back to login
  - server unreachable → "Couldn't connect to Nudj" screen with Retry / Log out (doesn't wrongly log the user out when offline)
- Any 401 mid-session signs the user out automatically.
- **Logout:** revokes the token server-side (best effort) and clears it locally.
- **Account deletion** (App Store requirement) from Profile:
  - Apple users must re-confirm with Sign in with Apple; Rails then revokes their Apple tokens.
  - Password users must enter their password.
  - Google-only users: confirm and delete.
  - Deletes the user, all applications and events.

**Not implemented:** forgot/reset password (no email sending set up at all), email verification, changing email/password/name, setting a password for social-only users, linking a second sign-in method, biometric unlock, multi-device session management.

---

## 5. Structured updates: the core mechanic

Instead of editing the stage directly, users "Add update" and pick what happened. Each update writes a timeline event **and** applies a rule to the application:

| Update | Fields | Effect on the application |
| --- | --- | --- |
| Interview scheduled | date+time (required), notes | Stage → Interview; next action = "Prepare for interview" at that time |
| Interview completed | notes ("How did it go?") | Clears the "Prepare for interview" next action |
| Assessment received | deadline (optional), notes | Stage → Assessment; if there's a deadline, next action = "Complete assessment" |
| Follow-up sent | when sent (defaults to now), notes | Clears a follow-up next action |
| Offer received | response deadline (optional), notes | Stage → Offer; next action = "Review offer" |
| Change stage | new stage (required), notes | Sets the stage. Moving to Applied records `applied_at` if empty; Rejected/Withdrawn clears the next action |
| Add note | note (required) | Timeline only |
| Rejected | notes | Stage → Rejected; clears the next action |
| Withdraw | notes | Stage → Withdrawn; clears the next action |

Notes max 5,000 characters. A deep link can preselect the update type (used by follow-up nudges).

---

## 6. Nudges: the "what to do next" engine (server-side)

Computed on every request from applications and their events (nothing is stored; there are no push notifications). Only active, non-rejected, non-withdrawn applications count. Ranked:

1. **Next action overdue** ("Was due 3 days ago")
2. **Next action due today**
3. **Interview within 24h** (not yet marked completed), **assessment due within 24h**, **offer deadline within 3 days**
4. **Next action in the next 3 days**
5. **Follow-up suggestions:**
   - Applied 7+ days ago, no next action set, no follow-up in the last 7 days → "Consider following up"
   - Interview completed in the last 3 days with no follow-up since → "Send a follow-up"

De-duplicated per application per task (e.g. an interview nudge and its auto-set "Prepare for interview" next action show once). Each nudge either opens the application or opens Add update (follow-up nudges preselect "Follow-up sent"). Dates are phrased in the device's locale and time zone.

---

## 7. Screens (Expo Router, `src/app/`)

Signed-out users can only reach the auth screens; signed-in users can only reach the app (route guards via `Stack.Protected`). The splash screen stays up until the stored session is checked.

### Auth group
- **Login** (`(auth)/login`): Apple/Google buttons, "or", email + password, link to Signup.
- **Signup** (`(auth)/signup`): Apple/Google buttons, first/last name, email, password, confirm, link to Login.

### Tabs (native iOS/Android tab bar)
1. **Today** (`(tabs)/index`)
   - Greeting by time of day + first name; today's date.
   - "Things that need your attention": nudge cards (overdue ones highlighted), or "You're all caught up".
   - "Coming up": next 5 scheduled interviews/deadlines (tap → application).
   - "Your search": counts of Active / Interviews / Offers.
   - Empty state for new users with an "Add application" button.
2. **Applications** (`(tabs)/applications`)
   - List of active applications as cards (company, job title, stage badge, next action with overdue highlight).
   - Filter chips: All / Draft / Applied / Interview / Offer (client-side). **No chip for Assessment, Rejected or Withdrawn**, even though those stages exist.
   - "+" button → New application. Pull to refresh.
   - **No search, no sorting options, no archived list.**
3. **Activity** (`(tabs)/activity`)
   - Feed of the latest 50 events across all applications, grouped by day ("Today", "Yesterday", "Thu 8 Oct"), with company, title, scheduled time and notes. Tap → application.
4. **Profile** (`(tabs)/profile`)
   - Avatar initials, name, email (read-only), Log out, Delete account, app version.
   - **No settings, no editing, no notification preferences, no stats.**

### Pushed screens
- **New application** (`applications/new`): company*, job title*, stage*, source, job link (auto-adds https://), applied date (can't be in the future), next action + date/time, notes.
- **Application detail** (`applications/[slug]`)
  - Header: company, job title, stage badge.
  - Next action card (overdue in orange) or a prompt to add one.
  - "Add update" button.
  - Overview: applied date, source, job link (opens in an in-app browser), notes.
  - Timeline of events.
  - Edit and Archive buttons (archive asks for confirmation).
  - Archived applications show a read-only banner.
  - 404 → "Application not found" state.
- **Edit application** (`applications/[slug]/edit`): same form without stage. A note explains that stage changes go through Add update so they're recorded in the timeline.
- **Add update** (`applications/[slug]/update`): step 1 "What happened?" picker (9 types); step 2 shows only the fields that type needs.

---

## 8. Shared components and app infrastructure

**Components (`src/components/`):** `Screen` (scrollable page with title, subtitle, header accessory, pull-to-refresh), `AuthScreen`, `Button` (primary/secondary/danger, loading), `TextField` (labels, errors, password toggle), `DateField` (date or date+time picker), `FieldLabel`/`FieldError`, `FormError`, `Card`/`Section`/`Chip` (`ui.tsx`), `StageBadge`, `JobApplicationCard`, `JobApplicationForm` (shared by New/Edit), `NudgeCard`, `Timeline`/`TimelineItem`, `LoadingState`/`ErrorState`/`EmptyState`, `ConnectionError`, `SocialAuth`, `DeleteAccount`.

**Data loading:** a small custom `useResource` hook, not React Query.
- Loads when the screen gains focus. Later focus events reload only if a create/edit/update happened or the data is more than a minute old.
- Pull to refresh on every list.
- A failed refresh keeps the last data and shows "Couldn't refresh."
- 401 → sign out.
- **No offline cache or persistence:** data is lost when the app restarts, and nothing works offline.

**Networking:** one `apiRequest` helper with a 15-second timeout and friendly messages for offline, timeout, 5xx, 404, malformed responses and rate limits.

**Accessibility:** labels and roles on cards, rows and buttons; 44pt minimum touch targets.

---

## 9. Admin (ActiveAdmin at `/admin` on Rails)

- Manage **Users**: list, filter by email/name/social provider, show sign-in methods, social identities and application count, edit name/email, delete. A warning says deleting here doesn't revoke Apple tokens.
- Manage **AdminUsers**.
- **Dashboard is the default blank ActiveAdmin page.** Job applications and events aren't registered in the admin (you can't browse them).

---

## 10. Quality and tooling

- **Rails:** 21 test files (models, services, integration tests for auth, social auth, account deletion, rate limits, job applications, updates, nudges, dashboard, activity, query counts).
- **Expo app:** **no automated tests.** ESLint (`expo lint`) and TypeScript strict checks only.
- **Rails CI** (GitHub Actions): Brakeman, bundler-audit, importmap audit, RuboCop, tests. Dependabot enabled.
- **Expo app:** no CI. Neither repo has crash reporting (e.g. Sentry), analytics or feature flags.
- No OTA update channels configured (`eas update` isn't set up with channels).

---

## 11. Not built yet (gaps and ideas, for planning)

**Account and auth**
- Forgot/reset password (needs transactional email, e.g. Postmark or Resend)
- Edit profile (name, email), change password, set a password for social-only accounts
- Email verification

**Core tracking**
- Archived applications screen and unarchive (API supports listing; no restore endpoint)
- Search applications; sort options; filter chips for Assessment/Rejected/Withdrawn
- Hard-delete an application; edit or delete a timeline event (events are append-only today)
- Contacts/recruiters per application
- Salary / compensation fields; location / remote; job description snapshot
- Attachments (CV and cover-letter versions used)
- Import a job from a URL (auto-fill company and title), or a share extension from LinkedIn / browser
- Bulk actions; duplicating an application

**Nudges and engagement**
- **Push notifications / local reminders** for overdue next actions, interviews and deadlines (nothing notifies the user outside the app today)
- Calendar integration (add interviews to the device calendar)
- Configurable nudge rules (e.g. follow-up after N days); snooze or dismiss a nudge
- Weekly summary / streaks / goals (e.g. "apply to 5 jobs this week")

**Insights**
- Stats: funnel (applied → interview → offer), response rates, time in each stage, by source
- Activity feed pagination / infinite scroll

**Platform and polish**
- Dark mode
- Offline cache (e.g. React Query with persistence) and optimistic updates
- iPad layout (currently iPhone-only), web
- Onboarding flow for first-time users
- Home-screen widget for Today
- Localization (English only; dates already follow the device locale)

**Ops**
- Crash reporting and analytics
- App tests (unit tests for utils such as nudge phrasing and date helpers; component tests for forms)
- Staging backend environment (only production exists on Railway)
- Admin dashboard with real metrics; job applications in the admin
- Privacy policy / terms pages (needed for App Store listing)
