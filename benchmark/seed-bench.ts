// Deterministic, bulk benchmark seeder for the prod-like bench stack.
//
//   bun run benchmark/seed-bench.ts [--profile=growth|tiny|large] [--sessions=200]
//
// Writes benchmark/.data/sessions.json: signed session cookies for a pool of
// distinct users, minted in-process (no HTTP), so load tests can act as many
// real users without tripping the per-IP sign-in rate limit or sharing the
// per-user write limits.
//
// Profiles (prod on 2026-11-06 had 8 users / 4 tickets / 1 comment, so prod
// size itself is not interesting — "growth" models a full campus year):
//   tiny   :    50 users,    200 tickets
//   growth :  2000 users,   5000 tickets  (default)
//   large  : 20000 users,  50000 tickets
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { faker } from "@faker-js/faker";

const args = process.argv.slice(2);
const arg = (name: string, fallback: string) =>
  args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;

const PROFILES = {
  tiny: { users: 50, techs: 5, tickets: 200 },
  growth: { users: 2000, techs: 30, tickets: 5000 },
  large: { users: 20000, techs: 150, tickets: 50000 },
} as const;
const profileName = arg("profile", "growth") as keyof typeof PROFILES;
const profile = PROFILES[profileName];
if (!profile) throw new Error(`Unknown profile ${profileName}`);
const sessionCount = Number(arg("sessions", "200"));

const benchPort = process.env.BENCH_PORT ?? "8443";
const pgPort = process.env.BENCH_PG_PORT ?? "55432";
// Must match benchmark/stack/docker-compose.bench.yml so cookies validate.
process.env.DATABASE_URL = `postgresql://postgres:bench@127.0.0.1:${pgPort}/c2i_forum`;
process.env.BETTER_AUTH_SECRET = "bench-only-secret-not-used-anywhere-else-0123456789";
process.env.BETTER_AUTH_URL = `https://localhost:${benchPort}`;
process.env.CORS_ORIGIN = `https://localhost:${benchPort}`;
process.env.NODE_ENV = "production";

export const BENCH_PASSWORD = "bench-password-123";
export const BENCH_ADMIN = "bench-admin@junia.com";

faker.seed(42);

const TOPICS = {
  wifi: ["wifi", "eduroam", "vpn", "network", "access point", "dns", "proxy"],
  software: ["ide", "license", "python", "docker", "matlab", "windows update", "office"],
  hardware: ["printer", "monitor", "keyboard", "projector", "lab pc", "hdmi", "laptop"],
  accounts: ["password", "mfa", "moodle", "email", "login", "permissions", "teams"],
} satisfies Record<string, string[]>;

