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

const CURSOR_IMAGES = {
  idle: "/cursors/win11-pointer-peach.png",
  pointer: "/cursors/win11-pointer-peach.png",
  danger: "/cursors/win11-pointer-danger.png",
  success: "/cursors/win11-pointer-success.png",
  text: "/cursors/beam-peach.png",
  disabled: "/cursors/unavailable-peach.png",
} as const satisfies Record<CursorMode, string>;

export function HudCursor() {
  const [enabled, setEnabled] = useState(false);
  const cursorRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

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
    // Preload cursor assets for instant zero-flicker transitions
    Object.values(CURSOR_IMAGES).forEach((src) => {
      const img = new Image();
      img.src = src;
    });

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
      const img = imgRef.current;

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

            el.className = `win11-cursor-wrapper cursor-${state.mode} ${
              state.isClicking ? "cursor-clicking" : ""
            }`;

            if (img && img.src !== CURSOR_IMAGES[state.mode]) {
              img.src = CURSOR_IMAGES[state.mode];
            }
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
    <div ref={cursorRef} className="win11-cursor-wrapper cursor-idle" aria-hidden="true">
      {/* Authentic Windows 11 Concept Dark Cursor Image */}
      <img
        ref={imgRef}
        src={CURSOR_IMAGES.idle}
        alt=""
        className="win11-cursor-img"
        draggable={false}
      />

      {/* 2nd Cursor Element: Rotating Segmented Donut Spinner Ring on Hover */}
      <div className="win11-spinner-overlay">
        <svg
          viewBox="0 0 20 20"
          className="win11-spinner-arc"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Background Track */}
          <circle
            cx="10"
            cy="10"
            r="7"
            stroke="rgba(110, 115, 141, 0.3)"
            strokeWidth="2.4"
            fill="none"
          />
          {/* Rotating Peach & Lavender Segments */}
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
