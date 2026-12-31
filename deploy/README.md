# Deployment

| Part | Host | Source |
|---|---|---|
| Frontend | Vercel | `frontend/` |
| API | Render | `backend/` |
| Database | Supabase (PostgreSQL) | `backend/prisma/` |

The browser calls `/api` on the Vercel site, and `frontend/vercel.json` forwards it to Render.
This keeps the sign-in cookie on one origin. Leave `VITE_API_BASE_URL` empty, both in
`frontend/.env.production` and in the Vercel project settings.

## Settings

**Render** (environment variables): `DATABASE_URL`, `JWT_SECRET` (32 or more random characters),
`FRONTEND_URL` (the Vercel address; separate several with commas), `NODE_ENV=production`,
and optionally `TRUST_PROXY` (number of proxies in front of the API, default 2).

**Render** commands: build `npm ci && npm run prisma:generate`, start `npm start`.

## Releasing

1. Back up the database (see [backup/README.md](backup/README.md)).
2. Apply schema changes before the new API starts: `npm run prisma:deploy` from `backend/`,
   with `DATABASE_URL` pointing at production. Check `npx prisma migrate status` first.
3. Deploy the API, then the frontend.
4. Check `/api/health`, sign in, open one public timetable and preview one upload.
5. If something fails, redeploy the previous commit. Added columns do not affect older code.

`archive/` holds the earlier setup for a self-managed server (Nginx, PM2, systemd). It is not maintained.
