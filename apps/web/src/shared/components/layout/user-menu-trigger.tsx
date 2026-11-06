import { cn } from "@c2i_forum/ui/lib/utils";
import { HudUser } from "@/shared/components/hud/hud-icons";
import { ChevronDown } from "lucide-react";

// Shared by the static placeholder (entry bundle) and the real base-ui
// trigger (lazy chunk) so the swap is pixel-identical.
export const userMenuTriggerClassName = cn(
  "group relative inline-flex items-center justify-between gap-1.5 sm:gap-2 h-8 px-2 sm:h-9 sm:px-3 rounded-md border font-sans text-xs font-medium cursor-pointer select-none transition-[color,background-color,border-color,transform] duration-200 ease-out outline-none active:scale-[0.97] active:translate-y-px",
  "bg-card border-border/70 hover:border-primary/50 hover:bg-muted/20 text-foreground",
);

export function UserMenuTriggerContent({ name }: { name: string }) {
  return (
    <>
      <div className="flex items-center gap-1.5 sm:gap-2 max-w-[80px] sm:max-w-[200px] min-w-0">
        <HudUser className="size-3.5 text-primary/80 shrink-0" />
        <span className="truncate">{name}</span>
      </div>
      <ChevronDown className="size-3.5 text-muted-foreground group-hover:text-foreground transition-transform duration-250 ease-[cubic-bezier(0.175,0.885,0.32,1.5)] group-data-popup-open:rotate-180 group-aria-expanded:rotate-180 shrink-0 ml-0.5 sm:ml-1" />
    </>
  );
}
