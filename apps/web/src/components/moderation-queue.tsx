import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { env } from "@c2i_forum/env/web";
import { useI18n } from "@/lib/i18n";
import { HudShieldCheck } from "./hud-icons";

type ModerationItem = {
  id: string;
  body?: string;
  title?: string;
  moderationMessage?: string | null;
  author: { name: string; role: string };
};

type Queue = {
  tickets: ModerationItem[];
  comments: ModerationItem[];
  reports: Array<{
    id: string;
    target: { type: string; id: string };
    reason: string;
    detail: string | null;
    reporter: { name: string; role: string };
    targetPreview: { title?: string; body: string } | null;
  }>;
};

type AuditEntry = {
  id: string;
  action: string;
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
  const queueData = (await queueResponse.json()) as Queue;
  const auditData = ((await auditResponse.json()) as { audit: AuditEntry[] }).audit;
  return { queue: queueData, audit: auditData };
}

const frDateFormatter = new Intl.DateTimeFormat("fr-FR");
const enDateFormatter = new Intl.DateTimeFormat("en-GB");

function formatDate(dateStr: string, language: string) {
  const formatter = language === "fr" ? frDateFormatter : enDateFormatter;
  return formatter.format(new Date(dateStr));
}

export function ModerationQueue({ onBack }: { onBack: () => void }) {
  const { t, language } = useI18n();
  const moderationQuery = useQuery({
    queryKey: ["moderation-queue"],
    queryFn: fetchModerationData,
  });
  const queue = moderationQuery.data?.queue ?? { tickets: [], comments: [], reports: [] };
  const audit = moderationQuery.data?.audit ?? [];
  const [isMutating, setIsMutating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const loading = moderationQuery.isPending || isMutating;
  const error = actionError ?? (moderationQuery.isError ? "MODERATION_QUEUE_UNAVAILABLE" : null);

  const load = useCallback(async () => {
    const result = await moderationQuery.refetch();
    if (result.isError) setActionError("MODERATION_QUEUE_UNAVAILABLE");
  }, [moderationQuery]);

  const decide = async (targetType: "TICKET" | "COMMENT", id: string, decision: string) => {
    setIsMutating(true);
    setActionError(null);
    try {
      const response = await fetch(
        new URL(`/api/admin/moderation/${targetType}/${id}/decision`, env.VITE_SERVER_URL),
        {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ decision }),
        },
      );
      if (!response.ok) {
        setActionError("MODERATION_DECISION_FAILED");
        return;
      }
      await load();
    } catch {
      setActionError("MODERATION_DECISION_FAILED");
    } finally {
      setIsMutating(false);
    }
  };

  const resolveReport = async (id: string, decision: string) => {
    setIsMutating(true);
    setActionError(null);
    try {
      const response = await fetch(new URL(`/api/admin/reports/${id}`, env.VITE_SERVER_URL), {
        method: "PATCH",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      if (!response.ok) {
        setActionError("REPORT_RESOLUTION_FAILED");
        return;
      }
      await load();
    } catch {
      setActionError("REPORT_RESOLUTION_FAILED");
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
          className="px-3 py-1.5 border border-primary/50 bg-primary/10 hover:bg-primary/20 text-primary font-mono text-xs font-bold rounded-xs transition-[background-color,transform] active:scale-95 cursor-pointer"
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
            //{" "}
            {error === "MODERATION_QUEUE_UNAVAILABLE"
              ? t("moderation.error")
              : error === "MODERATION_DECISION_FAILED"
                ? t("moderation.decisionError")
                : t("moderation.reportError")}
          </div>
        ) : (
          <>
            <section className="space-y-2">
              <h2 className="font-mono text-[10px] font-bold text-primary">
                {t("moderation.held")}
              </h2>
              {[
                ...queue.tickets.map((item) => ({ ...item, targetType: "TICKET" as const })),
                ...queue.comments.map((item) => ({ ...item, targetType: "COMMENT" as const })),
              ].map((item) => (
                <div
                  key={`${item.targetType}:${item.id}`}
                  className="border border-border/60 bg-black/15 p-3 font-mono text-[10px]"
                >
                  <div className="mb-2 flex items-center justify-between gap-2 text-muted-foreground">
                    <span>
                      [
                      {item.targetType === "TICKET"
                        ? t("moderation.ticket")
                        : t("moderation.comment")}
                      ] {item.author.name} // {t(`role.${item.author.role}`)}
                    </span>
                    <span className="text-primary">{item.id.slice(0, 8)}</span>
                  </div>
                  {item.title && <div className="mb-1 font-bold text-foreground">{item.title}</div>}
                  <div className="whitespace-pre-wrap text-muted-foreground">{item.body}</div>
                  {item.moderationMessage && (
                    <div className="mt-2 text-warning">{t("detail.moderationPending")}</div>
                  )}
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => void decide(item.targetType, item.id, "APPROVED")}
                      className="border border-[#a6da95]/40 px-2 py-1 text-[#a6da95] hover:bg-[#a6da95]/10"
                    >
                      {t("common.approve")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void decide(item.targetType, item.id, "REJECTED")}
                      className="border border-primary/40 px-2 py-1 text-primary hover:bg-primary/10"
                    >
                      {t("common.reject")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void decide(item.targetType, item.id, "REMOVED")}
                      className="border border-destructive/40 px-2 py-1 text-destructive hover:bg-destructive/10"
                    >
                      {item.targetType === "TICKET" ? t("moderation.hide") : t("moderation.remove")}
                    </button>
                  </div>
                </div>
              ))}
              {queue.tickets.length === 0 && queue.comments.length === 0 && (
                <div className="border border-dashed border-border/40 p-3 font-mono text-[10px] text-muted-foreground">
                  {t("moderation.emptyHeld")}
                </div>
              )}
            </section>
            <section className="space-y-2">
              <h2 className="font-mono text-[10px] font-bold text-primary">
                {t("moderation.reports")}
              </h2>
              {queue.reports.map((item) => (
                <div
                  key={item.id}
                  className="border border-border/60 bg-black/15 p-3 font-mono text-[10px]"
                >
                  <div className="text-muted-foreground">
                    [
                    {item.target.type === "TICKET"
                      ? t("moderation.ticket")
                      : t("moderation.comment")}
                    ] {item.target.id.slice(0, 8)} // {t(`report.${item.reason}`)}
                  </div>
                  <div className="mt-1 text-foreground">
                    {t("moderation.reporter")} {item.reporter.name}
                  </div>
                  {item.detail && (
                    <div className="mt-1 whitespace-pre-wrap text-muted-foreground">
                      {item.detail}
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
                      onClick={() => void resolveReport(item.id, "APPROVED")}
                      className="border border-[#a6da95]/40 px-2 py-1 text-[#a6da95]"
                    >
                      {t("common.approve")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void resolveReport(item.id, "REJECTED")}
                      className="border border-primary/40 px-2 py-1 text-primary"
                    >
                      {t("common.reject")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void resolveReport(item.id, "REMOVED")}
                      className="border border-destructive/40 px-2 py-1 text-destructive"
                    >
                      {t("common.remove")}
                    </button>
                  </div>
                </div>
              ))}
              {queue.reports.length === 0 && (
                <div className="border border-dashed border-border/40 p-3 font-mono text-[10px] text-muted-foreground">
                  {t("moderation.emptyReports")}
                </div>
              )}
            </section>
            <section className="space-y-2">
              <h2 className="flex items-center gap-1 font-mono text-[10px] font-bold text-primary">
                <HudShieldCheck className="size-3" /> {t("moderation.audit")}
              </h2>
              {audit.slice(0, 20).map((item) => (
                <div
                  key={item.id}
                  className="grid grid-cols-[1fr_auto] gap-3 border-b border-border/30 py-1 font-mono text-[9px] text-muted-foreground"
                >
                  <span>
                    {t(`moderation.audit.${item.action}`)} [
                    {item.targetType === "TICKET"
                      ? t("moderation.ticket")
                      : t("moderation.comment")}
                    ] {item.targetId.slice(0, 8)} // {item.actor.name}
                  </span>
                  <time dateTime={item.createdAt}>{formatDate(item.createdAt, language)}</time>
                </div>
              ))}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
