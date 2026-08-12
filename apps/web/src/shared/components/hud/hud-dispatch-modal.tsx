import { HudSend } from "./hud-icons";

interface HudDispatchModalProps {
  isOpen: boolean;
  stage: number; // 1, 2, 3
  progress: number; // 0..100
}

export function HudDispatchModal({ isOpen, stage, progress }: HudDispatchModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in transition-opacity duration-300">
      <div className="relative w-full max-w-md bg-card border border-primary/60 rounded-lg p-6 font-mono space-y-5 animate-in zoom-in-95 transition-[opacity,transform] duration-200 overflow-hidden">
        {/* HUD Header */}
        <div className="flex items-center justify-between border-b border-border/50 pb-3">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-primary" />
            <span className="text-xs font-bold text-primary tracking-widest uppercase">
              // SYSTEM_DISPATCH_PROTOCOL
            </span>
          </div>
          <span className="text-[10px] text-muted-foreground font-bold">
            STAGE 0{Math.min(stage, 3)}/03
          </span>
        </div>

        {/* 3-Stage Pipeline Cards - Clean flat HUD without glow */}
        <div className="grid grid-cols-3 gap-2 text-[10px]">
          <div
            className={`p-2.5 border rounded-xs text-center transition-[background-color,border-color,color,box-shadow,transform] duration-300 ${
              stage >= 1
                ? "border-primary bg-primary/20 text-primary font-bold"
                : "border-border/40 text-muted-foreground/60 bg-black/20"
            }`}
          >
            {stage > 1 ? "✓ 01. VALIDATE" : stage === 1 ? "● 01. VALIDATE" : "01. VALIDATE"}
          </div>

          <div
            className={`p-2.5 border rounded-xs text-center transition-[background-color,border-color,color,box-shadow,transform] duration-300 ${
              stage >= 2
                ? "border-primary bg-primary/20 text-primary font-bold"
                : "border-border/40 text-muted-foreground/60 bg-black/20"
            }`}
          >
            {stage > 2 ? "✓ 02. ENCRYPT" : stage === 2 ? "● 02. ENCRYPT" : "02. ENCRYPT"}
          </div>

          <div
            className={`p-2.5 border rounded-xs text-center transition-[background-color,border-color,color,box-shadow,transform] duration-300 ${
              stage >= 3
                ? "border-[#a6da95] bg-[#a6da95]/20 text-[#a6da95] font-bold"
                : "border-border/40 text-muted-foreground/60 bg-black/20"
            }`}
          >
            {stage >= 3 ? "✓ 03. DISPATCH" : "03. DISPATCH"}
          </div>
        </div>

        {/* Progress Bar & Percentage Readout */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 text-foreground font-bold">
              <HudSend className="size-3.5 text-primary" />
              {stage >= 3 ? (
                <span className="text-[#a6da95]">TRANSMISSION_COMPLETE</span>
              ) : (
                <span>DISPATCHING_PAYLOAD...</span>
              )}
            </span>
            <span className="font-bold text-primary tabular-nums">{progress}%</span>
          </div>

          {/* Clean Progress fill track */}
          <div className="h-2 w-full bg-black/50 border border-border/60 rounded-full overflow-hidden p-0.5">
            <div
              className="h-full w-full bg-primary rounded-full origin-left transition-transform duration-100 ease-out"
              style={{ transform: `scaleX(${progress / 100})` }}
            />
          </div>
        </div>

        {/* Corner Cyberpunk Crosshairs */}
        <div className="absolute top-1 left-1 size-2 border-t-2 border-l-2 border-primary/70" />
        <div className="absolute top-1 right-1 size-2 border-t-2 border-r-2 border-primary/70" />
        <div className="absolute bottom-1 left-1 size-2 border-b-2 border-l-2 border-primary/70" />
        <div className="absolute bottom-1 right-1 size-2 border-b-2 border-r-2 border-primary/70" />
      </div>
    </div>
  );
}
