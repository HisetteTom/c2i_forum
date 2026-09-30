import { describe, expect, test } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { LoginSkeleton } from "@/features/auth/auth-skeleton";
import { Route as loginRoute } from "@/routes/login";

describe("Login skeleton and debounced pending state configuration", () => {
  test("login route definition configures debounced pending state with LoginSkeleton", () => {
    expect(loginRoute.options.pendingComponent).toBe(LoginSkeleton);
    expect(loginRoute.options.pendingMs).toBe(150);
  });

  test("renders full auth HUD silhouette with exact login dimensions and pulse animation", () => {
    const html = renderToString(<LoginSkeleton variant="sign-in" />);

    expect(html).toContain('data-testid="login-skeleton"');
    expect(html).toContain("font-mono");
    expect(html).toContain("border-glow-card");
    expect(html).toContain("animate-pulse");
    expect(html).toContain("bg-black/40");
    expect(html).toContain("bg-primary/25");
  });

  test("renders sign-up variant with additional form field silhouette", () => {
    const signInHtml = renderToString(<LoginSkeleton variant="sign-in" />);
    const signUpHtml = renderToString(<LoginSkeleton variant="sign-up" />);

    const countSignInInputs = (signInHtml.match(/bg-black\/40/g) ?? []).length;
    const countSignUpInputs = (signUpHtml.match(/bg-black\/40/g) ?? []).length;

    expect(countSignInInputs).toBe(2);
    expect(countSignUpInputs).toBe(3);
  });
});
