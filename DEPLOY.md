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
4. Under **Environment Variables** (Production, and Preview if you test on preview links), add:
   - `VITE_SITE_URL=https://mynudj.com`: the site's address, for link previews.
   - `VITE_API_URL=https://nudj-rails-production.up.railway.app`: the nudj-rails address (see *The web app and nudj-rails* below).

   No trailing slashes. Vite builds both into the site, so **redeploy after changing either**: a new value does
   nothing until the next build. Without `VITE_API_URL` the site calls its own address (`mynudj.com/api/…`), which
   only works in development, and sign up and log in fail with Vercel's 404 "The page could not be found".
5. Click **Deploy**. You get a `*.vercel.app` link in about a minute. Check that `/privacy-policy` and `/terms-of-use` open.

### 2. Connect your domain

1. In the project, open **Settings → Domains** and add `mynudj.com`. Add `www.mynudj.com` too,
   and set it to redirect to `mynudj.com`.
2. Vercel shows the DNS records to create. Add exactly those in Cloudflare, where mynudj.com's DNS is (usually an
   `A` record for `mynudj.com` and a `CNAME` for `www`).
3. Wait for Vercel to show **Valid Configuration**. HTTPS is set up automatically.

### 3. If the domain changes

Change it in `public/robots.txt`, `public/sitemap.xml`, the default in `vite.config.ts` and the `VITE_SITE_URL`
variable on Vercel, and in nudj-rails' `CORS_ORIGINS` (below).

## The web app and nudj-rails

Signed in, the site is the web app: Today, Applications, Messages, Tools and Profile, as in the phone app. It talks to nudj-rails at `VITE_API_URL`, the same `/api/v1` API the phone app uses.

In development, leave `VITE_API_URL` unset: the dev server sends `/api` to the local Rails server
(`http://localhost:3000`, or `API_PROXY_TARGET`), so there's no CORS to set up.

What nudj-rails needs (variables on the Rails service in Railway):

- **CORS:** `CORS_ORIGINS=https://mynudj.com,https://www.mynudj.com`, comma-separated, plus any Vercel preview
  links you test on. nudj-rails allows any method and header on `/api/*` for those origins. No cookies are sent,
  so credentials stay off. Without it the browser blocks every request, and the Network tab shows a CORS error.
  To check it:

  ```
  curl -si -X OPTIONS https://nudj-rails-production.up.railway.app/api/v1/auth/login \
    -H "Origin: https://mynudj.com" -H "Access-Control-Request-Method: POST" | grep -i access-control-allow-origin
  ```

  It should print `access-control-allow-origin: https://mynudj.com`.
- **Tokens:** the site logs in with `POST /api/v1/auth/login` (and `signup`) and sends the returned token as
  `Authorization: Bearer …`, as the app does. It keeps the token in `localStorage`. An httpOnly cookie would be safer
  against XSS but needs cookie auth and CSRF protection in nudj-rails; worth doing before the web app grows.
- **Password reset emails** link to `https://APP_HOST/password/reset?token=…`, whether the reset was asked for in
  the app or on the web. `APP_HOST` is a nudj-rails variable and should be `app.mynudj.com`: the domain the app
  claims for its links (`app.config.js`). On a phone with Nudj, the link opens the app. Anywhere else, nudj-rails
  serves the page to choose a new password. So `app.mynudj.com` must be a custom domain of the Rails service in
  Railway (Settings → Networking), with the `CNAME` Railway gives in Cloudflare. Check that
  `https://app.mynudj.com/.well-known/apple-app-site-association` loads: if Railway answers
  "Application not found", the domain isn't attached and reset links are broken.
  (This site's `/password/reset` page takes the same `token`, and `reset_password_token` too, but emails don't
  link to it.)
- **Drafts** (`POST …/draft`) can take a while: the site waits up to 45 seconds, so keep proxy and server timeouts above that.
- **Not yet on the web:**
  - Sign in with Apple and Google. Those need the Apple JS and Google Identity Services web client IDs, and nudj-rails
    accepting them. Until then, accounts made with Apple or Google can't log in on the web, and adding a password
    (which asks Apple or Google to confirm it's you) points to the app.
  - Buying Pro. There's no web checkout (Stripe) yet: the Upgrade page sends people to the app. Pro bought there works on the web.

Endpoints used so far: `auth/{login,signup,logout,me,password,password-reset,email,account}`, `dashboard`, `job-applications`
(and their `updates`/`events`/`messages`/`draft`), `job-imports` (reading a pasted job-post link), `nudges`, `nudge-dismissals`, `weekly_goal`, `search-insights`, `tidy-up`, `ghosted`, `interviews` (and `…/prep`), `preps`.

## Before you announce it

- [ ] `CONTACT_EMAIL` in `src/site.ts` (`support@mynudj.com`) is an address you read.
- [x] `APP_STORE_URL` in `src/pages/Landing.tsx` is the real App Store link.
- [ ] `src/assets/landing/icons/qr.svg` encodes `DOWNLOAD_URL` (the App Store link). Scan it with a phone to check.
- [ ] The Privacy Policy and Terms have been reviewed.
- [ ] Paste the address into LinkedIn or WhatsApp and check that the preview shows the image.
- [ ] In App Store Connect, set the Privacy Policy URL to `https://mynudj.com/privacy-policy` and the Support URL to
  `https://mynudj.com/support`.
