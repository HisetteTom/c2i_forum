import { describe, expect, it } from "bun:test";
import {
  categoryCreateSchema,
  categoryUpdateSchema,
  imageAuthorizeSchema,
  markdownBodySchema,
  moderationDecisionSchema,
  reportCreateSchema,
  roleUpdateSchema,
  ticketCreateSchema,
  ticketListQuerySchema,
  ticketStatusSchema,
} from "../server/schemas";
import { isAdminRole, isStaffRole } from "../server/session";
import {
  handleImageResultError,
  invalidCommentIdError,
  invalidTicketIdError,
  isImageResultError,
  isValidUuid,
} from "../server/routes/tickets/helpers";

describe("Server schemas unit tests", () => {
  it("validates category creation and update schemas", () => {
    const valid = categoryCreateSchema.safeParse({
      name: "General Help",
      slug: "general-help",
      icon: "chat-circle",
    });
    expect(valid.success).toBe(true);

    const invalidSlug = categoryCreateSchema.safeParse({
      name: "General Help",
      slug: "",
      icon: "chat-circle",
    });
    expect(invalidSlug.success).toBe(false);

    const invalidIcon = categoryCreateSchema.safeParse({
      name: "General Help",
      slug: "general-help",
      icon: "INVALID ICON @#$",
    });
    expect(invalidIcon.success).toBe(false);

    const validUpdate = categoryUpdateSchema.safeParse({ name: "Updated Name" });
    expect(validUpdate.success).toBe(true);

    const emptyUpdate = categoryUpdateSchema.safeParse({});
    expect(emptyUpdate.success).toBe(false);
  });

  it("validates markdown body schema and rejects unsafe tags or external images", () => {
    const safeBody = markdownBodySchema.safeParse("This is safe text with *markdown*");
    expect(safeBody.success).toBe(true);

    const unsafeScript = markdownBodySchema.safeParse("Text <script>alert(1)</script>");
    expect(unsafeScript.success).toBe(false);

    const unsafeLink = markdownBodySchema.safeParse("[Click](javascript:alert(1))");
    expect(unsafeLink.success).toBe(false);

    const externalImg = markdownBodySchema.safeParse("![External](https://evil.com/img.png)");
    expect(externalImg.success).toBe(false);
  });

  it("validates ticket creation, list query, and status schemas", () => {
    const validTicket = ticketCreateSchema.safeParse({
      title: "Need assistance with WiFi",
      body: "Cannot connect to student network.",
      categorySlug: "network",
    });
    expect(validTicket.success).toBe(true);

    const listQuery = ticketListQuerySchema.safeParse({
      status: "OPEN",
      limit: "15",
      mine: true,
    });
    expect(listQuery.success).toBe(true);
    if (listQuery.success) {
      expect(listQuery.data.limit).toBe(15);
      expect(listQuery.data.mine).toBe(true);
    }

    expect(ticketStatusSchema.safeParse("RESOLVED").success).toBe(true);
    expect(ticketStatusSchema.safeParse("UNKNOWN").success).toBe(false);
  });

  it("validates image authorization and moderation schemas", () => {
    const validImage = imageAuthorizeSchema.safeParse({
      fileName: "screenshot.png",
      contentType: "image/png",
      size: 1024 * 100,
    });
    expect(validImage.success).toBe(true);

    const invalidImage = imageAuthorizeSchema.safeParse({
      fileName: "script.exe",
      contentType: "application/x-msdownload",
      size: 1024,
    });
    expect(invalidImage.success).toBe(false);

    const validDecision = moderationDecisionSchema.safeParse({
      decision: "APPROVED",
      reason: "Compliant with forum guidelines",
    });
    expect(validDecision.success).toBe(true);
  });

  it("validates report and role update schemas", () => {
    const validReport = reportCreateSchema.safeParse({
      ticketId: "11111111-1111-4111-8111-111111111111",
      reason: "HARASSMENT",
      detail: "Inappropriate language in body.",
    });
    expect(validReport.success).toBe(true);

    const invalidBothTargets = reportCreateSchema.safeParse({
      ticketId: "11111111-1111-4111-8111-111111111111",
      commentId: "22222222-2222-4222-8222-222222222222",
      reason: "SPAM",
    });
    expect(invalidBothTargets.success).toBe(false);

    expect(roleUpdateSchema.safeParse({ role: "ADMIN" }).success).toBe(true);
    expect(roleUpdateSchema.safeParse({ role: "HACKER" }).success).toBe(false);
  });
});

describe("Session & Ticket route helpers unit tests", () => {
  it("evaluates user role permissions correctly", () => {
    expect(isAdminRole("ADMIN")).toBe(true);
    expect(isAdminRole("STUDENT")).toBe(false);
    expect(isAdminRole("TECHNICIAN")).toBe(false);

    expect(isStaffRole("ADMIN")).toBe(true);
    expect(isStaffRole("TECHNICIAN")).toBe(true);
    expect(isStaffRole("STUDENT")).toBe(false);
    expect(isStaffRole("GUEST")).toBe(false);
  });

  it("checks UUID validation and error responses", () => {
    expect(isValidUuid("11111111-1111-4111-8111-111111111111")).toBe(true);
    expect(isValidUuid("invalid-uuid-123")).toBe(false);

    expect(invalidTicketIdError.error.code).toBe("INVALID_TICKET_ID");
    expect(invalidCommentIdError.error.code).toBe("INVALID_COMMENT_ID");
  });

  it("handles image error type guards and response generators", () => {
    const invalidRef = { kind: "invalid-image-reference" as const, message: "Bad image link" };
    expect(isImageResultError(invalidRef)).toBe(true);
    const errRes1 = handleImageResultError(invalidRef);
    expect(errRes1.status).toBe(400);
    expect(errRes1.body.error.code).toBe("INVALID_IMAGE_REFERENCE");

    const limitExceeded = { kind: "image-limit-exceeded" as const, message: "Too many images" };
    expect(isImageResultError(limitExceeded)).toBe(true);
    const errRes2 = handleImageResultError(limitExceeded);
    expect(errRes2.status).toBe(400);
    expect(errRes2.body.error.code).toBe("IMAGE_LIMIT_EXCEEDED");

    expect(isImageResultError({ kind: "created" })).toBe(false);
  });
});
