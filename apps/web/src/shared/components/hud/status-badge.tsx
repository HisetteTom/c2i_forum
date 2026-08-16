import { cn } from "@c2i_forum/ui/lib/utils";

interface StatusBadgeProps {
  status: string;
  label?: string;
  className?: string;
}

const statusVariants = {
  OPEN: "text-primary border-primary/40 bg-primary/10 shadow-[0_0_8px_rgba(245,169,127,0.12)]",
  IN_PROGRESS:
    "text-[#b7bdf8] border-[#b7bdf8]/40 bg-[#b7bdf8]/10 shadow-[0_0_8px_rgba(183,189,248,0.12)]",
  RESOLVED:
    "text-[#a6da95] border-[#a6da95]/40 bg-[#a6da95]/10 shadow-[0_0_8px_rgba(166,218,149,0.12)]",
  CLOSED: "text-[#8087a2] border-[#8087a2]/40 bg-[#8087a2]/10",
} as const satisfies Record<string, string>;

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  // SAFETY: in operator confirms status is a valid key of statusVariants.
  const variant =
    status in statusVariants
      ? statusVariants[status as keyof typeof statusVariants]
      : statusVariants.OPEN;
  const display = label ?? status;

  return (
    <span
      className={cn(
        "inline-flex items-center px-1.5 py-0.5 rounded-xs text-[9.5px] font-mono font-bold border transition-[background-color,border-color,color,box-shadow] duration-200 uppercase tracking-wide shrink-0 select-none status-badge-morph",
        variant,
        className,
      )}
    >
      [{display}]
    </span>
  );
}
