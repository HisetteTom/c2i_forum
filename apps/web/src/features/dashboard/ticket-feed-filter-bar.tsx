import { memo } from "react";
import { cn } from "@c2i_forum/ui/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@c2i_forum/ui/components/dropdown-menu";
import { HudFolders, HudSearch } from "@/shared/components/hud/hud-icons";
import { CategoryIcon } from "@/shared/components/category/category-icon";
import { useI18n } from "@/lib/i18n";
import { logTelemetry } from "@/lib/telemetry";
import type { ForumCategory } from "@/features/dashboard/api";
import { Check, ChevronDown, RotateCcw, X } from "lucide-react";

interface TicketFeedFilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  activeCategory: string | null;
  onCategoryChange: (category: string | null) => void;
  categories: ForumCategory[];
  totalCount?: number;
  ticketsLength: number;
}

const STATUS_OPTIONS = [
  { id: "ALL", code: "00" },
  { id: "OPEN", code: "01" },
  { id: "IN_PROGRESS", code: "02" },
  { id: "RESOLVED", code: "03" },
  { id: "CLOSED", code: "04" },
];

export const TicketFeedFilterBar = memo(function TicketFeedFilterBar({
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  activeCategory,
  onCategoryChange,
  categories,
  totalCount,
  ticketsLength,
}: TicketFeedFilterBarProps) {
  const { t } = useI18n();

  const currentCategory = categories.find((cat) => cat.slug === activeCategory);
  const hasActiveFilters = Boolean(activeCategory || statusFilter !== "ALL" || searchQuery);

  const handleResetFilters = () => {
    logTelemetry("FILTER: RESET_ALL");
    onCategoryChange(null);
    onStatusFilterChange("ALL");
    onSearchChange("");
  };

  return (
    <div className="flex flex-col gap-2.5 font-mono">
      {/* Top telemetry inspection readout */}
      <div className="flex items-center justify-between text-[11px] text-muted-foreground font-semibold px-0.5">
        <div className="flex items-center gap-2">
          <span className="text-primary font-bold">&gt;&gt;</span>
          <span>{t("feed.databaseInspect", { count: totalCount ?? ticketsLength })}</span>
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="flex items-center gap-1 text-[10px] text-primary hover:text-primary/80 hover:underline cursor-pointer transition-colors active:scale-95"
            title="Reset all filters"
          >
            <RotateCcw className="size-3" />
            <span>{t("nav.reset")}</span>
          </button>
        )}
      </div>

      {/* Query Bar + Dropdowns */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        {/* 1. Compact Search Console */}
        <div className="relative flex-1 min-w-[180px] flex items-center bg-card border border-border/70 rounded px-2.5 py-1.5 sm:py-2 focus-within:border-primary/60 transition-colors duration-200">
          <span className="text-primary font-bold mr-2 text-xs shrink-0 whitespace-nowrap select-none">
            {t("feed.queryLabel")}
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t("feed.searchPlaceholder")}
            className="w-full bg-transparent border-none outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/60"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="size-4 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer transition-colors mr-1"
              aria-label="Clear query"
            >
              <X className="size-3" />
            </button>
          ) : null}
          <HudSearch className="size-3.5 text-muted-foreground/80 shrink-0" />
        </div>

        {/* Dropdowns Row */}
        <div className="flex items-center gap-2 shrink-0">
          {/* 2. Category Dropdown (Appica-style) */}
          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn(
                "group relative inline-flex items-center justify-between gap-2 min-h-[40px] sm:min-h-9 h-10 sm:h-9 px-3 rounded border font-mono text-xs font-semibold cursor-pointer select-none transition-[color,background-color,border-color,transform] duration-200 ease-out outline-none active:scale-[0.97] active:translate-y-px",
                activeCategory
                  ? "bg-primary/15 border-primary text-primary"
                  : "bg-card border-border/70 hover:border-primary/50 hover:bg-muted/20 text-foreground",
              )}
            >
              <div className="flex items-center gap-2 max-w-[180px] sm:max-w-[260px] min-w-0">
                {currentCategory ? (
                  <CategoryIcon
                    name={currentCategory.icon}
                    className="size-3.5 text-primary shrink-0"
                  />
                ) : (
                  <HudFolders className="size-3.5 text-primary/80 shrink-0" />
                )}
                <span className="truncate">
                  {currentCategory ? currentCategory.name : `[${t("nav.categories")}]`}
                </span>
              </div>
              <ChevronDown className="size-3.5 text-muted-foreground group-hover:text-foreground transition-transform duration-250 ease-[cubic-bezier(0.175,0.885,0.32,1.5)] group-data-popup-open:rotate-180 group-aria-expanded:rotate-180 shrink-0 ml-1" />
            </DropdownMenuTrigger>

            <DropdownMenuContent
              align="start"
              sideOffset={6}
              className="w-auto min-w-[280px] sm:min-w-[340px] max-w-[calc(100vw-32px)] sm:max-w-[420px] font-mono text-xs bg-card/95 backdrop-blur-xl border border-border/80 p-1.5 shadow-lg rounded-md overflow-x-hidden"
            >
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-[10px] font-bold text-primary px-2.5 py-1 tracking-wider uppercase">
                  // {t("nav.categories")}
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="my-1 bg-border/50" />

                {/* All Categories item */}
                <DropdownMenuItem
                  className={cn(
                    "flex items-center justify-between px-2.5 py-2 rounded-sm cursor-pointer transition-[color,background-color,transform] duration-150 group",
                    !activeCategory
                      ? "bg-primary/20 text-primary font-bold"
                      : "hover:bg-primary/10 hover:text-primary hover:translate-x-1",
                  )}
                  onClick={() => {
                    logTelemetry("FILTER: CAT [ALL]");
                    onCategoryChange(null);
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <HudFolders className="size-4 text-primary/80 shrink-0" />
                    <span className="font-semibold">[ALL CATEGORIES]</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-3">
                    <span className="text-[10px] text-muted-foreground/80 font-normal">
                      ({categories.length})
                    </span>
                    {!activeCategory && <Check className="size-3.5 text-primary shrink-0" />}
                  </div>
                </DropdownMenuItem>

                {/* Category List */}
                <div className="max-h-64 overflow-y-auto overflow-x-hidden space-y-1 mt-1 pr-1">
                  {categories.map((cat) => {
                    const isSelected = activeCategory === cat.slug;
                    return (
                      <DropdownMenuItem
                        key={cat.id}
                        className={cn(
                          "flex items-start justify-between gap-2.5 px-2.5 py-2 rounded-sm cursor-pointer transition-[color,background-color,transform] duration-150 group",
                          isSelected
                            ? "bg-primary/20 text-primary font-bold"
                            : "hover:bg-primary/10 hover:text-primary hover:translate-x-1",
                        )}
                        onClick={() => {
                          logTelemetry(`FILTER: CAT [${cat.slug.toUpperCase()}]`);
                          onCategoryChange(cat.slug);
                        }}
                      >
                        <div className="flex items-start gap-2.5 flex-1 min-w-0">
                          <CategoryIcon
                            name={cat.icon}
                            className="size-4 text-primary/80 shrink-0 mt-0.5"
                          />
                          <div className="flex flex-col flex-1 min-w-0 text-left">
                            <span className="break-words whitespace-normal leading-snug">
                              {cat.name}
                            </span>
                            {!cat.isActive && (
                              <span className="text-[9px] text-muted-foreground/70 mt-0.5">
                                [{t("common.archived")}]
                              </span>
                            )}
                          </div>
                        </div>
                        {isSelected && (
                          <Check className="size-3.5 text-primary shrink-0 mt-0.5 ml-2" />
                        )}
                      </DropdownMenuItem>
                    );
                  })}
                </div>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* 3. Status Dropdown (Appica-style) */}
          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn(
                "group relative inline-flex items-center justify-between gap-2 min-h-[40px] sm:min-h-9 h-10 sm:h-9 px-3 rounded border font-mono text-xs font-semibold cursor-pointer select-none transition-[color,background-color,border-color,transform] duration-200 ease-out outline-none active:scale-[0.97] active:translate-y-px",
                statusFilter !== "ALL"
                  ? "bg-primary/15 border-primary text-primary"
                  : "bg-card border-border/70 hover:border-primary/50 hover:bg-muted/20 text-foreground",
              )}
            >
              <span className="whitespace-nowrap">[{t(`status.${statusFilter}`)}]</span>
              <ChevronDown className="size-3.5 text-muted-foreground group-hover:text-foreground transition-transform duration-250 ease-[cubic-bezier(0.175,0.885,0.32,1.5)] group-data-popup-open:rotate-180 group-aria-expanded:rotate-180 shrink-0 ml-1" />
            </DropdownMenuTrigger>

            <DropdownMenuContent
              align="end"
              sideOffset={6}
              className="w-auto min-w-[200px] sm:min-w-[240px] font-mono text-xs bg-card/95 backdrop-blur-xl border border-border/80 p-1.5 shadow-lg rounded-md overflow-x-hidden"
            >
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-[10px] font-bold text-primary px-2.5 py-1 tracking-wider uppercase">
                  // STATUS_PIPELINE
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="my-1 bg-border/50" />

                {STATUS_OPTIONS.map((status) => {
                  const isSelected = statusFilter === status.id;
                  return (
                    <DropdownMenuItem
                      key={status.id}
                      className={cn(
                        "flex items-center justify-between px-2.5 py-2 rounded-sm cursor-pointer transition-[color,background-color,transform] duration-150 group",
                        isSelected
                          ? "bg-primary/20 text-primary font-bold"
                          : "hover:bg-primary/10 hover:text-primary hover:translate-x-1",
                      )}
                      onClick={() => {
                        logTelemetry(`FILTER: STATUS [${status.id}]`);
                        onStatusFilterChange(status.id);
                      }}
                    >
                      <span className="font-semibold">[{t(`status.${status.id}`)}]</span>
                      <div className="flex items-center gap-2 shrink-0 ml-3">
                        <span className="text-[10px] text-muted-foreground/60">
                          [{status.code}]
                        </span>
                        {isSelected && <Check className="size-3.5 text-primary shrink-0" />}
                      </div>
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
});
