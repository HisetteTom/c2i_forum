import { HudSend } from "@/shared/components/hud/hud-icons";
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
            {/* Main Ticket Post */}
            <div className="rounded-md border border-primary/40 bg-card/40 p-5 space-y-4 shadow-[0_0_20px_rgba(245,169,127,0.06)] relative overflow-hidden">
              <div className="absolute top-0 right-0 px-3 py-1 bg-primary/10 border-b border-l border-primary/30 font-mono text-[9px] font-bold text-primary tracking-wider uppercase rounded-bl-sm">
                [ORIGINAL_POST]
              </div>
              <div className="space-y-2 pr-28">
                <h2 className="text-lg md:text-xl font-bold leading-tight text-foreground font-mono tracking-tight">
                  {ticket.title}
                </h2>
                <div className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground">
                  <span className="px-1.5 py-0.5 rounded bg-primary/15 text-primary font-bold">
                    [OP]
                  </span>
                  <span className="font-semibold text-foreground">{ticket.author}</span>
                  <span>•</span>
                  <span>{ticket.createdAt}</span>
                </div>
              </div>
              <div className="pt-2 border-t border-border/40 text-base md:text-lg leading-relaxed text-foreground font-mono">
                {ticket.body}
              </div>
            </div>

            {/* Comment Log Thread */}
            <div className="space-y-3 pt-2">
              <div className="text-xs font-mono font-bold text-muted-foreground/90 tracking-wider uppercase border-b border-border/40 pb-2 flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="text-primary font-bold">//</span>
                  COMMENT_LOGS ({ticket.comments.length})
                </span>
                <span className="text-[9px] text-muted-foreground/60 font-normal">
                  [TUNNEL_ESTABLISHED]
                </span>
              </div>
              <div className="space-y-3 pl-2 md:pl-4 border-l border-border/20">
                {ticket.comments.length > 0 ? (
                  ticket.comments.map((comment) => (
                    <div
                      key={comment.id}
                      className={cn(
                        "p-3 rounded-r-md border-y border-r text-xs md:text-sm leading-relaxed font-mono transition-colors",
                        comment.isTechnician
                          ? "bg-primary/[0.04] border-l-2 border-l-primary border-primary/25 ml-2 md:ml-4"
                          : "bg-black/20 border-l-2 border-l-border/60 border-border/40 ml-2 md:ml-4 hover:border-l-primary/50",
                      )}
                    >
                      <div className="flex items-center justify-between gap-1.5 font-mono text-[9px] text-muted-foreground mb-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1 py-0.2 rounded bg-card/60 text-muted-foreground text-[8px] font-bold">
                            [REPLY]
                          </span>
                          <span className="font-semibold text-foreground truncate max-w-[150px]">
                            {comment.author}
                          </span>
                          <span>•</span>
                          <span>{comment.createdAt}</span>
                        </div>
                        {comment.isTechnician && (
                          <div className="flex items-center gap-1 font-mono text-[8px] text-[#a6da95] font-bold border border-[#a6da95]/30 px-1 py-0.5 rounded-xs">
                            [TECH]
                          </div>
                        )}
                      </div>
                      <div className="text-xs text-foreground/90 font-sans">{comment.body}</div>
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
