import { e2eAccount, e2eCategory, seededTicketTitle } from "../e2e/support";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required");

const parsedDatabaseUrl = new URL(databaseUrl);
const isLocalHost = ["127.0.0.1", "localhost"].includes(parsedDatabaseUrl.hostname);
const isE2eDatabase =
  isLocalHost &&
  parsedDatabaseUrl.port === "55432" &&
  parsedDatabaseUrl.pathname === "/c2i_forum_e2e";

if (!isE2eDatabase) {
  throw new Error("Refusing to seed: DATABASE_URL is not the isolated local E2E database");
}

const { db } = await import("../packages/db/src/index");
const { auth } = await import("../packages/auth/src/index");
const { category } = await import("../packages/db/src/schema/category");
const { user } = await import("../packages/db/src/schema/auth");
const { ticket } = await import("../packages/db/src/schema/ticket");
const { eq, sql } = await import("../packages/db/src/index");

try {
  await db.execute(
    sql.raw(
      'TRUNCATE TABLE "moderation_audit", "report", "image", "comment", "ticket_status_history", "ticket", "category", "session", "account", "verification", "user" CASCADE',
    ),
  );

  const [createdCategory] = await db.insert(category).values(e2eCategory).returning();
  if (!createdCategory) throw new Error("Failed to create E2E category");

  await auth.api.signUpEmail({
    body: e2eAccount,
  });
  await db
    .update(user)
    .set({ role: "ADMIN", emailVerified: true })
    .where(eq(user.email, e2eAccount.email));

  const admin = await db.query.user.findFirst({
    where: eq(user.email, e2eAccount.email),
  });
  if (!admin) throw new Error("Failed to create E2E account");

  await db.insert(ticket).values(
    Array.from({ length: 25 }, (_, index) => {
      const ticketNumber = index + 1;
      const timestamp = new Date(Date.UTC(2026, 6, 30, 12, 0, ticketNumber));
      return {
        title: seededTicketTitle(ticketNumber),
        body: `Diagnostic details for ${seededTicketTitle(ticketNumber)}.`,
        authorId: admin.id,
        categoryId: createdCategory.id,
        status: "OPEN" as const,
        moderationStatus: "APPROVED" as const,
        isVisible: true,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
    }),
  );

  console.log("Seeded isolated E2E database");
} finally {
  await db.$client.end();
}
