import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { env } from "@c2i_forum/env/web";
import { toast } from "sonner";
import type { ForumNotification } from "./api";

export function useNotificationStream({
  enabled = true,
  onSelectTicket,
}: {
  enabled?: boolean;
  onSelectTicket?: (ticketId: string) => void;
} = {}) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled || !("window" in globalThis)) return;

    const streamUrl = new URL("/api/notifications/stream", env.VITE_SERVER_URL).toString();
    const eventSource = new EventSource(streamUrl, { withCredentials: true });

    const handleNotification = (event: MessageEvent) => {
      try {
        // SAFETY: Notification SSE stream emits JSON-encoded ForumNotification objects.
        const item = JSON.parse(event.data) as ForumNotification;
        void queryClient.invalidateQueries({ queryKey: ["notifications"] });

        toast(item.message, {
          description: `// SIGNAL: [${item.type}]`,
          action: item.ticketId
            ? {
                label: "VIEW",
                onClick: () => onSelectTicket?.(item.ticketId),
              }
            : undefined,
          duration: 6000,
        });
      } catch (err) {
        console.error("Failed to parse notification event", err);
      }
    };

    eventSource.addEventListener("notification", handleNotification);

    return () => {
      eventSource.removeEventListener("notification", handleNotification);
      eventSource.close();
    };
  }, [enabled, onSelectTicket, queryClient]);
}
