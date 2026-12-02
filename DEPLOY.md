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
5. Click **Deploy**. You get a `*.vercel.app` link in about a minute. Check that `/privacy-policy` and `/terms-of-use` open.

### 2. Connect your domain

1. In the project, open **Settings → Domains** and add your domain (e.g. `nudj.app`). Add `www.nudj.app` too,
   and set it to redirect to `nudj.app`.
2. Vercel shows the DNS records to create. Add exactly those at your domain registrar (usually an `A` record
   for `nudj.app` and a `CNAME` for `www`).
3. Wait for Vercel to show **Valid Configuration**. HTTPS is set up automatically.

### 3. If the domain isn't nudj.app

Change it in `public/robots.txt`, `public/sitemap.xml` and the `VITE_SITE_URL` variable on Vercel.

## Before you announce it

- [ ] `CONTACT_EMAIL` in `src/site.ts` is an address you read.
- [x] `APP_STORE_URL` in `src/pages/Landing.tsx` is the real App Store link.
- [x] `DOWNLOAD_URL` in the same file, and `src/assets/landing/icons/qr.svg`, point to a page that works (`/get` redirects to the App Store in `vercel.json`).
- [ ] The Privacy Policy and Terms have been reviewed.
- [ ] Paste the address into LinkedIn or WhatsApp and check that the preview shows the image.
- [ ] Add the Privacy Policy URL (`/privacy-policy`) and the support URL in App Store Connect.
