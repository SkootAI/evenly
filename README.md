# Evenly

Shared expenses for homes, trips and friends: add what you paid, see who owes whom, settle up.

## Run it

Needs Node 24+ and Docker.

```bash
npm install
npm run setup      # .env, Postgres and Mailpit in Docker, schema
npm run dev        # http://localhost:3000
```

1. Sign in with any email. The link arrives in the local inbox: http://localhost:8025.
2. `npm run db:seed` fills your account with groups and history (~5k people, ~80k expenses; about a minute).
3. `npm run worker` in a second terminal runs background jobs (recurring expenses, monthly email, Monday settle-up reminders).
4. Optional: to fill in expenses from receipts, set `GEMINI_API_KEY` in `.env` ([Google AI Studio](https://aistudio.google.com/apikey) has free keys) and restart.

## Scripts

| Script                                            | Does                                                          |
| ------------------------------------------------- | ------------------------------------------------------------- |
| `npm run setup`                                   | First run: .env, containers, schema. Safe to rerun            |
| `npm run dev` / `worker`                          | App / job worker                                              |
| `npm run job -- <job> [email]`                    | Run a job once, now: `recurring`, `digest` or `reminders`     |
| `npm test` / `test:e2e`                           | Unit tests (Vitest) / browser tests (Playwright)              |
| `npm run format` / `lint` / `typecheck` / `build` | Format / checks                                               |
| `npm run db:seed [-- <email>…]`                   | Sample data; history goes to signed-in accounts or the emails |
| `npm run db:migrate` / `db:reset`                 | Schema change / wipe everything and reseed                    |
| `npm run auth:session -- <email>`                 | Session cookie for a user, for scripts and browser automation |
