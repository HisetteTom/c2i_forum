import { useState, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Compass, Terminal } from "lucide-react";
import { buttonVariants } from "@c2i_forum/ui/components/button";
import { cn } from "@c2i_forum/ui/lib/utils";

import DecryptedText from "@/shared/components/hud/decrypted-text";

export function NotFoundPage() {
  const [flicker, setFlicker] = useState(false);
  const [jitter, setJitter] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const jitterInterval = setInterval(() => {
      setJitter({
        x: (Math.random() - 0.5) * 5,
        y: (Math.random() - 0.5) * 3,
      });
      // Random subtle CRT flicker
      if (Math.random() > 0.88) {
        setFlicker(true);
        setTimeout(() => setFlicker(false), 60 + Math.random() * 80);
      }
    }, 90);

    return () => clearInterval(jitterInterval);
  }, []);

  return (
    <div className="relative w-full h-full min-h-[calc(100vh-4rem)] flex flex-col justify-between items-center p-4 sm:p-6 lg:p-8 font-mono overflow-hidden select-none">
      {/* 1. Full-Screen CRT Scanlines Overlay */}
      <div className="absolute inset-0 pointer-events-none z-20 opacity-[0.22] bg-[linear-gradient(to_bottom,transparent_50%,rgba(0,0,0,0.95)_51%)] bg-[size:100%_4px]" />

      {/* 2. CRT Radial Vignette & Curvature Shadow */}
      <div className="absolute inset-0 pointer-events-none z-20 bg-[radial-gradient(ellipse_at_center,transparent_60%,rgba(18,19,30,0.85)_100%)] shadow-[inset_0_0_100px_rgba(0,0,0,0.9)]" />

      {/* 3. Rolling CRT V-Hold Sync Bar */}
      <div className="absolute inset-x-0 h-48 pointer-events-none z-20 animate-crt-scan-periodic">
        <div className="w-full h-full bg-gradient-to-b from-transparent via-[#f5a97f]/15 via-45% via-[#f5a97f]/20 to-transparent" />
      </div>

      {/* Empty spacer for flex alignment */}
      <div className="h-4" />

      {/* 4. Centerpiece: Massive CRT Chromatic Glitch 404 Hero */}
      <div
        className={`relative z-10 w-full max-w-4xl flex flex-col items-center justify-center my-auto text-center transition-opacity duration-75 ${
          flicker ? "opacity-40" : "opacity-100"
        }`}
      >
        {/* Massive Typographic Glitch 404 */}
        <div className="relative py-4 px-8 my-2">
          {/* Cyan RGB Split */}
          <div
            className="absolute inset-0 flex items-center justify-center text-[130px] sm:text-[190px] lg:text-[240px] font-black tracking-tighter text-[#8bd5ca] opacity-70 pointer-events-none"
            style={{
              transform: `translate(${jitter.x * 2.2 + 3}px, ${-jitter.y * 1.5}px)`,
              textShadow: "0 0 30px #8bd5ca",
            }}
          >
            404
          </div>

          {/* Red/Maroon RGB Split */}
          <div
            className="absolute inset-0 flex items-center justify-center text-[130px] sm:text-[190px] lg:text-[240px] font-black tracking-tighter text-[#ed8796] opacity-70 pointer-events-none"
            style={{
              transform: `translate(${-jitter.x * 2.2 - 3}px, ${jitter.y * 1.5}px)`,
              textShadow: "0 0 30px #ed8796",
            }}
          >
            404
          </div>

          {/* Foreground Phosphor Peach Layer */}
          <div
            className="relative flex items-center justify-center text-[130px] sm:text-[190px] lg:text-[240px] font-black tracking-tighter text-[#f5a97f]"
            style={{
              transform: `translate(${jitter.x * 0.6}px, ${jitter.y * 0.6}px)`,
              textShadow: "0 0 45px rgba(245, 169, 127, 0.6), 0 0 10px #f5a97f",
            }}
          >
            404
          </div>
        </div>

        {/* Subtitle */}
        <div className="space-y-3 max-w-md">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground flex items-center justify-center gap-2">
            <Terminal className="size-5 text-primary" />
            <DecryptedText text="PAGE NOT FOUND" speed={25} maxIterations={14} />
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            The page you are looking for does not exist or has been moved.
          </p>

          {/* Action CTAs */}
          <div className="flex flex-col sm:flex-row gap-3 pt-4 justify-center">
            <Link
              to="/"
              className={cn(
                buttonVariants({ variant: "default" }),
                "bg-primary text-primary-foreground font-mono text-xs uppercase tracking-wider h-10 px-6 border border-primary/40 hover:bg-primary/90 shadow-[0_0_20px_rgba(245,169,127,0.35)] transition-all flex items-center justify-center gap-2 font-bold",
              )}
            >
              <ArrowLeft className="size-4" />
              RETURN TO HOME
            </Link>

            <Link
              to="/dashboard"
              search={{ nav: "all-tickets" }}
              className={cn(
                buttonVariants({ variant: "outline" }),
                "border-border bg-card/60 hover:bg-card hover:text-foreground font-mono text-xs uppercase tracking-wider h-10 px-6 transition-all flex items-center justify-center gap-2",
              )}
            >
              <Compass className="size-4 text-primary" />
              EXPLORE FORUM
            </Link>
          </div>
        </div>
      </div>

      {/* Bottom CRT Telemetry Status */}
      <div className="relative z-30 flex items-center justify-between w-full max-w-4xl text-[10px] text-muted-foreground/60 font-mono tracking-widest uppercase border-t border-border/30 pt-3">
        <span>CRT_FREQ: 60.00 Hz // NTSC</span>
        <span>RGB_CONVERGENCE: -4.04%</span>
        <span>H-SYNC: UNLOCKED</span>
      </div>
    </div>
  );
}

export default NotFoundPage;
