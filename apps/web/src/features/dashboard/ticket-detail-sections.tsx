/* oxlint-disable react-doctor/jsx-no-comment-textnodes -- intentional visible HUD marker text */
import { MarkdownViewer } from "@/shared/components/markdown/markdown-editor";
import { useI18n } from "@/lib/i18n";
import type { Language } from "@/lib/i18n-core";
import { cn } from "@c2i_forum/ui/lib/utils";
import type { FormEvent } from "react";
import { formatTicketDate } from "@/features/dashboard/api";
import type { StatusHistoryEntry, Ticket } from "./types";
import { HudArchives } from "@/shared/components/hud/hud-icons";
import { logTelemetry } from "@/lib/telemetry";

function getStatusBadge(label: string) {
  return (
    <span className="px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold border border-border/30">
      [{label}]
    </span>
  );
}

export function TicketDetailHeader({
  selectedTicket,
  isStaff,
  isAdmin,
  showMetadata,
  availableStatusTransitions,
  onChangeStatus,
  onToggleMetadata,
  onBack,
}: {
  selectedTicket: Ticket;
  isStaff: boolean;
  isAdmin: boolean;
  showMetadata: boolean;
  availableStatusTransitions: Record<Ticket["status"], Ticket["status"][]>;
  onChangeStatus: (status: Ticket["status"]) => Promise<boolean>;
  onToggleMetadata: () => void;
  onBack?: () => void;
}) {
  const { t } = useI18n();

  return (
    <div className="p-2 sm:p-4 border-b border-border bg-card/10 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="group relative inline-flex items-center justify-center px-3 py-1.5 border border-primary/50 bg-primary/10 hover:bg-primary/20 hover:border-primary text-primary font-mono text-[11px] sm:text-xs font-bold rounded-xs transition-all duration-200 shadow-[0_0_10px_rgba(245,169,127,0.1)] hover:shadow-[0_0_14px_rgba(245,169,127,0.25)] active:scale-95 cursor-pointer shrink-0 overflow-hidden"
          >
            <span className="absolute inset-0 bg-gradient-to-r from-primary/20 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
            <span className="relative z-10 flex items-center gap-1.5">
              <span className="text-[10px] text-primary/80 group-hover:text-primary transition-colors">
                ≪
              </span>
              <span className="hidden sm:inline">{t("common.backToTickets")}</span>
              <span className="sm:hidden">[RETOUR]</span>
            </span>
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-1.5 font-mono text-[10px]">
        {getStatusBadge(t(`status.${selectedTicket.status}`))}
        {isStaff && (
          <>
            <select
              aria-label={t("detail.status")}
              value=""
              onChange={(event) => void onChangeStatus(event.target.value as Ticket["status"])}
              className="border border-border/60 bg-black/40 px-1.5 py-1 text-[9px] text-foreground cursor-pointer hover:border-primary/50"
            >
              <option value="" disabled>
                {t("detail.transition")}
              </option>
              {availableStatusTransitions[selectedTicket.status].map((status) => (
                <option key={status} value={status}>
                  {t(`status.${status}`)}
                </option>
              ))}
            </select>
            {isAdmin && selectedTicket.status !== "CLOSED" && (
              <button
                type="button"
                onClick={() => {
                  logTelemetry("TICKET: ARCHIVE");
                  void onChangeStatus("CLOSED");
                }}
                className="px-2 py-1 border border-destructive/60 bg-destructive/10 text-destructive hover:bg-destructive/20 font-mono text-[9px] font-bold rounded-xs transition-[background-color,transform] cursor-pointer flex items-center gap-1 active:scale-95"
              >
                <HudArchives className="size-3" />
                <span className="hidden sm:inline">{t("detail.archive")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleMetadata}
              className={cn(
                "px-2 py-1 border font-mono text-[9px] rounded-xs transition-[background-color,border-color,color,box-shadow] cursor-pointer",
                showMetadata
                  ? "border-primary bg-primary/20 text-primary font-bold shadow-[0_0_10px_rgba(245,169,127,0.15)]"
                  : "border-border/60 bg-black/40 text-muted-foreground hover:text-foreground hover:border-primary/50",
              )}
            >
              META {showMetadata ? "▲" : "▼"}
            </button>
          </>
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
    <div className="rounded-md border border-primary/40 bg-card/40 p-4 md:p-6 space-y-4 shadow-[0_0_20px_rgba(245,169,127,0.06)] relative overflow-hidden">
      <div className="absolute top-0 right-0 px-3 py-1 bg-primary/10 border-b border-l border-primary/30 font-mono text-[9px] font-bold text-primary tracking-wider uppercase rounded-bl-sm">
        [ORIGINAL_POST]
      </div>
      <div className="space-y-2 pr-24 sm:pr-28">
        <h2 className="text-lg md:text-xl font-bold leading-tight text-foreground font-mono tracking-tight">
          {selectedTicket.title}
        </h2>
        <div className="flex items-center flex-wrap gap-2 font-mono text-[10.5px] text-muted-foreground">
          <span className="px-1.5 py-0.5 rounded bg-primary/15 text-primary font-bold">[OP]</span>
          <span className="font-semibold text-foreground">{selectedTicket.author.name}</span>
          <span>•</span>
          <span>{formatTicketDate(selectedTicket.createdAt, language)}</span>
          <span>•</span>
          <span className="text-primary/90 font-bold">
            [{selectedTicket.category.slug.toUpperCase()}]
          </span>
          <span>•</span>
          <button
            type="button"
            onClick={onReport}
            className="text-[10px] text-muted-foreground hover:text-destructive active:scale-95 transition-colors cursor-pointer font-bold"
          >
            [{t("report.action")}]
          </button>
        </div>
      </div>
      <div className="pt-2 border-t border-border/40 text-base md:text-lg leading-relaxed text-foreground font-mono">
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
