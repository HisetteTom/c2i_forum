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

async function runSimulation() {
  const { db } = await import("../packages/db/src/index");
  const { auth } = await import("../packages/auth/src/index");
  const { category } = await import("../packages/db/src/schema/category");
  const { user } = await import("../packages/db/src/schema/auth");
  const { ticket } = await import("../packages/db/src/schema/ticket");
  const { comment } = await import("../packages/db/src/schema/comment");
  const { image } = await import("../packages/db/src/schema/image");
  const { ticketStatusHistory } = await import("../packages/db/src/schema/ticket-status-history");
  const { notification } = await import("../packages/db/src/schema/notification");
  const { report } = await import("../packages/db/src/schema/report");
  const { moderationAudit } = await import("../packages/db/src/schema/moderation-audit");
  const { eq, sql } = await import("drizzle-orm");

  console.log("\x1b[35m[1/6] Wiping entire database...\x1b[0m");

  await db.execute(
    sql.raw(
      'TRUNCATE TABLE "notification", "moderation_audit", "report", "image", "comment", "ticket_status_history", "ticket", "category", "session", "account", "verification", "user" CASCADE',
    ),
  );

  console.log("\x1b[35m[2/6] Seeding system categories...\x1b[0m");

  const categories = await db
    .insert(category)
    .values([
      {
        name: "Wi-Fi & Network",
        slug: "wifi",
        description: "Campus Wi-Fi connectivity, VPN, and network infrastructure issues",
        icon: "wifi-high",
      },
      {
        name: "Software & Applications",
        slug: "software",
        description: "Development tools, IDEs, software licenses, and OS support",
        icon: "cpu",
      },
      {
        name: "Hardware & Equipment",
        slug: "hardware",
        description: "Lab computers, printers, monitors, and physical peripherals",
        icon: "desktop",
      },
      {
        name: "User Accounts & Access",
        slug: "accounts",
        description: "JUNIA account access, credentials, permissions, and authentication",
        icon: "key",
      },
    ])
    .returning();

  console.log("\x1b[35m[3/6] Registering admin, technicians, and students...\x1b[0m");

  const seedAccounts = [
    { email: "admin@junia.com", name: "System Administrator", role: "ADMIN" as const },
    { email: "tech.sarah@junia.com", name: "Sarah Connor (Tech)", role: "TECHNICIAN" as const },
    { email: "tech.marcus@junia.com", name: "Marcus Vance (Tech)", role: "TECHNICIAN" as const },
    { email: "alice.dupont@student.junia.com", name: "Alice Dupont", role: "STUDENT" as const },
    { email: "bob.martin@student.junia.com", name: "Bob Martin", role: "STUDENT" as const },
    { email: "claire.bernard@student.junia.com", name: "Claire Bernard", role: "STUDENT" as const },
    { email: "david.leroy@student.junia.com", name: "David Leroy", role: "STUDENT" as const },
  ];

  const createdUsers: Array<{ id: string; email: string; name: string; role: string }> = [];

  for (const acc of seedAccounts) {
    await auth.api.signUpEmail({
      body: {
        email: acc.email,
        password: "password123",
        name: acc.name,
      },
    });

    await db
      .update(user)
      .set({ role: acc.role, emailVerified: true })
      .where(eq(user.email, acc.email));

    const record = await db.query.user.findFirst({
      where: eq(user.email, acc.email),
    });

    if (record) {
      createdUsers.push(record);
    }
  }

  const adminUser = createdUsers.find((u) => u.role === "ADMIN");
  if (!adminUser) throw new Error("Admin user not found");
  const techUsers = createdUsers.filter((u) => u.role === "TECHNICIAN");
  const studentUsers = createdUsers.filter((u) => u.role === "STUDENT");

  console.log(
    "\x1b[35m[4/6] Creating tickets with image attachments, triage, and status history...\x1b[0m",
  );

  const sampleTicketData = [
    {
      title: "Eduroam connection drops on MacBook in Lab 304",
      categorySlug: "wifi",
      body: "Whenever I move between amphitheater B and lab 304, the Wi-Fi authentication fails with a TLS handshake error.\n\nSteps:\n1. Connect to eduroam.\n2. Roam across access points.\n3. Packet loss spikes to 80%.",
      imageName: "wifi_diagnostic_log.png",
      status: "RESOLVED" as const,
      assignee: techUsers[0],
      author: studentUsers[0],
    },
    {
      title: "MATLAB license server unreachable from campus VPN",
      categorySlug: "software",
      body: "FlexNet license manager returns error -15 when attempting to start Simulink via OpenVPN profile.",
      imageName: "license_error_modal.png",
      status: "IN_PROGRESS" as const,
      assignee: techUsers[1],
      author: studentUsers[1],
    },
    {
      title: "Lab 102 3D Printer filament jam and extruder error",
      categorySlug: "hardware",
      body: "The Ultimaker S5 extruder is clicking and feeding no material. Extruder temperature reading shows erratic jumps.",
      imageName: "extruder_jam_photo.jpg",
      status: "OPEN" as const,
      assignee: null,
      author: studentUsers[2],
    },
    {
      title: "Moodle authentication redirect loop for exam submission",
      categorySlug: "accounts",
      body: "Clicking on the CS-402 assignment submission link redirects back to JUNIA CAS login infinitely.",
      imageName: "redirect_trace.png",
      status: "RESOLVED" as const,
      assignee: techUsers[0],
      author: studentUsers[3],
    },
    {
      title: "Ethernet wall jack broken at desk 18 in computer room",
      categorySlug: "hardware",
      body: "The RJ45 clip is snapped inside the socket and does not hold cables.",
      imageName: "wall_socket.jpg",
      status: "OPEN" as const,
      assignee: null,
      author: studentUsers[0],
    },
  ];

  const createdTickets: Array<{ id: string; title: string; authorId: string; status: string }> = [];

  for (const t of sampleTicketData) {
    const matchedCategory = categories.find((c) => c.slug === t.categorySlug);
    if (!matchedCategory) throw new Error(`Category ${t.categorySlug} not found`);

    const [img] = await db
      .insert(image)
      .values({
        uploaderId: t.author.id,
        objectKey: `simulated/${faker.string.uuid()}-${t.imageName}`,
        originalName: t.imageName,
        mimeType: t.imageName.endsWith(".png") ? "image/png" : "image/jpeg",
        size: faker.number.int({ min: 150000, max: 2500000 }),
        width: 1920,
        height: 1080,
        status: "ATTACHED",
        isVisible: true,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      })
      .returning();

    const fullBody = `${t.body}\n\n![${t.imageName}](${img.id})`;

    const [newTicket] = await db
      .insert(ticket)
      .values({
        title: t.title,
        body: fullBody,
        authorId: t.author.id,
        categoryId: matchedCategory.id,
        status: t.status,
        assigneeId: t.assignee ? t.assignee.id : null,
        moderationStatus: "APPROVED",
        isVisible: true,
      })
      .returning();

    await db.update(image).set({ ticketId: newTicket.id }).where(eq(image.id, img.id));

    await db.insert(ticketStatusHistory).values({
      ticketId: newTicket.id,
      fromStatus: null,
      toStatus: "OPEN",
      changedById: t.author.id,
    });

    if (t.status !== "OPEN" && t.assignee) {
      await db.insert(ticketStatusHistory).values({
        ticketId: newTicket.id,
        fromStatus: "OPEN",
        toStatus: t.status,
        changedById: t.assignee.id,
      });
    }

    createdTickets.push({
      id: newTicket.id,
      title: newTicket.title,
      authorId: t.author.id,
      status: t.status,
    });
  }

  console.log(
    "\x1b[35m[5/6] Simulating replies, solution marks, reports, and notifications...\x1b[0m",
  );

  for (let idx = 0; idx < createdTickets.length; idx++) {
    const t = createdTickets[idx];
    const tech = techUsers[idx % techUsers.length];
    const student = studentUsers[(idx + 1) % studentUsers.length];

    await db.insert(comment).values({
      ticketId: t.id,
      authorId: tech.id,
      body: `Hello, technician assigned. Investigating the issue logs right now.`,
      isSolution: false,
      moderationStatus: "APPROVED",
    });

    await db.insert(comment).values({
      ticketId: t.id,
      authorId: student.id,
      body: `Confirmed, I experienced the exact same error code yesterday.`,
      isSolution: false,
      moderationStatus: "APPROVED",
    });

    if (t.status === "RESOLVED") {
      await db.insert(comment).values({
        ticketId: t.id,
        authorId: tech.id,
        body: `Resolution applied: Access point configuration rebooted and certificate chains refreshed on the RADIUS server. Please reconnect.`,
        isSolution: true,
        moderationStatus: "APPROVED",
      });

      await db.insert(notification).values({
        recipientId: t.authorId,
        ticketId: t.id,
        type: "TICKET_STATUS_CHANGED",
        message: `Your ticket "${t.title}" was resolved by ${tech.name}.`,
        readAt: null,
      });

      await db.insert(notification).values({
        recipientId: t.authorId,
        ticketId: t.id,
        type: "TICKET_COMMENTED",
        message: `${tech.name} marked a solution on your ticket.`,
        readAt: null,
      });
    } else {
      await db.insert(notification).values({
        recipientId: t.authorId,
        ticketId: t.id,
        type: "TICKET_COMMENTED",
        message: `${tech.name} replied to your ticket.`,
        readAt: null,
      });
    }

    if (idx === 0) {
      await db.insert(report).values({
        reporterId: student.id,
        ticketId: t.id,
        reason: "OTHER",
        detail: "Test moderation report for quality check",
        status: "OPEN",
      });

      await db.insert(moderationAudit).values({
        targetType: "TICKET",
        targetId: t.id,
        actorId: adminUser.id,
        action: "APPROVED",
        source: "REPORT",
        reason: "Moderation review passed",
      });
    }
  }

  console.log(
    "\x1b[35m[6/6] Exercising live HTTP endpoints to feed Prometheus & Grafana metrics...\x1b[0m",
  );

  const serverUrl = process.env.BETTER_AUTH_URL || "http://localhost:3000";
  const endpointsToHit = [
    { method: "GET", path: "/healthz" },
    { method: "GET", path: "/readyz" },
    { method: "GET", path: "/api/categories" },
    { method: "GET", path: "/api/tickets" },
    { method: "GET", path: `/api/tickets/${createdTickets[0].id}` },
    { method: "GET", path: "/metrics" },
  ];

  for (const ep of endpointsToHit) {
    try {
      const res = await fetch(`${serverUrl}${ep.path}`, {
        method: ep.method,
        headers: { "Content-Type": "application/json" },
      });
      console.log(`  \x1b[32m✔\x1b[0m [${ep.method}] ${ep.path} -> ${res.status}`);
    } catch {
      console.log(
        `  \x1b[33m⚠\x1b[0m [${ep.method}] ${ep.path} (Server offline or port unreachable - DB seeded directly)`,
      );
    }
  }

  console.log("\n\x1b[32m✔ Full End-to-End Simulation & DB Seeding Completed Successfully!\x1b[0m");
  console.log(
    "\x1b[36m────────────────────────────────────────────────────────────────────────\x1b[0m",
  );
  console.log(`\x1b[1mAdmin Account:\x1b[0m        admin@junia.com (password: password123)`);
  console.log(
    `\x1b[1mTechnicians:\x1b[0m          tech.sarah@junia.com, tech.marcus@junia.com (password: password123)`,
  );
  console.log(
    `\x1b[1mStudents:\x1b[0m             alice.dupont@student.junia.com, bob.martin@student.junia.com (password: password123)`,
  );
  console.log(
    `\x1b[1mTickets Created:\x1b[0m      ${createdTickets.length} tickets with images, comments & solutions`,
  );
  console.log(`\x1b[1mNotifications:\x1b[0m        Active unread notifications generated in DB`);
  console.log(
    "\x1b[36m────────────────────────────────────────────────────────────────────────\x1b[0m\n",
  );
}

runSimulation()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("\x1b[31mSimulation failed:\x1b[0m", err);
    process.exit(1);
  });
