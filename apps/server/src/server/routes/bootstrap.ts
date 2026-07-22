import app from "../app";
import { isJuniaEmail } from "@c2i_forum/auth/policy";
import { db } from "@c2i_forum/db";
import { user } from "@c2i_forum/db/schema/auth";
import { env } from "@c2i_forum/env/server";
import { count, eq, sql } from "drizzle-orm";
import { z } from "zod";

app.post("/api/bootstrap/admin", async (c) => {
  const expectedToken = env.ADMIN_BOOTSTRAP_TOKEN ?? env.BETTER_AUTH_SECRET;
  if (c.req.header("x-bootstrap-token") !== expectedToken) {
    return c.json(
      {
        error: {
          code: "BOOTSTRAP_TOKEN_INVALID",
          message: "Bootstrap authorization failed",
        },
      },
      401,
    );
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(
      {
        error: {
          code: "INVALID_BOOTSTRAP_REQUEST",
          message: "A Junia user email is required",
        },
      },
      400,
    );
  }

  const parsed = z.object({ email: z.string().email() }).safeParse(body);
  if (!parsed.success || !isJuniaEmail(parsed.data.email)) {
    return c.json(
      {
        error: {
          code: "INVALID_BOOTSTRAP_REQUEST",
          message: "A Junia user email is required",
        },
      },
      400,
    );
  }

  const admin = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(22062026)`);

    const adminResult = await tx
      .select({ adminCount: count() })
      .from(user)
      .where(eq(user.role, "ADMIN"));
    if (Number(adminResult[0]?.adminCount ?? 0) > 0) {
      return null;
    }

    const target = await tx.query.user.findFirst({
      where: eq(user.email, parsed.data.email.toLowerCase()),
    });
    if (!target) {
      return undefined;
    }

    const [promoted] = await tx
      .update(user)
      .set({ role: "ADMIN", updatedAt: new Date() })
      .where(eq(user.id, target.id))
      .returning({ id: user.id, email: user.email, role: user.role });

    return promoted;
  });

  if (admin === null) {
    return c.json(
      {
        error: {
          code: "ADMIN_ALREADY_BOOTSTRAPPED",
          message: "The first Admin is already established",
        },
      },
      409,
    );
  }
  if (!admin) {
    return c.json(
      {
        error: {
          code: "USER_NOT_FOUND",
          message: "The requested User does not exist",
        },
      },
      404,
    );
  }

  return c.json({ admin }, 200);
});
