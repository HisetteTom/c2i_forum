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
  const { notification } = await import("../packages/db/src/schema/notification");
  const { eq, sql } = await import("drizzle-orm");

  console.log("\x1b[36m%s\x1b[0m", "[SEED] Clearing database...");

  // Clear all database tables in cascade order
  await db.execute(
    sql.raw(
      'TRUNCATE TABLE "notification", "moderation_audit", "report", "image", "comment", "ticket_status_history", "ticket", "category", "session", "account", "verification", "user" CASCADE',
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

  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "tom.hisette@student.junia.com";
  // Was a hard-coded password (shared with a real account). Use the env value,
  // or generate one per seed run; it is printed at the end.
  const adminPassword =
    process.env.SEED_ADMIN_PASSWORD ?? `dev-${crypto.randomUUID().slice(0, 12)}`;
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

  const staffUsers = createdUsers.filter((u) => u.role === "ADMIN" || u.role === "TECHNICIAN");

  console.log(
    "\x1b[33m%s\x1b[0m",
    "[SEED] Generating 100 tickets with assignees, comments & history...",
  );

  const statusList = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;

  const ticketTitlesByCategory = {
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
  } as const satisfies Record<string, readonly string[]>;

  const now = new Date();
  const seededTickets: Array<{
    id: string;
    title: string;
    authorId: string;
    assigneeId: string | null;
    status: (typeof statusList)[number];
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  for (let i = 0; i < 100; i++) {
    const selectedCategory = faker.helpers.arrayElement(categories);
    const categoryTitles = ticketTitlesByCategory[selectedCategory.slug] || [
      "General technical assistance required",
    ];
    const baseTitle = faker.helpers.arrayElement(categoryTitles);
    const title = i < 24 ? baseTitle : `${baseTitle} #${i + 1}`;

    // Ensure ~15% of tickets are authored by Tom Hisette
    const isTomAuthor = i % 7 === 0;
    const author = isTomAuthor ? adminRecord : faker.helpers.arrayElement(createdUsers);
    const targetStatus = faker.helpers.arrayElement(statusList);

    // Determine if ticket is claimed by a technician
    let assigneeId: string | null = null;
    const shouldBeClaimed = targetStatus !== "OPEN" || faker.number.int({ min: 1, max: 100 }) <= 30;

    if (shouldBeClaimed) {
      // 40% chance claimed by Tom Hisette (admin/tech), 60% chance by another tech
      const isTomClaimed = faker.number.int({ min: 1, max: 100 }) <= 40;
      if (isTomClaimed) {
        assigneeId = adminRecord.id;
      } else {
        const otherTechs = staffUsers.filter((u) => u.id !== adminRecord.id);
        const selectedTech = faker.helpers.arrayElement(
          otherTechs.length ? otherTechs : staffUsers,
        );
        assigneeId = selectedTech.id;
      }
    }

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
        assigneeId,
        moderationStatus: "APPROVED",
        isVisible: true,
        createdAt,
        updatedAt,
      })
      .returning();
    if (!newTicket) throw new Error("Failed to seed ticket");

    seededTickets.push({
      id: newTicket.id,
      title: newTicket.title,
      authorId: author.id,
      assigneeId,
      status: targetStatus,
      createdAt,
      updatedAt,
    });

    // Create status history entry
    await db.insert(ticketStatusHistory).values({
      ticketId: newTicket.id,
      fromStatus: null,
      toStatus: "OPEN",
      changedById: author.id,
      createdAt,
    });

    if (targetStatus !== "OPEN") {
      const techOrAdmin = assigneeId
        ? createdUsers.find((u) => u.id === assigneeId) || adminRecord
        : staffUsers[0] || adminRecord;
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

  console.log("\x1b[33m%s\x1b[0m", "[SEED] Generating notifications for Tom Hisette account...");

  // Generate realistic notifications for Tom Hisette (adminRecord)
  const tomAuthoredTickets = seededTickets.filter((t) => t.authorId === adminRecord.id);
  const tomClaimedTickets = seededTickets.filter(
    (t) => t.assigneeId === adminRecord.id && t.authorId !== adminRecord.id,
  );
  const notificationsToInsert: Array<{
    recipientId: string;
    ticketId: string;
    type: "TICKET_COMMENTED" | "TICKET_STATUS_CHANGED" | "TICKET_ASSIGNED";
    message: string;
    readAt: Date | null;
    createdAt: Date;
  }> = [];

  // 1. Assigned notifications (Tom's tickets claimed by tech or Tom assigned to a ticket)
  tomAuthoredTickets.slice(0, 4).forEach((t, idx) => {
    if (t.assigneeId) {
      notificationsToInsert.push({
        recipientId: adminRecord.id,
        ticketId: t.id,
        type: "TICKET_ASSIGNED",
        message: "A technician claimed your ticket.",
        readAt: idx < 2 ? new Date(t.updatedAt.getTime() + 1000 * 60 * 10) : null,
        createdAt: new Date(t.createdAt.getTime() + 1000 * 60 * 30),
      });
    }
  });

  tomClaimedTickets.slice(0, 4).forEach((t, idx) => {
    notificationsToInsert.push({
      recipientId: adminRecord.id,
      ticketId: t.id,
      type: "TICKET_ASSIGNED",
      message: `You were assigned to ticket: ${t.title}`,
      readAt: idx < 2 ? new Date(t.updatedAt.getTime() + 1000 * 60 * 15) : null,
      createdAt: new Date(t.createdAt.getTime() + 1000 * 60 * 45),
    });
  });

  // 2. Status change notifications on Tom's authored tickets
  tomAuthoredTickets.slice(0, 3).forEach((t, idx) => {
    if (t.status !== "OPEN") {
      notificationsToInsert.push({
        recipientId: adminRecord.id,
        ticketId: t.id,
        type: "TICKET_STATUS_CHANGED",
        message: `Your ticket status changed to ${t.status}.`,
        readAt: idx === 0 ? new Date(t.updatedAt.getTime() + 1000 * 60 * 20) : null,
        createdAt: t.updatedAt,
      });
    }
  });

  // 3. Comment notifications on Tom's tickets
  tomAuthoredTickets.slice(0, 4).forEach((t, idx) => {
    notificationsToInsert.push({
      recipientId: adminRecord.id,
      ticketId: t.id,
      type: "TICKET_COMMENTED",
      message: "A new comment was added to your ticket.",
      readAt: idx < 2 ? new Date(t.updatedAt.getTime() + 1000 * 60 * 5) : null,
      createdAt: new Date(t.createdAt.getTime() + 1000 * 60 * 60),
    });
  });

  if (notificationsToInsert.length > 0) {
    await db.insert(notification).values(notificationsToInsert);
  }

  console.log("\x1b[32m%s\x1b[0m", "\n✔ Database cleared and seeded successfully!");
  console.log("\x1b[32m%s\x1b[0m", `✔ Admin Account: ${adminEmail} (password: ${adminPassword})`);
  console.log("\x1b[32m%s\x1b[0m", "✔ 20 Mock Users created (password: password123)");
  console.log(
    "\x1b[32m%s\x1b[0m",
    "✔ 100 Tickets with claimed technicians, comments & history generated!",
  );
  console.log(
    "\x1b[32m%s\x1b[0m",
    `✔ ${notificationsToInsert.length} Notifications generated for Tom Hisette!`,
  );
}

seed().catch((error) => {
  console.error("\x1b[31m%s\x1b[0m", "[SEED] Failed to seed database:");
  console.error(error);
  process.exit(1);
});
