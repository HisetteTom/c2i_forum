/* oxlint-disable react-doctor/jsx-no-comment-textnodes -- intentional visible HUD marker text */
import { MarkdownViewer } from "@/shared/components/markdown/markdown-editor";
import { useI18n } from "@/lib/i18n";
import type { Language } from "@/lib/i18n-core";
import { cn } from "@c2i_forum/ui/lib/utils";
import type { FormEvent } from "react";
import { formatTicketDate } from "@/features/dashboard/api";
import type { StatusHistoryEntry, Ticket } from "./types";
import { HudBackButton } from "@/shared/components/hud/hud-back-button";
import { CategoryIcon } from "@/shared/components/category/category-icon";

import { StatusBadge } from "@/shared/components/hud/status-badge";

export function TicketDetailHeader({
  selectedTicket,
  viewer,
  showMetadata,
  availableStatusTransitions,
  onChangeStatus,
  onToggleClaim,
  onToggleMetadata,
  onBack,
}: {
  selectedTicket: Ticket;
  viewer: { isStaff: boolean; isAdmin: boolean; isClaimedByViewer: boolean };
  showMetadata: boolean;
  availableStatusTransitions: Record<Ticket["status"], readonly Ticket["status"][]>;
  onChangeStatus: (status: Ticket["status"]) => Promise<boolean>;
  onToggleClaim: () => Promise<boolean>;
  onToggleMetadata: () => void;
  onBack?: () => void;
}) {
  const { isStaff, isClaimedByViewer } = viewer;
  const { t } = useI18n();

  return (
    <div className="p-2 sm:p-4 border-b border-border bg-card/10 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">{onBack && <HudBackButton onClick={onBack} />}</div>
      <div className="flex flex-wrap items-center justify-end gap-2 font-mono text-[10px]">
        <StatusBadge status={selectedTicket.status} label={t(`status.${selectedTicket.status}`)} />
        {isStaff && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Technician Workflow Toolstrip */}
            <div className="flex items-center rounded-xs border border-border/60 bg-black/40 p-0.5 gap-1">
              <select
                aria-label={t("detail.status")}
                value=""
                onChange={(event) => {
                  // SAFETY: Options are rendered from availableStatusTransitions, ensuring valid Ticket["status"].
                  const nextStatus = event.target.value as Ticket["status"];
                  void onChangeStatus(nextStatus);
                }}
                className="bg-transparent px-2 py-1 text-[10px] text-foreground cursor-pointer outline-none hover:text-primary transition-colors"
              >
                <option value="" disabled className="bg-card text-foreground">
                  {t("detail.transition")}
                </option>
                {availableStatusTransitions[selectedTicket.status].map((status) => (
                  <option key={status} value={status} className="bg-card text-foreground">
                    {t(`status.${status}`)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void onToggleClaim()}
                className="border border-primary/50 bg-primary/10 px-2 py-1 text-[10px] font-bold text-primary transition-[background-color,transform] duration-150 hover:bg-primary/20 active:scale-[0.96] rounded-xs cursor-pointer"
              >
                {isClaimedByViewer ? "RELEASE" : "CLAIM"}
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleMetadata}
              className={cn(
                "px-2.5 py-1.5 border font-mono text-[10px] rounded-xs transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:scale-[0.96] cursor-pointer",
                showMetadata
                  ? "border-primary bg-primary/20 text-primary font-bold shadow-[0_0_10px_rgba(245,169,127,0.15)]"
                  : "border-border/60 bg-black/40 text-muted-foreground hover:text-foreground hover:border-primary/50",
              )}
            >
              META {showMetadata ? "▲" : "▼"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function TicketMetadata({
  selectedTicket,
  language,
  statusHistory,
  auditLabels,
}: {
  selectedTicket: Ticket;
  language: Language;
  statusHistory: StatusHistoryEntry[];
  auditLabels: { title: string; created: string };
}) {
  const { t } = useI18n();

  return (
    <div className="p-3 border border-primary/40 bg-primary/[0.03] rounded font-mono text-[10px] space-y-3">
      <div className="space-y-1.5">
        <div className="flex justify-between border-b border-border/30 pb-1 font-bold text-primary">
          <span>// TELEMETRY_STAMP</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground font-semibold">{t("detail.ticketId")}</span>
          <span className="text-foreground font-bold">{selectedTicket.id}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground font-semibold">{t("detail.sender")}</span>
          <span className="text-foreground font-medium truncate max-w-[240px]">
            {selectedTicket.author.name}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground font-semibold">{t("detail.timestamp")}</span>
          <span className="text-foreground font-medium">
            {formatTicketDate(selectedTicket.createdAt, language)}
          </span>
        </div>
      </div>

      {statusHistory.length > 0 && (
        <div className="space-y-1.5 border-t border-border/30 pt-2">
          <div className="font-bold text-muted-foreground pb-0.5">{auditLabels.title}</div>
          {Array.from(new Map(statusHistory.map((entry) => [entry.id, entry])).values()).map(
            (entry) => (
              <div key={entry.id} className="grid grid-cols-[1fr_auto] gap-2 text-muted-foreground">
                <span>
                  {entry.fromStatus ? t(`status.${entry.fromStatus}`) : auditLabels.created} →{" "}
                  {t(`status.${entry.toStatus}`)} // {entry.changedBy.name}
                </span>
                <time dateTime={entry.createdAt} className="text-muted-foreground/60">
                  {formatTicketDate(entry.createdAt, language)}
                </time>
              </div>
            ),
          )}
        </div>
      )}
    </div>
  );
}

export function TicketOriginalPost({
  selectedTicket,
  selectedImageUrls,
  language,
  onReport,
}: {
  selectedTicket: Ticket;
  selectedImageUrls: Record<string, string>;
  language: Language;
  onReport: () => void;
}) {
  const { t } = useI18n();

  return (
    <div className="rounded-md border border-primary/40 bg-card/40 p-4 sm:p-5 space-y-3 shadow-[0_0_20px_rgba(245,169,127,0.06)] relative overflow-hidden">
      <div className="absolute top-0 right-0 px-3 py-1 bg-primary/10 border-b border-l border-primary/30 font-mono text-[9px] font-bold text-primary tracking-wider uppercase rounded-bl-sm select-none">
        [ORIGINAL_POST]
      </div>

      {/* Reddit-style compact top metadata row: Category, Status, OP, Date, Report closely together */}
      <div className="flex items-center flex-wrap gap-1.5 font-mono text-[10.5px] text-muted-foreground pr-24 sm:pr-28">
        <span className="flex items-center gap-1 text-primary/90 font-bold">
          <CategoryIcon name={selectedTicket.category.icon} className="size-3.5 text-primary" />[
          {selectedTicket.category.slug.toUpperCase()}]
        </span>
        <span className="text-border/80 select-none">•</span>
        <StatusBadge status={selectedTicket.status} label={t(`status.${selectedTicket.status}`)} />
        <span className="text-border/80 select-none">•</span>
        <span className="px-1.5 py-0.5 rounded-xs bg-primary/15 text-primary font-bold text-[9px]">
          [OP]
        </span>
        <span className="font-semibold text-foreground">{selectedTicket.author.name}</span>
        <span className="text-border/80 select-none">•</span>
        <span className="text-muted-foreground/80">
          {formatTicketDate(selectedTicket.createdAt, language)}
        </span>
        <span className="text-border/80 select-none">•</span>
        <button
          type="button"
          onClick={onReport}
          className="text-[10px] text-muted-foreground hover:text-destructive active:scale-[0.96] transition-colors cursor-pointer font-bold"
        >
          [{t("report.action")}]
        </button>
      </div>

      {/* Prominent Large Title */}
      <h2 className="text-2xl sm:text-3xl font-extrabold sm:font-bold leading-tight sm:leading-snug text-foreground font-mono tracking-tight break-words">
        {selectedTicket.title}
      </h2>

      {/* Refined Post Body */}
      <div className="pt-3 border-t border-border/30 text-xs sm:text-sm leading-relaxed text-foreground/90 font-mono">
        <MarkdownViewer
          value={selectedTicket.body}
          imageUrls={selectedImageUrls}
          images={selectedTicket.images}
        />
      </div>
    </div>
  );
}

export function ReportDialog({
  reason,
  detail,
  onReasonChange,
  onDetailChange,
  onClose,
  onSubmit,
}: {
  reason: string;
  detail: string;
  onReasonChange: (value: string) => void;
  onDetailChange: (value: string) => void;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const { t } = useI18n();

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md border border-primary/50 bg-card p-5 font-mono shadow-[0_0_30px_rgba(245,169,127,0.12)]"
      >
        <h2 className="text-xs font-bold text-foreground">{t("report.title")}</h2>
        <p className="mt-2 text-[10px] text-muted-foreground">{t("report.help")}</p>
        <label className="mt-4 block text-[10px] text-muted-foreground" htmlFor="report-reason">
          {t("report.reason")}
        </label>
        <select
          id="report-reason"
          value={reason}
          onChange={(event) => onReasonChange(event.target.value)}
          className="mt-1 min-h-10 w-full border border-border bg-black/40 px-2 text-xs text-foreground"
        >
          {["ABUSE", "SPAM", "HARASSMENT", "SECURITY", "OTHER"].map((value) => (
            <option key={value} value={value}>
              {t(`report.${value}`)}
            </option>
          ))}
        </select>
        <label className="mt-3 block text-[10px] text-muted-foreground" htmlFor="report-detail">
          {t("report.detail")}
        </label>
        <textarea
          id="report-detail"
          value={detail}
          onChange={(event) => onDetailChange(event.target.value)}
          maxLength={2000}
          className="mt-1 min-h-24 w-full border border-border bg-black/40 p-2 text-xs text-foreground"
        />
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 px-3 text-[10px] text-muted-foreground active:scale-[0.96]"
          >
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            className="min-h-10 border border-destructive/50 bg-destructive/10 px-3 text-[10px] text-destructive active:scale-[0.96]"
          >
            {t("report.submit")}
          </button>
        </div>
      </form>
    </div>
  );
}
