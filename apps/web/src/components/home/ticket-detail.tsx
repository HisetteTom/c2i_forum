import { HudSend } from "@/components/hud-icons";
import type { FormEvent } from "react";
import type { Ticket } from "./types";
import { cn } from "@c2i_forum/ui/lib/utils";

export function TicketDetail({
  ticket,
  commentInput,
  onCommentInputChange,
  onAddComment,
}: {
  ticket: Ticket | null;
  commentInput: string;
  onCommentInputChange: (value: string) => void;
  onAddComment: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <div className="hidden xl:flex flex-col h-full overflow-hidden bg-card/5">
      {ticket ? (
        <div className="flex flex-col h-full overflow-hidden">
          <div className="p-4 border-b border-border bg-card/10 flex items-center justify-between">
            <div className="text-xs font-bold text-foreground">
              Ticket #<span className="text-primary">{ticket.id}</span>
            </div>
            <div className="text-[10px] text-muted-foreground font-mono">
              [NODE: {ticket.category.toUpperCase()}]
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="p-3 border border-border bg-black/20 rounded font-mono text-[10px] space-y-1.5 relative">
              <div className="absolute top-0 right-0 w-2 h-2 border-t border-r border-border" />
              <div className="flex justify-between">
                <span className="text-muted-foreground/60">TICKET_ID:</span>
                <span className="text-foreground font-bold">{ticket.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground/60">SENDER:</span>
                <span className="text-foreground truncate max-w-[240px]">{ticket.author}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground/60">ASSIGNEE:</span>
                <span
                  className={
                    ticket.assigned === "UNASSIGNED" ? "text-primary/75" : "text-[#a6da95]"
                  }
                >
                  [{ticket.assigned}]
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground/60">TIMESTAMP:</span>
                <span className="text-foreground">{ticket.createdAt}</span>
              </div>
            </div>
            <div className="space-y-2">
              <h2 className="text-xs font-bold leading-tight text-foreground border-l-2 border-primary pl-2.5">
                {ticket.title}
              </h2>
              <div className="p-3.5 border border-border/60 bg-card/20 rounded leading-relaxed text-xs text-foreground font-sans">
                {ticket.body}
              </div>
            </div>
            <div className="space-y-3">
              <div className="text-[10px] font-bold text-muted-foreground tracking-wide border-b border-border/40 pb-1 flex items-center justify-between">
                <span>
                  {"//"} COMMENT_LOGS ({ticket.comments.length})
                </span>
                <span className="text-[8px] text-muted-foreground/60">[TUNNEL_ESTABLISHED]</span>
              </div>
              <div className="space-y-3">
                {ticket.comments.length > 0 ? (
                  ticket.comments.map((comment) => (
                    <div
                      key={comment.id}
                      className={cn(
                        "p-3 rounded border text-[11px] leading-relaxed font-sans",
                        comment.isTechnician
                          ? "bg-primary/[0.02] border-primary/30 ml-4 relative"
                          : "bg-black/10 border-border/50 mr-4",
                      )}
                    >
                      {comment.isTechnician && (
                        <div className="absolute top-2 right-2 flex items-center gap-1 font-mono text-[8px] text-[#a6da95] font-bold border border-[#a6da95]/30 px-1 py-0.5 rounded-xs">
                          [TECH]
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 font-mono text-[9px] text-muted-foreground mb-1.5">
                        <span className="font-semibold text-foreground truncate max-w-[150px]">
                          {comment.author}
                        </span>
                        <span>•</span>
                        <span>{comment.createdAt}</span>
                      </div>
                      <div className="text-foreground font-sans">{comment.body}</div>
                    </div>
                  ))
                ) : (
                  <div className="p-4 border border-dashed border-border/30 rounded text-center font-mono text-[10px] text-muted-foreground/60">
                    No responses logged on this pipeline
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="p-4 border-t border-border bg-card/15">
            <form onSubmit={onAddComment} className="flex gap-2">
              <div className="flex-1 relative flex items-center bg-black/40 border border-border/60 rounded px-2.5 py-1.5 focus-within:border-primary/50 transition-colors">
                <input
                  aria-label="Input message stream"
                  type="text"
                  value={commentInput}
                  onChange={(event) => onCommentInputChange(event.target.value)}
                  placeholder="Input message stream..."
                  className="w-full bg-transparent border-none outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/35 py-0.5"
                />
              </div>
              <button
                type="submit"
                className="px-3 bg-primary text-primary-foreground hover:bg-primary/85 rounded flex items-center justify-center transition-[background-color,transform] duration-150 active:scale-[0.96] cursor-pointer disabled:opacity-50"
                disabled={!commentInput.trim()}
              >
                <HudSend className="size-3.5" />
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="h-full flex items-center justify-center p-6 text-center">
          <div className="text-muted-foreground/50 font-mono text-xs">
            // SELECT_ACTIVE_NODE_TO_INSPECT
          </div>
        </div>
      )}
    </div>
  );
}
