import { beforeEach, describe, expect, test } from "vitest";
import app from "../index";
import { db, sql, headers, origin, signUp, cookieFrom } from "./test-utils";
import { createStaffCookie, createCategory } from "./ticket-fixtures";
import sharp from "sharp";
import { getImageStorage } from "../images";
import { resetDatabase } from "./test-utils";

beforeEach(resetDatabase);
describe("ticket discovery", () => {
  test("authorizes, validates, attaches, and refreshes a private Image", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "accounts");
    const studentCookie = cookieFrom(await signUp("image-student@junia.com"));
    const png = await sharp({
      create: {
        width: 2,
        height: 3,
        channels: 4,
        background: { r: 245, g: 169, b: 127, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const authorizationResponse = await app.request("/api/images/authorize", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        fileName: "diagnostic.png",
        contentType: "image/png",
        size: png.byteLength,
      }),
    });
    const authorization = (await authorizationResponse.json()) as {
      image: { id: string; objectKey: string };
    };
    expect(authorizationResponse.status).toBe(201);

    await getImageStorage().put(authorization.image.objectKey, {
      body: png,
      contentType: "image/png",
      contentLength: png.byteLength,
    });
    const completeResponse = await app.request(`/api/images/${authorization.image.id}/complete`, {
      method: "POST",
      headers: { origin, cookie: studentCookie },
    });
    expect(completeResponse.status).toBe(200);

    const ticketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Image-backed ticket",
        body: `![Diagnostic screenshot](attachment://${authorization.image.id})`,
        categorySlug: "accounts",
      }),
    });
    const ticketBody = (await ticketResponse.json()) as { ticket: { id: string } };
    expect(ticketResponse.status).toBe(201);

    const detailResponse = await app.request(`/api/tickets/${ticketBody.ticket.id}`, {
      headers: { origin, cookie: studentCookie },
    });
    const detailBody = (await detailResponse.json()) as {
      ticket: {
        images: Array<{ id: string; url: string; width: number; height: number }>;
        body: string;
      };
    };
    expect(detailBody.ticket.body).toContain(`attachment://${authorization.image.id}`);
    expect(detailBody.ticket.images).toMatchObject([
      {
        id: authorization.image.id,
        url: expect.stringContaining("memory://"),
        width: 2,
        height: 3,
      },
    ]);

    const refreshResponse = await app.request(`/api/images/${authorization.image.id}/url`, {
      headers: { origin, cookie: studentCookie },
    });
    expect(refreshResponse.status).toBe(200);
    expect((await refreshResponse.json()) as { expiresIn: number }).toMatchObject({
      expiresIn: 3600,
    });

    const downloadResponse = await app.request(`/api/images/${authorization.image.id}/download`, {
      headers: { origin, cookie: studentCookie },
    });
    expect(downloadResponse.status).toBe(302);
    expect(downloadResponse.headers.get("location")).toContain("download=diagnostic.png");
  });
  test("rejects external or invalid content and cleans expired quarantine uploads", async () => {
    const unauthenticatedResponse = await app.request("/api/images/authorize", {
      method: "POST",
      headers,
      body: JSON.stringify({ fileName: "x.png", contentType: "image/png", size: 4 }),
    });
    expect(unauthenticatedResponse.status).toBe(401);

    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "accounts");
    const studentCookie = cookieFrom(await signUp("image-validation@junia.com"));
    const authorizationResponse = await app.request("/api/images/authorize", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ fileName: "invalid.png", contentType: "image/png", size: 4 }),
    });
    const authorization = (await authorizationResponse.json()) as {
      image: { id: string; objectKey: string };
    };
    await getImageStorage().put(authorization.image.objectKey, {
      body: new TextEncoder().encode("nope"),
      contentType: "image/png",
      contentLength: 4,
    });
    const completeResponse = await app.request(`/api/images/${authorization.image.id}/complete`, {
      method: "POST",
      headers: { origin, cookie: studentCookie },
    });
    expect(completeResponse.status).toBe(400);

    const externalResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "External image attempt",
        body: "![remote]( https://evil.example/image.png )",
        categorySlug: "accounts",
      }),
    });
    expect(externalResponse.status).toBe(400);

    const quarantineResponse = await app.request("/api/images/authorize", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ fileName: "stale.png", contentType: "image/png", size: 4 }),
    });
    const quarantine = (await quarantineResponse.json()) as { image: { id: string } };
    await db.execute(
      sql`UPDATE "image" SET "expires_at" = now() - interval '1 hour' WHERE "id" = ${quarantine.image.id}`,
    );
    const cleanupResponse = await app.request("/api/internal/images/cleanup", {
      method: "POST",
      headers: {
        "x-bootstrap-token":
          process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "",
      },
    });
    expect(cleanupResponse.status).toBe(200);
    expect((await cleanupResponse.json()) as { deleted: number }).toMatchObject({ deleted: 1 });
  });
});
