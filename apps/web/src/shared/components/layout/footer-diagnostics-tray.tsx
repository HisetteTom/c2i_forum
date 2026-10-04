import { useState } from "react";
import { cn } from "@c2i_forum/ui/lib/utils";
import { useTelemetry } from "@/lib/telemetry";
import { useI18n } from "@/lib/i18n";
import { Activity, ChevronUp, Database, Wifi } from "lucide-react";

export function FooterDiagnosticsTray() {
  const { isOnline, dbConnected, latencyMs } = useTelemetry();
  const { language } = useI18n();
  const [isExpanded, setIsExpanded] = useState(false);

  const isFr = language === "fr";

  return (
    <div className="hidden md:block border-t border-border/40 bg-card/25 backdrop-blur-sm select-none z-20 shrink-0">
      {/* Expanded Diagnostics Drawer */}
      {isExpanded && (
        <div className="px-4 py-3 border-b border-border/30 bg-card/40 flex flex-wrap items-center justify-between gap-4 text-xs font-sans animate-in slide-in-from-bottom-2 duration-150">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <Wifi className={cn("size-3.5", isOnline ? "text-[#a6da95]" : "text-destructive")} />
              <span className="text-muted-foreground">
                {isFr ? "Passerelle HTTP" : "HTTP Gateway"}:
              </span>
              <span className="font-semibold text-foreground">
                {isOnline ? (isFr ? "Opérationnel" : "Operational") : "Offline"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Database
                className={cn("size-3.5", dbConnected ? "text-[#a6da95]" : "text-destructive")}
              />
              <span className="text-muted-foreground">
                {isFr ? "Base PostgreSQL" : "PostgreSQL Database"}:
              </span>
              <span className="font-semibold text-foreground">
                {dbConnected ? (isFr ? "Connectée" : "Connected") : "Disconnected"}
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <Activity className="size-3.5 text-[#7dc4e4]" />
              <span className="font-sans text-xs text-muted-foreground">
                {isFr ? "Latence RTT" : "RTT Latency"}:
              </span>
              <span className="font-semibold text-[#7dc4e4] tabular-nums">
                {latencyMs !== null ? `${latencyMs}ms` : "---"}
              </span>
            </div>
          </div>
          <div className="text-[11px] text-muted-foreground/60 font-mono">
            <span>C2I Platform v1.0.0</span>
          </div>
        </div>
      )}

      {/* Slim Persistent Status Bar */}
      <div className="h-7 px-3 flex items-center justify-between text-[11px] text-muted-foreground">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="flex items-center gap-1.5 hover:text-foreground transition-colors cursor-pointer"
            aria-expanded={isExpanded}
            title={isFr ? "Afficher les diagnostics" : "Toggle system diagnostics"}
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                isOnline ? "bg-[#a6da95]" : "bg-destructive animate-pulse",
              )}
            />
            <span className="font-sans font-medium">
              {isOnline ? (isFr ? "Système Opérationnel" : "System Operational") : "System Offline"}
            </span>
            <ChevronUp
              className={cn(
                "size-3 text-muted-foreground transition-transform duration-200",
                isExpanded ? "rotate-180" : "",
              )}
            />
          </button>

          <span className="text-border/50">•</span>

          <span className="flex items-center gap-1.5 font-sans">
            <span
              className={cn(
                "size-1.5 rounded-full",
                dbConnected ? "bg-[#a6da95]" : "bg-destructive",
              )}
            />
            <span>
              {dbConnected ? (isFr ? "Base connectée" : "DB Connected") : "DB Disconnected"}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[10.5px]">
          <span className="text-muted-foreground/70 font-sans">{isFr ? "Latence" : "Ping"}:</span>
          <span className="font-semibold text-[#7dc4e4] tabular-nums">
            {latencyMs !== null ? `${latencyMs}ms` : "---"}
          </span>
        </div>
      </div>
    </div>
  );
}
