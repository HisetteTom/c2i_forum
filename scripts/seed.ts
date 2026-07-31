import * as dotenv from "dotenv";
import { faker } from "@faker-js/faker";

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
  const { ticket } = await import("../packages/db/src/schema/ticket");
  const { comment } = await import("../packages/db/src/schema/comment");
  const { ticketStatusHistory } = await import("../packages/db/src/schema/ticket-status-history");
  const { eq, sql } = await import("drizzle-orm");

  console.log("\x1b[36m%s\x1b[0m", "[SEED] Clearing database...");

  // Clear all database tables in cascade order
  await db.execute(
    sql.raw(
      'TRUNCATE TABLE "moderation_audit", "report", "image", "comment", "ticket_status_history", "ticket", "category", "session", "account", "verification", "user" CASCADE',
    ),
  );

  console.log("\x1b[33m%s\x1b[0m", "[SEED] Inserting initial categories...");
  const categories = await db
    .insert(category)
    .values([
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
    ])
    .returning();
  await db.execute(
    sql.raw(
      `UPDATE "category" SET "icon" = CASE "slug"
        WHEN 'wifi' THEN 'wifi-high'
        WHEN 'software' THEN 'cpu'
        WHEN 'hardware' THEN 'desktop'
        WHEN 'accounts' THEN 'key'
        ELSE "icon" END`,
    ),
  );

  const adminEmail = "tom.hisette@student.junia.com";
  const adminPassword = "p4shryfH";
  const adminName = "Tom Hisette";

  console.log("\x1b[33m%s\x1b[0m", `[SEED] Creating admin account (${adminEmail})...`);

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

  const adminRecord = await db.query.user.findFirst({
    where: eq(user.email, adminEmail),
  });

  if (!adminRecord) throw new Error("Failed to find created admin user");

  // Create 20 mock users using Faker
  console.log("\x1b[33m%s\x1b[0m", "[SEED] Creating 20 mock users...");
  const createdUsers: (typeof adminRecord)[] = [adminRecord];

  for (let i = 0; i < 20; i++) {
    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();
    const isTech = i >= 15; // 5 technicians, 15 students
    const domain = isTech ? "junia.com" : "student.junia.com";
    const userEmail = `${firstName.toLowerCase()}.${lastName.toLowerCase()}${i}@${domain}`;
    const userName = `${firstName} ${lastName}`;

    await auth.api.signUpEmail({
      body: {
        email: userEmail,
        password: "password123",
        name: userName,
      },
    });

    await db
      .update(user)
      .set({
        role: isTech ? "TECHNICIAN" : "STUDENT",
        emailVerified: true,
      })
      .where(eq(user.email, userEmail));

    const u = await db.query.user.findFirst({ where: eq(user.email, userEmail) });
    if (u) createdUsers.push(u);
  }

  console.log("\x1b[33m%s\x1b[0m", "[SEED] Generating 100 tickets with comments & history...");

  const statusList = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;

  const ticketTitlesByCategory: Record<string, string[]> = {
    wifi: [
      "Wi-Fi disconnects every 10 minutes in Amphi A",
      "Unable to authenticate on eduroam with JUNIA credentials",
      "VPN connection drops when accessing internal lab servers",
      "Extremely high latency on campus wireless network",
      "Captive portal page is not loading on macOS",
      "No Wi-Fi coverage in the 3rd floor study rooms",
    ],
    software: [
      "VS Code C++ extension failing to detect compiler path",
      "MATLAB license activation error on lab workstation",
      "Docker Desktop fails to start daemon on Windows 11",
      "Git authentication error with SSH key on GitHub",
      "IntelliJ IDEA memory leak during Kotlin compilation",
      "Python environment path broken after system update",
    ],
    hardware: [
      "Lab 204 Printer out of toner and paper jam",
      "Monitor on Workstation 12 flickering continuously",
      "USB-C Docking station HDMI port non-responsive",
      "Keyboard missing keys in Lab 102",
      "Projector in Room 305 has distorted color output",
      "Ethernet port broken on desk 14 in computer lab",
    ],
    accounts: [
      "Password reset email not received for Office 365",
      "Account locked after 3 failed login attempts",
      "MFA device lost, need reset for authenticator app",
      "Permission denied accessing shared course drive",
      "Student card RFID not unlocking lab access door",
      "Moodle login redirect loop on Chrome browser",
    ],
  };

  const now = new Date();

  for (let i = 0; i < 100; i++) {
    const selectedCategory = faker.helpers.arrayElement(categories);
    const categoryTitles = ticketTitlesByCategory[selectedCategory.slug] || [
      "General technical assistance required",
    ];
    const baseTitle = faker.helpers.arrayElement(categoryTitles);
    const title = i < 24 ? baseTitle : `${baseTitle} #${i + 1}`;

    const author = faker.helpers.arrayElement(createdUsers);
    const targetStatus = faker.helpers.arrayElement(statusList);

    // Random creation date in the last 40 days
    const daysAgo = faker.number.int({ min: 1, max: 40 });
    const createdAt = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    const updatedAt = new Date(
      createdAt.getTime() + faker.number.int({ min: 1, max: 24 * 60 }) * 60 * 1000,
    );

    const bodyParagraphs = [
      faker.lorem.paragraph(),
      `**Steps to reproduce:**\n1. ${faker.lorem.sentence()}\n2. ${faker.lorem.sentence()}\n3. ${faker.lorem.sentence()}`,
      `**Expected outcome:** ${faker.lorem.sentence()}`,
    ].join("\n\n");

    const [newTicket] = await db
      .insert(ticket)
      .values({
        title,
        body: bodyParagraphs,
        authorId: author.id,
        categoryId: selectedCategory.id,
        status: targetStatus,
        moderationStatus: "APPROVED",
        isVisible: true,
        createdAt,
        updatedAt,
      })
      .returning();
    if (!newTicket) throw new Error("Failed to seed ticket");

    // Create status history entry
    await db.insert(ticketStatusHistory).values({
      ticketId: newTicket.id,
      fromStatus: null,
      toStatus: "OPEN",
      changedById: author.id,
      createdAt,
    });

    if (targetStatus !== "OPEN") {
      const techOrAdmin = createdUsers.find((u) => u.role !== "STUDENT") || adminRecord;
      await db.insert(ticketStatusHistory).values({
        ticketId: newTicket.id,
        fromStatus: "OPEN",
        toStatus: targetStatus,
        changedById: techOrAdmin.id,
        createdAt: updatedAt,
      });
    }

    // Generate 1 to 4 comments per ticket
    const commentCount = faker.number.int({ min: 1, max: 4 });
    let solutionCommentId: string | null = null;

    for (let c = 0; c < commentCount; c++) {
      const commentAuthor = faker.helpers.arrayElement(createdUsers);
      const commentDate = new Date(
        createdAt.getTime() + (c + 1) * 30 * 60 * 1000 + faker.number.int({ min: 0, max: 3600000 }),
      );

      const [newComment] = await db
        .insert(comment)
        .values({
          ticketId: newTicket.id,
          authorId: commentAuthor.id,
          body: faker.lorem.sentences(faker.number.int({ min: 1, max: 3 })),
          isSolution: false,
          moderationStatus: "APPROVED",
          createdAt: commentDate,
          updatedAt: commentDate,
        })
        .returning();
      if (!newComment) throw new Error("Failed to seed comment");

      if (
        (targetStatus === "RESOLVED" || targetStatus === "CLOSED") &&
        !solutionCommentId &&
        c === commentCount - 1
      ) {
        solutionCommentId = newComment.id;
      }
    }

    // Set solution if resolved/closed
    if (solutionCommentId) {
      await db.update(comment).set({ isSolution: true }).where(eq(comment.id, solutionCommentId));
    }
  }

  console.log("\x1b[32m%s\x1b[0m", "\n✔ Database cleared and seeded successfully!");
  console.log("\x1b[32m%s\x1b[0m", `✔ Admin Account: ${adminEmail} (password: ${adminPassword})`);
  console.log("\x1b[32m%s\x1b[0m", "✔ 20 Mock Users created (password: password123)");
  console.log("\x1b[32m%s\x1b[0m", "✔ 100 Tickets with realistic comments and history generated!");
}

seed().catch((error) => {
  console.error("\x1b[31m%s\x1b[0m", "[SEED] Failed to seed database:");
  console.error(error);
  process.exit(1);
});
