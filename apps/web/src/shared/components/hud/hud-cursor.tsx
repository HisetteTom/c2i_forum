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

    const detectWorkingState = (target: Element | null): boolean => {
      if (!target) return false;
      return Boolean(
        target.closest("[data-loading='true']") ||
        target.closest(".is-loading") ||
        target.closest("[data-cursor='working']") ||
        target.closest("[aria-busy='true']"),
      );
    };

    const handleMouseMove = (e: MouseEvent) => {
      pos.current.x = e.clientX;
      pos.current.y = e.clientY;

      // SAFETY: MouseEvent target in browser DOM is either an Element or null.
      const targetElement = e.target as Element | null;
      pos.current.isWorking = detectWorkingState(targetElement);
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });

    let lastWorking = false;

    const renderLoop = () => {
      const state = pos.current;
      const el = overlayRef.current;

      if (el) {
        el.style.setProperty("--cursor-x", `${state.x}px`);
        el.style.setProperty("--cursor-y", `${state.y}px`);

        if (state.isWorking !== lastWorking) {
          lastWorking = state.isWorking;
          el.className = `win11-spinner-overlay-container ${
            state.isWorking ? "cursor-working" : ""
          }`;
        }
      }

      animFrameId.current = requestAnimationFrame(renderLoop);
    };

    animFrameId.current = requestAnimationFrame(renderLoop);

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
