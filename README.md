# nudj-web

The Nudj website. For now it's the landing page only; the web app comes later.

React + TypeScript + Vite, routed with React Router.

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck
npm run lint
npm run build      # outputs to dist/
```

Deploying: see [DEPLOY.md](DEPLOY.md).

Never commit keys, `.env` files or database dumps; `.gitignore` blocks the usual ones.

## Settings

- `VITE_SITE_URL`: the public address, for link previews. Defaults to `https://mynudj.com`; see `.env.example`.
- `src/site.ts`: the contact email and the legal pages' "Last updated" date.
- `src/pages/Landing.tsx`: `APP_STORE_URL`, `DOWNLOAD_URL` (the QR code) and `WEB_APP_LIVE`.
- `public/robots.txt` and `public/sitemap.xml` name the domain too.

`public/og-image.png` is the hero captured at 1200 × 630; recapture it when the hero changes.
