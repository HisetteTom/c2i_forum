import { Skeleton } from "@c2i_forum/ui/components/skeleton";

import { AuthHudPanel, AuthHudShell } from "./auth-hud";

type LoginSkeletonProps = {
  variant?: "sign-in" | "sign-up";
};

export function LoginSkeleton({ variant = "sign-in" }: LoginSkeletonProps = {}) {
  const isSignUp = variant === "sign-up";

  return (
    <AuthHudShell isExiting={false}>
      <AuthHudPanel>
        <div data-testid="login-skeleton" className="select-none font-mono">
          {/* C2I Logo Silhouette */}
          <div className="flex justify-center mb-6">
            <Skeleton className="h-6 w-20 rounded" />
          </div>

          {/* Title & Subtitle Silhouette */}
          <div className="mb-6 flex flex-col items-center gap-1.5">
            <Skeleton className="h-3.5 w-48 rounded-xs" />
            <Skeleton className="h-2.5 w-32 rounded-xs" />
          </div>

          {/* Form Fields Silhouette */}
          <div className="space-y-4">
            {isSignUp && (
              <div className="space-y-1.5">
                <Skeleton className="h-2.5 w-20 rounded-xs" />
                <div className="relative flex items-center rounded border border-border bg-black/40 px-3 py-2">
                  <span className="mr-1.5 text-xs font-bold text-primary/40 select-none">&gt;</span>
                  <Skeleton className="h-9 w-full rounded-xs bg-muted/20" />
                </div>
              </div>
            )}

            {/* Email Field Silhouette */}
            <div className="space-y-1.5">
              <Skeleton className="h-2.5 w-32 rounded-xs" />
              <div className="relative flex items-center rounded border border-border bg-black/40 px-3 py-2">
                <span className="mr-1.5 text-xs font-bold text-primary/40 select-none">&gt;</span>
                <Skeleton className="h-9 w-full rounded-xs bg-muted/20" />
              </div>
            </div>

            {/* Password Field Silhouette */}
            <div className="space-y-1.5">
              <Skeleton className="h-2.5 w-28 rounded-xs" />
              <div className="relative flex items-center rounded border border-border bg-black/40 px-3 py-2">
                <span className="mr-1.5 text-xs font-bold text-primary/40 select-none">&gt;</span>
                <Skeleton className="h-9 w-full rounded-xs bg-muted/20" />
              </div>
            </div>

            {/* Primary Action Button Silhouette with Peach Accent */}
            <Skeleton className="mt-2 h-10 w-full rounded-md bg-primary/25 shadow-[0_0_8px_rgba(245,169,127,0.12)]" />
          </div>

          {/* Switch Mode Footer Silhouette */}
          <div className="mt-6 pt-4 border-t border-border/40 flex flex-col items-center gap-1.5">
            <Skeleton className="h-2.5 w-36 rounded-xs" />
            <Skeleton className="h-3 w-48 rounded-xs" />
          </div>
        </div>
      </AuthHudPanel>
    </AuthHudShell>
  );
}
