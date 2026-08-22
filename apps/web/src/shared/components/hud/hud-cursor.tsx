import { useEffect, useRef, useState } from "react";
import "./hud-cursor.css";

type CursorMode = "idle" | "pointer" | "text" | "danger" | "success" | "disabled";

interface DetectedCursorState {
  mode: CursorMode;
  label: string;
}

interface TelemetryTrackerState {
  targetX: number;
  targetY: number;
  followerX: number;
  followerY: number;
  isHoveringWindow: boolean;
  mode: CursorMode;
  label: string;
  hasReducedMotion: boolean;
}

export function HudCursor() {
  const [enabled, setEnabled] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const tagRef = useRef<HTMLDivElement>(null);
  const coordsRef = useRef<HTMLSpanElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const pingRef = useRef<HTMLDivElement>(null);

  // Position and animation tracking refs (0 React re-renders during motion)
  const pos = useRef<TelemetryTrackerState>({
    targetX: -100,
    targetY: -100,
    followerX: -100,
    followerY: -100,
    isHoveringWindow: false,
    mode: "idle",
    label: "SYS:OK",
    hasReducedMotion: false,
  });

  const animFrameId = useRef<number | null>(null);

  useEffect(() => {
    // Only enable on pointer-fine, hover-capable devices (exclude mobile/touch screens)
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
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const detectState = (target: Element | null): DetectedCursorState => {
      if (!target) return { mode: "idle", label: "SYS:OK" };

      // Explicit custom label override
      const textAttrEl = target.closest<HTMLElement>("[data-cursor-text]");
      if (textAttrEl) {
        const customText = textAttrEl.getAttribute("data-cursor-text");
        if (customText) return { mode: "pointer", label: customText };
      }

      // Disabled state
      if (
        target.closest(":disabled") ||
        target.closest("[aria-disabled='true']") ||
        target.closest(".cursor-not-allowed")
      ) {
        return { mode: "disabled", label: "LOCK" };
      }

      // Destructive / Danger state
      if (
        target.closest("[data-cursor='danger']") ||
        target.closest(".hold-delete-button") ||
        target.closest(".text-destructive") ||
        target.closest(".bg-destructive") ||
        target.closest("[data-destructive]")
      ) {
        return { mode: "danger", label: "WARN" };
      }

      // Success state
      if (
        target.closest("[data-cursor='success']") ||
        target.closest("[data-solution]") ||
        target.closest(".text-[#a6da95]")
      ) {
        return { mode: "success", label: "SOLVED" };
      }

      // Text input state
      if (
        target.closest(
          "input:not([type='submit']):not([type='button']):not([type='checkbox']):not([type='radio'])",
        ) ||
        target.closest("textarea") ||
        target.closest(".tiptap") ||
        target.closest("[contenteditable='true']")
      ) {
        return { mode: "text", label: "INPUT" };
      }

      // Interactive / Pointer state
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
        return { mode: "pointer", label: "LOCK" };
      }

      return { mode: "idle", label: "SYS:OK" };
    };

    const handleMouseMove = (e: MouseEvent) => {
      pos.current.targetX = e.clientX;
      pos.current.targetY = e.clientY;

      if (!pos.current.isHoveringWindow) {
        pos.current.isHoveringWindow = true;
        pos.current.followerX = e.clientX;
        pos.current.followerY = e.clientY;
      }

      // SAFETY: MouseEvent target in DOM is either an Element or null in the browser document context.
      const targetElement = e.target as Element | null;
      const { mode, label } = detectState(targetElement);
      pos.current.mode = mode;
      pos.current.label = label;
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (pingRef.current) {
        const ping = pingRef.current;
        ping.style.setProperty("--ping-x", `${e.clientX}px`);
        ping.style.setProperty("--ping-y", `${e.clientY}px`);
        ping.className = `hud-telemetry-ping ${
          pos.current.mode === "danger"
            ? "ping-danger"
            : pos.current.mode === "success"
              ? "ping-success"
              : ""
        }`;
        // Force reflow to re-trigger animation
        void ping.offsetWidth;
      }
    };

    const handleMouseLeave = () => {
      pos.current.isHoveringWindow = false;
    };

    const handleMouseEnter = (e: MouseEvent) => {
      pos.current.isHoveringWindow = true;
      pos.current.targetX = e.clientX;
      pos.current.targetY = e.clientY;
      pos.current.followerX = e.clientX;
      pos.current.followerY = e.clientY;
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    window.addEventListener("mousedown", handleMouseDown, { passive: true });
    document.addEventListener("mouseleave", handleMouseLeave);
    document.addEventListener("mouseenter", handleMouseEnter);

    let lastRenderedMode: CursorMode = "idle";
    let lastRenderedLabel = "";
    let lastCoordsText = "";

    const renderLoop = () => {
      const state = pos.current;

      if (!state.isHoveringWindow) {
        if (containerRef.current) {
          containerRef.current.style.opacity = "0";
        }
      } else {
        if (containerRef.current) {
          containerRef.current.style.opacity = "1";
        }

        // Smooth Lerp Follower
        const lerpFactor = state.hasReducedMotion ? 1 : 0.2;
        state.followerX += (state.targetX - state.followerX) * lerpFactor;
        state.followerY += (state.targetY - state.followerY) * lerpFactor;

        if (tagRef.current) {
          tagRef.current.style.setProperty("--follower-x", `${state.followerX}px`);
          tagRef.current.style.setProperty("--follower-y", `${state.followerY}px`);
        }

        // Update Coordinates
        const xStr = Math.max(0, Math.round(state.targetX)).toString().padStart(4, "0");
        const yStr = Math.max(0, Math.round(state.targetY)).toString().padStart(4, "0");
        const coordsText = `${xStr}:${yStr}`;

        if (coordsRef.current && coordsText !== lastCoordsText) {
          lastCoordsText = coordsText;
          coordsRef.current.textContent = coordsText;
        }

        // Update Mode and Label
        if (state.mode !== lastRenderedMode || state.label !== lastRenderedLabel) {
          lastRenderedMode = state.mode;
          lastRenderedLabel = state.label;

          if (tagRef.current) {
            tagRef.current.className = `hud-telemetry-tag tag-${state.mode}`;
          }

          if (labelRef.current) {
            labelRef.current.textContent = state.label;
          }
        }
      }

      animFrameId.current = requestAnimationFrame(renderLoop);
    };

    animFrameId.current = requestAnimationFrame(renderLoop);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("mouseleave", handleMouseLeave);
      document.removeEventListener("mouseenter", handleMouseEnter);
      if (animFrameId.current !== null) {
        cancelAnimationFrame(animFrameId.current);
      }
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div ref={containerRef} className="hud-telemetry-container" aria-hidden="true">
      {/* Trailing HUD Telemetry Tag beside native OS cursor */}
      <div ref={tagRef} className="hud-telemetry-tag tag-idle">
        <span ref={coordsRef} className="hud-telemetry-coords">
          0000:0000
        </span>
        <span className="opacity-40">/</span>
        <span ref={labelRef} className="hud-telemetry-mode">
          SYS:OK
        </span>
      </div>

      {/* Click Ping Telemetry Ripple */}
      <div ref={pingRef} className="hud-telemetry-ping" />
    </div>
  );
}

export default HudCursor;
