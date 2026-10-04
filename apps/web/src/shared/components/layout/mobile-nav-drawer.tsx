import { memo } from "react";
import { cn } from "@c2i_forum/ui/lib/utils";
import { X } from "lucide-react";
import {
  HudFolders,
  HudShieldWarning,
  HudTerminal,
  HudUsersGroup,
} from "@/shared/components/hud/hud-icons";
import { useI18n } from "@/lib/i18n";
import { logTelemetry } from "@/lib/telemetry";
import { useQuery } from "@tanstack/react-query";
import { notificationsQueryOptions } from "@/features/dashboard/api";

interface MobileNavDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeNav: string;
  setActiveNav: (nav: string) => void;
  isStaff?: boolean;
  isAdmin?: boolean;
}

export const MobileNavDrawer = memo(function MobileNavDrawer({
  isOpen,
  onClose,
  activeNav,
  setActiveNav,
  isStaff = false,
  isAdmin = false,
}: MobileNavDrawerProps) {
  const { t } = useI18n();
  const notificationsQuery = useQuery(notificationsQueryOptions());
  const unreadCount = notificationsQuery.data?.filter((item) => !item.readAt).length ?? 0;

  if (!isOpen) return null;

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

  return (
    <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end select-none font-sans">
      {/* Semi-transparent backdrop overlay with smooth fade-in */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close menu"
        className="fixed inset-0 bg-black/75 backdrop-blur-sm transition-opacity animate-in fade-in duration-300 cursor-pointer"
      />

      {/* Bottom Menu Panel */}
      <div className="relative z-10 bg-card/95 border-t border-border backdrop-blur-xl max-h-[75vh] overflow-y-auto p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] space-y-5 shadow-2xl animate-in slide-in-from-bottom transition-transform duration-300 cubic-bezier(0.16,1,0.3,1) rounded-t-xl">
        {/* Header Bar */}
        <div className="flex items-center justify-between border-b border-border/60 pb-3">
          <span className="text-sm font-semibold text-foreground tracking-wide">
            {t("nav.controlPanel")}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="size-8 flex items-center justify-center text-muted-foreground hover:text-foreground rounded-md hover:bg-muted/20 active:scale-95 transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Signals Section */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => {
              logTelemetry("NAV: [NOTIFICATIONS]");
              setActiveNav("notifications");
              onClose();
            }}
            className={cn(
              "w-full flex items-center justify-between min-h-[44px] px-3 py-2 text-sm border rounded-md transition-colors text-left font-medium",
              activeNav === "notifications"
                ? "bg-primary/20 border-primary text-primary shadow-[0_0_8px_rgba(245,169,127,0.15)]"
                : "border-border/40 bg-black/20 text-muted-foreground hover:text-foreground hover:border-border",
            )}
          >
            <div className="flex items-center gap-2.5">
              <HudTerminal className="size-4 text-primary" />
              <span>{t("nav.notifications")}</span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-primary/20 px-1.5 py-0.5 text-[9px] font-bold text-primary border border-primary/40 font-mono tabular-nums">
                  {unreadCount} new
                </span>
              )}
            </div>
          </button>
        </div>

        {/* Admin & Moderation Section */}
        {adminItems.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-border/40">
            <span className="text-xs font-semibold text-muted-foreground/80 tracking-wider px-1 uppercase">
              {t("nav.adminModeration")}
            </span>
            <div className="grid grid-cols-1 gap-1.5">
              {adminItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeNav === item.id;
                return (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => {
                      logTelemetry(`NAV: [${item.id.toUpperCase()}]`);
                      setActiveNav(item.id);
                      onClose();
                    }}
                    className={cn(
                      "w-full flex items-center justify-between min-h-[44px] px-3 py-2 text-sm border rounded-md transition-colors text-left font-medium",
                      isActive
                        ? "bg-primary/20 border-primary text-primary shadow-[0_0_8px_rgba(245,169,127,0.15)]"
                        : "border-border/40 bg-black/20 text-muted-foreground hover:text-foreground hover:border-border",
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="size-4 text-primary" />
                      <span>{item.label}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. System Links (About Us, Legal Notice) */}
        <div className="space-y-2 pt-2 border-t border-border/40">
          <span className="text-xs font-semibold text-muted-foreground/80 tracking-wider px-1 uppercase">
            Information
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveNav("about-us");
                onClose();
              }}
              className={cn(
                "flex items-center justify-center min-h-[40px] px-3 py-2 text-xs border rounded-md text-center transition-colors font-medium",
                activeNav === "about-us"
                  ? "bg-primary/20 border-primary text-primary font-semibold"
                  : "border-border/40 bg-black/20 text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="truncate">{t("nav.aboutUs")}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveNav("legal-notice");
                onClose();
              }}
              className={cn(
                "flex items-center justify-center min-h-[40px] px-3 py-2 text-xs border rounded-md text-center transition-colors font-medium",
                activeNav === "legal-notice"
                  ? "bg-primary/20 border-primary text-primary font-semibold"
                  : "border-border/40 bg-black/20 text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="truncate">{t("nav.legalNotice")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
