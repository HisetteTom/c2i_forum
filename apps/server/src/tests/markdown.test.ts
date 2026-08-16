import { beforeEach, describe, expect, test } from "vitest";
import app from "../index";
import { cookieFrom, headers, resetDatabase, signUp } from "./test-utils";
import { createCategory, createStaffCookie } from "./ticket-fixtures";

beforeEach(resetDatabase);

describe("Markdown HTTP contract", () => {
  test("persists supported Markdown without translating the authored body", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "networking");
    const studentCookie = cookieFrom(await signUp("markdown-contract@junia.com"));
    const authoredBody = "**Connection drops**\n\n- Renew the DHCP lease\n- Check the access point";

    const response = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Markdown contract",
        body: authoredBody,
        categorySlug: "networking",
      }),
    });
    // SAFETY: Ticket creation endpoint returns created ticket with body.
    const body = (await response.json()) as { ticket: { id: string; body: string } };

    expect(response.status).toBe(201);
    expect(body.ticket.body).toBe(authoredBody);
  });

  test.each([
    "[run exploit](javascript:alert(1))",
    "[run exploit](vbscript:msgbox(1))",
    "<!-- tracking comment -->\nVisible text",
    '<iframe src="https://evil.example"></iframe>',
  ])("rejects unsafe Markdown independently of the editor: %s", async (unsafeBody) => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "security");
    const studentCookie = cookieFrom(await signUp("unsafe-markdown@junia.com"));

    const response = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Unsafe Markdown",
        body: unsafeBody,
        categorySlug: "security",
      }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: "INVALID_TICKET" },
    });
  });
});
