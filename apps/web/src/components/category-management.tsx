import { useCallback, useEffect, useState } from "react";

import { env } from "@c2i_forum/env/web";
import { useI18n } from "@/lib/i18n";
import { cn } from "@c2i_forum/ui/lib/utils";

import { HudArchives, HudPlus, HudTerminal } from "./hud-icons";

export interface ForumCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
}

const categoriesUrl = new URL("/api/forum/categories", env.VITE_SERVER_URL);

async function readCategories(includeArchived: boolean): Promise<ForumCategory[]> {
  const url = new URL(categoriesUrl);
  if (includeArchived) url.searchParams.set("includeArchived", "true");

  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) throw new Error("Category request failed");
  const body = (await response.json()) as { categories: ForumCategory[] };
  return body.categories;
}

export default function CategoryManagement({
  onBack,
  onCategoriesChange,
}: {
  onBack: () => void;
  onCategoriesChange?: (categories: ForumCategory[]) => void;
}) {
  const { t } = useI18n();
  const [categories, setCategories] = useState<ForumCategory[]>([]);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const nextCategories = await readCategories(true);
      setCategories(nextCategories);
      onCategoriesChange?.(nextCategories);
      setMessage(null);
    } catch {
      setMessage("CATEGORY_LINK_FAILURE");
    } finally {
      setLoading(false);
    }
  }, [onCategoriesChange]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    readCategories(true)
      .then((nextCategories) => {
        if (!active) return;
        setCategories(nextCategories);
        onCategoriesChange?.(nextCategories);
        setMessage(null);
      })
      .catch(() => {
        if (!active) return;
        setMessage("CATEGORY_LINK_FAILURE");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [onCategoriesChange]);

  const createCategory = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    try {
      const response = await fetch(categoriesUrl, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, slug, description: description || null }),
      });

      if (!response.ok) {
        setMessage("CATEGORY_CREATE_REJECTED");
        return;
      }

      setName("");
      setSlug("");
      setDescription("");
      await refresh();
    } catch {
      setMessage("CATEGORY_CREATE_REJECTED");
    } finally {
      setLoading(false);
    }
  };

  const updateCategory = async (category: ForumCategory) => {
    const response = await fetch(`${categoriesUrl}/${category.slug}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: category.name, description: category.description }),
    });
    if (!response.ok) {
      setMessage("CATEGORY_UPDATE_REJECTED");
      return;
    }
    await refresh();
  };

  const archiveCategory = async (category: ForumCategory) => {
    const response = await fetch(`${categoriesUrl}/${category.slug}/archive`, {
      method: "POST",
      credentials: "include",
    });
    if (!response.ok) {
      setMessage("CATEGORY_ARCHIVE_REJECTED");
      return;
    }
    await refresh();
  };

  return (
    <div className="flex h-full flex-col bg-card/5 font-mono">
      <div className="flex items-center justify-between border-b border-border bg-card/10 p-4">
        <div className="flex items-center gap-2 text-xs font-bold text-primary">
          <HudTerminal className="size-3.5" />
          {t("category.title")}
        </div>
        <button
          type="button"
          onClick={onBack}
          className="px-3 py-1.5 border border-primary/50 bg-primary/10 hover:bg-primary/20 text-primary font-mono text-xs font-bold rounded-xs transition-[background-color,transform] active:scale-95 cursor-pointer"
        >
          ← {t("common.backToTickets")}
        </button>
      </div>

      <div className="grid flex-1 gap-4 overflow-y-auto p-5 xl:grid-cols-[minmax(280px,360px)_1fr]">
        <form
          onSubmit={createCategory}
          className="h-fit space-y-3 border border-border/60 bg-black/20 p-4"
        >
          <div className="flex items-center gap-2 text-[10px] font-bold text-primary">
            <HudPlus className="size-3" />
            {t("category.createTitle")}
          </div>
          <input
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t("category.namePlaceholder")}
            className="w-full border border-border/60 bg-black/30 px-3 py-2 text-xs outline-none focus:border-primary"
          />
          <input
            required
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            placeholder={t("category.slugPlaceholder")}
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            className="w-full border border-border/60 bg-black/30 px-3 py-2 text-xs outline-none focus:border-primary"
          />
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={t("category.descriptionPlaceholder")}
            rows={4}
            className="w-full resize-none border border-border/60 bg-black/30 px-3 py-2 text-xs outline-none focus:border-primary"
          />
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 bg-primary px-3 py-2 text-xs font-bold text-primary-foreground hover:bg-primary/85"
          >
            <HudTerminal className="size-3.5" />
            {t("common.create")}
          </button>
        </form>

        <div className="space-y-3">
          <div className="text-[10px] font-bold tracking-wide text-muted-foreground">
            {t("category.runtime")}
          </div>
          {message && (
            <div className="border border-destructive/50 p-3 text-xs text-destructive">
              {t("category.error")}
            </div>
          )}
          {loading ? (
            <div className="border border-border/60 p-4 text-xs text-muted-foreground">
              {t("category.loading")}
            </div>
          ) : categories.length === 0 ? (
            <div className="border border-dashed border-border/60 p-4 text-xs text-muted-foreground">
              {t("category.empty")}
            </div>
          ) : (
            categories.map((category) => (
              <div
                key={category.id}
                className={cn(
                  "space-y-2 border border-border/60 bg-card/20 p-4",
                  !category.isActive && "opacity-60",
                )}
              >
                <div className="flex items-center justify-between gap-3">
                  <input
                    aria-label={`Category name: ${category.name}`}
                    value={category.name}
                    onChange={(event) =>
                      setCategories((current) =>
                        current.map((item) =>
                          item.id === category.id ? { ...item, name: event.target.value } : item,
                        ),
                      )
                    }
                    className="min-w-0 flex-1 border border-transparent bg-transparent px-1 text-sm font-bold outline-none focus:border-primary"
                  />
                  <span className="text-[10px] text-muted-foreground">
                    {category.isActive ? t("common.active") : t("common.archived")}
                  </span>
                </div>
                <div className="text-[10px] text-primary/70">/{category.slug}</div>
                <textarea
                  aria-label={`Category description for ${category.name}`}
                  value={category.description ?? ""}
                  onChange={(event) =>
                    setCategories((current) =>
                      current.map((item) =>
                        item.id === category.id
                          ? { ...item, description: event.target.value }
                          : item,
                      ),
                    )
                  }
                  rows={2}
                  className="w-full resize-none border border-border/40 bg-black/20 px-2 py-1 text-xs outline-none focus:border-primary"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void updateCategory(category)}
                    className="flex items-center gap-1 border border-border/60 px-2 py-1 text-[10px] text-muted-foreground hover:border-primary hover:text-primary"
                  >
                    <HudTerminal className="size-3" /> {t("common.save")}
                  </button>
                  {category.isActive && (
                    <button
                      type="button"
                      onClick={() => void archiveCategory(category)}
                      className="flex items-center gap-1 border border-border/60 px-2 py-1 text-[10px] text-muted-foreground hover:border-destructive hover:text-destructive"
                    >
                      <HudArchives className="size-3" /> {t("common.archive")}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
