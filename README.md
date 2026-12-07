# NotCooked

Academic task tracker for MACE classes (students, class reps, admin). Next.js 16 + TypeScript + Tailwind + Supabase.

## Run locally
```bash
npm ci
npm run dev        # http://localhost:3000 — runs on sample data until Supabase is configured
npm test           # unit + database tests (database tests run the real migrations in PGlite)
npm run build
```

## What's real today
- Complete frontend for all roles, on sample data (`lib/preview/`).
- Sign-in server actions (`lib/auth/actions.ts`), `proxy.ts`, Supabase clients.
- Full database in `supabase/migrations/` (schema, RLS, functions, storage, cron) — tested by `tests/db/`.
- Data layer ready to connect: `lib/supabase/rpc.ts`, `lib/data/loaders.ts`, `lib/data/mappers.ts`, `lib/supabase/storage.ts`, `lib/supabase/realtime.ts`, `lib/admin/actions.ts`.

**Not yet done:** the screens' stores are not wired to the data layer. See `docs/backend-integration.md`.

## Docs
`docs/architecture.md` · `docs/status-report.md` · `docs/stage3-checklist.md` · `docs/backend-integration.md`
