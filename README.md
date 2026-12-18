# MangaVerse

A free manga discovery and reading app built with React, Vite and a Node backend. Metadata comes from AniList; chapter feeds and hosted pages come from MangaDex. Reading never requires an account.

## Local preview

Use Node 22.13 or newer (the current workspace uses Node 26).

```sh
npm install
npm run dev
```

Open http://127.0.0.1:5173. This command starts the frontend and backend together, including account signup/login, the catalog proxy, cover delivery and chapter image delivery. Running Vite alone does not start the required API routes.

## What works

- Existing curated series have bundled current cover assets, including the five previously missing covers.
- A dated, real catalog snapshot populates discovery feeds immediately and remains usable when upstream APIs fail. Browser cache and partial live responses supplement it.
- The catalog refresh uses two requests; failure of the curated request does not discard the main feeds. Successful upstream responses are cached by the server.
- MangaDex matching prefers exact primary titles and supports translated aliases. Chapter language can be changed; feeds use batches of 100.
- Publisher chapters open on the publisher website, including entries with zero hosted pages. Removed and unavailable entries are filtered where the API identifies them.
- Hosted chapters are checked before entering the reader. A listing is not a guarantee that MangaDex still serves its images. Missing manifests receive a specific explanation and source link.
- The scrolling reader supports original/data-saver quality, previous/next within the loaded batch, and page retries. Pages are delivered through a restricted image proxy using MangaDex's temporary manifest.
- Signup, signin, session restoration and logout use the Node backend. Accounts persist in `.data/accounts.sqlite`; passwords use salted scrypt hashes, and random session tokens are stored as hashes. Session cookies are HTTP-only, SameSite=Lax, and expire after seven days. Auth writes check Origin and login attempts are throttled.
- Favorites and curation settings stay in this browser. They are not synchronized to accounts.

Email verification and password recovery are not implemented. The former newsletter form has been replaced with a working account signup invitation.

## Validation

```sh
npm test
npm run test:server
npm run build
```

Frontend tests cover discovery, offline data, favorites, accounts and chapter rendering/errors. Server tests exercise signup, login, logout, session restoration, validation, CSRF rejection and rate limiting without creating real preview accounts.

To refresh the bundled catalog snapshot and its curated covers, run `node scripts/refresh-snapshot.mjs` with network access. Do not run it repeatedly; AniList enforces rate limits. Snapshot update dates are AniList record edits, not confirmed chapter release dates.

## Production runtime

```sh
npm run build
npm start
```

The default production port is 3000; PORT overrides it. Set PUBLIC_ORIGIN to the exact public HTTPS origin behind a reverse proxy.

## Vercel

Import the existing GitHub repository once, with main as production branch. Use Vite and the repository root. vercel.json sends API requests to api/handler.js and browser routes to index.html. Use Node 24. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in the production environment only, using a dedicated Turso database. Never prefix secrets with VITE_. Redeploy after changing environment variables. Hosted accounts are separate from local SQLite. Without the two settings guest reading remains available and account writes return 503.

Run npm run test:server and npm test. With Chrome installed and the preview on port 5173 run npx playwright test scripts/reader.spec.cjs --workers=1. Set TEST_ORIGIN to test another deployment.

## Verified reading limitation

Live testing confirmed a 94-page Berserk chapter manifest and a successful page-image response. The tested One Piece manifest returned 404 despite the chapter remaining in its feed. MangaDex availability varies by title, chapter and language; the app cannot supply pages the source does not provide.
