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
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-card/95 border-t border-border/80 backdrop-blur-md px-2 py-1.5 select-none font-mono">
      <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
        <button
          type="button"
          onClick={() => {
            logTelemetry("MOBILE_NAV: FEED");
            onNavChange("all-tickets");
          }}
          className={cn(
            "flex flex-col items-center justify-center min-h-[44px] py-1 px-1 rounded-sm border transition-[background-color,border-color,color] text-[10px]",
            activeNav === "all-tickets" && !isDrawerOpen
              ? "bg-primary/15 border-primary text-primary font-bold shadow-[0_0_8px_rgba(245,169,127,0.15)]"
              : "border-transparent text-muted-foreground hover:text-foreground hover:border-border/50",
          )}
        >
          <HudTicket className="size-4 mb-0.5" />
          <span>{t("nav.allTickets")}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            logTelemetry("MOBILE_NAV: NEW");
            onNavChange("new-ticket");
          }}
          className={cn(
            "flex flex-col items-center justify-center min-h-[44px] py-1 px-1 rounded-sm border transition-[background-color,border-color,color] text-[10px]",
            activeNav === "new-ticket" && !isDrawerOpen
              ? "bg-primary/15 border-primary text-primary font-bold shadow-[0_0_8px_rgba(245,169,127,0.15)]"
              : "border-transparent text-muted-foreground hover:text-foreground hover:border-border/50",
          )}
        >
          <HudPlus className="size-4 mb-0.5" />
          <span>{t("nav.newTicket")}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            logTelemetry("MOBILE_NAV: MY_TICKETS");
            onNavChange("my-tickets");
          }}
          className={cn(
            "flex flex-col items-center justify-center min-h-[44px] py-1 px-1 rounded-sm border transition-[background-color,border-color,color] text-[10px]",
            activeNav === "my-tickets" && !isDrawerOpen
              ? "bg-primary/15 border-primary text-primary font-bold shadow-[0_0_8px_rgba(245,169,127,0.15)]"
              : "border-transparent text-muted-foreground hover:text-foreground hover:border-border/50",
          )}
        >
          <HudFolders className="size-4 mb-0.5" />
          <span>{t("nav.myTickets")}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            logTelemetry("MOBILE_NAV: MORE");
            onToggleDrawer();
          }}
          className={cn(
            "flex flex-col items-center justify-center min-h-[44px] py-1 px-1 rounded-sm border transition-[background-color,border-color,color] text-[10px]",
            isDrawerOpen ||
              [
                "categories",
                "moderation",
                "user-management",
                "archives",
                "notifications",
                "about-us",
                "legal-notice",
              ].includes(activeNav)
              ? "bg-primary/20 border-primary text-primary font-bold shadow-[0_0_8px_rgba(245,169,127,0.2)]"
              : "border-transparent text-muted-foreground hover:text-foreground hover:border-border/50",
          )}
        >
          <HudTerminal className="size-4 mb-0.5" />
          <span>[MORE]</span>
        </button>
      </div>
    </div>
  );
});
