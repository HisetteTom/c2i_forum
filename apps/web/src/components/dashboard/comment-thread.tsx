import { MarkdownEditor, MarkdownViewer } from "@/components/markdown-editor";
import { cn } from "@c2i_forum/ui/lib/utils";
import { formatTicketDate, uploadForumImage } from "./api";
import type { Ticket } from "./types";
import { useI18n } from "@/lib/i18n";

export function CommentThread({
  selectedTicket,
  runTicketAction,
  handleCommentEditSubmit,
  editingCommentId,
  editingCommentBody,
  setEditingCommentId,
  setEditingCommentBody,
  setActionError,
}: {
  selectedTicket: Ticket;
  runTicketAction: (path: string, init?: RequestInit) => Promise<boolean>;
  handleCommentEditSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  editingCommentId: string | null;
  editingCommentBody: string;
  setEditingCommentId: (id: string | null) => void;
  setEditingCommentBody: (body: string) => void;
  setActionError: (value: string | null) => void;
}) {
  const { language, t } = useI18n();
  const hasActiveSolution = selectedTicket.comments.some((comment) => comment.isSolution);
  return (
    <>
      {/* Response Log Feed */}
      <div className="space-y-3">
        <div className="text-[10px] font-bold text-muted-foreground tracking-wide border-b border-border/40 pb-1 flex items-center justify-between">
          <span>{t("comments.logs", { count: selectedTicket.comments.length })}</span>
          <span className="text-[8px] text-muted-foreground/60">{t("comments.tunnel")}</span>
        </div>

        <div className="space-y-3">
          {selectedTicket.comments.length > 0 ? (
            selectedTicket.comments.map((comment) => (
              <div
                key={comment.id}
                className={cn(
                  "p-3 rounded border text-[11px] leading-relaxed font-sans",
                  comment.author.role === "TECHNICIAN" || comment.author.role === "ADMIN"
                    ? "bg-primary/[0.02] border-primary/30 ml-4 relative"
                    : "bg-black/10 border-border/50 mr-4",
                )}
              >
                {(comment.author.role === "TECHNICIAN" || comment.author.role === "ADMIN") && (
                  <div className="absolute top-2 right-2 flex items-center gap-1 font-mono text-[8px] text-[#a6da95] font-bold border border-[#a6da95]/30 px-1 py-0.5 rounded-xs">
                    {t("comments.tech")}
                  </div>
                )}
                {comment.isSolution && (
                  <div className="mb-2 flex items-center justify-between border border-[#a6da95]/30 bg-[#a6da95]/5 px-2 py-1 font-mono text-[9px] text-[#a6da95]">
                    <span>{t("comments.solution")}</span>
                    {selectedTicket.isAuthor && selectedTicket.status !== "CLOSED" && (
                      <button
                        type="button"
                        onClick={() =>
                          void runTicketAction(`/api/tickets/${selectedTicket.id}/solution`, {
                            method: "DELETE",
                          })
                        }
                        className="text-[8px] hover:text-foreground"
                      >
                        {t("comments.clear")}
                      </button>
                    )}
                  </div>
                )}
                <div className="flex items-center gap-1.5 font-mono text-[9px] text-muted-foreground mb-1.5">
                  <span className="font-semibold text-foreground truncate max-w-[150px]">
                    {comment.author.name}
                  </span>
                  <span>•</span>
                  <span>{formatTicketDate(comment.createdAt, language)}</span>
                </div>
                <MarkdownViewer
                  value={comment.body}
                  className={comment.isRedacted ? "italic text-muted-foreground" : ""}
                  imageUrls={Object.fromEntries(
                    (comment.images ?? []).map((image) => [image.id, image.url]),
                  )}
                />
                {comment.moderationMessage && (
                  <div className="mt-2 border border-primary/40 bg-primary/5 p-2 font-mono text-[9px] text-primary">
                    // {t("detail.moderationPending")}
                  </div>
                )}
                {editingCommentId === comment.id ? (
                  <form
                    onSubmit={handleCommentEditSubmit}
                    className="mt-3 space-y-2 border-t border-border/30 pt-2"
                  >
                    <MarkdownEditor
                      id={`edit-comment-${comment.id}`}
                      value={editingCommentBody}
                      onChange={setEditingCommentBody}
                      placeholder={t("comments.editPlaceholder")}
                      disabled={false}
                      uploadImage={uploadForumImage}
                      onUploadError={setActionError}
                      minHeight="min-h-24"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={!editingCommentBody.trim()}
                        className="border border-primary/50 px-2 py-1 font-mono text-[8px] text-primary disabled:opacity-50"
                      >
                        {t("comments.saveEdit")}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCommentId(null);
                          setEditingCommentBody("");
                        }}
                        className="border border-border/60 px-2 py-1 font-mono text-[8px] text-muted-foreground"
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
                    <div className="mt-2 flex gap-2 font-mono text-[8px]">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCommentId(comment.id);
                          setEditingCommentBody(comment.body);
                        }}
                        className="border border-border/60 px-2 py-1 text-muted-foreground hover:border-primary/50 hover:text-primary"
                      >
                        {t("common.edit")}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runTicketAction(
                            `/api/tickets/${selectedTicket.id}/comments/${comment.id}`,
                            { method: "DELETE" },
                          )
                        }
                        className="border border-destructive/40 px-2 py-1 text-destructive hover:bg-destructive/10"
                      >
                        {t("comments.redact")}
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
                      onClick={() =>
                        void runTicketAction(`/api/tickets/${selectedTicket.id}/solution`, {
                          method: "POST",
                          body: JSON.stringify({ commentId: comment.id }),
                        })
                      }
                      className="mt-2 border border-[#a6da95]/30 px-2 py-1 font-mono text-[8px] text-[#a6da95] hover:bg-[#a6da95]/10"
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
      </div>
    </>
  );
}
