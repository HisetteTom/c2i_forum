import { beforeEach, describe, expect, test } from "vitest";
import { db, sql, resetDatabase } from "./test-utils";
import { createCategory, createStaffCookie, createUser } from "./ticket-fixtures";
import {
  changeTicketStatus,
  claimTicket,
  clearSolution,
  createComment,
  createTicket,
  deleteComment,
  getTicketStatusHistory,
  setSolution,
  updateComment,
} from "../server/ticket-discussion-service";

beforeEach(resetDatabase);

describe("Ticket domain module (ticket-discussion-service)", () => {
  test("createTicket enforces category activity, duplicates, and abuse holding", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "hardware");
    const authorId = await createUser("student-domain@junia.com");
    if (!authorId) throw new Error("Author user not created");

    // 1. Missing category
    const missingRes = await createTicket({
      authorId,
      categorySlug: "nonexistent",
      title: "Broken mouse",
      body: "The mouse wheel is broken.",
    });
    expect(missingRes.kind).toBe("category-not-found");

    // 2. Active category creation
    const createdRes = await createTicket({
      authorId,
      categorySlug: "hardware",
      title: "Broken mouse",
      body: "The mouse wheel is broken.",
    });
    expect(createdRes.kind).toBe("created");
    if (createdRes.kind !== "created") return;
    expect(createdRes.ticket.title).toBe("Broken mouse");
    expect(createdRes.ticket.status).toBe("OPEN");
    expect(createdRes.ticket.moderationStatus).toBe("APPROVED");

    // 3. Duplicate detection within 10 minutes
    const duplicateRes = await createTicket({
      authorId,
      categorySlug: "hardware",
      title: "Broken mouse",
      body: "The mouse wheel is broken.",
    });
    expect(duplicateRes.kind).toBe("duplicate");

    // 4. Inactive / archived category
    await db.execute(sql`UPDATE "category" SET is_active = false WHERE slug = 'hardware'`);
    const inactiveRes = await createTicket({
      authorId,
      categorySlug: "hardware",
      title: "Different title",
      body: "Different body.",
    });
    expect(inactiveRes.kind).toBe("category-inactive");
  });

  test("claimTicket enforces staff role, mutual exclusion, and toggle release", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "network");
    const studentId = await createUser("student-claim@junia.com", "STUDENT");
    const technicianA = await createUser("tech-a@junia.com", "TECHNICIAN");
    const technicianB = await createUser("tech-b@junia.com", "TECHNICIAN");
    if (!studentId || !technicianA || !technicianB) throw new Error("Users not created");

    const createdRes = await createTicket({
      authorId: studentId,
      categorySlug: "network",
      title: "Wi-Fi dropout",
      body: "Drops every 10 minutes.",
    });
    expect(createdRes.kind).toBe("created");
    if (createdRes.kind !== "created") return;
    const ticketId = createdRes.ticket.id;

    // Student cannot claim ticket
    const studentClaim = await claimTicket({
      ticketId,
      actorId: studentId,
      actorRole: "STUDENT",
    });
    expect(studentClaim.kind).toBe("forbidden");

    // Technician A claims ticket
    const techAClaim = await claimTicket({
      ticketId,
      actorId: technicianA,
      actorRole: "TECHNICIAN",
    });
    expect(techAClaim).toMatchObject({
      kind: "updated",
      ticketId,
      assigneeId: technicianA,
    });

    // Technician B cannot steal assigned ticket
    const techBConflict = await claimTicket({
      ticketId,
      actorId: technicianB,
      actorRole: "TECHNICIAN",
    });
    expect(techBConflict.kind).toBe("assigned");

    // Technician A unclaims ticket
    const techARelease = await claimTicket({
      ticketId,
      actorId: technicianA,
      actorRole: "TECHNICIAN",
    });
    expect(techARelease).toMatchObject({
      kind: "updated",
      ticketId,
      assigneeId: null,
    });

    // Technician B can now claim it
    const techBClaim = await claimTicket({
      ticketId,
      actorId: technicianB,
      actorRole: "TECHNICIAN",
    });
    expect(techBClaim).toMatchObject({
      kind: "updated",
      ticketId,
      assigneeId: technicianB,
    });
  });

  test("handles full discussion lifecycle: comments, auto-progress, solution, and status history", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "systems");
    const studentId = await createUser("student-full@junia.com", "STUDENT");
    const technicianId = await createUser("tech-full@junia.com", "TECHNICIAN");
    if (!studentId || !technicianId) throw new Error("Users not created");

    const createdRes = await createTicket({
      authorId: studentId,
      categorySlug: "systems",
      title: "Linux VM issue",
      body: "Cannot SSH to VM.",
    });
    if (createdRes.kind !== "created") throw new Error("Ticket creation failed");
    const ticketId = createdRes.ticket.id;

    // 1. Student adds comment
    const studentComment = await createComment({
      ticketId,
      authorId: studentId,
      authorRole: "STUDENT",
      body: "Port 22 connection timed out.",
    });
    expect(studentComment.kind).toBe("created");
    if (studentComment.kind !== "created") return;
    expect(studentComment.status).toBe("OPEN");

    // 2. Technician adds comment -> auto-transition to IN_PROGRESS
    const techComment = await createComment({
      ticketId,
      authorId: technicianId,
      authorRole: "TECHNICIAN",
      body: "Checking firewall rules.",
    });
    expect(techComment.kind).toBe("created");
    if (techComment.kind !== "created") return;
    expect(techComment.status).toBe("IN_PROGRESS");

    // 3. Edit & Delete (redact) comment
    const updateRes = await updateComment({
      ticketId,
      commentId: studentComment.comment.id,
      authorId: studentId,
      body: "Port 22 connection refused.",
    });
    expect(updateRes.kind).toBe("updated");

    const deleteRes = await deleteComment({
      ticketId,
      commentId: studentComment.comment.id,
      authorId: studentId,
    });
    expect(deleteRes.kind).toBe("deleted");
    if (deleteRes.kind === "deleted") {
      expect(deleteRes.comment.isRedacted).toBe(true);
    }

    // 4. Solution toggle
    const setSolRes = await setSolution({
      ticketId,
      commentId: techComment.comment.id,
      authorId: studentId,
    });
    expect(setSolRes.kind).toBe("updated");
    if (setSolRes.kind === "updated") {
      expect(setSolRes.ticket.status).toBe("RESOLVED");
    }

    // Solution cannot be edited while active
    const editSolRes = await updateComment({
      ticketId,
      commentId: techComment.comment.id,
      authorId: technicianId,
      body: "Modified solution",
    });
    expect(editSolRes.kind).toBe("solution-protected");

    // Clear solution
    const clearSolRes = await clearSolution({
      ticketId,
      authorId: studentId,
    });
    expect(clearSolRes.kind).toBe("cleared");

    // 5. Change ticket status and inspect history
    const statusRes = await changeTicketStatus({
      ticketId,
      status: "CLOSED",
      actorId: technicianId,
      actorRole: "ADMIN",
    });
    expect(statusRes.kind).toBe("updated");

    const historyRes = await getTicketStatusHistory(ticketId);
    expect(historyRes.kind).toBe("found");
    if (historyRes.kind === "found") {
      expect(historyRes.history.length).toBeGreaterThanOrEqual(2);
    }
  });
});
