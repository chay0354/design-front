# Unified Vercel deployment

This branch keeps the Vite frontend at the repository root and imports the exact backend snapshot `505f28b75c4a01903d73ea8367b6762f753ffd8d` under `backend/`. A root `api/index.js` exports the existing Express app; Vercel serves `/api/*` locally and all other SPA routes via `index.html`.

Install both dependency trees with `npm ci && npm --prefix backend ci`; test the server with `npm --prefix backend test` and build the frontend with `npm run build`. The existing four Vercel cron schedules and 120-second API timeout are retained.

For cutover, use the existing backend Vercel project to preserve its write-only sensitive environment variables, connect it to this repository, and copy only the two public `NEXT_PUBLIC_SUPABASE_*` variables from the old frontend. Verify a preview and production-candidate deployment before moving domains. Keep the existing backend API hostname and existing frontend domain routing. Do not start a second production cron scheduler. Only disable the old frontend build linkage after a rollback-ready validated cutover. No database migration or credential rotation is required. After cutover, all application code changes, including the code agent's frontend edits, should be made in this repository; the old backend repository is retained for rollback/history.
