import { db } from "@c2i_forum/db";
import { sql } from "drizzle-orm";
import { ticket } from "@c2i_forum/db/schema/ticket";
export { db, sql, ticket };
import { setImageStorageForTests } from "../server/image-service";
import { resetAbuseProtection } from "../server/abuse-protection";
import app from "../index";

export const origin = "http://localhost:3001";
export const headers = { "content-type": "application/json", origin };

export type AuthResponse = {
  user: { role: string; name?: string; email?: string };
};
export type ForumSessionResponse = AuthResponse & { session: { expiresAt: string } };

export async function signUp(email: string, password = "correct-horse") {
  return app.request("/api/auth/sign-up/email", {
    method: "POST",
    headers,
    body: JSON.stringify({ name: "Test Student", email, password }),
  });
}

export function cookieFrom(response: Response): string {
  return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
}

export async function resetDatabase() {
  resetAbuseProtection();
  setImageStorageForTests();
  await db.execute(
    sql.raw(
      'TRUNCATE TABLE "notification", "moderation_audit", "report", "image", "comment", "ticket", "category", "session", "account", "user", "verification" CASCADE',
    ),
  );
}
