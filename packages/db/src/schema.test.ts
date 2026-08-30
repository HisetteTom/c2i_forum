import { describe, expect, it } from "bun:test";
import { db, pool } from "./index";
import {
  category,
  comment,
  image,
  moderationAudit,
  notification,
  report,
  reportReasonValues,
  ticket,
  ticketStatusHistory,
  ticketStatusValues,
  user,
  userRoleValues,
} from "./schema";

describe("Database schema unit tests", () => {
  it("exports all database tables correctly", () => {
    expect(db).toBeDefined();
    expect(user).toBeDefined();
    expect(category).toBeDefined();
    expect(ticket).toBeDefined();
    expect(comment).toBeDefined();
    expect(notification).toBeDefined();
    expect(image).toBeDefined();
    expect(report).toBeDefined();
    expect(moderationAudit).toBeDefined();
    expect(ticketStatusHistory).toBeDefined();
    expect(pool).toBeDefined();
  });

  it("exports expected domain enum values", () => {
    expect(userRoleValues).toContain("ADMIN");
    expect(userRoleValues).toContain("TECHNICIAN");
    expect(userRoleValues).toContain("STUDENT");

    expect(ticketStatusValues).toContain("OPEN");
    expect(ticketStatusValues).toContain("IN_PROGRESS");
    expect(ticketStatusValues).toContain("RESOLVED");
    expect(ticketStatusValues).toContain("CLOSED");

    expect(reportReasonValues).toContain("SPAM");
    expect(reportReasonValues).toContain("HARASSMENT");
    expect(reportReasonValues).toContain("ABUSE");
    expect(reportReasonValues).toContain("SECURITY");
    expect(reportReasonValues).toContain("OTHER");
  });
});
