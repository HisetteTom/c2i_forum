import { useEffect, useState } from "react";
import { cn } from "@c2i_forum/ui/lib/utils";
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

// ReactBits Decrypt / Text Scramble Effect
function ScrambleText({ text, trigger }: { text: string; trigger?: boolean }) {
  const [displayText, setDisplayText] = useState(text);
  const chars = "!@#$%^&*()_+-=[]{}|;:,.<>?/~0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  useEffect(() => {
    if (!trigger) {
      setDisplayText(text);
      return;
    }
    let iteration = 0;
    let animFrameId: number;
    let lastTime = performance.now();

    const step = (currentTime: number) => {
      if (currentTime - lastTime >= 35) {
        lastTime = currentTime;
        setDisplayText(
          text
            .split("")
            .map((char, index) => {
              if (index < iteration) return text[index];
              if (char === " ") return " ";
              return chars[Math.floor(Math.random() * chars.length)];
            })
            .join(""),
        );
        iteration += 1 / 3;
      }
      if (iteration < text.length) {
        animFrameId = requestAnimationFrame(step);
      }
    };

    animFrameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animFrameId);
  }, [trigger, text]);

  return <span>{displayText}</span>;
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
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);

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
    const isHovered = hoveredNav === item.id;

    return (
      <button
        type="button"
        key={item.id}
        onMouseEnter={() => setHoveredNav(item.id)}
        onMouseLeave={() => setHoveredNav(null)}
        onClick={() => {
          logTelemetry(`NAV: [${item.id.toUpperCase()}]`);
          setActiveNav?.(item.id);
        }}
        title={isCollapsed ? item.label : undefined}
        className={cn(
          "group relative w-full flex items-center px-3 py-2.5 font-mono text-xs border rounded-md transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-out active:scale-[0.98] text-left overflow-hidden cursor-pointer select-none",
          isCollapsed ? "justify-center px-0" : "justify-between",
          isActive
            ? "bg-card/75 dark:bg-card/45 border-primary/35 text-foreground font-semibold shadow-[0_4px_16px_rgba(0,0,0,0.25)]"
            : "border-transparent hover:border-border/50 hover:bg-muted/25 text-muted-foreground hover:text-foreground",
        )}
      >
        {/* Top-Lit Ambient Flare on Active (Aceternity / 21st.dev style) */}
        {isActive && (
          <>
            {/* 1px Top Hairline Highlight */}
            <span className="absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-primary/80 to-transparent pointer-events-none" />
            {/* Ambient Top Glow Flare */}
            <span className="absolute -top-3 left-1/2 -translate-x-1/2 h-6 w-32 bg-primary/20 blur-md pointer-events-none" />
            {/* Soft Top-Down Ambient Wash */}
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
            <span className="truncate flex items-center gap-1.5">
              <ScrambleText text={item.label} trigger={isHovered} />
              {item.id === "notifications" && unreadCount > 0 && (
                <span className="rounded-full bg-primary/20 px-1.5 py-0.5 text-[9px] font-bold text-primary border border-primary/40">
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
      {/* 1. Terminal / Telemetry Header (commented out per design update) */}
      {/* <TelemetryConsole isCollapsed={isCollapsed} /> */}

      {/* 2. Main Navigation */}
      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        <div className="space-y-1.5">
          {!isCollapsed && (
            <span className="block font-mono text-[10px] text-primary px-2 font-bold tracking-wider">
              {t("nav.coreSystem")}
            </span>
          )}
          <nav className="space-y-1">{coreItems.map(renderNavButton)}</nav>
        </div>

        {/* Admin / Moderation Section */}
        {adminItems.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-border/40">
            {!isCollapsed && (
              <span className="block font-mono text-[10px] text-primary/80 px-2 font-bold tracking-wider">
                {t("nav.adminModeration")}
              </span>
            )}
            <nav className="space-y-1">{adminItems.map(renderNavButton)}</nav>
          </div>
        )}
      </div>

      {/* 4. Aceternity Style Collapse Toggle Footer */}
      <div className="p-3 border-t border-border/60 bg-card/40 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            logTelemetry(`SIDEBAR: ${isCollapsed ? "EXPAND" : "COLLAPSE"}`);
            setIsCollapsed((prev) => !prev);
          }}
          className={cn(
            "w-full flex items-center gap-2 px-2.5 py-1.5 text-[11px] font-mono font-bold text-primary/90 hover:text-primary border border-primary/40 hover:border-primary bg-primary/5 hover:bg-primary/10 rounded transition-[background-color,border-color,color,transform] duration-200 active:scale-95 cursor-pointer",
            isCollapsed ? "justify-center" : "justify-between",
          )}
        >
          {!isCollapsed && <span>COLLAPSE_HUD</span>}
          <span className="text-xs">{isCollapsed ? "≫" : "≪"}</span>
        </button>
      </div>
    </div>
  );
}
