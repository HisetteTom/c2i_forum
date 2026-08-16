import { useEffect, useMemo, useRef, useState } from "react";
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
import { useTelemetry, logTelemetry } from "@/lib/telemetry";
import DecryptedText from "@/shared/components/hud/decrypted-text";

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

function TelemetryConsole({ isCollapsed }: { isCollapsed: boolean }) {
  const { t } = useI18n();
  const { logs } = useTelemetry();
  const logsContainerRef = useRef<HTMLDivElement>(null);
  const displayLogs = useMemo(() => [...logs].reverse(), [logs]);
  const [bootKey, setBootKey] = useState(0);

  // Trigger ReactBits animation sweep on every expansion
  useEffect(() => {
    if (!isCollapsed) {
      setBootKey((k) => k + 1);
    }
  }, [isCollapsed]);

  useEffect(() => {
    if (logsContainerRef.current) {
      logsContainerRef.current.scrollTo({
        top: logsContainerRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [displayLogs]);

  return (
    <div
      className={cn(
        "hidden md:block overflow-hidden transition-[max-height,opacity,padding,border] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] origin-top",
        isCollapsed
          ? "max-h-0 opacity-0 p-0 border-b-0 pointer-events-none"
          : "max-h-56 opacity-100 p-4 border-b border-border/60",
      )}
    >
      {!isCollapsed && (
        <div key={bootKey} className="relative animate-hud-unfold space-y-2">
          {/* Monospace Header */}
          <div className="flex items-center justify-between font-mono text-xs font-semibold text-primary/80">
            <div className="flex items-center gap-2 min-w-0">
              <HudTerminal className="size-3.5 text-primary shrink-0" />
              <DecryptedText
                text={t("nav.consoleTelemetry")}
                speed={20}
                maxIterations={10}
                className="font-bold tracking-tight text-foreground truncate"
              />
            </div>
            <span className="text-[9px] font-mono text-muted-foreground/60 shrink-0 ml-2">
              [STREAM]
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
                  key={log.id}
                  style={{ animationDelay: `${Math.min(index * 25, 180)}ms` }}
                  className={cn(
                    "truncate telemetry-log-item transition-colors duration-200 animate-log-cascade",
                    isLatest ? "text-primary font-semibold" : "text-muted-foreground/70",
                  )}
                >
                  <span className="text-primary font-bold mr-1">&gt;</span>
                  {log.text}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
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
          "group relative w-full flex items-center px-3 py-2.5 font-mono text-xs border rounded-sm transition-[background-color,border-color,color,box-shadow,transform] duration-300 ease-out active:scale-[0.97] text-left overflow-hidden cursor-pointer select-none",
          isCollapsed ? "justify-center px-0" : "justify-between",
          isActive
            ? "bg-primary/15 border-primary text-primary shadow-[0_0_15px_rgba(245,169,127,0.22)] font-semibold"
            : "border-transparent hover:border-border/70 hover:bg-muted/40 text-muted-foreground hover:text-foreground",
        )}
      >
        {/* Animated Active Indicator Bar (Left Edge) */}
        <span
          className={cn(
            "absolute left-0 top-1/2 -translate-y-1/2 w-1 rounded-r-full bg-primary transition-[height,opacity,transform,box-shadow] duration-300 ease-out",
            isActive
              ? "h-5 opacity-100 scale-y-100 shadow-[0_0_10px_rgba(245,169,127,0.7)]"
              : "h-0 opacity-0 scale-y-0",
          )}
        />

        {/* Cyberpunk Border Beam Glow effect on Active/Hover */}
        {isActive && (
          <span className="absolute inset-0 bg-linear-to-r from-primary/10 via-transparent to-transparent pointer-events-none animate-pulse" />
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
                <span className="rounded-xs bg-primary/20 px-1.5 py-0.5 text-[9px] font-bold text-primary border border-primary/40">
                  [{unreadCount}]
                </span>
              )}
            </span>
          )}
        </div>

        {!isCollapsed && (
          <span
            className={cn(
              "text-[10px] font-mono shrink-0 transition-colors duration-200",
              isActive
                ? "text-primary font-bold"
                : "text-muted-foreground/45 group-hover:text-muted-foreground/80",
            )}
          >
            [{item.code}]
          </span>
        )}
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
      {/* 1. Terminal / Telemetry Header */}
      <TelemetryConsole isCollapsed={isCollapsed} />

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
