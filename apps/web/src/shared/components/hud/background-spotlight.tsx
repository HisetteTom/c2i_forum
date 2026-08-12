import { useEffect, useRef, useState } from "react";

export function BackgroundSpotlight() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isHovering, setIsHovering] = useState(false);

  useEffect(() => {
    let animationFrame: number | null = null;
    let latestEvent: MouseEvent | null = null;
    const handleMouseMove = (event: MouseEvent) => {
      latestEvent = event;
      if (animationFrame !== null) return;
      animationFrame = requestAnimationFrame(() => {
        animationFrame = null;
        const container = containerRef.current;
        if (!container || !latestEvent) return;
        const rect = container.getBoundingClientRect();
        container.style.setProperty("--spotlight-x", `${latestEvent.clientX - rect.left}px`);
        container.style.setProperty("--spotlight-y", `${latestEvent.clientY - rect.top}px`);
      });
      setIsHovering(true);
    };

    window.addEventListener("mousemove", handleMouseMove);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (animationFrame !== null) cancelAnimationFrame(animationFrame);
    };
  }, []);

  return (
    <div ref={containerRef} className="absolute inset-0 pointer-events-none z-0 overflow-hidden">
      {/* 1. Cyberpunk HUD Grid Overlay */}
      <div className="absolute inset-0 opacity-[0.18] bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:24px_24px]" />

      {/* 2. Appica Cursor-Following Ambient Peach Spotlight Glow - Perfectly Centered */}
      <div
        className="absolute inset-0 transition-opacity duration-300 ease-out"
        style={{
          opacity: isHovering ? 1 : 0,
          background:
            "radial-gradient(240px circle at var(--spotlight-x, -1000px) var(--spotlight-y, -1000px), rgba(245, 169, 127, 0.08), transparent 70%)",
        }}
      />
    </div>
  );
}
