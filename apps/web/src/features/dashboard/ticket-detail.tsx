import { MarkdownEditor } from "@/shared/components/markdown/markdown-editor";
import type { FormEvent } from "react";
import { useState } from "react";
import { uploadForumImage } from "@/features/dashboard/api";
import type { StatusHistoryEntry, Ticket } from "./types";
import { CommentThread } from "./comment-thread";
import { useI18n } from "@/lib/i18n";
import {
  ReportDialog,
  TicketDetailHeader,
  TicketMetadata,
  TicketOriginalPost,
} from "./ticket-detail-sections";

export function TicketDetail({
  selectedTicket,
  viewer,
  statusHistory,
  actionError,
  onActionError,
  auditLabels,
  availableStatusTransitions,
  onChangeStatus,
  onToggleClaim,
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
  onLoadMoreComments,
}: {
  selectedTicket: Ticket | null;
  viewer: { isStaff: boolean; isAdmin?: boolean; isClaimedByViewer: boolean };
  statusHistory: StatusHistoryEntry[];
  actionError: string | null;
  onActionError: (value: string | null) => void;
  auditLabels: { title: string; created: string };
  availableStatusTransitions: Record<Ticket["status"], readonly Ticket["status"][]>;
  onChangeStatus: (status: Ticket["status"]) => Promise<boolean>;
  onToggleClaim: () => Promise<boolean>;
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
  onLoadMoreComments: () => Promise<void>;
}) {
  const { isStaff, isAdmin = false, isClaimedByViewer } = viewer;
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
  const submitReport = async (event: FormEvent<HTMLFormElement>) => {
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
        <div
          key={selectedTicket.id}
          className="flex flex-col h-full overflow-hidden animate-in fade-in slide-in-from-bottom-2 transition-opacity duration-300 ease-out"
        >
          <TicketDetailHeader
            selectedTicket={selectedTicket}
            viewer={{ isStaff, isAdmin, isClaimedByViewer }}
            showMetadata={showMetadata}
            availableStatusTransitions={availableStatusTransitions}
            onChangeStatus={onChangeStatus}
            onToggleClaim={onToggleClaim}
            onToggleMetadata={() => setShowMetadata((prev) => !prev)}
            onBack={onBack}
          />

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {isStaff && showMetadata && (
              <TicketMetadata
                selectedTicket={selectedTicket}
                language={language}
                statusHistory={statusHistory}
                auditLabels={auditLabels}
              />
            )}

            {actionError && (
              <div className="border border-destructive/40 bg-destructive/10 p-2 text-[10px] text-destructive font-mono">
                {translateError(actionError) || actionError}
              </div>
            )}
            {selectedTicket.moderationMessage && (
              <div className="border border-primary/40 bg-primary/5 p-2 font-mono text-[10px] text-primary">
                {t("detail.moderationPending")}
              </div>
            )}

            <TicketOriginalPost
              selectedTicket={selectedTicket}
              selectedImageUrls={selectedImageUrls}
              language={language}
              onReport={() => setReportTarget({ ticketId: selectedTicket.id })}
            />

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
              onLoadMoreComments={onLoadMoreComments}
            />

            {reportTarget && (
              <ReportDialog
                reason={reportReason}
                detail={reportDetail}
                onReasonChange={setReportReason}
                onDetailChange={setReportDetail}
                onClose={() => setReportTarget(null)}
                onSubmit={(event) => void submitReport(event)}
              />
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
