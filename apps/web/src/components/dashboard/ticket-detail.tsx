import { MarkdownEditor, MarkdownViewer } from "@/components/markdown-editor";
import type { FormEvent } from "react";
import { useState, type FormEvent as ReactFormEvent } from "react";
import { cn } from "@c2i_forum/ui/lib/utils";
import { formatTicketDate, uploadForumImage } from "./api";
import type { StatusHistoryEntry, Ticket } from "./types";
import { CommentThread } from "./comment-thread";
import { HudArchives } from "../hud-icons";
import { useI18n } from "@/lib/i18n";
import { logTelemetry } from "@/lib/telemetry";

function getStatusBadge(label: string) {
  return (
    <span className="px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold border border-border/30">
      [{label}]
    </span>
  );
}

export function TicketDetail({
  selectedTicket,
  isStaff,
  isAdmin = false,
  statusHistory,
  actionError,
  onActionError,
  auditLabels,
  availableStatusTransitions,
  onChangeStatus,
  onSelectSolution,
  onClearSolution,
  onDeleteComment,
  onSubmitCommentEdit,
  editingCommentId,
  editingCommentBody,
  onBeginCommentEdit,
  onCancelCommentEdit,
  onEditingCommentBodyChange,
  replyBody,
  onReplyBodyChange,
  isReplying,
  onSubmitReply,
  onBack,
  onReportTarget,
}: {
  selectedTicket: Ticket | null;
  isStaff: boolean;
  isAdmin?: boolean;
  statusHistory: StatusHistoryEntry[];
  actionError: string | null;
  onActionError: (value: string | null) => void;
  auditLabels: { title: string; created: string };
  availableStatusTransitions: Record<Ticket["status"], Ticket["status"][]>;
  onChangeStatus: (status: Ticket["status"]) => Promise<boolean>;
  onSelectSolution: (commentId: string) => Promise<boolean>;
  onClearSolution: () => Promise<boolean>;
  onDeleteComment: (commentId: string) => Promise<boolean>;
  onSubmitCommentEdit: (event: FormEvent<HTMLFormElement>) => void;
  editingCommentId: string | null;
  editingCommentBody: string;
  onBeginCommentEdit: (id: string, body: string) => void;
  onCancelCommentEdit: () => void;
  onEditingCommentBodyChange: (body: string) => void;
  replyBody: string;
  onReplyBodyChange: (body: string) => void;
  isReplying: boolean;
  onSubmitReply: (event: FormEvent<HTMLFormElement>) => void;
  onBack?: () => void;
  onReportTarget: (target: {
    ticketId?: string;
    commentId?: string;
    reason: string;
    detail?: string;
  }) => Promise<boolean>;
}) {
  const { language, t, error: translateError } = useI18n();
  const [showMetadata, setShowMetadata] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    ticketId?: string;
    commentId?: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState("OTHER");
  const [reportDetail, setReportDetail] = useState("");
  const selectedImageUrls = Object.fromEntries(
    (selectedTicket?.images ?? []).map((image) => [image.id, image.url]),
  );
  const submitReport = async (event: ReactFormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reportTarget) return;
    const submitted = await onReportTarget({
      ...reportTarget,
      reason: reportReason,
      detail: reportDetail.trim() || undefined,
    });
    if (submitted) {
      setReportTarget(null);
      setReportDetail("");
      setReportReason("OTHER");
    }
  };
  return (
    <div className="flex flex-col h-full overflow-hidden bg-card/5">
      {selectedTicket ? (
        <div className="flex flex-col h-full overflow-hidden">
          {/* Header Bar */}
          <div className="p-4 border-b border-border bg-card/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="px-3 py-1.5 border border-primary/50 bg-primary/10 hover:bg-primary/20 text-primary font-mono text-xs font-bold rounded-xs transition-[background-color,transform] active:scale-95 cursor-pointer"
                >
                  ← {t("common.backToTickets")}
                </button>
              )}
              <div className="text-xs font-bold text-foreground">
                {t("detail.inspectCore")} <span className="text-primary">{selectedTicket.id}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 font-mono text-[10px]">
              {getStatusBadge(t(`status.${selectedTicket.status}`))}
              {isStaff && (
                <>
                  <select
                    aria-label={t("detail.status")}
                    value=""
                    onChange={(event) =>
                      void onChangeStatus(event.target.value as Ticket["status"])
                    }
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
                      className="px-2 py-1 border border-destructive/60 bg-destructive/10 text-destructive hover:bg-destructive/20 font-mono text-[9px] font-bold rounded-xs transition-all cursor-pointer flex items-center gap-1 active:scale-95"
                    >
                      <HudArchives className="size-3" />
                      {t("detail.archive")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowMetadata((prev) => !prev)}
                    className={cn(
                      "px-2 py-1 border font-mono text-[9px] rounded-xs transition-all cursor-pointer",
                      showMetadata
                        ? "border-primary bg-primary/20 text-primary font-bold shadow-[0_0_10px_rgba(245,169,127,0.15)]"
                        : "border-border/60 bg-black/40 text-muted-foreground hover:text-foreground hover:border-primary/50",
                    )}
                  >
                    {t("detail.toggleMetadata")} {showMetadata ? "▲" : "▼"}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Inspector Content */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Collapsible Meta & History Dashboard (for Staff) */}
            {isStaff && showMetadata && (
              <div className="p-3 border border-primary/40 bg-primary/[0.03] rounded font-mono text-[10px] space-y-3">
                <div className="space-y-1.5">
                  <div className="flex justify-between border-b border-border/30 pb-1 font-bold text-primary">
                    <span>// TELEMETRY_STAMP</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground font-semibold">
                      {t("detail.ticketId")}
                    </span>
                    <span className="text-foreground font-bold">{selectedTicket.id}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground font-semibold">
                      {t("detail.sender")}
                    </span>
                    <span className="text-foreground font-medium truncate max-w-[240px]">
                      {selectedTicket.author.name}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground font-semibold">
                      {t("detail.timestamp")}
                    </span>
                    <span className="text-foreground font-medium">
                      {formatTicketDate(selectedTicket.createdAt, language)}
                    </span>
                  </div>
                </div>

                {statusHistory.length > 0 && (
                  <div className="space-y-1.5 border-t border-border/30 pt-2">
                    <div className="font-bold text-muted-foreground pb-0.5">
                      {auditLabels.title}
                    </div>
                    {Array.from(
                      new Map(statusHistory.map((entry) => [entry.id, entry])).values(),
                    ).map((entry) => (
                      <div
                        key={entry.id}
                        className="grid grid-cols-[1fr_auto] gap-2 text-muted-foreground"
                      >
                        <span>
                          {entry.fromStatus ? t(`status.${entry.fromStatus}`) : auditLabels.created}{" "}
                          → {t(`status.${entry.toStatus}`)} // {entry.changedBy.name}
                        </span>
                        <time dateTime={entry.createdAt} className="text-muted-foreground/60">
                          {formatTicketDate(entry.createdAt, language)}
                        </time>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {actionError && (
              <div className="border border-destructive/40 bg-destructive/10 p-2 text-[10px] text-destructive font-mono">
                // {translateError(actionError) || actionError}
              </div>
            )}
            {selectedTicket.moderationMessage && (
              <div className="border border-primary/40 bg-primary/5 p-2 font-mono text-[10px] text-primary">
                // {t("detail.moderationPending")}
              </div>
            )}

            {/* Main Ticket Post (Original Transmission / OP Hero Card) */}
            <div className="rounded-md border border-primary/40 bg-card/40 p-5 md:p-6 space-y-4 shadow-[0_0_20px_rgba(245,169,127,0.06)] relative overflow-hidden">
              <div className="absolute top-0 right-0 px-3 py-1 bg-primary/10 border-b border-l border-primary/30 font-mono text-[9px] font-bold text-primary tracking-wider uppercase rounded-bl-sm">
                [ORIGINAL_POST]
              </div>
              <button
                type="button"
                onClick={() => setReportTarget({ ticketId: selectedTicket.id })}
                className="absolute bottom-3 right-3 min-h-10 px-2 font-mono text-[9px] text-muted-foreground transition-colors hover:text-destructive active:scale-[0.96]"
              >
                {t("report.action")}
              </button>
              <div className="space-y-2 pr-28">
                <h2 className="text-lg md:text-xl font-bold leading-tight text-foreground font-mono tracking-tight">
                  {selectedTicket.title}
                </h2>
                <div className="flex items-center flex-wrap gap-2 font-mono text-[10.5px] text-muted-foreground">
                  <span className="px-1.5 py-0.5 rounded bg-primary/15 text-primary font-bold">
                    [OP]
                  </span>
                  <span className="font-semibold text-foreground">
                    {selectedTicket.author.name}
                  </span>
                  <span>•</span>
                  <span>{formatTicketDate(selectedTicket.createdAt, language)}</span>
                  <span>•</span>
                  <span className="text-primary/90 font-bold">
                    [{selectedTicket.category.slug.toUpperCase()}]
                  </span>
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

            <CommentThread
              selectedTicket={selectedTicket}
              onSelectSolution={onSelectSolution}
              onClearSolution={onClearSolution}
              onDeleteComment={onDeleteComment}
              onSubmitCommentEdit={onSubmitCommentEdit}
              editingCommentId={editingCommentId}
              editingCommentBody={editingCommentBody}
              onBeginCommentEdit={onBeginCommentEdit}
              onCancelCommentEdit={onCancelCommentEdit}
              onEditingCommentBodyChange={onEditingCommentBodyChange}
              onActionError={onActionError}
              onReportComment={(commentId) => setReportTarget({ commentId })}
            />
            {reportTarget && (
              <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
                <form
                  onSubmit={(event) => void submitReport(event)}
                  className="w-full max-w-md border border-primary/50 bg-card p-5 font-mono shadow-[0_0_30px_rgba(245,169,127,0.12)]"
                >
                  <h2 className="text-xs font-bold text-foreground">{t("report.title")}</h2>
                  <p className="mt-2 text-[10px] text-muted-foreground">{t("report.help")}</p>
                  <label
                    className="mt-4 block text-[10px] text-muted-foreground"
                    htmlFor="report-reason"
                  >
                    {t("report.reason")}
                  </label>
                  <select
                    id="report-reason"
                    value={reportReason}
                    onChange={(event) => setReportReason(event.target.value)}
                    className="mt-1 min-h-10 w-full border border-border bg-black/40 px-2 text-xs text-foreground"
                  >
                    {["ABUSE", "SPAM", "HARASSMENT", "SECURITY", "OTHER"].map((reason) => (
                      <option key={reason} value={reason}>
                        {t(`report.${reason}`)}
                      </option>
                    ))}
                  </select>
                  <label
                    className="mt-3 block text-[10px] text-muted-foreground"
                    htmlFor="report-detail"
                  >
                    {t("report.detail")}
                  </label>
                  <textarea
                    id="report-detail"
                    value={reportDetail}
                    onChange={(event) => setReportDetail(event.target.value)}
                    maxLength={2000}
                    className="mt-1 min-h-24 w-full border border-border bg-black/40 p-2 text-xs text-foreground"
                  />
                  <div className="mt-4 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setReportTarget(null)}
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
            )}
            {selectedTicket.status === "CLOSED" ? (
              <div className="border border-dashed border-border/40 p-3 text-center font-mono text-[10px] text-muted-foreground">
                {t("detail.closedReadonly")}
              </div>
            ) : (
              <form onSubmit={onSubmitReply} className="space-y-2 border-t border-border/40 pt-3">
                <label
                  htmlFor="ticket-reply"
                  className="text-[10px] font-mono font-bold text-primary/80"
                >
                  {t("detail.transmitReply")}
                </label>
                <MarkdownEditor
                  id="ticket-reply"
                  value={replyBody}
                  onChange={onReplyBodyChange}
                  placeholder={t("detail.replyPlaceholder")}
                  disabled={isReplying}
                  uploadImage={uploadForumImage}
                  onUploadError={onActionError}
                  minHeight="min-h-28"
                />
                <button
                  type="submit"
                  disabled={isReplying || !replyBody.trim()}
                  className="w-full border border-primary/50 bg-primary/10 px-3 py-2 font-mono text-[10px] font-bold text-primary hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isReplying ? t("detail.transmitting") : t("detail.sendReply")}
                </button>
              </form>
            )}
          </div>
        </div>
      ) : (
        <div className="h-full flex items-center justify-center p-6 text-center">
          <div className="text-muted-foreground/50 font-mono text-xs">{t("detail.selectNode")}</div>
        </div>
      )}
    </div>
  );
}
