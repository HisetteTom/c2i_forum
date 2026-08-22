import { useEffect, useRef, useState } from "react";
import "./hud-cursor.css";

type CursorMode = "idle" | "pointer" | "text" | "danger" | "success" | "disabled";

interface CursorTrackerState {
  x: number;
  y: number;
  isHoveringWindow: boolean;
  mode: CursorMode;
  isClicking: boolean;
}

export function HudCursor() {
  const [enabled, setEnabled] = useState(false);
  const cursorRef = useRef<HTMLDivElement>(null);

  // Position and state tracking (0 React re-renders during motion)
  const pos = useRef<CursorTrackerState>({
    x: -100,
    y: -100,
    isHoveringWindow: false,
    mode: "idle",
    isClicking: false,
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
      document.documentElement.classList.remove("hud-cursor-active");
      document.body.classList.remove("hud-cursor-active");
    };
  }, []);

  useEffect(() => {
    const htmlEl = document.documentElement;
    const bodyEl = document.body;

    if (!enabled) {
      htmlEl.classList.remove("hud-cursor-active");
      bodyEl.classList.remove("hud-cursor-active");
      return;
    }

    htmlEl.classList.add("hud-cursor-active");
    bodyEl.classList.add("hud-cursor-active");

    const detectCursorMode = (target: Element | null): CursorMode => {
      if (!target) return "idle";

      // Disabled state
      if (
        target.closest(":disabled") ||
        target.closest("[aria-disabled='true']") ||
        target.closest(".cursor-not-allowed")
      ) {
        return "disabled";
      }

      // Destructive / Danger actions
      if (
        target.closest("[data-cursor='danger']") ||
        target.closest(".hold-delete-button") ||
        target.closest(".text-destructive") ||
        target.closest(".bg-destructive") ||
        target.closest("[data-destructive]")
      ) {
        return "danger";
      }

      // Success / Solved actions
      if (
        target.closest("[data-cursor='success']") ||
        target.closest("[data-solution]") ||
        target.closest(".text-[#a6da95]")
      ) {
        return "success";
      }

      // Text input fields and editor
      if (
        target.closest(
          "input:not([type='submit']):not([type='button']):not([type='checkbox']):not([type='radio'])",
        ) ||
        target.closest("textarea") ||
        target.closest(".tiptap") ||
        target.closest("[contenteditable='true']")
      ) {
        return "text";
      }

      // Interactive clickable elements
      if (
        target.closest("a") ||
        target.closest("button") ||
        target.closest("[role='button']") ||
        target.closest("[role='tab']") ||
        target.closest("[role='menuitem']") ||
        target.closest(".cursor-pointer") ||
        target.closest("summary") ||
        target.closest("select") ||
        target.closest("[data-cursor='pointer']") ||
        target.closest("[data-cursor='interactive']")
      ) {
        return "pointer";
      }

      return "idle";
    };

    const handleMouseMove = (e: MouseEvent) => {
      pos.current.x = e.clientX;
      pos.current.y = e.clientY;

      if (!pos.current.isHoveringWindow) {
        pos.current.isHoveringWindow = true;
      }

      htmlEl.classList.add("hud-cursor-active");
      bodyEl.classList.add("hud-cursor-active");

      // SAFETY: MouseEvent target in browser DOM is either an Element or null.
      const targetElement = e.target as Element | null;
      pos.current.mode = detectCursorMode(targetElement);
    };

    const handleMouseDown = () => {
      pos.current.isClicking = true;
    };

    const handleMouseUp = () => {
      pos.current.isClicking = false;
    };

    const handleMouseLeave = () => {
      pos.current.isHoveringWindow = false;
      htmlEl.classList.remove("hud-cursor-active");
      bodyEl.classList.remove("hud-cursor-active");
    };

    const handleMouseEnter = (e: MouseEvent) => {
      pos.current.isHoveringWindow = true;
      pos.current.x = e.clientX;
      pos.current.y = e.clientY;
      htmlEl.classList.add("hud-cursor-active");
      bodyEl.classList.add("hud-cursor-active");
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    window.addEventListener("mousedown", handleMouseDown, { passive: true });
    window.addEventListener("mouseup", handleMouseUp, { passive: true });
    document.addEventListener("mouseleave", handleMouseLeave);
    document.addEventListener("mouseenter", handleMouseEnter);

    let lastRenderedMode: CursorMode = "idle";
    let lastRenderedClicking = false;

    const renderLoop = () => {
      const state = pos.current;
      const el = cursorRef.current;

      if (el) {
        if (!state.isHoveringWindow) {
          el.style.opacity = "0";
        } else {
          el.style.opacity = "1";
          el.style.setProperty("--cursor-x", `${state.x}px`);
          el.style.setProperty("--cursor-y", `${state.y}px`);

          if (state.mode !== lastRenderedMode || state.isClicking !== lastRenderedClicking) {
            lastRenderedMode = state.mode;
            lastRenderedClicking = state.isClicking;

            el.className = `win11-cursor-container cursor-${state.mode} ${
              state.isClicking ? "cursor-clicking" : ""
            }`;
          }
        }
      }

      animFrameId.current = requestAnimationFrame(renderLoop);
    };

    animFrameId.current = requestAnimationFrame(renderLoop);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mouseup", handleMouseUp);
      document.removeEventListener("mouseleave", handleMouseLeave);
      document.removeEventListener("mouseenter", handleMouseEnter);
      if (animFrameId.current !== null) {
        cancelAnimationFrame(animFrameId.current);
      }
      htmlEl.classList.remove("hud-cursor-active");
      bodyEl.classList.remove("hud-cursor-active");
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div ref={cursorRef} className="win11-cursor-container cursor-idle" aria-hidden="true">
      {/* Windows 11 Concept Dark Cursor Vector SVG */}
      <svg
        className="win11-cursor-svg"
        viewBox="0 0 34 34"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Exact Smooth Aerodynamic Arrow Body - No middle line, smooth uninterrupted contour */}
        <path
          d="M 2.5 2.5 L 2.5 22.5 C 2.5 23.3 3.5 23.7 4.1 23.1 L 7.8 19.4 C 9.2 18.0 10.4 17.4 12.2 17.1 L 16.8 14.8 C 17.6 14.4 17.6 13.3 16.8 12.9 L 3.5 2.1 C 3.1 1.7 2.5 2.0 2.5 2.5 Z"
          className="win11-cursor-body win11-cursor-stroke"
        />

        {/* 2nd Cursor Element: Rotating Segmented Donut Spinner Ring (on hover) */}
        <g className="win11-spinner-group">
          {/* Background Ring Track */}
          <circle
            cx="22"
            cy="10"
            r="6"
            stroke="rgba(110, 115, 141, 0.25)"
            strokeWidth="2.2"
            fill="none"
          />
          {/* Animated Glowing Segmented Arc in Peach & Lavender */}
          <g className="win11-spinner-ring">
            <circle
              cx="22"
              cy="10"
              r="6"
              stroke="#f5a97f"
              strokeWidth="2.2"
              strokeDasharray="22 16"
              strokeLinecap="round"
              fill="none"
            />
            <circle
              cx="22"
              cy="10"
              r="6"
              stroke="#8aadf4"
              strokeWidth="2.2"
              strokeDasharray="8 30"
              strokeDashoffset="14"
              strokeLinecap="round"
              fill="none"
            />
          </g>
        </g>
      </svg>
    </div>
  );
}

export default HudCursor;
