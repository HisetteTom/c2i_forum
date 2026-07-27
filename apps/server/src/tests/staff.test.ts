import { beforeEach, describe, expect, test } from "vitest";
import app from "../index";
import { db, sql, headers, origin, signUp, cookieFrom } from "./test-utils";
import { resetDatabase } from "./test-utils";

beforeEach(resetDatabase);

describe("staff administration and audit", () => {
  test("validates role requests, handles no-ops, and demotes with another Admin present", async () => {
    const adminResponse = await signUp("role-errors-admin@junia.com");
    const adminCookie = cookieFrom(adminResponse);
    await app.request("/api/bootstrap/admin", {
      method: "POST",
      headers: {
        ...headers,
        "x-bootstrap-token":
          process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "",
      },
      body: JSON.stringify({ email: "role-errors-admin@junia.com" }),
    });
    const studentResponse = await signUp("role-errors-student@junia.com");
    const student = await db.query.user.findFirst({
      where: (fields, operators) => operators.eq(fields.email, "role-errors-student@junia.com"),
    });
    await signUp("role-errors-second@junia.com");
    const secondAdmin = await db.query.user.findFirst({
      where: (fields, operators) => operators.eq(fields.email, "role-errors-second@junia.com"),
    });
    if (!student || !secondAdmin) throw new Error("Role fixtures were not created");
    await db.execute(
      sql`UPDATE "user" SET role = 'ADMIN' WHERE email = 'role-errors-second@junia.com'`,
    );

    const forbidden = await app.request(`/api/admin/users/${student.id}/role`, {
      method: "PATCH",
      headers: { ...headers, cookie: cookieFrom(await signUp("role-errors-observer@junia.com")) },
      body: JSON.stringify({ role: "TECHNICIAN" }),
    });
    const invalidId = await app.request("/api/admin/users/%20/role", {
      method: "PATCH",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ role: "STUDENT" }),
    });
    const malformed = await app.request(`/api/admin/users/${student.id}/role`, {
      method: "PATCH",
      headers: { ...headers, cookie: adminCookie },
      body: "{",
    });
    const invalidRole = await app.request(`/api/admin/users/${student.id}/role`, {
      method: "PATCH",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ role: "OWNER" }),
    });
    const missing = await app.request(
      "/api/admin/users/00000000-0000-4000-8000-000000000099/role",
      {
        method: "PATCH",
        headers: { ...headers, cookie: adminCookie },
        body: JSON.stringify({ role: "STUDENT" }),
      },
    );
    const unchanged = await app.request(`/api/admin/users/${student.id}/role`, {
      method: "PATCH",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ role: "STUDENT" }),
    });
    const demoted = await app.request(`/api/admin/users/${secondAdmin.id}/role`, {
      method: "PATCH",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ role: "TECHNICIAN" }),
    });

    expect(studentResponse.status).toBe(200);
    expect(forbidden.status).toBe(403);
    expect(invalidId.status).toBe(400);
    expect(malformed.status).toBe(400);
    expect(invalidRole.status).toBe(400);
    expect(missing.status).toBe(404);
    expect(unchanged.status).toBe(409);
    expect(demoted.status).toBe(200);
  });

  test("secures role management, protects the final Admin, and exposes status history to staff", async () => {
    const adminResponse = await signUp("audit-admin@junia.com");
    await adminResponse.json();
    const adminCookie = cookieFrom(adminResponse);
    await app.request("/api/bootstrap/admin", {
      method: "POST",
      headers: {
        ...headers,
        "x-bootstrap-token":
          process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "",
      },
      body: JSON.stringify({ email: "audit-admin@junia.com" }),
    });

    const studentRes = await signUp("managed-student@junia.com");
    await studentRes.json();
    const studentCookie = cookieFrom(studentRes);
    const techRes = await signUp("managed-technician@junia.com");
    await techRes.json();
    const technicianCookie = cookieFrom(techRes);
    const managedStudent = await db.query.user.findFirst({
      where: (fields, operators) => operators.eq(fields.email, "managed-student@junia.com"),
    });
    const adminUser = await db.query.user.findFirst({
      where: (fields, operators) => operators.eq(fields.email, "audit-admin@junia.com"),
    });
    expect(managedStudent).toBeDefined();
    expect(adminUser).toBeDefined();

    const forbidden = await app.request("/api/admin/users", {
      headers: { origin, cookie: studentCookie },
    });
    expect(forbidden.status).toBe(403);
    const listResponse = await app.request("/api/admin/users", {
      headers: { origin, cookie: adminCookie },
    });
    const listBody = (await listResponse.json()) as {
      users: Array<{ email: string; role: string }>;
    };
    expect(listResponse.status).toBe(200);
    expect(listBody.users).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ email: "managed-student@junia.com", role: "STUDENT" }),
      ]),
    );

    const promoteResponse = await app.request(`/api/admin/users/${managedStudent!.id}/role`, {
      method: "PATCH",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ role: "TECHNICIAN" }),
    });
    expect(promoteResponse.status).toBe(200);

    const staleSessionResponse = await app.request("/api/forum/categories", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ name: "Audit", slug: "audit" }),
    });
    expect(staleSessionResponse.status).toBe(201);

    const finalAdminResponse = await app.request(`/api/admin/users/${adminUser!.id}/role`, {
      method: "PATCH",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ role: "STUDENT" }),
    });
    const observerCookie = cookieFrom(await signUp("audit-observer@junia.com"));
    expect(finalAdminResponse.status).toBe(409);

    await db.execute(
      sql`UPDATE "user" SET role = 'TECHNICIAN' WHERE email = 'managed-technician@junia.com'`,
    );
    const ticketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Audit trail",
        body: "Need a status history.",
        categorySlug: "audit",
      }),
    });
    const ticket = (await ticketResponse.json()) as { ticket: { id: string } };
    await app.request(`/api/tickets/${ticket.ticket.id}/status`, {
      method: "POST",
      headers: { ...headers, cookie: technicianCookie },
      body: JSON.stringify({ status: "IN_PROGRESS" }),
    });

    const historyResponse = await app.request(`/api/tickets/${ticket.ticket.id}/status-history`, {
      headers: { origin, cookie: technicianCookie },
    });
    const history = (await historyResponse.json()) as {
      history: Array<{ fromStatus: string | null; toStatus: string; changedBy: { name: string } }>;
    };
    expect(historyResponse.status).toBe(200);
    expect(history.history).toEqual([
      expect.objectContaining({
        fromStatus: "OPEN",
        toStatus: "IN_PROGRESS",
        changedBy: expect.objectContaining({ name: "Test Student" }),
      }),
    ]);

    const privateHistoryResponse = await app.request(
      `/api/tickets/${ticket.ticket.id}/status-history`,
      { headers: { origin, cookie: observerCookie } },
    );
    expect(privateHistoryResponse.status).toBe(403);

    const archiveTicketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "To be archived",
        body: "Admin should archive this.",
        categorySlug: "audit",
      }),
    });
    const archiveTicket = (await archiveTicketResponse.json()) as { ticket: { id: string } };

    const archiveActionResponse = await app.request(
      `/api/tickets/${archiveTicket.ticket.id}/status`,
      {
        method: "POST",
        headers: { ...headers, cookie: adminCookie },
        body: JSON.stringify({ status: "CLOSED" }),
      },
    );
    expect(archiveActionResponse.status).toBe(200);
    const archiveResponseBody = (await archiveActionResponse.json()) as {
      ticket: { status: string };
    };
    expect(archiveResponseBody.ticket.status).toBe("CLOSED");
  });
});
