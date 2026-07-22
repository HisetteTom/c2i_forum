import { cn } from "@c2i_forum/ui/lib/utils";
import {
  HudArchives,
  HudFolders,
  HudPlus,
  HudScale,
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

  const coreItems = [
    { id: "all-tickets", label: t("nav.allTickets"), code: "01", icon: HudTicket },
    { id: "my-tickets", label: t("nav.myTickets"), code: "02", icon: HudUser },
    { id: "new-ticket", label: t("nav.newTicket"), code: "03", icon: HudPlus },
    { id: "archives", label: t("nav.archives"), code: "04", icon: HudArchives },
    { id: "about-us", label: t("nav.aboutUs"), code: "08", icon: HudUser },
    { id: "legal-notice", label: t("nav.legalNotice"), code: "09", icon: HudScale },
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
        <div className="flex items-center gap-2 font-mono text-xs font-semibold text-primary/80 mb-2">
          <HudTerminal className="size-3.5" />
          <span>{t("nav.consoleTelemetry")}</span>
        </div>
        <div className="p-2.5 rounded bg-black/40 border border-border/30 font-mono text-[10px] text-muted-foreground leading-normal space-y-1 select-text">
          {logs.slice(0, 4).map((log, idx) => (
            <div key={idx} className="truncate">
              <span className="text-primary font-bold mr-1">&gt;</span>
              {log}
            </div>
          ))}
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
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-2">
            <span className="font-mono text-[10px] text-muted-foreground/60 font-bold tracking-wider">
              {t("nav.categories")}
            </span>
            {activeCategory && (
              <button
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
          <nav className="space-y-1">
            {categories.map((cat) => {
              const isSelected = activeCategory === cat.slug;
              return (
                <button
                  key={cat.id}
                  onClick={() => {
                    logTelemetry(`FILTER: CAT [${cat.name.toUpperCase()}]`);
                    setActiveCategory?.(isSelected ? null : cat.slug);
                  }}
                  className={cn(
                    "w-full flex items-center justify-between px-3 py-2 font-mono text-xs border rounded-sm transition-[border-color,background-color,color,transform,box-shadow] duration-150 active:scale-[0.96] text-left",
                    isSelected
                      ? "bg-primary/10 border-primary text-primary shadow-[0_0_8px_rgba(245,169,127,0.12)] font-semibold"
                      : "border-transparent hover:border-border/60 hover:bg-muted/40 text-muted-foreground hover:text-foreground",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <HudTerminal className="size-3.5" />
                    <span>{cat.name}</span>
                  </div>
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded-xs text-[10px] font-semibold font-mono tabular-nums border",
                      isSelected
                        ? "border-primary/50 bg-primary/20 text-primary"
                        : "border-border/40 bg-black/20 text-muted-foreground",
                    )}
                  >
                    {cat.isActive ? t("common.active") : t("common.archived")}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </div>
  );
}
