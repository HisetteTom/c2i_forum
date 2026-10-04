import { memo } from "react";
import { cn } from "@c2i_forum/ui/lib/utils";
import { HudFolders, HudPlus, HudTerminal, HudTicket } from "@/shared/components/hud/hud-icons";
import { useI18n } from "@/lib/i18n";
import { logTelemetry } from "@/lib/telemetry";

interface MobileBottomNavProps {
  activeNav: string;
  onNavChange: (nav: string) => void;
  onToggleDrawer: () => void;
  isDrawerOpen: boolean;
}

export const MobileBottomNav = memo(function MobileBottomNav({
  activeNav,
  onNavChange,
  onToggleDrawer,
  isDrawerOpen,
}: MobileBottomNavProps) {
  const { t } = useI18n();

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-card/95 border-t border-border/80 backdrop-blur-md px-2 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom,0px))] select-none font-sans">
      <div className="grid grid-cols-4 gap-1.5 max-w-md mx-auto">
        <button
          type="button"
          onClick={() => {
            logTelemetry("MOBILE_NAV: FEED");
            onNavChange("all-tickets");
          }}
          className={cn(
            "flex flex-col items-center justify-center h-12 py-1 px-1 rounded-md border transition-[background-color,border-color,color] text-[10px] font-medium leading-none min-w-0 overflow-hidden",
            activeNav === "all-tickets" && !isDrawerOpen
              ? "bg-primary/15 border-primary text-primary font-semibold shadow-xs"
              : "border-transparent text-muted-foreground hover:text-foreground hover:border-border/50",
          )}
        >
          <HudTicket className="size-4 mb-0.5 shrink-0" />
          <span className="truncate max-w-full text-center tracking-tight mt-0.5">
            {t("nav.allTickets")}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            logTelemetry("MOBILE_NAV: NEW");
            onNavChange("new-ticket");
          }}
          className={cn(
            "flex flex-col items-center justify-center h-12 py-1 px-1 rounded-md border transition-[background-color,border-color,color] text-[10px] font-medium leading-none min-w-0 overflow-hidden",
            activeNav === "new-ticket" && !isDrawerOpen
              ? "bg-primary/15 border-primary text-primary font-semibold shadow-xs"
              : "border-transparent text-muted-foreground hover:text-foreground hover:border-border/50",
          )}
        >
          <HudPlus className="size-4 mb-0.5 shrink-0" />
          <span className="truncate max-w-full text-center tracking-tight mt-0.5">
            {t("nav.newTicket")}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            logTelemetry("MOBILE_NAV: MY_TICKETS");
            onNavChange("my-tickets");
          }}
          className={cn(
            "flex flex-col items-center justify-center h-12 py-1 px-1 rounded-md border transition-[background-color,border-color,color] text-[10px] font-medium leading-none min-w-0 overflow-hidden",
            activeNav === "my-tickets" && !isDrawerOpen
              ? "bg-primary/15 border-primary text-primary font-semibold shadow-xs"
              : "border-transparent text-muted-foreground hover:text-foreground hover:border-border/50",
          )}
        >
          <HudFolders className="size-4 mb-0.5 shrink-0" />
          <span className="truncate max-w-full text-center tracking-tight mt-0.5">
            {t("nav.myTickets")}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            logTelemetry("MOBILE_NAV: MORE");
            onToggleDrawer();
          }}
          className={cn(
            "flex flex-col items-center justify-center h-12 py-1 px-1 rounded-md border transition-[background-color,border-color,color] text-[10px] font-medium leading-none min-w-0 overflow-hidden",
            isDrawerOpen ||
              [
                "categories",
                "moderation",
                "user-management",
                "notifications",
                "about-us",
                "legal-notice",
              ].includes(activeNav)
              ? "bg-primary/20 border-primary text-primary font-semibold shadow-xs"
              : "border-transparent text-muted-foreground hover:text-foreground hover:border-border/50",
          )}
        >
          <HudTerminal className="size-4 mb-0.5 shrink-0" />
          <span className="truncate max-w-full text-center tracking-tight mt-0.5">
            {t("nav.more")}
          </span>
        </button>
      </div>
    </div>
  );
});
