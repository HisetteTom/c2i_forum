import { cn } from "@c2i_forum/ui/lib/utils";

interface StatusBadgeProps {
  status: string;
  label?: string;
  className?: string;
  size?: "sm" | "md";
}

const statusVariants = {
  OPEN: {
    labelColor: "text-primary",
    accentBg: "bg-primary",
    underline: "border-b-primary/60",
  },
  IN_PROGRESS: {
    labelColor: "text-[#b7bdf8]",
    accentBg: "bg-[#b7bdf8]",
    underline: "border-b-[#b7bdf8]/60",
  },
  RESOLVED: {
    labelColor: "text-[#a6da95]",
    accentBg: "bg-[#a6da95]",
    underline: "border-b-[#a6da95]/60",
  },
  CLOSED: {
    labelColor: "text-[#8087a2]",
    accentBg: "bg-[#8087a2]",
    underline: "border-b-[#8087a2]/40",
  },
} as const satisfies Record<string, { labelColor: string; accentBg: string; underline: string }>;

export function StatusBadge({ status, label, className, size = "sm" }: StatusBadgeProps) {
  // SAFETY: in operator confirms status is a valid key of statusVariants.
  const variant =
    status in statusVariants
      ? statusVariants[status as keyof typeof statusVariants]
      : statusVariants.OPEN;
  const display = label ?? status;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-mono font-bold uppercase tracking-wider select-none shrink-0",
        size === "md" ? "text-[11px]" : "text-[10px]",
        className,
      )}
    >
      <span className="text-muted-foreground/50 text-[9px] font-normal tracking-tight">
        STATUS:
      </span>
      <span
        className={cn(
          "border-b transition-colors duration-150 pb-px font-semibold",
          variant.labelColor,
          variant.underline,
        )}
      >
        {display}
      </span>
    </span>
  );
}
