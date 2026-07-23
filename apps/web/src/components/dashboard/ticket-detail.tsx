import { MarkdownEditor, MarkdownViewer } from "@/components/markdown-editor";
import type { FormEvent } from "react";
import { formatTicketDate, uploadForumImage } from "./api";
import type { StatusHistoryEntry, Ticket } from "./types";
import { CommentThread } from "./comment-thread";
import { useI18n } from "@/lib/i18n";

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
}: {
  selectedTicket: Ticket | null;
  isStaff: boolean;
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
}) {
  const { language, t, error: translateError } = useI18n();
  const selectedImageUrls = Object.fromEntries(
    (selectedTicket?.images ?? []).map((image) => [image.id, image.url]),
  );
  return (
    <div className="flex flex-col h-full overflow-hidden bg-card/5">
      {selectedTicket ? (
        <div className="flex flex-col h-full overflow-hidden">
          {/* Telemetry & Back Button Header */}
          <div className="p-4 border-b border-border bg-card/10 flex items-center justify-between">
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
            <div className="text-[10px] text-muted-foreground font-mono">
              {t("detail.node", { category: selectedTicket.category.slug.toUpperCase() })}
            </div>
          </div>

          {/* Inspector Content */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Meta details dashboard */}
            <div className="p-3 border border-border bg-card/60 dark:bg-black/20 rounded font-mono text-[10px] space-y-1.5 relative">
              <div className="absolute top-0 right-0 w-2 h-2 border-t border-r border-border" />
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
            <div className="flex items-center justify-between border border-border/60 bg-black/20 rounded p-3 font-mono text-[10px]">
              <span className="text-muted-foreground/60">{t("detail.status")}</span>
              <div className="flex items-center gap-2">
                {getStatusBadge(t(`status.${selectedTicket.status}`))}
                {isStaff && (
                  <select
                    aria-label={t("detail.status")}
                    value=""
                    onChange={(event) =>
                      void onChangeStatus(event.target.value as Ticket["status"])
                    }
                    className="border border-border/60 bg-black/40 px-1.5 py-1 text-[9px] text-foreground"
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
                )}
              </div>
            </div>
            {actionError && (
              <div className="border border-destructive/40 bg-destructive/10 p-2 text-[10px] text-destructive font-mono">
                // {translateError(actionError) || actionError}
              </div>
            )}
            {isStaff && statusHistory.length > 0 && (
              <div className="space-y-2 border border-border/60 bg-black/15 p-3 font-mono text-[9px]">
                <div className="border-b border-border/40 pb-1 font-bold text-muted-foreground">
                  {auditLabels.title}
                </div>
                {Array.from(new Map(statusHistory.map((entry) => [entry.id, entry])).values()).map(
                  (entry) => (
                    <div
                      key={entry.id}
                      className="grid grid-cols-[1fr_auto] gap-2 text-muted-foreground"
                    >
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
            {selectedTicket.moderationMessage && (
              <div className="border border-primary/40 bg-primary/5 p-2 font-mono text-[10px] text-primary">
                // {t("detail.moderationPending")}
              </div>
            )}

            {/* Ticket Title & Body */}
            <div className="space-y-2">
              <h2 className="text-xs font-bold leading-tight text-foreground border-l-2 border-primary pl-2.5">
                {selectedTicket.title}
              </h2>
              <div className="rounded border border-border/60 bg-card/20 p-3.5">
                <MarkdownViewer value={selectedTicket.body} imageUrls={selectedImageUrls} />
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
            />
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
