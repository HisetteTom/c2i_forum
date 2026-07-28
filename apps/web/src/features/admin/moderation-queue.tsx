import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { env } from "@c2i_forum/env/web";
import { useI18n } from "@/lib/i18n";
import { ModerationTabs, type QueueItem, type AuditEntry } from "./moderation-tabs";

async function fetchModerationData() {
  const [queueResponse, auditResponse] = await Promise.all([
    fetch(new URL("/api/admin/moderation", env.VITE_SERVER_URL), { credentials: "include" }),
    fetch(new URL("/api/admin/moderation/audit", env.VITE_SERVER_URL), { credentials: "include" }),
  ]);
  if (!queueResponse.ok || !auditResponse.ok) throw new Error("MODERATION_QUEUE_UNAVAILABLE");
  const queueData = (await queueResponse.json()) as { items: QueueItem[] };
  const auditData = ((await auditResponse.json()) as { audit: AuditEntry[] }).audit;
  return { items: queueData.items, audit: auditData };
}

export function ModerationQueue({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  const moderationQuery = useQuery({
    queryKey: ["moderation-queue"],
    queryFn: fetchModerationData,
  });
  const [isMutating, setIsMutating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const items = moderationQuery.data?.items ?? [];
  const audit = moderationQuery.data?.audit ?? [];
  const loading = moderationQuery.isPending || isMutating;
  const error = actionError ?? (moderationQuery.isError ? "MODERATION_QUEUE_UNAVAILABLE" : null);

  const load = useCallback(async () => {
    const result = await moderationQuery.refetch();
    if (result.isError) setActionError("MODERATION_QUEUE_UNAVAILABLE");
  }, [moderationQuery]);

  const decide = async (item: QueueItem, decision: "APPROVED" | "REDACTED" | "DELETED") => {
    setIsMutating(true);
    setActionError(null);
    try {
      const url =
        item.source === "REPORT"
          ? `/api/admin/reports/${item.id}`
          : `/api/admin/moderation/${item.target.type}/${item.target.id}/decision`;
      const response = await fetch(new URL(url, env.VITE_SERVER_URL), {
        method: item.source === "REPORT" ? "PATCH" : "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      if (!response.ok) throw new Error("MODERATION_DECISION_FAILED");
      await load();
    } catch {
      setActionError("MODERATION_DECISION_FAILED");
    } finally {
      setIsMutating(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-card/5 font-mono">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-card/10 p-2.5 sm:p-4">
        <span className="text-xs font-bold text-foreground truncate">{t("moderation.title")}</span>
        <button
          type="button"
          onClick={onBack}
          className="px-2.5 py-1 sm:px-3 sm:py-1.5 border border-primary/50 bg-primary/10 hover:bg-primary/20 text-primary font-mono text-[11px] sm:text-xs font-bold rounded-xs transition-[background-color,transform] active:scale-95 cursor-pointer shrink-0"
        >
          ← <span className="hidden sm:inline">{t("common.backToTickets")}</span>
          <span className="sm:hidden">[RETOUR]</span>
        </button>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto p-3 sm:p-5">
        {loading ? (
          <div className="border border-dashed border-border/50 p-6 text-center text-xs text-muted-foreground">
            {t("moderation.loading")}
          </div>
        ) : error ? (
          <div className="border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            {t("moderation.error")}
          </div>
        ) : (
          <ModerationTabs items={items} audit={audit} onDecide={decide} />
        )}
      </div>
    </div>
  );
}
