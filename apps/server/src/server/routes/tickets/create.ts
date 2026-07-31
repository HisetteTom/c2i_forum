import app from "../../app";
import { db } from "@c2i_forum/db";
import { moderationAudit } from "@c2i_forum/db/schema/moderation-audit";
import { category } from "@c2i_forum/db/schema/category";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { and, eq, gt } from "drizzle-orm";
import {
  attachImagesToTicket,
  validateOwnedImageReferences,
  parseContentImageReferences,
} from "../../image-service";
import { categorySlugPattern, shouldHoldContent, ticketCreateSchema } from "../../schemas";
import { serializeTicket } from "../../serializers";

const inactiveCategoryError = {
  error: { code: "CATEGORY_INACTIVE", message: "Category is archived" },
};

import { createRoute } from "@hono/zod-openapi";

const createTicketRoute = createRoute({
  method: "post",
  path: "/api/tickets",
  tags: ["Tickets"],
  summary: "Create a new ticket",
  responses: {
    201: { description: "Ticket created" },
    400: { description: "Invalid ticket parameters or image references" },
    404: { description: "Category not found" },
    409: { description: "Category inactive or duplicate submission" },
    500: { description: "Ticket creation failed" },
  },
});

app.openapi(createTicketRoute, async (c) => {
  const parsed = ticketCreateSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return c.json(
      {
        error: {
          code: "INVALID_TICKET",
          message: "Ticket title, body, and Category are invalid",
        },
      },
      400,
    );
  }
  if (!categorySlugPattern.test(parsed.data.categorySlug)) {
    return c.json(
      {
        error: {
          code: "INVALID_CATEGORY",
          message: "Category slug must use lowercase letters, numbers, and hyphens",
        },
      },
      400,
    );
  }

  const selectedCategory = await db.query.category.findFirst({
    where: eq(category.slug, parsed.data.categorySlug),
  });
  if (!selectedCategory) {
    return c.json(
      {
        error: {
          code: "CATEGORY_NOT_FOUND",
          message: "Category was not found",
        },
      },
      404,
    );
  }
  if (!selectedCategory.isActive) {
    return c.json(inactiveCategoryError, 409);
  }

  const session = c.get("forumSession");
  const duplicate = await db.query.ticket.findFirst({
    where: and(
      eq(ticket.authorId, session.user.id),
      eq(ticket.categoryId, selectedCategory.id),
      eq(ticket.title, parsed.data.title),
      eq(ticket.body, parsed.data.body),
      gt(ticket.createdAt, new Date(Date.now() - 10 * 60 * 1000)),
    ),
  });
  if (duplicate) {
    return c.json(
      { error: { code: "DUPLICATE_SUBMISSION", message: "Duplicate submission detected" } },
      409,
    );
  }
  const imageReferences = parseContentImageReferences(parsed.data.body, "Ticket");
  if (imageReferences.kind === "invalid") {
    return c.json(
      { error: { code: "INVALID_IMAGE_REFERENCE", message: imageReferences.message } },
      400,
    );
  }
  if (imageReferences.kind === "limit-exceeded") {
    return c.json(
      {
        error: {
          code: "IMAGE_LIMIT_EXCEEDED",
          message: imageReferences.message,
        },
      },
      400,
    );
  }
  const imageReferenceError = await validateOwnedImageReferences(
    imageReferences.ids,
    session.user.id,
  );
  if (imageReferenceError) {
    return c.json(
      { error: { code: "INVALID_IMAGE_REFERENCE", message: imageReferenceError } },
      400,
    );
  }
  const isHeld = shouldHoldContent(`${parsed.data.title}\n${parsed.data.body}`);
  try {
    const result = await db.transaction(async (tx) => {
      const [activeCategory] = await tx
        .update(category)
        .set({ isActive: true })
        .where(and(eq(category.id, selectedCategory.id), eq(category.isActive, true)))
        .returning({ id: category.id });
      if (!activeCategory) return { kind: "inactive" as const };

      const [created] = await tx
        .insert(ticket)
        .values({
          title: parsed.data.title,
          body: parsed.data.body,
          authorId: session.user.id,
          categoryId: activeCategory.id,
          moderationStatus: isHeld ? "PENDING" : "APPROVED",
          moderationMessage: isHeld ? "Content is pending moderation review." : null,
        })
        .returning();
      if (!created) throw new Error("Ticket insert returned no row");
      await attachImagesToTicket(tx, {
        ids: imageReferences.ids,
        ticketId: created.id,
        uploaderId: session.user.id,
        isVisible: !isHeld,
      });
      if (isHeld) {
        await tx.insert(moderationAudit).values({
          targetType: "TICKET",
          targetId: created.id,
          action: "HELD",
          source: "HELD",
          actorId: session.user.id,
          reason: "Automated policy review",
        });
      }
      return { kind: "created" as const, created };
    });
    if (result.kind === "inactive") {
      return c.json(inactiveCategoryError, 409);
    }
    const created = result.created;

    return c.json(
      {
        ticket: serializeTicket({
          ticket: created,
          author: {
            name: session.user.name,
            role: session.user.role,
          },
          category: {
            id: selectedCategory.id,
            name: selectedCategory.name,
            slug: selectedCategory.slug,
            description: selectedCategory.description,
            icon: selectedCategory.icon,
          },
        }),
      },
      201,
    );
  } catch {
    return c.json(
      {
        error: {
          code: "TICKET_CREATE_FAILED",
          message: "Ticket could not be created",
        },
      },
      500,
    );
  }
});
