import { useState, type ReactNode } from "react";

import BorderGlow from "@/shared/components/hud/BorderGlow";
import DecryptedText from "@/shared/components/hud/decrypted-text";
import { C2ILogo } from "@/shared/components/layout/c2i-logo";

const statusDelayClasses = ["delay-hud-1", "delay-hud-2", "delay-hud-3", "delay-hud-4"];

type AuthStatusLine = {
  id: string;
  text: ReactNode;
  className: string;
  pulse?: boolean;
};

type AuthHandoffProps = {
  children: ReactNode;
  isExiting: boolean;
};

export function useAuthHandoff() {
  const [stage, setStage] = useState<"form" | "granted">("form");
  const [isExiting, setIsExiting] = useState(false);

  const complete = (onNavigate: () => void) => {
    setStage("granted");
    window.setTimeout(() => setIsExiting(true), 1350);
    window.setTimeout(() => {
      // SAFETY: Modern browsers implement document.startViewTransition for page transitions.
      const documentWithViewTransition = document as Document & {
        startViewTransition?: (callback: () => void) => void;
      };

      if (documentWithViewTransition.startViewTransition) {
        documentWithViewTransition.startViewTransition(onNavigate);
      } else {
        onNavigate();
      }
    }, 1850);
  };

  return { stage, isExiting, complete };
}

export function AuthHudShell({ children, isExiting }: AuthHandoffProps) {
  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center p-6 font-mono overflow-hidden">
      <div className="absolute inset-0 pointer-events-none opacity-[0.15] bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:16px_16px]" />

      {isExiting && (
        <div className="fixed inset-x-0 h-1 bg-[#f5a97f] shadow-[0_0_25px_#f5a97f,0_0_50px_#f5a97f] pointer-events-none animate-hud-scan-sweep z-50" />
      )}

      <BorderGlow
        className={`relative z-10 w-full max-w-md ${isExiting ? "animate-hud-zoom-blur" : ""}`}
        edgeSensitivity={25}
        glowColor="21 86 73"
        backgroundColor="#1e2030"
        borderRadius={8}
        glowRadius={35}
        glowIntensity={1.2}
        coneSpread={28}
        animated={true}
        colors={["#f5a97f", "#c6a0f6", "#7dc4e4"]}
      >
        {children}
      </BorderGlow>
    </div>
  );
}

export function AuthHudPanel({
  children,
  granted = false,
}: {
  children: ReactNode;
  granted?: boolean;
}) {
  return (
    <div
      className={`relative p-6 rounded overflow-hidden ${
        granted ? "bg-card/60 backdrop-blur-md text-center" : "bg-card/40 backdrop-blur-sm"
      }`}
    >
      <HudCrosshairs granted={granted} />
      {children}
    </div>
  );
}

export function AuthGrantedPanel({
  lines,
  subtitle,
}: {
  lines: AuthStatusLine[];
  subtitle: string;
}) {
  return (
    <AuthHudPanel granted>
      <div className="flex justify-center mb-5 animate-hud-line">
        <C2ILogo />
      </div>

      <div className="mb-5">
        <h2 className="text-sm font-bold tracking-widest text-primary">
          <DecryptedText text="[ ACCESS GRANTED ]" speed={30} maxIterations={12} />
        </h2>
        <span className="text-[9px] text-muted-foreground/70 block mt-1 opacity-0 animate-hud-line delay-hud-1">
          {subtitle}
        </span>
      </div>

      <div
        className="space-y-2 text-left text-[10px] bg-black/50 p-3.5 rounded border border-border/40 font-mono"
        role="status"
        aria-live="polite"
      >
        {lines.slice(0, statusDelayClasses.length).map((line, index) => (
          <p
            key={line.id}
            className={`opacity-0 animate-hud-line ${statusDelayClasses[index]} ${line.className} flex items-center gap-1.5`}
          >
            <span className="text-primary font-bold">&gt;</span>
            <span className={line.pulse ? "animate-pulse" : ""}>{line.text}</span>
          </p>
        ))}
      </div>
    </AuthHudPanel>
  );
}

function HudCrosshairs({ granted }: { granted: boolean }) {
  const tone = granted ? "border-primary/80" : "border-primary/60";

  return (
    <>
      <div
        className={`absolute top-0 left-0 w-2.5 h-2.5 border-t border-l ${tone} pointer-events-none z-20`}
      />
      <div
        className={`absolute top-0 right-0 w-2.5 h-2.5 border-t border-r ${tone} pointer-events-none z-20`}
      />
      <div
        className={`absolute bottom-0 left-0 w-2.5 h-2.5 border-b border-l ${tone} pointer-events-none z-20`}
      />
      <div
        className={`absolute bottom-0 right-0 w-2.5 h-2.5 border-b border-r ${tone} pointer-events-none z-20`}
      />
    </>
  );
}
