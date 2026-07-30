import { useEffect, useState, type FormEvent } from "react";
import { HudSend } from "@/shared/components/hud/hud-icons";
import { MarkdownEditor } from "@/shared/components/markdown/markdown-editor";
import type { ForumCategory } from "@/features/dashboard/api";
import { env } from "@c2i_forum/env/web";
import { emptyTicketDraft, readTicketDraft, uploadForumImage } from "@/features/dashboard/api";
import { useI18n } from "@/lib/i18n";
import { toast } from "sonner";
import { HudDispatchModal } from "@/shared/components/hud/hud-dispatch-modal";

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

  const [currentStage, setCurrentStage] = useState(0);
  const [submitProgress, setSubmitProgress] = useState(0);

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
    setCurrentStage(1);
    setSubmitProgress(5);
    setError(null);

    const progressInterval = setInterval(() => {
      setSubmitProgress((prev) => Math.min(prev + 5, 95));
    }, 80);

    const s2Timer = setTimeout(() => setCurrentStage(2), 550);
    const s3Timer = setTimeout(() => setCurrentStage(3), 1200);

    try {
      const [response] = await Promise.all([
        fetch(new URL("/api/tickets", env.VITE_SERVER_URL), {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(draft),
        }),
        new Promise((resolve) => setTimeout(resolve, 1750)),
      ]);
      if (response.status === 401) {
        clearInterval(progressInterval);
        clearTimeout(s2Timer);
        clearTimeout(s3Timer);
        window.location.assign("/login");
        return;
      }
      if (!response.ok) {
        clearInterval(progressInterval);
        clearTimeout(s2Timer);
        clearTimeout(s3Timer);
        setError(response.status === 409 ? "CATEGORY_ARCHIVED" : "TICKET_CREATE_FAILED");
        return;
      }
      const body = (await response.json()) as { ticket: { id: string } };
      clearInterval(progressInterval);
      clearTimeout(s2Timer);
      clearTimeout(s3Timer);
      setCurrentStage(3);
      setSubmitProgress(100);

      // Showcase 100% completion before navigating
      await new Promise((resolve) => setTimeout(resolve, 350));

      localStorage.removeItem(draftStorageKey);
      setDraft({ ...emptyTicketDraft });
      toast.success("[TICKET_DISPATCHED_SUCCESSFULLY]", {
        description: `ID: #${body.ticket.id.slice(0, 8)}`,
      });
      onCreated(body.ticket.id);
    } catch {
      clearInterval(progressInterval);
      clearTimeout(s2Timer);
      clearTimeout(s3Timer);
      setError("TICKET_CREATE_FAILED");
    } finally {
      setIsSubmitting(false);
      setCurrentStage(0);
      setSubmitProgress(0);
    }
  };

  return (
    <div className="flex flex-col h-full bg-card/5 animate-in fade-in slide-in-from-bottom-3 duration-300 ease-out relative">
      {/* Grandiose Transparent Cyberpunk Modal Overlay */}
      <HudDispatchModal isOpen={isSubmitting} stage={currentStage} progress={submitProgress} />

      {/* HUD Form Header Bar */}
      <div className="p-2.5 sm:p-4 border-b border-border bg-card/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-bold text-primary tracking-wide font-mono truncate">
            {t("newTicket.title")}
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

        <button
          type="submit"
          disabled={
            isSubmitting || !draft.title.trim() || !draft.body.trim() || !draft.categorySlug
          }
          className="group w-full py-3.5 bg-primary text-primary-foreground font-bold hover:bg-primary/85 rounded flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50 text-xs font-mono"
        >
          <HudSend className="size-4 group-hover:translate-x-0.5 transition-transform" />
          <span className="font-mono font-bold tracking-wider">
            {isSubmitting ? t("newTicket.transmitting") : t("newTicket.submit")}
          </span>
        </button>
      </form>
    </div>
  );
}
