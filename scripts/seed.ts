import * as dotenv from "dotenv";

dotenv.config({ path: "apps/server/.env" });
dotenv.config({ path: ".env" });

process.env.DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://postgres:password@127.0.0.1:5432/c2i_forum";
process.env.BETTER_AUTH_SECRET =
  process.env.BETTER_AUTH_SECRET || "dev-secret-key-at-least-32-chars-long";
process.env.BETTER_AUTH_URL = process.env.BETTER_AUTH_URL || "http://localhost:3000";
process.env.CORS_ORIGIN = process.env.CORS_ORIGIN || "http://localhost:3001";

async function seed() {
  const { db } = await import("../packages/db/src/index");
  const { auth } = await import("../packages/auth/src/index");
  const { category } = await import("../packages/db/src/schema/category");
  const { user } = await import("../packages/db/src/schema/auth");
  const { eq, sql } = await import("drizzle-orm");

  console.log("\x1b[36m%s\x1b[0m", "[SEED] Clearing database...");

  // Clear all database tables in cascade order
  await db.execute(
    sql.raw(
      'TRUNCATE TABLE "moderation_audit", "report", "image", "comment", "ticket_status_history", "ticket", "category", "session", "account", "verification", "user" CASCADE',
    ),
  );

  console.log("\x1b[33m%s\x1b[0m", "[SEED] Inserting initial categories...");
  await db.insert(category).values([
    {
      name: "Wi-Fi & Network",
      slug: "wifi",
      description: "Campus Wi-Fi connectivity, VPN, and network infrastructure issues",
    },
    {
      name: "Software & Applications",
      slug: "software",
      description: "Development tools, IDEs, software licenses, and OS support",
    },
    {
      name: "Hardware & Equipment",
      slug: "hardware",
      description: "Lab computers, printers, monitors, and physical peripherals",
    },
    {
      name: "User Accounts & Access",
      slug: "accounts",
      description: "JUNIA account access, credentials, permissions, and authentication",
    },
  ]);

  const adminEmail = "tom.hisette@student.junia.com";
  const adminPassword = "p4shryfH";
  const adminName = "Tom Hisette";

  console.log("\x1b[33m%s\x1b[0m", `[SEED] Creating single admin account (${adminEmail})...`);

  await auth.api.signUpEmail({
    body: {
      email: adminEmail,
      password: adminPassword,
      name: adminName,
    },
  });

  await db
    .update(user)
    .set({ role: "ADMIN", emailVerified: true })
    .where(eq(user.email, adminEmail));

  console.log("\x1b[32m%s\x1b[0m", "\n✔ Database cleared and seeded successfully!");
  console.log("\x1b[32m%s\x1b[0m", `✔ Single Admin Account: ${adminEmail} [ROLE: ADMIN]`);
}

seed().catch((error) => {
  console.error("\x1b[31m%s\x1b[0m", "[SEED] Failed to seed database:");
  console.error(error);
  process.exit(1);
});
