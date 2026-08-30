import { beforeEach, describe, expect, test } from "vitest";
import { db, sql, signUp } from "./test-utils";
import { resetDatabase } from "./test-utils";
import {
  createReport,
  decideModeration,
  getModerationAuditLog,
  getModerationQueue,
} from "../server/moderation-service";
import { category } from "@c2i_forum/db/schema/category";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { comment } from "@c2i_forum/db/schema/comment";

beforeEach(resetDatabase);

describe("moderation service", () => {
  async function setupUsers() {
    const adminRes = await signUp("mod-srv-admin@junia.com");
    // SAFETY: signUp endpoint returns JSON payload with user object.
    const adminJson = (await adminRes.json()) as { user: { id: string } };
    await db.execute(sql`UPDATE "user" SET role = 'ADMIN' WHERE email = 'mod-srv-admin@junia.com'`);
    const studentRes = await signUp("mod-srv-student@junia.com");
    // SAFETY: signUp endpoint returns JSON payload with user object.
    const studentJson = (await studentRes.json()) as { user: { id: string } };
    const [createdCategory] = await db
      .insert(category)
      .values({ name: "General", slug: "general" })
      .returning();
    return { admin: adminJson.user, student: studentJson.user, category: createdCategory! };
  }

  test("getModerationQueue returns held items and open reports", async () => {
    const { student, category: cat } = await setupUsers();

    const [heldTicket] = await db
      .insert(ticket)
      .values({
        title: "Held Ticket",
        body: "Offensive text",
        authorId: student.id,
        categoryId: cat.id,
        moderationStatus: "PENDING",
        isVisible: false,
      })
      .returning();

    const [safeTicket] = await db
      .insert(ticket)
      .values({
        title: "Safe Ticket",
        body: "Normal text",
        authorId: student.id,
        categoryId: cat.id,
        moderationStatus: "APPROVED",
        isVisible: true,
      })
      .returning();

    const reportRes = await createReport({
      reporterId: student.id,
      ticketId: safeTicket!.id,
      reason: "SPAM",
      detail: "Looks like spam",
    });
    expect(reportRes.kind).toBe("created");

    const queue = await getModerationQueue();
    expect(queue.some((i) => i.id === `held:${heldTicket!.id}`)).toBe(true);
    expect(queue.some((i) => i.source === "REPORT")).toBe(true);
  });

  test("createReport validates target and prevents duplicates", async () => {
    const { student, category: cat } = await setupUsers();
    const [t] = await db
      .insert(ticket)
      .values({
        title: "Target Ticket",
        body: "Target body",
        authorId: student.id,
        categoryId: cat.id,
        moderationStatus: "APPROVED",
      })
      .returning();

    const invalidTarget = await createReport({
      reporterId: student.id,
      ticketId: "00000000-0000-4000-8000-000000000000",
      reason: "SPAM",
    });
    expect(invalidTarget.kind).toBe("target-not-found");

    const success = await createReport({
      reporterId: student.id,
      ticketId: t!.id,
      reason: "SPAM",
    });
    expect(success.kind).toBe("created");

    const duplicate = await createReport({
      reporterId: student.id,
      ticketId: t!.id,
      reason: "SPAM",
    });
    expect(duplicate.kind).toBe("duplicate");
  });

  test("decideModeration handles held approvals, redactions, and deletions", async () => {
    const { admin, student, category: cat } = await setupUsers();

    const [heldTicket] = await db
      .insert(ticket)
      .values({
        title: "Pending Ticket",
        body: "Pending body",
        authorId: student.id,
        categoryId: cat.id,
        moderationStatus: "PENDING",
        isVisible: false,
      })
      .returning();

    const approval = await decideModeration({
      targetType: "TICKET",
      targetId: heldTicket!.id,
      decision: "APPROVED",
      actorId: admin.id,
    });
    expect(approval.kind).toBe("success");

    const updated = await db.query.ticket.findFirst({
      where: (tbl, { eq }) => eq(tbl.id, heldTicket!.id),
    });
    expect(updated?.moderationStatus).toBe("APPROVED");
    expect(updated?.isVisible).toBe(true);

    const [heldComment] = await db
      .insert(comment)
      .values({
        ticketId: heldTicket!.id,
        authorId: student.id,
        body: "Bad comment",
        moderationStatus: "PENDING",
      })
      .returning();

    const redaction = await decideModeration({
      targetType: "COMMENT",
      targetId: heldComment!.id,
      decision: "REDACTED",
      actorId: admin.id,
    });
    expect(redaction.kind).toBe("success");

    const redactedComment = await db.query.comment.findFirst({
      where: (tbl, { eq }) => eq(tbl.id, heldComment!.id),
    });
    expect(redactedComment?.isRedacted).toBe(true);
    expect(redactedComment?.body).toBe("[REDACTED]");

    const deletion = await decideModeration({
      targetType: "COMMENT",
      targetId: heldComment!.id,
      decision: "DELETED",
      actorId: admin.id,
    });
    expect(deletion.kind).toBe("not-found"); // Already approved/redacted, no longer PENDING

    const auditLog = await getModerationAuditLog(10);
    expect(auditLog.length).toBeGreaterThanOrEqual(2);
  });
});
