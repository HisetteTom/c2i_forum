import { Skeleton } from "@c2i_forum/ui/components/skeleton";

export function TicketCardSkeleton() {
  return (
    <div className="p-3.5 sm:p-4 border border-border/40 rounded bg-card/25 relative overflow-hidden font-mono space-y-2 select-none flex flex-col gap-2">
      {/* Top Reddit-style metadata row */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <Skeleton className="size-3.5 shrink-0 rounded-xs" />
        <Skeleton className="h-3.5 w-14 rounded-xs" />
        <Skeleton className="h-3.5 w-12 rounded-xs" />
        <Skeleton className="h-3.5 w-16 rounded-xs" />
        <Skeleton className="h-3.5 w-12 rounded-xs" />
      </div>

      {/* Prominent Title */}
      <Skeleton className="h-6 sm:h-7 w-4/5 max-w-[340px] rounded my-0.5" />

      {/* Body excerpt lines */}
      <div className="space-y-1.5 py-0.5">
        <Skeleton className="h-3 w-full rounded" />
        <Skeleton className="h-3 w-3/4 rounded" />
      </div>

      {/* Bottom row: Replies count */}
      <div className="pt-1 border-t border-border/20">
        <Skeleton className="h-4 w-16 rounded-xs" />
      </div>
    </div>
  );
}

function TicketFeedFilterBarSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        <Skeleton className="h-9 w-full sm:w-72 rounded" />
        <div className="flex items-center gap-2 self-end sm:self-auto">
          <Skeleton className="h-8 w-24 rounded" />
          <Skeleton className="h-8 w-28 rounded" />
        </div>
      </div>
      <div className="flex items-center gap-1.5 overflow-hidden">
        <Skeleton className="h-6 w-14 rounded-full" />
        <Skeleton className="h-6 w-20 rounded-full" />
        <Skeleton className="h-6 w-24 rounded-full" />
        <Skeleton className="h-6 w-18 rounded-full" />
      </div>
    </div>
  );
}

function TicketFeedSkeleton({ cardCount = 5 }: { cardCount?: number }) {
  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="p-2 sm:p-4 border-b border-border bg-card/15">
        <TicketFeedFilterBarSkeleton />
      </div>
      <div className="flex-1 overflow-y-auto p-2.5 sm:p-4 space-y-2.5 sm:space-y-3.5">
        {Array.from({ length: cardCount }, (_, i) => (
          <TicketCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

export function TicketDetailSkeleton() {
  return (
    <div
      data-testid="ticket-detail-skeleton"
      className="flex-1 overflow-y-auto p-4 space-y-4 font-mono select-none"
    >
      <Skeleton className="h-8 w-2/3 rounded" />
      <div className="flex items-center gap-2">
        <Skeleton className="size-6 rounded-full" />
        <Skeleton className="h-4 w-32 rounded" />
      </div>
      <div className="space-y-2 pt-2">
        <Skeleton className="h-4 w-full rounded" />
        <Skeleton className="h-4 w-5/6 rounded" />
        <Skeleton className="h-4 w-4/6 rounded" />
      </div>
    </div>
  );
}

export function DashboardSkeleton({
  includeSidebar = true,
}: {
  includeSidebar?: boolean;
} = {}) {
  return (
    <div data-testid="dashboard-skeleton" className="flex h-full w-full overflow-hidden font-mono">
      {includeSidebar && (
        <div className="hidden md:flex w-[260px] border-r border-border flex-col p-3 space-y-3 bg-card/20 shrink-0">
          <Skeleton className="h-8 w-full rounded" />
          <Skeleton className="h-6 w-3/4 rounded" />
          <Skeleton className="h-6 w-1/2 rounded" />
        </div>
      )}
      <div className="flex-1 flex flex-col h-full overflow-hidden">
        <TicketFeedSkeleton cardCount={5} />
      </div>
    </div>
  );
}
