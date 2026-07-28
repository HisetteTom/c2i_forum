import { memo, useState } from "react";
import { cn } from "@c2i_forum/ui/lib/utils";
import { useI18n } from "@/lib/i18n";
import { MarkdownViewer } from "@/shared/components/markdown/markdown-editor";

export type QueueItem = {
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

export type AuditEntry = {
  id: string;
  action: string;
  source: "HELD" | "REPORT";
  targetType: string;
  targetId: string;
  reason: string | null;
  createdAt: string;
  actor: { name: string; role: string };
};

interface ModerationTabsProps {
  items: QueueItem[];
  audit: AuditEntry[];
  onDecide: (item: QueueItem, decision: "APPROVED" | "REDACTED" | "DELETED") => Promise<void>;
}

export const ModerationTabs = memo(function ModerationTabs({
  items,
  audit,
  onDecide,
}: ModerationTabsProps) {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<"queue" | "audit">("queue");

  return (
    <div className="space-y-4 font-mono select-none">
      {/* Mobile Tab Switcher */}
      <div className="flex border border-border/80 rounded p-1 bg-card/40">
        <button
          type="button"
          onClick={() => setActiveTab("queue")}
          className={cn(
            "flex-1 min-h-[40px] py-1.5 text-xs font-bold transition-colors rounded-sm",
            activeTab === "queue"
              ? "bg-primary/20 text-primary border border-primary/40 shadow-[0_0_8px_rgba(245,169,127,0.1)]"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t("moderation.queue")} ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("audit")}
          className={cn(
            "flex-1 min-h-[40px] py-1.5 text-xs font-bold transition-colors rounded-sm",
            activeTab === "audit"
              ? "bg-primary/20 text-primary border border-primary/40 shadow-[0_0_8px_rgba(245,169,127,0.1)]"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t("moderation.audit")} ({audit.length})
        </button>
      </div>

      {activeTab === "queue" ? (
        <section className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="border border-border/60 bg-black/15 p-3.5 rounded text-[11px] space-y-2.5"
            >
              <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
                <span className="border border-primary/40 px-1.5 py-0.5 text-primary text-[10px] rounded-xs font-bold">
                  {t(`moderation.source.${item.source}`)}
                </span>
                <span>
                  [
                  {item.target.type === "TICKET" ? t("moderation.ticket") : t("moderation.comment")}
                  ]
                </span>
                <span className="font-semibold text-foreground">{item.author.name}</span>
                <span className="text-primary font-mono">#{item.target.id.slice(0, 8)}</span>
              </div>

              {item.report && (
                <div className="text-foreground text-[10px]">
                  {t("moderation.reporter")} {item.report.reporter.name} •{" "}
                  {t(`report.${item.report.reason}`)}
                </div>
              )}

              {item.report?.detail && (
                <div className="whitespace-pre-wrap text-muted-foreground text-[10px] bg-muted/10 p-2 rounded">
                  {item.report.detail}
                </div>
              )}

              {item.targetPreview && (
                <div className="border-l-2 border-primary/60 pl-2.5 py-1 text-muted-foreground">
                  {item.targetPreview.title && (
                    <div className="font-bold text-foreground mb-1">{item.targetPreview.title}</div>
                  )}
                  <MarkdownViewer value={item.targetPreview.body} />
                </div>
              )}

              {/* Action Buttons: Full Width Stack on Mobile */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void onDecide(item, "APPROVED")}
                  className="min-h-[44px] border border-[#a6da95]/60 bg-[#a6da95]/10 px-2 py-1.5 text-[#a6da95] font-bold text-xs rounded-sm active:scale-95 transition-transform"
                >
                  {t("moderation.allow")}
                </button>
                <button
                  type="button"
                  onClick={() => void onDecide(item, "REDACTED")}
                  className="min-h-[44px] border border-primary/60 bg-primary/10 px-2 py-1.5 text-primary font-bold text-xs rounded-sm active:scale-95 transition-transform"
                >
                  {t("moderation.redact")}
                </button>
                <button
                  type="button"
                  onClick={() => void onDecide(item, "DELETED")}
                  className="min-h-[44px] border border-destructive/60 bg-destructive/10 px-2 py-1.5 text-destructive font-bold text-xs rounded-sm active:scale-95 transition-transform"
                >
                  {t("moderation.delete")}
                </button>
              </div>
            </div>
          ))}
          {items.length === 0 && (
            <div className="border border-dashed border-border/40 p-6 text-center text-xs text-muted-foreground rounded">
              {t("moderation.emptyQueue")}
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-2">
          {audit.slice(0, 30).map((item) => (
            <div
              key={item.id}
              className="border-b border-border/30 py-2 text-[10px] text-muted-foreground flex flex-wrap items-center gap-1.5"
            >
              <span className="text-primary font-bold">
                [{t(`moderation.source.${item.source}`)}]
              </span>
              <span className="font-semibold text-foreground">
                {t(`moderation.audit.${item.action}`)}
              </span>
              <span>[{item.targetType}]</span>
              <span className="text-muted-foreground/70">#{item.targetId.slice(0, 8)}</span>
              <span className="ml-auto text-primary/80">{item.actor.name}</span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
});
