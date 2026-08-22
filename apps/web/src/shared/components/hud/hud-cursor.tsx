import { useEffect, useRef, useState } from "react";
import "./hud-cursor.css";

type CursorMode = "idle" | "snapped" | "text" | "danger" | "success" | "disabled";

interface MagneticTargetData {
  mode: CursorMode;
  x: number;
  y: number;
  width: number;
  height: number;
  borderRadius: string;
}

interface CursorTrackerState {
  mouseX: number;
  mouseY: number;
  currentX: number;
  currentY: number;
  targetWidth: number;
  targetHeight: number;
  currentWidth: number;
  currentHeight: number;
  borderRadius: string;
  isHoveringWindow: boolean;
  mode: CursorMode;
  isClicking: boolean;
  hasReducedMotion: boolean;
}

export function HudCursor() {
  const [enabled, setEnabled] = useState(false);
  const cursorRef = useRef<HTMLDivElement>(null);

  // Mutable animation state (0 React re-renders during motion)
  const pos = useRef<CursorTrackerState>({
    mouseX: -100,
    mouseY: -100,
    currentX: -100,
    currentY: -100,
    targetWidth: 8,
    targetHeight: 8,
    currentWidth: 8,
    currentHeight: 8,
    borderRadius: "9999px",
    isHoveringWindow: false,
    mode: "idle",
    isClicking: false,
    hasReducedMotion: false,
  });

  const animFrameId = useRef<number | null>(null);

  useEffect(() => {
    // Only enable on desktop pointer-fine devices
    const hoverMedia = window.matchMedia("(hover: hover) and (pointer: fine)");
    const motionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");

    const checkSupport = () => {
      setEnabled(hoverMedia.matches);
      pos.current.hasReducedMotion = motionMedia.matches;
    };

    checkSupport();

    const onHoverChange = (e: MediaQueryListEvent) => setEnabled(e.matches);
    const onMotionChange = (e: MediaQueryListEvent) => {
      pos.current.hasReducedMotion = e.matches;
    };

    hoverMedia.addEventListener("change", onHoverChange);
    motionMedia.addEventListener("change", onMotionChange);

    return () => {
      hoverMedia.removeEventListener("change", onHoverChange);
      motionMedia.removeEventListener("change", onMotionChange);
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

    const detectMagneticTarget = (
      target: Element | null,
      clientX: number,
      clientY: number,
    ): MagneticTargetData => {
      if (!target) {
        return {
          mode: "idle",
          x: clientX,
          y: clientY,
          width: 8,
          height: 8,
          borderRadius: "9999px",
        };
      }

      // Disabled state
      if (
        target.closest(":disabled") ||
        target.closest("[aria-disabled='true']") ||
        target.closest(".cursor-not-allowed")
      ) {
        return {
          mode: "disabled",
          x: clientX,
          y: clientY,
          width: 14,
          height: 14,
          borderRadius: "9999px",
        };
      }

      // Destructive / Danger clickable elements
      const dangerEl = target.closest<HTMLElement>(
        "[data-cursor='danger'], .hold-delete-button, .text-destructive, .bg-destructive, [data-destructive]",
      );
      if (dangerEl) {
        const rect = dangerEl.getBoundingClientRect();
        // Magnetic pull toward element center
        const pullX = (clientX - (rect.left + rect.width / 2)) * 0.12;
        const pullY = (clientY - (rect.top + rect.height / 2)) * 0.12;
        const computed = window.getComputedStyle(dangerEl);
        return {
          mode: "danger",
          x: rect.left - 2 + pullX,
          y: rect.top - 2 + pullY,
          width: rect.width + 4,
          height: rect.height + 4,
          borderRadius: computed.borderRadius || "4px",
        };
      }

      // Success / Solution clickable elements
      const successEl = target.closest<HTMLElement>(
        "[data-cursor='success'], [data-solution], .text-[#a6da95]",
      );
      if (
        successEl &&
        (successEl.closest("button") ||
          successEl.closest("a") ||
          successEl.classList.contains("cursor-pointer"))
      ) {
        const rect = successEl.getBoundingClientRect();
        const pullX = (clientX - (rect.left + rect.width / 2)) * 0.12;
        const pullY = (clientY - (rect.top + rect.height / 2)) * 0.12;
        const computed = window.getComputedStyle(successEl);
        return {
          mode: "success",
          x: rect.left - 2 + pullX,
          y: rect.top - 2 + pullY,
          width: rect.width + 4,
          height: rect.height + 4,
          borderRadius: computed.borderRadius || "4px",
        };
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
        return {
          mode: "text",
          x: clientX,
          y: clientY,
          width: 2,
          height: 18,
          borderRadius: "1px",
        };
      }

      // Interactive clickable elements (Magnetic Snap to bounding box)
      const interactiveEl = target.closest<HTMLElement>(
        "a, button, [role='button'], [role='tab'], [role='menuitem'], .cursor-pointer, summary, select, [data-cursor='pointer'], [data-cursor='interactive']",
      );
      if (interactiveEl) {
        const rect = interactiveEl.getBoundingClientRect();
        // Limit snap to reasonable UI elements (not full page wrappers)
        if (rect.width < 500 && rect.height < 250) {
          const pullX = (clientX - (rect.left + rect.width / 2)) * 0.12;
          const pullY = (clientY - (rect.top + rect.height / 2)) * 0.12;
          const computed = window.getComputedStyle(interactiveEl);
          return {
            mode: "snapped",
            x: rect.left - 3 + pullX,
            y: rect.top - 3 + pullY,
            width: rect.width + 6,
            height: rect.height + 6,
            borderRadius: computed.borderRadius || "4px",
          };
        }
      }

      return {
        mode: "idle",
        x: clientX,
        y: clientY,
        width: 8,
        height: 8,
        borderRadius: "9999px",
      };
    };

    const handleMouseMove = (e: MouseEvent) => {
      pos.current.mouseX = e.clientX;
      pos.current.mouseY = e.clientY;

      if (!pos.current.isHoveringWindow) {
        pos.current.isHoveringWindow = true;
        pos.current.currentX = e.clientX;
        pos.current.currentY = e.clientY;
      }

      htmlEl.classList.add("hud-cursor-active");
      bodyEl.classList.add("hud-cursor-active");

      // SAFETY: MouseEvent target in browser DOM is either an Element or null.
      const targetElement = e.target as Element | null;
      const targetData = detectMagneticTarget(targetElement, e.clientX, e.clientY);

      pos.current.mode = targetData.mode;
      pos.current.targetWidth = targetData.width;
      pos.current.targetHeight = targetData.height;
      pos.current.borderRadius = targetData.borderRadius;

      // In idle / text / disabled mode, target position tracks mouse directly
      if (
        targetData.mode === "idle" ||
        targetData.mode === "text" ||
        targetData.mode === "disabled"
      ) {
        pos.current.mouseX = e.clientX;
        pos.current.mouseY = e.clientY;
      } else {
        pos.current.mouseX = targetData.x;
        pos.current.mouseY = targetData.y;
      }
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
      pos.current.mouseX = e.clientX;
      pos.current.mouseY = e.clientY;
      pos.current.currentX = e.clientX;
      pos.current.currentY = e.clientY;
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

          // Spring interpolation for position and dimensions
          const lerpFactor = state.hasReducedMotion ? 1 : 0.24;
          state.currentX += (state.mouseX - state.currentX) * lerpFactor;
          state.currentY += (state.mouseY - state.currentY) * lerpFactor;

          el.style.setProperty("--cursor-x", `${state.currentX}px`);
          el.style.setProperty("--cursor-y", `${state.currentY}px`);

          // Apply dimensions and border-radius in snapped modes
          if (state.mode === "snapped" || state.mode === "danger" || state.mode === "success") {
            el.style.width = `${state.targetWidth}px`;
            el.style.height = `${state.targetHeight}px`;
            el.style.borderRadius = state.borderRadius;
          } else {
            el.style.width = "";
            el.style.height = "";
            el.style.borderRadius = "";
          }

          if (state.mode !== lastRenderedMode || state.isClicking !== lastRenderedClicking) {
            lastRenderedMode = state.mode;
            lastRenderedClicking = state.isClicking;

            el.className = `hud-magnetic-cursor mode-${state.mode} ${
              state.isClicking ? "is-clicking" : ""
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
    <div className="hud-magnetic-container" aria-hidden="true">
      {/* Magnetic Snap Cursor Pill / Dot */}
      <div ref={cursorRef} className="hud-magnetic-cursor mode-idle">
        {/* Snapped Corner Accents */}
        <span className="hud-snap-corner hud-snap-tl" />
        <span className="hud-snap-corner hud-snap-tr" />
        <span className="hud-snap-corner hud-snap-bl" />
        <span className="hud-snap-corner hud-snap-br" />
      </div>
    </div>
  );
}

export default HudCursor;
