import { useEffect, useState, type FormEvent } from "react";
import { HudSend } from "@/shared/components/hud/hud-icons";
import { MarkdownEditor } from "@/shared/components/markdown/markdown-editor";
import type { ForumCategory } from "@/features/dashboard/api";
import { env } from "@c2i_forum/env/web";
import { emptyTicketDraft, readTicketDraft, uploadForumImage } from "@/features/dashboard/api";
import { useI18n } from "@/lib/i18n";
import { DecryptedText } from "@/shared/components/hud/decrypted-text";
import { toast } from "sonner";

export function NewTicketForm({
  categories,
  draftStorageKey,
  onCancel,
  onCreated,
}: {
  categories: ForumCategory[];
  draftStorageKey: string;
  onCancel: () => void;
  onCreated: (ticketId: string) => void;
}) {
  const { t, error: translateError } = useI18n();
  const [draft, setDraft] = useState(() => readTicketDraft(draftStorageKey));
  const [canPersistDraft, setCanPersistDraft] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCanPersistDraft(true);
  }, []);

  useEffect(() => {
    if (!canPersistDraft) return;
    localStorage.setItem(draftStorageKey, JSON.stringify(draft));
  }, [draft, draftStorageKey, canPersistDraft]);

  useEffect(() => {
    if (draft.categorySlug || !categories[0]) return;
    setDraft((current) => ({ ...current, categorySlug: categories[0].slug }));
  }, [categories, draft.categorySlug]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch(new URL("/api/tickets", env.VITE_SERVER_URL), {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (response.status === 401) {
        window.location.assign("/login");
        return;
      }
      if (!response.ok) {
        setError(response.status === 409 ? "CATEGORY_ARCHIVED" : "TICKET_CREATE_FAILED");
        return;
      }
      const body = (await response.json()) as { ticket: { id: string } };
      localStorage.removeItem(draftStorageKey);
      setDraft({ ...emptyTicketDraft });
      toast.success("[TICKET_DISPATCHED_SUCCESSFULLY]", {
        description: `ID: #${body.ticket.id.slice(0, 8)}`,
      });
      onCreated(body.ticket.id);
    } catch {
      setError("TICKET_CREATE_FAILED");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-card/5 animate-in fade-in slide-in-from-bottom-3 duration-300 ease-out">
      {/* HUD Form Header Bar */}
      <div className="p-2.5 sm:p-4 border-b border-border bg-card/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-block size-2 rounded-full bg-primary animate-ping shrink-0" />
          <span className="text-xs font-bold text-primary tracking-wide font-mono truncate">
            <DecryptedText text={t("newTicket.title")} speed={25} maxIterations={12} />
          </span>
        </div>

        <button
          type="button"
          onClick={onCancel}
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
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-4 sm:space-y-5"
      >
        <div className="space-y-2">
          <label
            htmlFor="ticket-title"
            className="text-[10px] text-primary/80 font-bold block font-mono tracking-wider"
          >
            {t("newTicket.enterTitle")}
          </label>
          <input
            id="ticket-title"
            required
            maxLength={160}
            value={draft.title}
            onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
            placeholder={t("newTicket.titlePlaceholder")}
            className="w-full bg-black/30 border border-border/70 rounded px-3 py-2.5 outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/35 focus:border-primary/70 focus:shadow-[0_0_12px_rgba(245,169,127,0.15)] transition-all duration-200"
          />
          <div className="text-right text-[9px] text-muted-foreground/60 font-mono">
            {draft.title.length}/160
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="ticket-category"
            className="text-[10px] text-primary/80 font-bold block font-mono tracking-wider"
          >
            {t("newTicket.selectDomain")}
          </label>
          <select
            id="ticket-category"
            required
            value={draft.categorySlug}
            onChange={(event) =>
              setDraft((current) => ({ ...current, categorySlug: event.target.value }))
            }
            className="w-full bg-black/30 border border-border/70 rounded px-3 py-2.5 outline-none font-mono text-xs text-foreground focus:border-primary/70 focus:shadow-[0_0_12px_rgba(245,169,127,0.15)] transition-all duration-200 cursor-pointer"
          >
            <option value="" disabled>
              {t("newTicket.selectCategory")}
            </option>
            {categories.map((category) => (
              <option key={category.id} value={category.slug} className="bg-card text-foreground">
                {category.name}
              </option>
            ))}
          </select>
          {categories.length === 0 && (
            <div className="border border-dashed border-border/60 p-3 text-[10px] text-muted-foreground">
              {t("newTicket.noCategories")}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="ticket-body"
            className="text-[10px] text-primary/80 font-bold block font-mono tracking-wider"
          >
            {t("newTicket.enterBody")}
          </label>
          <MarkdownEditor
            id="ticket-body"
            value={draft.body}
            onChange={(body) => setDraft((current) => ({ ...current, body }))}
            placeholder={t("newTicket.bodyPlaceholder")}
            disabled={isSubmitting}
            uploadImage={uploadForumImage}
            onUploadError={setError}
            minHeight="min-h-56"
          />
          <div className="text-right text-[9px] text-muted-foreground/60 font-mono">
            {draft.body.length}/20,000
          </div>
        </div>

        {error && (
          <div className="border border-destructive/40 bg-destructive/10 p-3 text-[10px] text-destructive font-mono animate-in fade-in duration-200">
            {translateError(error) || error}
          </div>
        )}

        {/* Aceternity Shimmer Glowing Submit Button */}
        <button
          type="submit"
          disabled={
            isSubmitting || !draft.title.trim() || !draft.body.trim() || !draft.categorySlug
          }
          className="group relative w-full py-3.5 bg-primary text-primary-foreground font-bold rounded flex items-center justify-center gap-2.5 transition-all duration-200 active:scale-[0.98] cursor-pointer disabled:opacity-50 text-xs border border-primary/80 shadow-[0_0_12px_rgba(245,169,127,0.2)] hover:shadow-[0_0_24px_rgba(245,169,127,0.45)] font-mono overflow-hidden"
        >
          {/* Animated Shimmer sweep overlay */}
          <span className="absolute inset-0 bg-[linear-gradient(110deg,transparent_25%,rgba(255,255,255,0.25)_50%,transparent_75%)] bg-[length:200%_100%] opacity-0 group-hover:opacity-100 animate-[shimmer_2s_infinite] pointer-events-none" />

          <HudSend
            className={`size-4 ${isSubmitting ? "animate-spin" : "group-hover:translate-x-0.5 transition-transform"}`}
          />
          <span className="relative z-10 font-mono font-bold tracking-wider">
            {isSubmitting ? (
              <DecryptedText text={t("newTicket.transmitting")} speed={20} maxIterations={8} />
            ) : (
              t("newTicket.submit")
            )}
          </span>
        </button>
      </form>
    </div>
  );
}
