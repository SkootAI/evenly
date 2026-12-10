# Evenly

Shared expenses for groups (homes, trips, couples, teams). Web only; every screen works on phones and desktops. Setup and scripts are in README.md.

## Stack

Next.js (App Router) · TypeScript · Tailwind v4 + shadcn/radix · Postgres + Prisma · better-auth (email link) · pg-boss · Vitest + Playwright.

## Layout

```
prisma/schema.prisma          # data model; amounts are integers in minor units
src/app/(app)/                # signed-in pages (server components)
src/app/api/                  # JSON routes, thin
src/server/modules/<module>/  # *.service.ts (rules), *.repository.ts (queries), *.mapper.ts (DTOs)
src/server/jobs/              # pg-boss worker and run-once entry
src/shared/                   # pure code used by server and browser: money, split, debts, dates, contracts
src/components/app/           # Evenly components; ui/ is shadcn
scripts/                      # seed, dev session
tests/unit, tests/e2e
```

## Conventions

- Routes: `withErrors`, `requireViewer()`, zod-parse the body with a schema from `src/shared/contracts.ts`, call a service, return a DTO. No queries in routes or pages beyond calling services.
- Every group-scoped read or write checks membership in the service (`groupsService.requireMember`).
- Money: integer minor units everywhere. Splits go through `computeSplit` so shares always add up to the total. Format with `formatMoney`; never with floats in the UI.
- Dates: expense and payment dates are calendar dates (`@db.Date`, UTC midnight). Timestamps are `timestamptz` and shown in the user's timezone via `src/shared/dates.ts`.
- Enums used in the browser come from `src/shared/enums.ts`, not `@prisma/client`.
- Writes that change money also write an `ActivityEvent` in the same transaction.
- Deletes are soft (`deletedAt`) and undoable from a toast.
- Jobs must be safe to run twice.
- UI: system fonts only; the wordmark is the one web font. Colours come from tokens in `globals.css` (`owed`, `owe`, `brass`); `display` styles large numbers and titles. Prefer `components/ui` and the existing app components. Sheets use `ResponsiveSheet` (dialog on desktop, bottom sheet on phones). Keep copy short.
- Schema changes: `npm run db:migrate -- --name <change>` and keep the seed working.

## Checks before handing off

`npm run format`, then `npm run typecheck && npm run lint && npm test`, and `npm run test:e2e` for UI changes. Check UI changes at phone width and in dark mode.

## Signing in from scripts or a browser you drive

Sign-in is by email link; mail lands in Mailpit (UI and API on `localhost:8025`). To skip the inbox, `npm run auth:session -- <email>` prints a `better-auth.session_token` cookie for an existing user; set it on `localhost:3000`. Seeded users have `@example.com` emails.

## Rules

- Never commit `.env` or credentials.
- Don't commit or push unless asked.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
