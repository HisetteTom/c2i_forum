import { useEffect, useRef, useState } from "react";

import { CategoryIcon } from "@/shared/components/category/category-icon";
import {
  CATEGORY_ICONS,
  resolveCategoryIcon,
  type CategoryIconName,
} from "@/shared/components/category/category-icon-catalog";
import { useI18n } from "@/lib/i18n";
import { cn } from "@c2i_forum/ui/lib/utils";

export default function CategoryIconPicker({
  value,
  onSelect,
  onClose,
}: {
  value: string;
  onSelect: (icon: CategoryIconName) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<CategoryIconName>(() => resolveCategoryIcon(value));
  const [search, setSearch] = useState("");
  const cleanSearch = search.trim().toLowerCase();
  const icons = cleanSearch
    ? CATEGORY_ICONS.filter(
        (icon) => icon.label.toLowerCase().includes(cleanSearch) || icon.name.includes(cleanSearch),
      )
    : CATEGORY_ICONS;

  useEffect(() => {
    const dialogNode = dialogRef.current;
    dialogNode?.showModal();
    return () => dialogNode?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="category-icon-picker-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-0 flex h-[100dvh] max-h-none w-screen max-w-none flex-col border border-border bg-card p-0 font-mono text-foreground backdrop:bg-black/75 backdrop:backdrop-blur-sm sm:m-auto sm:h-[min(720px,80dvh)] sm:max-w-3xl"
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card/95 p-3 sm:p-4">
        <div className="min-w-0">
          <h2 id="category-icon-picker-title" className="truncate text-xs font-bold text-primary">
            {t("category.iconDialogTitle")}
          </h2>
          <p className="mt-1 text-[10px] text-muted-foreground">{t("category.iconDialogHint")}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 shrink-0 border border-primary/50 px-3 text-xs font-bold text-primary transition-colors hover:bg-primary/10 active:scale-[0.96]"
        >
          {t("common.close")}
        </button>
      </header>

      <div className="shrink-0 border-b border-border/60 p-3 sm:p-4">
        <label htmlFor="category-icon-search" className="sr-only">
          {t("category.iconSearch")}
        </label>
        <input
          id="category-icon-search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("category.iconSearchPlaceholder")}
          className="min-h-11 w-full border border-border/70 bg-black/30 px-3 text-base outline-none placeholder:text-muted-foreground/50 focus:border-primary sm:text-sm"
        />
      </div>

      <div className="flex-1 overflow-y-auto p-3 sm:p-4">
        {icons.length === 0 ? (
          <div className="border border-dashed border-border/60 p-4 text-xs text-muted-foreground">
            {t("category.iconEmpty")}
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
            {icons.map((icon) => {
              const isSelected = selected === icon.name;
              return (
                <button
                  key={icon.name}
                  type="button"
                  aria-label={icon.label}
                  aria-pressed={isSelected}
                  onClick={() => setSelected(icon.name)}
                  className={cn(
                    "flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 border bg-black/20 p-1.5 text-muted-foreground transition-[border-color,background-color,color,scale] hover:border-primary/70 hover:text-primary active:scale-[0.96]",
                    isSelected &&
                      "border-primary bg-primary/15 text-primary shadow-[0_0_10px_rgba(245,169,127,0.16)]",
                  )}
                >
                  <CategoryIcon name={icon.name} className="size-5" />
                  <span className="w-full truncate text-center text-[9px]">{icon.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-card/95 p-3 sm:p-4">
        <div className="flex min-w-0 items-center gap-2 text-[10px] text-muted-foreground">
          <CategoryIcon name={selected} className="size-5 text-primary" />
          <span className="truncate">
            {t("category.selectedIcon")}:{" "}
            {CATEGORY_ICONS.find((icon) => icon.name === selected)?.label}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            onSelect(selected);
            onClose();
          }}
          className="min-h-11 shrink-0 bg-primary px-4 text-xs font-bold text-primary-foreground transition-colors hover:bg-primary/85 active:scale-[0.96]"
        >
          {t("category.useIcon")}
        </button>
      </footer>
    </dialog>
  );
}
