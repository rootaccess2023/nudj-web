# Deploying nudj-web

The site is static (Vite builds it into `dist/`) and is hosted on Vercel.
Every push to `main` deploys to the live site; every pull request gets its own preview link.

## What's already set up in the repo

- `vercel.json`
  - Any path (like `/privacy-policy`) loads the app, so links opened directly work.
  - Files in `/assets/` are cached for a year; their names change on every build.
  - Basic security headers.
- `.github/workflows/ci.yml`: typecheck, lint and build on every push to `main` and every pull request.
- `.nvmrc` and `engines` in `package.json`: Node 22.

## One-time setup

### 1. Create the project on Vercel

1. Sign in at vercel.com with your GitHub account (the free Hobby plan is enough).
2. Click **Add New… → Project** and import `rootaccess2023/nudj-web`.
   If it isn't listed, choose **Adjust GitHub App Permissions** and give Vercel access to that repo.
3. Vercel detects **Vite**. Leave the build settings as they are:
   build command `npm run build`, output directory `dist`.
4. Under **Environment Variables**, add `VITE_SITE_URL`: your address with no trailing slash, e.g. `https://nudj.app`.
   Add `VITE_API_URL` too: the nudj-rails address, e.g. `https://api.nudj.app` (see *The web app and nudj-rails* below).
5. Click **Deploy**. You get a `*.vercel.app` link in about a minute. Check that `/privacy-policy` and `/terms-of-use` open.

### 2. Connect your domain

1. In the project, open **Settings → Domains** and add your domain (e.g. `nudj.app`). Add `www.nudj.app` too,
   and set it to redirect to `nudj.app`.
2. Vercel shows the DNS records to create. Add exactly those at your domain registrar (usually an `A` record
   for `nudj.app` and a `CNAME` for `www`).
3. Wait for Vercel to show **Valid Configuration**. HTTPS is set up automatically.

### 3. If the domain isn't nudj.app

Change it in `public/robots.txt`, `public/sitemap.xml` and the `VITE_SITE_URL` variable on Vercel.

## The web app and nudj-rails

Signed in, the site is the web app: Today, Applications, Messages, Tools and Profile, as in the phone app. It talks to nudj-rails at `VITE_API_URL`, the same `/api/v1` API the phone app uses.

What nudj-rails needs:

- **CORS** for the site's origins (`https://nudj.app`, plus Vercel preview links if you want to test on them):
  methods `GET, POST, PATCH, DELETE`, request headers `Authorization, Content-Type, Accept, X-Time-Zone`.
  No cookies are sent, so credentials can stay off.
- **Tokens:** the site logs in with `POST /api/v1/auth/login` (and `signup`) and sends the returned token as
  `Authorization: Bearer …`, as the app does. It keeps the token in `localStorage`. An httpOnly cookie would be safer
  against XSS but needs cookie auth and CSRF protection in nudj-rails; worth doing before the web app grows.
- **Password reset emails** should link to `https://nudj.app/password/reset?token=…`
  (`reset_password_token` works too) when the reset was asked for on the web.
- **Drafts** (`POST …/draft`) can take a while: the site waits up to 45 seconds, so keep proxy and server timeouts above that.
- **Not yet on the web:**
  - Sign in with Apple and Google. Those need the Apple JS and Google Identity Services web client IDs, and nudj-rails
    accepting them. Until then, accounts made with Apple or Google can't log in on the web, and adding a password
    (which asks Apple or Google to confirm it's you) points to the app.
  - Buying Pro. There's no web checkout (Stripe) yet: the Upgrade page sends people to the app. Pro bought there works on the web.

Endpoints used so far: `auth/{login,signup,logout,me,password,password-reset,email,account}`, `dashboard`, `job-applications`
(and their `updates`/`events`/`messages`/`draft`), `job-imports` (reading a pasted job-post link), `nudges`, `nudge-dismissals`, `weekly_goal`, `search-insights`, `tidy-up`, `ghosted`, `interviews` (and `…/prep`), `preps`.

## Before you announce it

- [ ] `CONTACT_EMAIL` in `src/site.ts` is an address you read.
- [x] `APP_STORE_URL` in `src/pages/Landing.tsx` is the real App Store link.
- [ ] `src/assets/landing/icons/qr.svg` encodes `DOWNLOAD_URL` (the App Store link). Scan it with a phone to check.
- [ ] The Privacy Policy and Terms have been reviewed.
- [ ] Paste the address into LinkedIn or WhatsApp and check that the preview shows the image.
- [ ] Add the Privacy Policy URL (`/privacy-policy`) and the support URL in App Store Connect.
