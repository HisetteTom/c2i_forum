import { beforeEach, describe, expect, test } from "vitest";
import app from "../index";
import { db, sql, headers, origin, signUp, cookieFrom } from "./test-utils";
import { resetDatabase } from "./test-utils";

beforeEach(resetDatabase);

describe("staff administration and audit", () => {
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
