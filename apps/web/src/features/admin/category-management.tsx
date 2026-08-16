import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { env } from "@c2i_forum/env/web";
import { useI18n } from "@/lib/i18n";
import { queryClient } from "@/lib/query-client";
import { cn } from "@c2i_forum/ui/lib/utils";

import { readCategories, type ForumCategory } from "@/features/dashboard/api";
import { HudArchives, HudPlus, HudTerminal } from "@/shared/components/hud/hud-icons";
import { HudBackButton } from "@/shared/components/hud/hud-back-button";
import { CategoryIcon } from "@/shared/components/category/category-icon";
import {
  DEFAULT_CATEGORY_ICON,
  type CategoryIconName,
} from "@/shared/components/category/category-icon-catalog";

const CategoryIconPicker = lazy(() => import("./category-icon-picker"));
const categoriesUrl = new URL("/api/forum/categories", env.VITE_SERVER_URL);

async function categoryMutationError(response: Response, fallback: string) {
  // SAFETY: Server error responses return standard { error?: { message?: string } } structure.
  const data = (await response.json().catch(() => null)) as {
    error?: { message?: string };
  } | null;
  return data?.error?.message || fallback;
}

export default function CategoryManagement({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  const categoryQuery = useQuery({
    queryKey: ["forum-categories", "all"],
    queryFn: () => readCategories(true),
  });
  const categories = categoryQuery.data ?? [];
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState<CategoryIconName>(DEFAULT_CATEGORY_ICON);
  const [pickerTarget, setPickerTarget] = useState<"create" | string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const loading = categoryQuery.isPending || isMutating;

  const refresh = useCallback(async () => {
    setMessage(null);
    const result = await categoryQuery.refetch();
    if (result.isError) setMessage("CATEGORY_LINK_FAILURE");
  }, [categoryQuery]);

  useEffect(() => {
    if (categoryQuery.isError) setMessage("CATEGORY_LINK_FAILURE");
  }, [categoryQuery.isError]);

  const createCategory = async (event: React.SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    setIsMutating(true);
    setMessage(null);
    const cleanSlug = slug.trim().replace(/^\/+/, "");
    try {
      const response = await fetch(categoriesUrl, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, slug: cleanSlug, description: description || null, icon }),
      });

      if (!response.ok) {
        setMessage(await categoryMutationError(response, "CATEGORY_CREATE_REJECTED"));
        return;
      }

      setName("");
      setSlug("");
      setDescription("");
      setIcon(DEFAULT_CATEGORY_ICON);
      await refresh();
    } catch {
      setMessage("CATEGORY_CREATE_REJECTED");
    } finally {
      setIsMutating(false);
    }
  };

  const updateCategory = async (category: ForumCategory) => {
    const response = await fetch(`${categoriesUrl}/${category.slug}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: category.name,
        description: category.description,
        icon: category.icon,
      }),
    });
    if (!response.ok) {
      setMessage(await categoryMutationError(response, "CATEGORY_UPDATE_REJECTED"));
      return;
    }
    await Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: ["ticket-list"] })]);
  };

  const archiveCategory = async (category: ForumCategory) => {
    const response = await fetch(`${categoriesUrl}/${category.slug}/archive`, {
      method: "POST",
      credentials: "include",
    });
    if (!response.ok) {
      setMessage(await categoryMutationError(response, "CATEGORY_ARCHIVE_REJECTED"));
      return;
    }
    await refresh();
  };

  return (
    <div className="flex h-full flex-col bg-card/5 font-mono">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-card/10 p-2.5 sm:p-4">
        <div className="flex items-center gap-2 text-xs font-bold text-primary truncate">
          <HudTerminal className="size-3.5 shrink-0" />
          <span className="truncate">{t("category.title")}</span>
        </div>
        <HudBackButton onClick={onBack} />
      </div>

      <div className="grid flex-1 gap-3.5 sm:gap-4 overflow-y-auto p-3 sm:p-5 xl:grid-cols-[minmax(280px,360px)_1fr]">
        <form
          onSubmit={createCategory}
          className="h-fit space-y-2.5 sm:space-y-3 border border-border/60 bg-black/20 p-3 sm:p-4"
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
            className="w-full border border-border/60 bg-black/30 px-2.5 py-1.5 text-base outline-none focus:border-primary sm:px-3 sm:py-2 sm:text-xs"
          />
          <input
            required
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            placeholder={t("category.slugPlaceholder")}
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            className="w-full border border-border/60 bg-black/30 px-2.5 py-1.5 text-base outline-none focus:border-primary sm:px-3 sm:py-2 sm:text-xs"
          />
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={t("category.descriptionPlaceholder")}
            rows={3}
            className="w-full resize-none border border-border/60 bg-black/30 px-2.5 py-1.5 text-base outline-none focus:border-primary sm:rows-4 sm:px-3 sm:py-2 sm:text-xs"
          />
          <button
            type="button"
            aria-label={t("category.chooseIcon")}
            onClick={() => setPickerTarget("create")}
            className="flex min-h-11 w-full items-center gap-2 border border-border/60 bg-black/20 px-3 text-xs font-bold text-muted-foreground transition-colors hover:border-primary hover:text-primary active:scale-[0.96]"
          >
            <CategoryIcon name={icon} className="size-5 text-primary" />
            {t("category.chooseIcon")}
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 bg-primary px-3 text-xs font-bold text-primary-foreground transition-colors hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-50"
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
              {message.startsWith("CATEGORY_") ? t("category.error") : message}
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
                  "space-y-2 border border-border/60 bg-card/20 p-3 sm:p-4",
                  !category.isActive && "opacity-60",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    aria-label={`Category name: ${category.name}`}
                    value={category.name}
                    onChange={(event) =>
                      queryClient.setQueryData<ForumCategory[]>(
                        ["forum-categories", "all"],
                        (current) =>
                          current?.map((item) =>
                            item.id === category.id ? { ...item, name: event.target.value } : item,
                          ),
                      )
                    }
                    className="min-w-0 flex-1 border border-transparent bg-transparent px-1 text-base font-bold outline-none focus:border-primary sm:text-sm"
                  />
                  <span className="text-[10px] text-muted-foreground shrink-0">
                    {category.isActive ? t("common.active") : t("common.archived")}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[10px] text-primary/70">/{category.slug}</div>
                  <button
                    type="button"
                    aria-label={`${t("category.changeIcon")}: ${category.name}`}
                    onClick={() => setPickerTarget(category.id)}
                    className="flex min-h-11 items-center gap-2 border border-border/60 px-3 text-[10px] font-bold text-muted-foreground transition-colors hover:border-primary hover:text-primary active:scale-[0.96] sm:min-h-10"
                  >
                    <CategoryIcon name={category.icon} className="size-4 text-primary" />
                    {t("category.changeIcon")}
                  </button>
                </div>
                <textarea
                  aria-label={`Category description for ${category.name}`}
                  value={category.description ?? ""}
                  onChange={(event) =>
                    queryClient.setQueryData<ForumCategory[]>(
                      ["forum-categories", "all"],
                      (current) =>
                        current?.map((item) =>
                          item.id === category.id
                            ? { ...item, description: event.target.value }
                            : item,
                        ),
                    )
                  }
                  rows={2}
                  className="w-full resize-none border border-border/40 bg-black/20 px-2 py-1 text-base outline-none focus:border-primary sm:text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void updateCategory(category)}
                    className="flex min-h-11 cursor-pointer items-center gap-1 border border-border/60 px-3 text-[10px] font-bold text-muted-foreground transition-colors hover:border-primary hover:text-primary active:scale-[0.96] sm:min-h-10"
                  >
                    <HudTerminal className="size-3" /> {t("common.save")}
                  </button>
                  {category.isActive && (
                    <button
                      type="button"
                      onClick={() => void archiveCategory(category)}
                      className="flex min-h-11 cursor-pointer items-center gap-1 border border-border/60 px-3 text-[10px] font-bold text-muted-foreground transition-colors hover:border-destructive hover:text-destructive active:scale-[0.96] sm:min-h-10"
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

      {pickerTarget && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 text-xs text-primary">
              {t("category.loadingIcons")}
            </div>
          }
        >
          <CategoryIconPicker
            value={
              pickerTarget === "create"
                ? icon
                : (categories.find((category) => category.id === pickerTarget)?.icon ??
                  DEFAULT_CATEGORY_ICON)
            }
            onSelect={(selectedIcon) => {
              if (pickerTarget === "create") {
                setIcon(selectedIcon);
                return;
              }
              queryClient.setQueryData<ForumCategory[]>(["forum-categories", "all"], (current) =>
                current?.map((category) =>
                  category.id === pickerTarget ? { ...category, icon: selectedIcon } : category,
                ),
              );
            }}
            onClose={() => setPickerTarget(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
