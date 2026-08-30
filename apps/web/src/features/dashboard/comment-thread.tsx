import { MarkdownEditor, MarkdownViewer } from "@/shared/components/markdown/markdown-editor";
import { cn } from "@c2i_forum/ui/lib/utils";
import { formatTicketDate, uploadForumImage } from "@/features/dashboard/api";
import type { Ticket } from "./types";
import { useI18n } from "@/lib/i18n";

const isStaffRole = (role: string) => role === "TECHNICIAN" || role === "ADMIN";

export function CommentThread({
  selectedTicket,
  onSelectSolution,
  onClearSolution,
  onDeleteComment,
  onSubmitCommentEdit,
  editingCommentId,
  editingCommentBody,
  onBeginCommentEdit,
  onCancelCommentEdit,
  onEditingCommentBodyChange,
  onActionError,
  onReportComment,
  onLoadMoreComments,
}: {
  selectedTicket: Ticket;
  onSelectSolution: (commentId: string) => Promise<boolean>;
  onClearSolution: () => Promise<boolean>;
  onDeleteComment: (commentId: string) => Promise<boolean>;
  onSubmitCommentEdit: (event: React.FormEvent<HTMLFormElement>) => void;
  editingCommentId: string | null;
  editingCommentBody: string;
  onBeginCommentEdit: (id: string, body: string) => void;
  onCancelCommentEdit: () => void;
  onEditingCommentBodyChange: (body: string) => void;
  onActionError: (value: string | null) => void;
  onReportComment: (commentId: string) => void;
  onLoadMoreComments: () => Promise<void>;
}) {
  const { language, t } = useI18n();
  const hasActiveSolution = selectedTicket.comments.some((comment) => comment.isSolution);
  return (
    <>
      {/* Response Log Feed */}
      <div className="space-y-3 pt-2">
        <div className="text-xs font-mono font-bold text-muted-foreground/90 tracking-wider uppercase border-b border-border/40 pb-2 flex items-center justify-between">
          <span>{t("comments.logs", { count: selectedTicket.comments.length })}</span>
          <span className="text-[9px] text-muted-foreground/60 font-normal">
            {t("comments.tunnel")}
          </span>
        </div>

        <div className="space-y-3 pl-2 md:pl-4 border-l border-border/20">
          {selectedTicket.comments.length > 0 ? (
            selectedTicket.comments.map((comment, index) => (
              <div
                key={comment.id}
                style={{ animationDelay: `${index * 60}ms` }}
                className={cn(
                  "p-3 rounded-r-md border-y border-r text-xs md:text-sm leading-relaxed font-mono transition-[background-color,border-color,color,box-shadow,transform] duration-200 animate-in fade-in slide-in-from-bottom-2 fill-mode-backwards group/comment",
                  comment.isSolution
                    ? "bg-[#a6da95]/[0.06] border-l-2 border-l-[#a6da95] border-[#a6da95]/30 ml-2 md:ml-4 shadow-[0_0_12px_rgba(166,218,149,0.12)]"
                    : isStaffRole(comment.author.role)
                      ? "bg-primary/[0.04] border-l-2 border-l-primary border-primary/25 ml-2 md:ml-4 hover:border-primary/50 hover:shadow-[0_0_12px_rgba(245,169,127,0.08)]"
                      : "bg-black/20 border-l-2 border-l-border/60 border-border/40 ml-2 md:ml-4 hover:border-l-primary/50 hover:border-border/70 hover:bg-black/30",
                )}
              >
                <div className="flex items-center justify-between gap-1.5 font-mono text-[10px] sm:text-[11px] text-muted-foreground mb-1.5 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {comment.isSolution ? (
                      <span className="px-1.5 py-0.5 rounded-xs bg-[#a6da95]/15 border border-[#a6da95]/40 text-[#a6da95] text-[9px] font-bold tracking-wider">
                        {t("comments.solution")}
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded-xs bg-card/60 border border-border/40 text-muted-foreground text-[9px] font-bold">
                        [REPLY]
                      </span>
                    )}
                    <span className="font-semibold text-foreground truncate max-w-[160px]">
                      {comment.author.name}
                    </span>
                    {isStaffRole(comment.author.role) && (
                      <div
                        className={cn(
                          "flex items-center gap-1 font-mono text-[9px] font-bold border px-1 py-0.5 rounded-xs",
                          comment.author.role === "ADMIN"
                            ? "text-[#ed8796] border-[#ed8796]/30 bg-[#ed8796]/10"
                            : "text-[#a6da95] border-[#a6da95]/30 bg-[#a6da95]/10",
                        )}
                      >
                        {comment.author.role === "ADMIN" ? t("comments.admin") : t("comments.tech")}
                      </div>
                    )}
                    <span className="text-border/80 select-none">•</span>
                    <span className="text-muted-foreground/75 tabular-nums">
                      {formatTicketDate(comment.createdAt, language)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {comment.isSolution &&
                      selectedTicket.isAuthor &&
                      selectedTicket.status !== "CLOSED" && (
                        <button
                          type="button"
                          onClick={() => void onClearSolution()}
                          className="text-[9px] font-mono text-[#a6da95]/70 hover:text-[#a6da95] active:scale-[0.96] transition-[color,transform] cursor-pointer"
                        >
                          [{t("comments.clear")}]
                        </button>
                      )}
                  </div>
                </div>
                <div className="text-xs sm:text-[13px] leading-relaxed text-foreground/90 font-mono">
                  <MarkdownViewer
                    value={comment.body}
                    className={comment.isRedacted ? "italic text-muted-foreground" : ""}
                    imageUrls={Object.fromEntries(
                      (comment.images ?? []).map((image) => [image.id, image.url]),
                    )}
                    images={comment.images}
                  />
                </div>
                {comment.moderationMessage && (
                  <div className="mt-2 border border-primary/40 bg-primary/5 p-2 font-mono text-[9px] text-primary">
                    {t("detail.moderationPending")}
                  </div>
                )}
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => onReportComment(comment.id)}
                    className="min-h-8 sm:min-h-7 px-2 font-mono text-[10px] text-muted-foreground transition-colors hover:text-destructive active:scale-[0.96] cursor-pointer inline-flex items-center"
                  >
                    [{t("report.action")}]
                  </button>
                </div>
                {editingCommentId === comment.id ? (
                  <form
                    onSubmit={onSubmitCommentEdit}
                    className="mt-3 space-y-2 border-t border-border/30 pt-2"
                  >
                    <MarkdownEditor
                      id={`edit-comment-${comment.id}`}
                      value={editingCommentBody}
                      onChange={onEditingCommentBodyChange}
                      placeholder={t("comments.editPlaceholder")}
                      disabled={false}
                      uploadImage={uploadForumImage}
                      onUploadError={onActionError}
                      minHeight="min-h-24"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={!editingCommentBody.trim()}
                        className="border border-primary/50 px-2.5 py-1 min-h-8 sm:min-h-7 inline-flex items-center font-mono text-[10px] text-primary disabled:opacity-50 active:scale-95 transition-[background-color,transform] rounded-xs cursor-pointer"
                      >
                        {t("comments.saveEdit")}
                      </button>
                      <button
                        type="button"
                        onClick={onCancelCommentEdit}
                        className="border border-border/60 px-2.5 py-1 min-h-8 sm:min-h-7 inline-flex items-center font-mono text-[10px] text-muted-foreground active:scale-95 transition-[border-color,color,transform] rounded-xs cursor-pointer hover:border-primary/50 hover:text-primary"
                      >
                        {t("common.cancel")}
                      </button>
                    </div>
                  </form>
                ) : (
                  comment.isAuthor &&
                  selectedTicket.status !== "CLOSED" &&
                  !comment.isSolution &&
                  !comment.isRedacted && (
                    <div className="mt-2 flex gap-2 font-mono text-[10px] items-center flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          onBeginCommentEdit(comment.id, comment.body);
                        }}
                        className="border border-border/60 px-2.5 py-1 min-h-8 sm:min-h-7 inline-flex items-center text-muted-foreground hover:border-primary/50 hover:text-primary active:scale-95 transition-[border-color,color,transform] cursor-pointer rounded-xs"
                      >
                        {t("common.edit")}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteComment(comment.id)}
                        className="relative overflow-hidden hold-delete-button border border-destructive/40 px-2.5 py-1 min-h-8 sm:min-h-7 inline-flex items-center text-destructive hover:bg-destructive/10 active:scale-95 transition-[background-color,transform] cursor-pointer rounded-xs"
                      >
                        <span className="pointer-events-none absolute inset-0 bg-destructive/30 hold-delete-overlay" />
                        <span className="relative z-10">{t("comments.redact")}</span>
                      </button>
                    </div>
                  )
                )}
                {selectedTicket.isAuthor &&
                  (selectedTicket.status === "OPEN" ||
                    selectedTicket.status === "IN_PROGRESS" ||
                    (selectedTicket.status === "RESOLVED" && hasActiveSolution)) &&
                  !comment.isSolution &&
                  !comment.isRedacted && (
                    <button
                      type="button"
                      onClick={() => void onSelectSolution(comment.id)}
                      className="mt-2 border border-[#a6da95]/40 bg-[#a6da95]/5 px-2.5 py-1 min-h-8 sm:min-h-7 inline-flex items-center font-mono text-[10px] font-bold text-[#a6da95] hover:bg-[#a6da95]/15 active:scale-95 transition-[background-color,transform] cursor-pointer rounded-xs shadow-[0_0_8px_rgba(166,218,149,0.1)]"
                    >
                      {selectedTicket.status === "RESOLVED"
                        ? t("comments.replaceSolution")
                        : t("comments.markSolution")}
                    </button>
                  )}
              </div>
            ))
          ) : (
            <div className="p-4 border border-dashed border-border/30 rounded text-center font-mono text-[10px] text-muted-foreground/60">
              {t("comments.empty")}
            </div>
          )}
        </div>
        {selectedTicket.commentsNextCursor && (
          <button
            type="button"
            onClick={() => void onLoadMoreComments()}
            className="border border-primary/40 bg-primary/5 px-3 py-2 font-mono text-[9px] font-bold text-primary transition-[background-color,border-color] hover:bg-primary/10"
          >
            LOAD_MORE_COMMENTS
          </button>
        )}
      </div>
    </>
  );
}
