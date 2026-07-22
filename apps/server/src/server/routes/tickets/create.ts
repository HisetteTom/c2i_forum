import app from "../../app";
import { db } from "@c2i_forum/db";
import { moderationAudit } from "@c2i_forum/db/schema/moderation-audit";
import { category } from "@c2i_forum/db/schema/category";
import { image } from "@c2i_forum/db/schema/image";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { getOwnedImageReferences } from "../../image-service";
import { categorySlugPattern, shouldHoldContent, ticketCreateSchema } from "../../schemas";
import { extractImageReferences, MAX_IMAGES_PER_CONTENT } from "../../../images";
import { serializeTicket } from "../../serializers";

app.post("/api/tickets", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }

  const parsed = ticketCreateSchema.safeParse(body);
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
    return c.json(
      {
        error: {
          code: "CATEGORY_INACTIVE",
          message: "Category is archived",
        },
      },
      409,
    );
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
  const imageReferences = extractImageReferences(parsed.data.body);
  if (imageReferences.error) {
    return c.json(
      { error: { code: "INVALID_IMAGE_REFERENCE", message: imageReferences.error } },
      400,
    );
  }
  if (imageReferences.ids.length > MAX_IMAGES_PER_CONTENT) {
    return c.json(
      {
        error: {
          code: "IMAGE_LIMIT_EXCEEDED",
          message: "A Ticket may contain at most five Images",
        },
      },
      400,
    );
  }
  const ownedImages = await getOwnedImageReferences(
    imageReferences.ids,
    c.get("forumSession").user.id,
  );
  if (ownedImages.error) {
    return c.json({ error: { code: "INVALID_IMAGE_REFERENCE", message: ownedImages.error } }, 400);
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
      if (imageReferences.ids.length > 0) {
        await tx
          .update(image)
          .set({
            ticketId: created.id,
            status: "ATTACHED",
            attachedAt: new Date(),
            isVisible: !isHeld,
          })
          .where(
            and(
              inArray(image.id, imageReferences.ids),
              eq(image.uploaderId, session.user.id),
              isNull(image.ticketId),
              isNull(image.commentId),
            ),
          );
      }
      if (isHeld) {
        await tx.insert(moderationAudit).values({
          targetType: "TICKET",
          targetId: created.id,
          action: "HELD",
          actorId: session.user.id,
          reason: "Automated policy review",
        });
      }
      return { kind: "created" as const, created };
    });
    if (result.kind === "inactive") {
      return c.json(
        {
          error: {
            code: "CATEGORY_INACTIVE",
            message: "Category is archived",
          },
        },
        409,
      );
    }
    const created = result.created;
    if (!created) {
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
