import { useEffect, useRef, useState } from "react";
import "./hud-cursor.css";

type CursorMode =
  | "idle"
  | "pointer"
  | "working"
  | "text"
  | "danger"
  | "success"
  | "help"
  | "disabled"
  | "move"
  | "horz"
  | "vert"
  | "precision";

interface CursorTrackerState {
  x: number;
  y: number;
  isHoveringWindow: boolean;
  mode: CursorMode;
  isClicking: boolean;
}

const CURSOR_IMAGES = {
  idle: "/cursors/win11-pointer-peach.png",
  pointer: "/cursors/win11-link-peach.png",
  working: "/cursors/win11-pointer-peach.png",
  danger: "/cursors/win11-link-danger.png",
  success: "/cursors/win11-link-success.png",
  text: "/cursors/win11-beam-peach.png",
  help: "/cursors/win11-help-peach.png",
  disabled: "/cursors/win11-unavailable.png",
  move: "/cursors/win11-move-peach.png",
  horz: "/cursors/win11-horz-peach.png",
  vert: "/cursors/win11-vert-peach.png",
  precision: "/cursors/win11-precision-peach.png",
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

      // Disabled / Unavailable state
      if (
        target.closest(":disabled") ||
        target.closest("[aria-disabled='true']") ||
        target.closest(".cursor-not-allowed") ||
        target.closest("[data-cursor='disabled']")
      ) {
        return "disabled";
      }

      // Working / Loading state
      if (
        target.closest("[data-loading='true']") ||
        target.closest(".is-loading") ||
        target.closest("[data-cursor='working']") ||
        target.closest("[aria-busy='true']")
      ) {
        return "working";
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

      // Help / Info / Tooltip
      if (
        target.closest("[data-cursor='help']") ||
        target.closest("[data-help]") ||
        target.closest("[role='tooltip']") ||
        target.closest(".help-trigger")
      ) {
        return "help";
      }

      // Resize and Move
      if (
        target.closest("[data-cursor='move']") ||
        target.closest(".cursor-move") ||
        target.closest(".cursor-grab") ||
        target.closest("[draggable='true']")
      ) {
        return "move";
      }

      if (
        target.closest(".cursor-ew-resize") ||
        target.closest(".cursor-col-resize") ||
        target.closest("[data-cursor='horz']")
      ) {
        return "horz";
      }

      if (
        target.closest(".cursor-ns-resize") ||
        target.closest(".cursor-row-resize") ||
        target.closest("[data-cursor='vert']")
      ) {
        return "vert";
      }

      // Precision crosshair (Color pickers, canvas)
      if (target.closest("[data-cursor='precision']") || target.closest(".cursor-crosshair")) {
        return "precision";
      }

      // Text input fields, textarea, and editor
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

      // Interactive clickable elements (Pointing Hand)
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
      {/* Windows 11 Concept Dark Cursor Image */}
      <img
        ref={imgRef}
        src={CURSOR_IMAGES.idle}
        alt=""
        className="win11-cursor-img"
        draggable={false}
      />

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
