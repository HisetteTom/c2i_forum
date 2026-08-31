import { useState } from "react";
import {
  clearReadNotifications,
  deleteNotification,
  markAllNotificationsRead,
  markNotificationRead,
  notificationsQueryOptions,
} from "@/features/dashboard/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { HudBackButton } from "@/shared/components/hud/hud-back-button";
import {
  HudBell,
  HudCheck,
  HudClock,
  HudTerminal,
  HudTicket,
  HudTrash,
} from "@/shared/components/hud/hud-icons";
import { cn } from "@c2i_forum/ui/lib/utils";
import { logTelemetry } from "@/lib/telemetry";

export function NotificationInbox({
  onBack,
  onSelectTicket,
}: {
  onBack: () => void;
  onSelectTicket?: (ticketId: string) => void;
}) {
  const queryClient = useQueryClient();
  const notifications = useQuery(notificationsQueryOptions());
  const [filterMode, setFilterMode] = useState<"all" | "unread">("all");
  const [isProcessingBulk, setIsProcessingBulk] = useState(false);

  const items = notifications.data ?? [];
  const unreadItems = items.filter((item) => !item.readAt);
  const readItems = items.filter((item) => Boolean(item.readAt));
  const displayedItems = filterMode === "unread" ? unreadItems : items;

  const handleMarkRead = async (notificationId: string) => {
    logTelemetry(`SIGNAL: MARK_READ [${notificationId.slice(0, 8)}]`);
    await markNotificationRead(notificationId).catch(() => null);
    await queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  const handleMarkAllRead = async () => {
    if (unreadItems.length === 0 || isProcessingBulk) return;
    setIsProcessingBulk(true);
    logTelemetry("SIGNAL: MARK_ALL_READ");
    try {
      await markAllNotificationsRead();
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } finally {
      setIsProcessingBulk(false);
    }
  };

  const handleDeleteOne = async (notificationId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    logTelemetry(`SIGNAL: DELETE [${notificationId.slice(0, 8)}]`);
    await deleteNotification(notificationId).catch(() => null);
    await queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  const handleClearRead = async () => {
    if (readItems.length === 0 || isProcessingBulk) return;
    setIsProcessingBulk(true);
    logTelemetry("SIGNAL: CLEAR_READ");
    try {
      await clearReadNotifications("read");
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } finally {
      setIsProcessingBulk(false);
    }
  };

  return (
    <section className="h-full flex flex-col overflow-hidden bg-background/50 font-mono select-none">
      {/* Header Bar */}
      <header className="shrink-0 flex items-center justify-between border-b border-border/60 p-3 sm:p-4 bg-card/30 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <HudBackButton onClick={onBack} />
          <div>
            <div className="flex items-center gap-2">
              <HudTerminal className="size-3.5 text-primary" />
              <p className="text-[10px] font-bold tracking-wider text-primary">
                // SIGNAL_TELEMETRY
              </p>
            </div>
            <h1 className="text-sm sm:text-base font-bold text-foreground flex items-center gap-2">
              NOTIFICATIONS
              {unreadItems.length > 0 && (
                <span className="rounded-xs bg-primary/20 px-2 py-0.5 text-[10px] font-bold text-primary border border-primary/40">
                  [{unreadItems.length} NEW]
                </span>
              )}
            </h1>
          </div>
        </div>

        {/* Bulk Action Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={unreadItems.length === 0 || isProcessingBulk}
            onClick={handleMarkAllRead}
            className={cn(
              "flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold border rounded-xs transition-[background-color,border-color,opacity,transform] duration-150 cursor-pointer active:scale-95",
              unreadItems.length > 0
                ? "border-primary/50 text-primary bg-primary/10 hover:bg-primary/20"
                : "border-border/40 text-muted-foreground/50 opacity-50 cursor-not-allowed",
            )}
          >
            <HudCheck className="size-3.5" />
            <span className="hidden sm:inline">MARK ALL READ</span>
            <span className="sm:hidden">ALL READ</span>
          </button>

          <button
            type="button"
            disabled={readItems.length === 0 || isProcessingBulk}
            onClick={handleClearRead}
            className={cn(
              "flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold border rounded-xs transition-[background-color,border-color,opacity,transform] duration-150 cursor-pointer active:scale-95",
              readItems.length > 0
                ? "border-destructive/50 text-destructive bg-destructive/10 hover:bg-destructive/20"
                : "border-border/40 text-muted-foreground/50 opacity-50 cursor-not-allowed",
            )}
          >
            <HudTrash className="size-3.5" />
            <span className="hidden sm:inline">CLEAR READ</span>
            <span className="sm:hidden">CLEAR</span>
          </button>
        </div>
      </header>

      {/* Filter Segmented Bar */}
      <div className="shrink-0 flex items-center justify-between border-b border-border/40 px-4 py-2 bg-card/10">
        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setFilterMode("all")}
            className={cn(
              "px-3 py-1 text-[11px] font-bold border rounded-xs transition-[background-color,border-color,color] cursor-pointer",
              filterMode === "all"
                ? "bg-primary/20 border-primary text-primary shadow-[0_0_8px_rgba(245,169,127,0.2)]"
                : "border-transparent text-muted-foreground hover:text-foreground hover:border-border/50",
            )}
          >
            ALL SIGNALS ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("unread")}
            className={cn(
              "px-3 py-1 text-[11px] font-bold border rounded-xs transition-[background-color,border-color,color] cursor-pointer",
              filterMode === "unread"
                ? "bg-primary/20 border-primary text-primary shadow-[0_0_8px_rgba(245,169,127,0.2)]"
                : "border-transparent text-muted-foreground hover:text-foreground hover:border-border/50",
            )}
          >
            UNREAD ({unreadItems.length})
          </button>
        </div>

        <span className="text-[10px] text-muted-foreground/60 hidden sm:inline">
          [AUTO_SYNC_ENABLED]
        </span>
      </div>

      {/* Content Stream List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {notifications.isPending ? (
          <div className="flex flex-col items-center justify-center p-12 border border-border/30 bg-card/20 rounded-xs space-y-3">
            <div className="size-4 border-2 border-primary border-t-transparent animate-spin rounded-xs" />
            <p className="text-xs text-muted-foreground tracking-wider">// LOADING_SIGNALS…</p>
          </div>
        ) : notifications.isError ? (
          <div className="p-6 border border-destructive/40 bg-destructive/10 rounded-xs text-center space-y-2">
            <p className="text-xs font-bold text-destructive">// SIGNAL_STREAM_UNAVAILABLE</p>
            <p className="text-[11px] text-muted-foreground">
              Unable to fetch notifications from server.
            </p>
          </div>
        ) : displayedItems.length > 0 ? (
          <div className="space-y-2">
            {displayedItems.map((item) => {
              const isUnread = !item.readAt;
              return (
                <div
                  key={item.id}
                  className={cn(
                    "group relative flex items-start justify-between gap-3 p-3.5 border rounded-xs text-left transition-[background-color,border-color,box-shadow] duration-200",
                    isUnread
                      ? "border-primary/60 bg-primary/10 text-foreground shadow-[0_0_12px_rgba(245,169,127,0.1)]"
                      : "border-border/50 bg-card/20 text-muted-foreground",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (isUnread) void handleMarkRead(item.id);
                      if (item.ticketId && onSelectTicket) onSelectTicket(item.ticketId);
                    }}
                    className="space-y-1 min-w-0 flex-1 text-left cursor-pointer outline-none rounded-xs focus-visible:ring-1 focus-visible:ring-primary"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={cn(
                          "px-1.5 py-0.5 text-[9px] font-bold border rounded-xs tracking-wider",
                          isUnread
                            ? "border-primary/60 text-primary bg-primary/20"
                            : "border-border/60 text-muted-foreground/80 bg-black/20",
                        )}
                      >
                        [{item.type}]
                      </span>
                      {item.ticketId && (
                        <span className="text-[10px] text-primary/80 flex items-center gap-1 font-semibold">
                          <HudTicket className="size-3" />
                          TKT-{item.ticketId.slice(0, 8).toUpperCase()}
                        </span>
                      )}
                    </div>

                    <p
                      className={cn(
                        "text-xs leading-relaxed transition-colors",
                        isUnread ? "text-foreground font-medium" : "text-muted-foreground",
                      )}
                    >
                      {item.message}
                    </p>

                    <div className="flex items-center gap-2 pt-1 text-[10px] text-muted-foreground/70">
                      <HudClock className="size-3" />
                      <time className="tabular-nums">
                        {new Date(item.createdAt).toLocaleString()}
                      </time>
                    </div>
                  </button>

                  {/* Item Actions */}
                  <div className="flex items-center gap-1.5 shrink-0 self-center">
                    {isUnread && (
                      <button
                        type="button"
                        title="Mark as read"
                        onClick={() => {
                          void handleMarkRead(item.id);
                        }}
                        className="p-1.5 border border-border/50 hover:border-primary/60 hover:bg-primary/20 text-primary rounded-xs transition-[background-color,border-color] duration-150 cursor-pointer"
                      >
                        <HudCheck className="size-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      title="Delete notification"
                      onClick={(e) => handleDeleteOne(item.id, e)}
                      className="p-1.5 border border-border/50 hover:border-destructive/60 hover:bg-destructive/20 text-muted-foreground hover:text-destructive rounded-xs transition-[background-color,border-color,color] duration-150 cursor-pointer"
                    >
                      <HudTrash className="size-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center p-12 border border-dashed border-border/40 bg-card/10 rounded-xs text-center space-y-2">
            <HudBell className="size-8 text-muted-foreground/40" />
            <p className="text-xs font-bold text-muted-foreground tracking-wider">
              {filterMode === "unread" ? "// NO_UNREAD_SIGNALS" : "// NO_SIGNALS_LOGGED"}
            </p>
            <p className="text-[11px] text-muted-foreground/60">
              {filterMode === "unread"
                ? "All incoming signals have been acknowledged."
                : "You will receive real-time signals when activity occurs on your tickets."}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
