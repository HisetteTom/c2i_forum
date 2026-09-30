import { expo } from "@better-auth/expo";
import { db } from "@c2i_forum/db";
import type { UserRole } from "@c2i_forum/db/schema/auth";
import * as schema from "@c2i_forum/db/schema/auth";
import { env } from "@c2i_forum/env/server";
import { APIError, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

import { z } from "zod";

import { isAdminRole, isJuniaEmail, isStaffRole } from "./policy";

export { isAdminRole, isJuniaEmail, isStaffRole };

const invalidCredentialsMessage = "Invalid email or password";
export interface AuthSession {
  user: {
    id: string;
    name: string;
    email?: string;
    role: UserRole;
  };
  session: {
    expiresAt: Date;
  };
}

const signInEmailSchema = z.object({
  email: z.string().optional(),
});

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: true,
        input: false,
        returned: true,
        defaultValue: "STUDENT",
        fieldName: "role",
      },
    },
  },
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          if (!isJuniaEmail(user.email)) {
            throw APIError.from("BAD_REQUEST", {
              code: "INVALID_EMAIL_OR_PASSWORD",
              message: invalidCredentialsMessage,
            });
          }

          return {
            data: {
              role: "STUDENT",
            },
          };
        },
      },
    },
  },
  hooks: {
    before: async (context) => {
      if (!context.request?.url.endsWith("/sign-in/email")) {
        return;
      }

      const parsed = signInEmailSchema.safeParse(await context.request.clone().json());
      if (!parsed.success || !parsed.data.email || isJuniaEmail(parsed.data.email)) {
        return;
      }

      throw APIError.from("BAD_REQUEST", {
        code: "INVALID_EMAIL_OR_PASSWORD",
        message: invalidCredentialsMessage,
      });
    },
  },
  trustedOrigins: [
    env.CORS_ORIGIN,
    "https://c2i-forum.localhost",
    "http://localhost:3001",
    "c2i_forum://",
    "exp://",
    "http://localhost:8081",
  ],
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  advanced: {
    defaultCookieAttributes: {
      sameSite: env.NODE_ENV === "production" ? "none" : "lax",
      secure: env.NODE_ENV === "production" || Boolean(env.BETTER_AUTH_URL?.startsWith("https://")),
      httpOnly: true,
    },
  },
  plugins: [expo()],
});
