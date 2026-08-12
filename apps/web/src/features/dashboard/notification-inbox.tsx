import { markNotificationRead, notificationsQueryOptions } from "@/features/dashboard/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { HudBackButton } from "@/shared/components/hud/hud-back-button";

export function NotificationInbox({
  onBack,
  onSelectTicket,
}: {
  onBack: () => void;
  onSelectTicket?: (ticketId: string) => void;
}) {
  const queryClient = useQueryClient();
  const notifications = useQuery(notificationsQueryOptions());

  const markRead = async (notificationId: string) => {
    await markNotificationRead(notificationId).catch(() => null);
    await queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  return (
    <section className="h-full overflow-y-auto bg-card/5 p-4 font-mono">
      <header className="mb-4 flex items-center gap-3 border-b border-border/60 pb-3">
        <HudBackButton onClick={onBack} />
        <div>
          <p className="text-[10px] font-bold tracking-wider text-primary">// SIGNAL_INBOX</p>
          <h1 className="text-sm font-bold text-foreground">NOTIFICATIONS</h1>
        </div>
      </header>
      {notifications.isPending ? (
        <p className="text-xs text-muted-foreground">LOADING_SIGNALS…</p>
      ) : notifications.isError ? (
        <p className="text-xs text-destructive">SIGNAL_INBOX_UNAVAILABLE</p>
      ) : notifications.data?.length ? (
        <div className="space-y-2">
          {notifications.data.map((item) => (
            <button
              type="button"
              key={item.id}
              onClick={() => {
                if (!item.readAt) void markRead(item.id);
                if (item.ticketId && onSelectTicket) onSelectTicket(item.ticketId);
              }}
              className={`w-full border p-3 text-left transition-[background-color,border-color] cursor-pointer ${
                item.readAt
                  ? "border-border/50 bg-card/20 text-muted-foreground hover:bg-card/30"
                  : "border-primary/60 bg-primary/10 text-foreground hover:bg-primary/15"
              }`}
            >
              <span className="block text-[9px] font-bold text-primary">[{item.type}]</span>
              <span className="mt-1 block text-xs">{item.message}</span>
              <time className="mt-2 block text-[9px] text-muted-foreground">
                {new Date(item.createdAt).toLocaleString()}
              </time>
            </button>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">NO_PENDING_SIGNALS</p>
      )}
    </section>
  );
}
