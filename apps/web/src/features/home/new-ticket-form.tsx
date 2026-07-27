import { useState } from "react";
import { HudCpu, HudKey, HudLaptop, HudSend, HudWifi } from "@/shared/components/hud/hud-icons";
import { cn } from "@c2i_forum/ui/lib/utils";
import type { Ticket } from "./types";

interface NewTicketFormProps {
  onSubmit: (newTicket: Ticket) => void;
  onCancel: () => void;
}

const CATEGORIES_LIST = [
  { id: "wifi", label: "WIFI_JUNIA", icon: HudWifi },
  { id: "software", label: "SOFTWARE_DEV", icon: HudCpu },
  { id: "hardware", label: "HARDWARE_LAB", icon: HudLaptop },
  { id: "accounts", label: "ACCOUNTS_PORTAL", icon: HudKey },
] as const;

export function NewTicketForm({ onSubmit, onCancel }: NewTicketFormProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<Ticket["category"]>("wifi");
  const [body, setBody] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;

    const newTicket: Ticket = {
      id: `TKT-${Math.floor(1000 + Math.random() * 9000)}`,
      title: title.trim(),
      body: body.trim(),
      category,
      status: "OPEN",
      author: "anonymous@student.junia.com",
      assigned: "UNASSIGNED",
      repliesCount: 0,
      createdAt: "Just now",
      comments: [],
    };
    onSubmit(newTicket);
  };

  const categoriesList = CATEGORIES_LIST;

  return (
    <div className="flex flex-col h-full bg-card/5">
      {/* Form Header */}
      <div className="p-4 border-b border-border bg-card/10 flex items-center justify-between">
        <span className="text-xs font-bold text-foreground tracking-wide font-mono">
          // INITIALIZE_NEW_TICKET_SEQUENCE
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="text-[10px] text-muted-foreground hover:text-primary transition-[border-color,color,transform] border border-border/40 hover:border-primary/40 px-2 py-0.5 rounded-xs active:scale-95 cursor-pointer font-mono"
        >
          [ABORT_SEQUENCE]
        </button>
      </div>

      {/* Form Body */}
      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
        {/* Title input */}
        <div className="space-y-2">
          <label
            htmlFor="new-ticket-title"
            className="text-[10px] text-primary/80 font-bold block font-mono"
          >
            {"//"} ENTER_TICKET_TITLE
          </label>
          <div className="relative flex items-center bg-black/30 border border-border/70 rounded px-3 py-2.5 focus-within:border-primary/50 focus-within:shadow-[0_0_8px_rgba(245,169,127,0.15)] transition-[border-color,box-shadow]">
            <span className="text-primary font-bold mr-2 text-xs font-mono">&gt;</span>
            <input
              id="new-ticket-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Descriptive summary of the issue..."
              className="w-full bg-transparent border-none outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/35"
            />
          </div>
        </div>

        {/* Category Select Grid */}
        <div className="space-y-2">
          <span
            id="new-ticket-domain-label"
            className="text-[10px] text-primary/80 font-bold block font-mono"
          >
            {"//"} SELECT_SYSTEM_DOMAIN
          </span>
          <div
            role="group"
            aria-labelledby="new-ticket-domain-label"
            className="grid grid-cols-2 gap-2"
          >
            {categoriesList.map((cat) => {
              const Icon = cat.icon;
              const isSelected = category === cat.id;
              return (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => setCategory(cat.id)}
                  className={cn(
                    "flex items-center gap-2.5 px-3 py-2.5 border rounded-xs font-mono text-xs transition-[border-color,background-color,color,transform,box-shadow] duration-150 active:scale-[0.96] text-left cursor-pointer",
                    isSelected
                      ? "bg-primary/10 border-primary text-primary shadow-[0_0_8px_rgba(245,169,127,0.12)] font-semibold"
                      : "border-border/60 hover:border-border text-muted-foreground hover:text-foreground bg-black/10",
                  )}
                >
                  <Icon className="size-4" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body Textarea */}
        <div className="space-y-2">
          <label
            htmlFor="new-ticket-body"
            className="text-[10px] text-primary/80 font-bold block font-mono"
          >
            {"//"} ENTER_DETAILED_LOG
          </label>
          <div className="relative bg-black/30 border border-border/70 rounded p-3 focus-within:border-primary/50 focus-within:shadow-[0_0_8px_rgba(245,169,127,0.15)] transition-[border-color,box-shadow]">
            <textarea
              id="new-ticket-body"
              required
              rows={6}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Describe steps to reproduce, errors seen, diagnostics, etc."
              className="w-full bg-transparent border-none outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/35 resize-none leading-relaxed"
            />
          </div>
        </div>

        {/* Form Actions */}
        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            className="flex-1 py-3 bg-primary text-primary-foreground font-bold hover:bg-primary/85 rounded flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 active:scale-[0.96] cursor-pointer disabled:opacity-50 text-xs border border-transparent shadow-[0_0_8px_rgba(245,169,127,0.1)] font-mono"
            disabled={!title.trim() || !body.trim()}
          >
            <HudSend className="size-3.5" />
            <span>SUBMIT_TICKET_STREAM</span>
          </button>
        </div>
      </form>
    </div>
  );
}
