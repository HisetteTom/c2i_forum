import { useEffect, useMemo, useRef } from "react";
import { cn } from "@c2i_forum/ui/lib/utils";
import {
  HudArchives,
  HudBroadcast,
  HudFolders,
  HudPlus,
  HudShieldWarning,
  HudTerminal,
  HudTicket,
  HudUser,
  HudUsersGroup,
} from "./hud-icons";
import type { ForumCategory } from "./category-management";
import { useI18n } from "@/lib/i18n";
import { useTelemetry, logTelemetry } from "@/lib/telemetry";

interface SidebarProps {
  activeNav?: string;
  setActiveNav?: (nav: string) => void;
  activeCategory?: string | null;
  setActiveCategory?: (category: string | null) => void;
  categories?: ForumCategory[];
  isStaff?: boolean;
  isAdmin?: boolean;
}

export default function Sidebar({
  activeNav = "all-tickets",
  setActiveNav,
  activeCategory = null,
  setActiveCategory,
  categories = [],
  isStaff = false,
  isAdmin = false,
}: SidebarProps) {
  const { t } = useI18n();
  const { logs } = useTelemetry();
  const logsContainerRef = useRef<HTMLDivElement>(null);
  const displayLogs = useMemo(() => [...logs].reverse(), [logs]);

  useEffect(() => {
    if (logsContainerRef.current) {
      logsContainerRef.current.scrollTo({
        top: logsContainerRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [displayLogs]);

  const coreItems = [
    { id: "all-tickets", label: t("nav.allTickets"), code: "01", icon: HudTicket },
    { id: "my-tickets", label: t("nav.myTickets"), code: "02", icon: HudUser },
    { id: "new-ticket", label: t("nav.newTicket"), code: "03", icon: HudPlus },
    { id: "archives", label: t("nav.archives"), code: "04", icon: HudArchives },
  ];

  const adminItems = [
    ...(isStaff
      ? [{ id: "categories", label: t("nav.categories"), code: "05", icon: HudFolders }]
      : []),
    ...(isAdmin
      ? [
          { id: "moderation", label: t("nav.moderation"), code: "06", icon: HudShieldWarning },
          {
            id: "user-management",
            label: t("nav.userManagement"),
            code: "07",
            icon: HudUsersGroup,
          },
        ]
      : []),
  ];

  const renderNavButton = (item: {
    id: string;
    label: string;
    code: string;
    icon: React.ComponentType<{ className?: string }>;
  }) => {
    const Icon = item.icon;
    const isActive = activeNav === item.id;
    return (
      <button
        type="button"
        key={item.id}
        onClick={() => {
          logTelemetry(`NAV: [${item.id.toUpperCase()}]`);
          setActiveNav?.(item.id);
        }}
        className={cn(
          "w-full flex items-center justify-between px-3 py-2 font-mono text-xs border rounded-sm transition-[border-color,background-color,color,transform,box-shadow] duration-150 active:scale-[0.96] text-left",
          isActive
            ? "bg-primary/10 border-primary text-primary shadow-[0_0_8px_rgba(245,169,127,0.12)] font-semibold"
            : "border-transparent hover:border-border/60 hover:bg-muted/40 text-muted-foreground hover:text-foreground",
        )}
      >
        <div className="flex items-center gap-2">
          <Icon className="size-3.5" />
          <span>{item.label}</span>
        </div>
        <span
          className={cn("text-[10px]", isActive ? "text-primary/70" : "text-muted-foreground/45")}
        >
          [{item.code}]
        </span>
      </button>
    );
  };

  return (
    <div className="flex flex-col h-full border-r border-border bg-card/20 select-none">
      {/* 1. Terminal / Telemetry Header */}
      <div className="p-4 border-b border-border/60">
        <div className="flex items-center justify-between font-mono text-xs font-semibold text-primary/80 mb-2">
          <div className="flex items-center gap-2">
            <HudTerminal className="size-3.5" />
            <span>{t("nav.consoleTelemetry")}</span>
          </div>
          <span className="flex items-center gap-1.5 text-[9px] text-primary/80 font-bold tracking-wider">
            <HudBroadcast className="size-3 text-primary shrink-0 opacity-90" />
            LIVE
          </span>
        </div>
        <div
          ref={logsContainerRef}
          className="max-h-24 overflow-y-auto p-2.5 rounded bg-card/60 dark:bg-black/40 border border-border/30 font-mono text-[10px] leading-normal space-y-1 select-text scroll-smooth"
        >
          {displayLogs.map((log, index) => {
            const isLatest = index === displayLogs.length - 1;
            return (
              <div
                key={`${log}-${index}`}
                className={cn(
                  "truncate transition-colors duration-200",
                  isLatest ? "text-primary font-semibold" : "text-muted-foreground/70",
                )}
              >
                <span className="text-primary font-bold mr-1">&gt;</span>
                {log}
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Main Navigation */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        <div className="space-y-1.5">
          <span className="block font-mono text-[10px] text-muted-foreground/60 px-2 font-bold tracking-wider">
            {t("nav.coreSystem")}
          </span>
          <nav className="space-y-1">{coreItems.map(renderNavButton)}</nav>
        </div>

        {/* Admin / Moderation Section */}
        {adminItems.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-border/40">
            <span className="block font-mono text-[10px] text-primary/80 px-2 font-bold tracking-wider">
              {t("nav.adminModeration")}
            </span>
            <nav className="space-y-1">{adminItems.map(renderNavButton)}</nav>
          </div>
        )}

        {/* 3. Category Filter */}
        <div className="space-y-1.5 pt-2 border-t border-border/40">
          <div className="flex items-center justify-between px-2">
            <span className="font-mono text-[10px] text-muted-foreground/60 font-bold tracking-wider">
              {t("nav.categories")}
            </span>
            {activeCategory && (
              <button
                type="button"
                onClick={() => {
                  logTelemetry("FILTER: RESET_CATEGORY");
                  setActiveCategory?.(null);
                }}
                className="font-mono text-[9px] text-primary hover:underline cursor-pointer active:scale-95"
              >
                {t("nav.reset")}
              </button>
            )}
          </div>
          <div className="relative flex items-center bg-card border border-border/70 rounded px-2.5 py-1.5 focus-within:border-primary/50 transition-[border-color]">
            <HudFolders className="size-3.5 text-primary/80 mr-2 shrink-0" />
            <select
              aria-label="Category filter"
              value={activeCategory ?? ""}
              onChange={(e) => {
                const val = e.target.value;
                logTelemetry(`FILTER: CAT [${val ? val.toUpperCase() : "ALL"}]`);
                setActiveCategory?.(val || null);
              }}
              className="w-full bg-transparent border-none outline-none font-mono text-xs text-foreground cursor-pointer"
            >
              <option value="" className="bg-card text-foreground">
                [ALL CATEGORIES] ({categories.length})
              </option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.slug} className="bg-card text-foreground">
                  {cat.name} {!cat.isActive ? `(${t("common.archived")})` : ""}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
