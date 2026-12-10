/**
 * First run on a new machine: writes .env, starts Postgres and Mailpit, applies the schema.
 * Safe to run again.
 */
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const run = (command: string) => execSync(command, { stdio: "inherit" });

if (existsSync(".env")) {
  console.log("Keeping your .env");
} else {
  const secret = randomBytes(32).toString("base64");
  writeFileSync(".env", readFileSync(".env.example", "utf8").replace(/^BETTER_AUTH_SECRET=""/m, `BETTER_AUTH_SECRET="${secret}"`));
  console.log("Wrote .env");
}

try {
  run("docker compose up -d --wait");
} catch {
  console.error("\nCouldn't start the containers. Is Docker running?");
  process.exit(1);
}
run("npx prisma migrate deploy");

console.log(`
Ready.
  npm run dev       http://localhost:3000, sign in with any email
  inbox             http://localhost:8025, where the sign-in link arrives
  npm run db:seed   after signing in: fills your account with groups and history
`);
