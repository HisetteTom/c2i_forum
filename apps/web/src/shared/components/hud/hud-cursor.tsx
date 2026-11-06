import { useEffect, useRef, useState } from "react";
import "./hud-cursor.css";

interface CursorTrackerState {
  x: number;
  y: number;
  isWorking: boolean;
}

export function HudCursor() {
  const [enabled, setEnabled] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);

  const pos = useRef<CursorTrackerState>({
    x: -100,
    y: -100,
    isWorking: false,
  });

  const animFrameId = useRef<number | null>(null);

  useEffect(() => {
    // Only enable on desktop pointer-fine devices
    const hoverMedia = window.matchMedia("(hover: hover) and (pointer: fine)");

    const checkSupport = () => {
      setEnabled(hoverMedia.matches);
    };

    checkSupport();

    const onHoverChange = (e: MediaQueryListEvent) => setEnabled(e.matches);
    hoverMedia.addEventListener("change", onHoverChange);

    return () => {
      hoverMedia.removeEventListener("change", onHoverChange);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const detectWorkingState = (target: EventTarget | null): boolean => {
      if (!target || !(target instanceof Element)) return false;
      return Boolean(
        target.closest("[data-loading='true']") ||
        target.closest(".is-loading") ||
        target.closest("[data-cursor='working']") ||
        target.closest("[aria-busy='true']"),
      );
    };

    let lastWorking = false;

    // Draw only when the pointer actually moved. The previous version ran a
    // requestAnimationFrame loop forever (style writes every frame while idle).
    const render = () => {
      animFrameId.current = null;
      const state = pos.current;
      const el = overlayRef.current;
      if (!el) return;

      el.style.setProperty("--cursor-x", `${state.x}px`);
      el.style.setProperty("--cursor-y", `${state.y}px`);

      if (state.isWorking !== lastWorking) {
        lastWorking = state.isWorking;
        el.className = `win11-spinner-overlay-container ${state.isWorking ? "cursor-working" : ""}`;
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      pos.current.x = e.clientX;
      pos.current.y = e.clientY;
      pos.current.isWorking = detectWorkingState(e.target);
      if (animFrameId.current === null) animFrameId.current = requestAnimationFrame(render);
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (animFrameId.current !== null) {
        cancelAnimationFrame(animFrameId.current);
      }
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div ref={overlayRef} className="win11-spinner-overlay-container" aria-hidden="true">
      {/* Working Donut Spinner Ring Overlay */}
      <div className="win11-spinner-overlay">
        <svg
          viewBox="0 0 20 20"
          className="win11-spinner-arc"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle
            cx="10"
            cy="10"
            r="7"
            stroke="rgba(110, 115, 141, 0.3)"
            strokeWidth="2.4"
            fill="none"
          />
          <circle
            cx="10"
            cy="10"
            r="7"
            stroke="#f5a97f"
            strokeWidth="2.4"
            strokeDasharray="24 18"
            strokeLinecap="round"
            fill="none"
          />
          <circle
            cx="10"
            cy="10"
            r="7"
            stroke="#8aadf4"
            strokeWidth="2.4"
            strokeDasharray="9 33"
            strokeDashoffset="14"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      </div>
    </div>
  );
}

export default HudCursor;
