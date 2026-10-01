import { useState } from "react";
import { cn } from "@c2i_forum/ui/lib/utils";
import { PanelLeftClose } from "lucide-react";
import {
  HudFolders,
  HudPlus,
  HudShieldWarning,
  HudTerminal,
  HudTicket,
  HudUser,
  HudUsersGroup,
} from "@/shared/components/hud/hud-icons";
import { useQuery } from "@tanstack/react-query";
import { notificationsQueryOptions } from "@/features/dashboard/api";
import { useI18n } from "@/lib/i18n";
import { logTelemetry } from "@/lib/telemetry";

interface SidebarProps {
  activeNav?: string;
  setActiveNav?: (nav: string) => void;
  isStaff?: boolean;
  isAdmin?: boolean;
}

export default function Sidebar({
  activeNav = "all-tickets",
  setActiveNav,
  isStaff = false,
  isAdmin = false,
}: SidebarProps) {
  const { t } = useI18n();
  const notificationsQuery = useQuery(notificationsQueryOptions());
  const unreadCount = notificationsQuery.data?.filter((item) => !item.readAt).length ?? 0;

  const [isCollapsed, setIsCollapsed] = useState(false);

  const coreItems = [
    { id: "all-tickets", label: t("nav.allTickets"), code: "01", icon: HudTicket },
    { id: "my-tickets", label: t("nav.myTickets"), code: "02", icon: HudUser },
    { id: "new-ticket", label: t("nav.newTicket"), code: "03", icon: HudPlus },
    { id: "notifications", label: t("nav.notifications"), code: "04", icon: HudTerminal },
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
        title={isCollapsed ? item.label : undefined}
        className={cn(
          "group relative w-full flex items-center px-3 py-2 font-sans text-sm border rounded-md transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-out active:scale-[0.98] text-left overflow-hidden cursor-pointer select-none",
          isCollapsed ? "justify-center px-0" : "justify-between",
          isActive
            ? "bg-card/75 dark:bg-card/45 border-primary/35 text-foreground font-semibold shadow-[0_4px_16px_rgba(0,0,0,0.25)]"
            : "border-transparent hover:border-border/50 hover:bg-muted/25 text-muted-foreground hover:text-foreground",
        )}
      >
        {/* Top-Lit Ambient Flare on Active */}
        {isActive && (
          <>
            <span className="absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/80 to-transparent pointer-events-none" />
            <span className="absolute -top-3 left-1/2 -translate-x-1/2 h-6 w-32 bg-primary/20 blur-md pointer-events-none" />
            <span className="absolute inset-0 bg-linear-to-b from-primary/[0.07] via-transparent to-transparent pointer-events-none" />
          </>
        )}

        <div
          className={cn(
            "flex items-center gap-2.5 transition-transform duration-200 ease-out min-w-0",
            !isActive && !isCollapsed && "group-hover:translate-x-1",
          )}
        >
          <Icon
            className={cn(
              "size-4 shrink-0 transition-[color,transform,filter] duration-300",
              isActive
                ? "text-primary scale-110 drop-shadow-[0_0_6px_rgba(245,169,127,0.5)]"
                : "group-hover:scale-110 group-hover:text-foreground",
            )}
          />

          {!isCollapsed && (
            <span className="truncate flex items-center gap-1.5 font-medium">
              <span>{item.label}</span>
              {item.id === "notifications" && unreadCount > 0 && (
                <span className="rounded-full bg-primary/20 px-1.5 py-0.5 text-[9px] font-bold text-primary border border-primary/40 font-mono tabular-nums">
                  {unreadCount}
                </span>
              )}
            </span>
          )}
        </div>
      </button>
    );
  };

  return (
    <div
      className={cn(
        "flex flex-col h-full border-r border-border bg-card/20 select-none transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] overflow-hidden",
        isCollapsed ? "w-[72px]" : "w-[260px]",
      )}
    >
      {/* 2. Main Navigation */}
      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        <div className="space-y-1.5">
          {!isCollapsed && (
            <span className="block font-sans text-xs text-muted-foreground/80 px-2 font-semibold uppercase tracking-wider">
              {t("nav.coreSystem")}
            </span>
          )}
          <nav className="space-y-1">{coreItems.map(renderNavButton)}</nav>
        </div>

        {/* Admin / Moderation Section */}
        {adminItems.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-border/40">
            {!isCollapsed && (
              <span className="block font-sans text-xs text-muted-foreground/80 px-2 font-semibold uppercase tracking-wider">
                {t("nav.adminModeration")}
              </span>
            )}
            <nav className="space-y-1">{adminItems.map(renderNavButton)}</nav>
          </div>
        )}
      </div>

      {/* Minimalist Collapse Toggle Footer */}
      <div
        className={cn(
          "p-2 border-t border-border/50 bg-card/30 flex items-center",
          isCollapsed ? "justify-center" : "justify-end",
        )}
      >
        <button
          type="button"
          onClick={() => {
            logTelemetry(`SIDEBAR: ${isCollapsed ? "EXPAND" : "COLLAPSE"}`);
            setIsCollapsed((prev) => !prev);
          }}
          title={isCollapsed ? t("common.expandSidebar") : t("common.collapseSidebar")}
          aria-label={isCollapsed ? t("common.expandSidebar") : t("common.collapseSidebar")}
          className="size-8 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/40 border border-transparent hover:border-border/40 rounded-md transition-[background-color,border-color,color,transform] active:scale-95 cursor-pointer"
        >
          <PanelLeftClose
            className={cn(
              "size-4 shrink-0 transition-transform duration-200",
              isCollapsed && "rotate-180",
            )}
          />
        </button>
      </div>
    </div>
  );
}
