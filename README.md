# Evenly

Shared expenses for homes, trips and friends: add what you paid, see who owes whom, settle up.

## Run it

Needs Node 24+ and Docker.

```bash
cp .env.example .env        # fill in the Google keys, a secret and SEED_ME_EMAIL
npm install
docker compose up -d        # Postgres on 5433, Mailpit on 8025
npx prisma migrate dev
npm run db:seed             # ~5k users, ~1.2k groups, ~80k expenses; about a minute
npm run dev                 # http://localhost:3000
npm run worker              # background jobs, in a second terminal
```

Sign in with Google as `SEED_ME_EMAIL` to land in an account with history. Email goes to Mailpit: http://localhost:8025.

Google sign-in needs `http://localhost:3000/api/auth/callback/google` as a redirect URI on the OAuth client.

## Scripts

| Script                                            | Does                                                          |
| ------------------------------------------------- | ------------------------------------------------------------- |
| `npm run dev` / `worker`                          | App / job worker                                              |
| `npm run job -- recurring\|digest [email]`        | Run a job once, now                                           |
| `npm test` / `test:e2e`                           | Unit tests (Vitest) / browser tests (Playwright)              |
| `npm run format` / `lint` / `typecheck` / `build` | Format / checks                                               |
| `npm run db:migrate` / `db:seed` / `db:reset`     | Schema change / sample data / wipe and reseed                 |
| `npm run auth:session -- <email>`                 | Session cookie for a user, for scripts and browser automation |
