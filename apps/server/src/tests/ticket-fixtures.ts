import { db, sql } from "./test-utils";
import { expect } from "vitest";
import app from "../index";
import { headers } from "./test-utils";
import { signUp, cookieFrom } from "./test-utils";

export async function createStaffCookie() {
  const signUpResponse = await signUp("ticket-admin@junia.com");
  const cookie = cookieFrom(signUpResponse);
  await db.execute(sql`UPDATE "user" SET role = 'ADMIN' WHERE email = 'ticket-admin@junia.com'`);
  return cookie;
}

export async function createCategory(cookie: string, slug: string) {
  const response = await app.request("/api/forum/categories", {
    method: "POST",
    headers: { ...headers, cookie },
    body: JSON.stringify({ name: slug.toUpperCase(), slug }),
  });
  expect(response.status).toBe(201);
  // SAFETY: Category creation endpoint returns { category: { id: string } }.
  const body = (await response.json()) as { category: { id: string } };
  return body.category.id;
}

export async function createUser(email: string, role = "STUDENT") {
  await signUp(email);
  await db.execute(sql`UPDATE "user" SET role = ${role} WHERE email = ${email}`);
  const rows = await db.execute<{ id: string }>(sql`SELECT id FROM "user" WHERE email = ${email}`);
  return rows.rows[0]?.id;
}