function chunk<T>(rows: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

async function main() {
  const started = performance.now();
  const { db, pool } = await import("../packages/db/src/index");
  const { auth } = await import("../packages/auth/src/index");
  const S = await import("../packages/db/src/schema/index");
  const { eq, sql } = await import("../packages/db/src/index");

  console.log(`[bench-seed] profile=${profileName}`, profile);
  await db.execute(
    sql.raw(
      'TRUNCATE TABLE "notification", "moderation_audit", "report", "image", "comment", "ticket_status_history", "ticket", "category", "session", "account", "verification", "user" CASCADE',
    ),
  );

  const categories = await db
    .insert(S.category)
    .values([
      { name: "Wi-Fi & Network", slug: "wifi", icon: "wifi-high", description: "Campus network" },
      { name: "Software & Applications", slug: "software", icon: "cpu", description: "Tools" },
      { name: "Hardware & Equipment", slug: "hardware", icon: "desktop", description: "Devices" },
      { name: "User Accounts & Access", slug: "accounts", icon: "key", description: "Access" },
    ])
    .returning();

  // One real sign-up to obtain a valid password hash; every bench user reuses it.
  await auth.api.signUpEmail({
    body: { email: BENCH_ADMIN, password: BENCH_PASSWORD, name: "Bench Admin" },
  });
  await db
    .update(S.user)
    .set({ role: "ADMIN", emailVerified: true })
    .where(eq(S.user.email, BENCH_ADMIN));
  const admin = (await db.query.user.findFirst({ where: eq(S.user.email, BENCH_ADMIN) }))!;
  const adminAccount = (await db.query.account.findFirst({
    where: eq(S.account.userId, admin.id),
  }))!;

  const now = Date.now();
  const users: { id: string; role: "STUDENT" | "TECHNICIAN" }[] = [];
  const userRows: (typeof S.user.$inferInsert)[] = [];
  const accountRows: (typeof S.account.$inferInsert)[] = [];
  for (let i = 0; i < profile.users; i++) {
    const isTech = i < profile.techs;
    const id = crypto.randomUUID();
    const email = isTech ? `bench-tech-${i}@junia.com` : `bench-user-${i}@student.junia.com`;
    const createdAt = new Date(now - faker.number.int({ min: 1, max: 365 }) * 86_400_000);
    userRows.push({
      id,
      name: faker.person.fullName(),
      email,
      role: isTech ? "TECHNICIAN" : "STUDENT",
      emailVerified: true,
      createdAt,
      updatedAt: createdAt,
    });
    accountRows.push({
      id: crypto.randomUUID(),
      accountId: id,
      providerId: "credential",
      issuer: adminAccount.issuer,
      userId: id,
      password: adminAccount.password,
      createdAt,
      updatedAt: createdAt,
    });
    users.push({ id, role: isTech ? "TECHNICIAN" : "STUDENT" });
  }
  for (const rows of chunk(userRows, 2000)) await db.insert(S.user).values(rows);
  for (const rows of chunk(accountRows, 2000)) await db.insert(S.account).values(rows);
  const techs = users.filter((u) => u.role === "TECHNICIAN");
  const students = users.filter((u) => u.role === "STUDENT");
  console.log(`[bench-seed] ${users.length + 1} users`);

  const statuses = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;
  const ticketRows: (typeof S.ticket.$inferInsert)[] = [];
  const historyRows: (typeof S.ticketStatusHistory.$inferInsert)[] = [];
  const commentRows: (typeof S.comment.$inferInsert)[] = [];
  const notificationRows: (typeof S.notification.$inferInsert)[] = [];

  for (let i = 0; i < profile.tickets; i++) {
    const cat = faker.helpers.arrayElement(categories);
    const words = TOPICS[cat.slug as keyof typeof TOPICS] ?? ["help"];
    const author = faker.helpers.arrayElement(students);
    const status = faker.helpers.weightedArrayElement([
      { value: statuses[0], weight: 35 },
      { value: statuses[1], weight: 20 },
      { value: statuses[2], weight: 30 },
      { value: statuses[3], weight: 15 },
    ]);
    const assignee =
      status === "OPEN" && faker.number.int(100) > 30 ? null : faker.helpers.arrayElement(techs);
    // Skewed towards recent activity, like a real forum.
    const ageDays = Math.floor(365 * Math.pow(faker.number.float({ min: 0, max: 1 }), 2.5));
    const createdAt = new Date(now - ageDays * 86_400_000 - faker.number.int(86_400_000));
    const id = crypto.randomUUID();
    const keyword = faker.helpers.arrayElement(words);
    const nComments = faker.helpers.weightedArrayElement([
      { value: 0, weight: 15 },
      { value: 2, weight: 40 },
      { value: 5, weight: 30 },
      { value: 15, weight: 12 },
      { value: 60, weight: 3 }, // a few very long threads for pagination
    ]);
    let last = createdAt.getTime();
    for (let c = 0; c < nComments; c++) {
      last += faker.number.int({ min: 60_000, max: 6 * 3_600_000 });
      if (last > now) last = now - faker.number.int(3_600_000);
      const commenter =
        c % 2 === 0 && assignee
          ? assignee
          : faker.helpers.arrayElement([author, ...techs.slice(0, 3)]);
      commentRows.push({
        ticketId: id,
        authorId: commenter.id,
        body: faker.lorem.sentences(faker.number.int({ min: 1, max: 6 })),
        isSolution: (status === "RESOLVED" || status === "CLOSED") && c === nComments - 1,
        moderationStatus: "APPROVED",
        createdAt: new Date(last),
        updatedAt: new Date(last),
      });
      if (commenter.id !== author.id) {
        notificationRows.push({
          recipientId: author.id,
          ticketId: id,
          type: "TICKET_COMMENTED",
          message: "New comment on your ticket",
          readAt: faker.number.int(100) < 70 ? new Date(last + 3_600_000) : null,
          createdAt: new Date(last),
        });
      }
    }
    const updatedAt = new Date(Math.max(last, createdAt.getTime()));
    ticketRows.push({
      id,
      title: `${faker.helpers.arrayElement(["Problem with", "Cannot use", "Issue:", "Help with"])} ${keyword} ${faker.lorem.words(4)}`,
      body: `${faker.lorem.paragraphs(faker.number.int({ min: 1, max: 4 }))}\n\nKeyword: ${keyword}`,
      authorId: author.id,
      categoryId: cat.id,
      status,
      assigneeId: assignee?.id ?? null,
      moderationStatus: faker.number.int(100) < 2 ? "PENDING" : "APPROVED",
      isVisible: true,
      createdAt,
      updatedAt,
    });
    historyRows.push({
      ticketId: id,
      fromStatus: null,
      toStatus: "OPEN",
      changedById: author.id,
      createdAt,
    });
    if (status !== "OPEN") {
      historyRows.push({
        ticketId: id,
        fromStatus: "OPEN",
        toStatus: status,
        changedById: (assignee ?? techs[0]!).id,
        createdAt: updatedAt,
      });
    }
  }

  for (const rows of chunk(ticketRows, 1000)) await db.insert(S.ticket).values(rows);
  for (const rows of chunk(historyRows, 2000)) await db.insert(S.ticketStatusHistory).values(rows);
  for (const rows of chunk(commentRows, 2000)) await db.insert(S.comment).values(rows);
  for (const rows of chunk(notificationRows, 2000)) await db.insert(S.notification).values(rows);
  await db.execute(sql.raw("VACUUM ANALYZE"));
  console.log(
    `[bench-seed] ${ticketRows.length} tickets, ${commentRows.length} comments, ${notificationRows.length} notifications`,
  );

  // Mint signed session cookies in-process for a pool of distinct users.
  const pool_ = [
    { email: BENCH_ADMIN, role: "ADMIN" },
    ...userRows
      .slice(0, Math.min(10, profile.techs))
      .map((u) => ({ email: u.email, role: "TECHNICIAN" })),
    ...userRows
      .filter((u) => u.role === "STUDENT")
      .slice(0, Math.max(0, sessionCount - 11))
      .map((u) => ({ email: u.email, role: "STUDENT" })),
  ];
  const sessions: { email: string; role: string; cookie: string }[] = [];
  for (const entry of pool_) {
    const res = await auth.api.signInEmail({
      body: { email: entry.email, password: BENCH_PASSWORD },
      asResponse: true,
      headers: new Headers({ "user-agent": "c2i-bench" }),
    });
    if (!res.ok) throw new Error(`sign-in failed for ${entry.email}: ${res.status}`);
    const cookie = res.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    sessions.push({ ...entry, cookie });
  }
  const dataDir = resolve(import.meta.dir, ".data");
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(
    resolve(dataDir, "sessions.json"),
    JSON.stringify(
      { origin: process.env.BETTER_AUTH_URL, profile: profileName, sessions },
      null,
      2,
    ),
  );
  console.log(
    `[bench-seed] ${sessions.length} sessions -> benchmark/.data/sessions.json (${((performance.now() - started) / 1000).toFixed(1)}s)`,
  );
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
