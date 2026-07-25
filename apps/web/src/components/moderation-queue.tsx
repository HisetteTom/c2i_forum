import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { env } from "@c2i_forum/env/web";
import { useI18n } from "@/lib/i18n";

type QueueItem = {
  id: string;
  source: "HELD" | "REPORT";
  createdAt: string;
  target: { type: "TICKET" | "COMMENT"; id: string };
  targetPreview: { title?: string; body: string } | null;
  author: { name: string; role: string };
  report: {
    reason: string;
    detail: string | null;
    reporter: { name: string; role: string };
  } | null;
};

type AuditEntry = {
  id: string;
  action: string;
  source: "HELD" | "REPORT";
  targetType: string;
  targetId: string;
  reason: string | null;
  createdAt: string;
  actor: { name: string; role: string };
};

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
    <div className="flex h-full flex-col bg-card/5">
      <div className="flex items-center justify-between border-b border-border bg-card/10 p-4">
        <span className="font-mono text-xs font-bold text-foreground">{t("moderation.title")}</span>
        <button
          type="button"
          onClick={onBack}
          className="min-h-10 px-3 font-mono text-xs font-bold text-primary transition-colors hover:bg-primary/10 active:scale-[0.96]"
        >
          ← {t("common.backToTickets")}
        </button>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        {loading ? (
          <div className="border border-dashed border-border/50 p-6 text-center font-mono text-xs text-muted-foreground">
            {t("moderation.loading")}
          </div>
        ) : error ? (
          <div className="border border-destructive/40 bg-destructive/10 p-3 font-mono text-xs text-destructive">
            // {t("moderation.error")}
          </div>
        ) : (
          <>
            <section className="space-y-2">
              <h2 className="font-mono text-[10px] font-bold text-primary">
                {t("moderation.queue")}
              </h2>
              {items.map((item) => (
                <div
                  key={item.id}
                  className="border border-border/60 bg-black/15 p-3 font-mono text-[10px]"
                >
                  <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                    <span className="border border-primary/40 px-1 text-primary">
                      {t(`moderation.source.${item.source}`)}
                    </span>
                    <span>
                      [
                      {item.target.type === "TICKET"
                        ? t("moderation.ticket")
                        : t("moderation.comment")}
                      ]
                    </span>
                    <span>{item.author.name}</span>
                    <span className="text-primary">{item.target.id.slice(0, 8)}</span>
                  </div>
                  {item.report && (
                    <div className="mt-2 text-foreground">
                      {t("moderation.reporter")} {item.report.reporter.name} //{" "}
                      {t(`report.${item.report.reason}`)}
                    </div>
                  )}
                  {item.report?.detail && (
                    <div className="mt-1 whitespace-pre-wrap text-muted-foreground">
                      {item.report.detail}
                    </div>
                  )}
                  {item.targetPreview && (
                    <div className="mt-2 border-l border-primary/40 pl-2 text-muted-foreground">
                      {item.targetPreview.title && (
                        <div className="font-bold text-foreground">{item.targetPreview.title}</div>
                      )}
                      <div className="whitespace-pre-wrap">{item.targetPreview.body}</div>
                    </div>
                  )}
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => void decide(item, "APPROVED")}
                      className="min-h-10 border border-[#a6da95]/40 px-3 text-[#a6da95] active:scale-[0.96]"
                    >
                      {t("moderation.allow")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void decide(item, "REDACTED")}
                      className="min-h-10 border border-primary/40 px-3 text-primary active:scale-[0.96]"
                    >
                      {t("moderation.redact")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void decide(item, "DELETED")}
                      className="min-h-10 border border-destructive/40 px-3 text-destructive active:scale-[0.96]"
                    >
                      {t("moderation.delete")}
                    </button>
                  </div>
                </div>
              ))}
              {items.length === 0 && (
                <div className="border border-dashed border-border/40 p-3 font-mono text-[10px] text-muted-foreground">
                  {t("moderation.emptyQueue")}
                </div>
              )}
            </section>
            <section className="space-y-2">
              <h2 className="font-mono text-[10px] font-bold text-primary">
                {t("moderation.audit")}
              </h2>
              {audit.slice(0, 20).map((item) => (
                <div
                  key={item.id}
                  className="border-b border-border/30 py-1 font-mono text-[9px] text-muted-foreground"
                >
                  [{t(`moderation.source.${item.source}`)}] {t(`moderation.audit.${item.action}`)} [
                  {item.targetType}] {item.targetId.slice(0, 8)} // {item.actor.name}
                </div>
              ))}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
