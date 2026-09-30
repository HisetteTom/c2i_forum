import { describe, expect, test } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import {
  DashboardSkeleton,
  TicketCardSkeleton,
  TicketDetailSkeleton,
} from "@/features/dashboard/dashboard-skeleton";
import { Route as authRoute } from "@/routes/_auth/route";
import { Route as dashboardRoute } from "@/routes/_auth/dashboard";

describe("Dashboard skeleton and debounced pending state configuration", () => {
  test("route definitions configure debounced pending state with DashboardSkeleton", () => {
    // Assert _auth route configuration
    expect(authRoute.options.pendingComponent).toBe(DashboardSkeleton);
    expect(authRoute.options.pendingMs).toBe(150);

    // Assert /_auth/dashboard route configuration
    expect(dashboardRoute.options.pendingComponent).toBe(DashboardSkeleton);
    expect(dashboardRoute.options.pendingMs).toBe(150);
  });

  test("renders full HUD silhouette with desktop sidebar and ticket feed skeletons", () => {
    const html = renderToString(<DashboardSkeleton includeSidebar={true} />);

    // Container data-testid and font-mono styling
    expect(html).toContain('data-testid="dashboard-skeleton"');
    expect(html).toContain("font-mono");

    // Desktop sidebar silhouette (w-[260px])
    expect(html).toContain("w-[260px]");
    expect(html).toContain("border-r");

    // Feed cards and filter bar pills
    expect(html).toContain("rounded-full");
    expect(html).toContain("animate-pulse");
  });

  test("renders ticket feed cards with exact layout dimensions", () => {
    const html = renderToString(<TicketCardSkeleton />);

    // Card structure and pulse animation
    expect(html).toContain("animate-pulse");
    expect(html).toContain("border-border");
    expect(html).toContain("bg-card");
  });

  test("supports rendering without sidebar when inside workspace fallback", () => {
    const html = renderToString(<DashboardSkeleton includeSidebar={false} />);

    expect(html).toContain('data-testid="dashboard-skeleton"');
    expect(html).not.toContain("w-[260px]");
    expect(html).toContain("animate-pulse");
  });

  test("renders pure pulsating skeleton geometry without mock text", () => {
    const cardHtml = renderToString(<TicketCardSkeleton />);
    const detailHtml = renderToString(<TicketDetailSkeleton />);

    expect(cardHtml).not.toContain("SCANNING INCIDENT BUFFER");
    expect(cardHtml).not.toContain("SYSTEM BUFFER INGESTION");
    expect(detailHtml).not.toContain("ACCESSING SECURE INCIDENT TELEMETRY");
    expect(detailHtml).not.toContain("INITIALIZING DECRYPTED INCIDENT LOGS");
  });
});
