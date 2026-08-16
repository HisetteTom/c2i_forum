import { beforeEach, describe, expect, test } from "vitest";
import app from "../index";
import { db, sql, headers, origin, signUp, cookieFrom } from "./test-utils";
import { createStaffCookie, createCategory } from "./ticket-fixtures";
import sharp from "sharp";
import { getImageStorage, setImageStorageForTests } from "../images";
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
    // SAFETY: Image authorization endpoint returns image ID and object key.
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
    // SAFETY: Ticket creation endpoint returns created ticket with ID.
    const ticketBody = (await ticketResponse.json()) as { ticket: { id: string } };
    expect(ticketResponse.status).toBe(201);

    const detailResponse = await app.request(`/api/tickets/${ticketBody.ticket.id}`, {
      headers: { origin, cookie: studentCookie },
    });
    // SAFETY: Ticket detail endpoint returns ticket with images and body.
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
    // SAFETY: Image refresh URL endpoint returns expiresIn number.
    const refreshBody = (await refreshResponse.json()) as { expiresIn: number };
    expect(refreshBody).toMatchObject({
      expiresIn: 3600,
    });

    const downloadResponse = await app.request(`/api/images/${authorization.image.id}/download`, {
      headers: { origin, cookie: studentCookie },
    });
    expect(downloadResponse.status).toBe(302);
    expect(downloadResponse.headers.get("location")).toContain("download=diagnostic.png");
  });
  test("returns storage unavailable when upload authorization cannot reach storage", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "image-storage-errors");
    const studentCookie = cookieFrom(await signUp("image-storage-errors@junia.com"));
    setImageStorageForTests({
      createUploadUrl: async () => {
        throw new Error("storage offline");
      },
      createDownloadUrl: async () => "memory://unused",
      get: async () => {
        throw new Error("unused");
      },
      put: async () => undefined,
      head: async () => ({ contentLength: 0 }),
      delete: async () => undefined,
    });
    const response = await app.request("/api/images/authorize", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ fileName: "offline.png", contentType: "image/png", size: 1 }),
    });
    expect(response.status).toBe(503);
  });

  test("validates image metadata, identifiers, and cleanup authorization", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "image-errors");
    const studentCookie = cookieFrom(await signUp("image-errors@junia.com"));
    const request = (url: string, init: RequestInit = {}) =>
      app.request(url, {
        ...init,
        headers: { ...headers, cookie: studentCookie, ...init.headers },
      });

    expect((await request("/api/images/authorize", { method: "POST", body: "{" })).status).toBe(
      400,
    );
    expect(
      (
        await request("/api/images/authorize", {
          method: "POST",
          body: JSON.stringify({ fileName: "x.svg", contentType: "image/svg+xml", size: 1 }),
        })
      ).status,
    ).toBe(400);
    expect((await request("/api/images/not-a-uuid/complete", { method: "POST" })).status).toBe(400);
    expect((await request("/api/images/not-a-uuid/url")).status).toBe(400);
    expect((await request("/api/images/not-a-uuid/download")).status).toBe(400);
    expect(
      (
        await request("/api/images/00000000-0000-4000-8000-000000000099/complete", {
          method: "POST",
        })
      ).status,
    ).toBe(404);
    expect((await request("/api/images/00000000-0000-4000-8000-000000000099/url")).status).toBe(
      404,
    );
    expect(
      (await request("/api/images/00000000-0000-4000-8000-000000000099/download")).status,
    ).toBe(404);
    expect(
      (
        await app.request("/api/internal/images/cleanup", {
          method: "POST",
          headers: { "x-cleanup-token": "wrong" },
        })
      ).status,
    ).toBe(401);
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
    // SAFETY: Image authorization endpoint returns image ID and object key.
    const authorization = (await authorizationResponse.json()) as {
      image: { id: string; objectKey: string };
    };
    const unfinishedTicketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Unfinished image",
        body: `![unfinished](attachment://${authorization.image.id})`,
        categorySlug: "accounts",
      }),
    });
    expect(unfinishedTicketResponse.status).toBe(400);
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

    const mismatchAuthorizationResponse = await app.request("/api/images/authorize", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ fileName: "mismatch.png", contentType: "image/png", size: 4 }),
    });
    // SAFETY: Image authorization endpoint returns image ID and object key.
    const mismatchAuthorization = (await mismatchAuthorizationResponse.json()) as {
      image: { id: string; objectKey: string };
    };
    await getImageStorage().put(mismatchAuthorization.image.objectKey, {
      body: new Uint8Array([1]),
      contentType: "image/png",
      contentLength: 1,
    });
    const mismatchCompleteResponse = await app.request(
      `/api/images/${mismatchAuthorization.image.id}/complete`,
      { method: "POST", headers: { origin, cookie: studentCookie } },
    );
    expect(mismatchCompleteResponse.status).toBe(400);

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
    // SAFETY: Image authorization endpoint returns image ID.
    const quarantine = (await quarantineResponse.json()) as { image: { id: string } };
    await db.execute(
      sql`UPDATE "image" SET "expires_at" = now() - interval '1 hour' WHERE "id" = ${quarantine.image.id}`,
    );
    const cleanupResponse = await app.request("/api/internal/images/cleanup", {
      method: "POST",
      headers: {
        "x-cleanup-token": process.env.BETTER_AUTH_SECRET ?? "",
      },
    });
    expect(cleanupResponse.status).toBe(200);
    // SAFETY: Cleanup endpoint returns number of deleted images.
    const cleanupBody = (await cleanupResponse.json()) as { deleted: number };
    expect(cleanupBody).toMatchObject({ deleted: 1 });
    const emptyCleanupResponse = await app.request("/api/internal/images/cleanup", {
      method: "POST",
      headers: {
        "x-cleanup-token": process.env.BETTER_AUTH_SECRET ?? "",
      },
    });
    expect(emptyCleanupResponse.status).toBe(200);
    // SAFETY: Cleanup endpoint returns number of deleted images.
    const emptyCleanupBody = (await emptyCleanupResponse.json()) as { deleted: number };
    expect(emptyCleanupBody).toEqual({ deleted: 0 });
  });
});
