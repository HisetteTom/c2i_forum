import { useEffect, useRef, useState } from "react";
import "./hud-cursor.css";

type CursorMode = "idle" | "pointer" | "text" | "danger" | "success" | "disabled";

interface DetectedCursorState {
  mode: CursorMode;
  customText: string;
}

interface CursorTrackerState {
  targetX: number;
  targetY: number;
  followerX: number;
  followerY: number;
  isHoveringWindow: boolean;
  mode: CursorMode;
  isClicking: boolean;
  customText: string;
  hasReducedMotion: boolean;
}

export function HudCursor() {
  const [enabled, setEnabled] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const reticleRef = useRef<HTMLDivElement>(null);
  const badgeRef = useRef<HTMLSpanElement>(null);
  const rippleRef = useRef<HTMLDivElement>(null);

  // Position and animation tracking (mutable refs to avoid React re-renders)
  const pos = useRef<CursorTrackerState>({
    targetX: -100,
    targetY: -100,
    followerX: -100,
    followerY: -100,
    isHoveringWindow: false,
    mode: "idle",
    isClicking: false,
    customText: "",
    hasReducedMotion: false,
  });

  const animFrameId = useRef<number | null>(null);

  useEffect(() => {
    // Only enable on pointer-fine, hover-capable devices (exclude mobile / touch)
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
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      document.documentElement.classList.remove("hud-cursor-active");
      return;
    }

    const htmlEl = document.documentElement;

    const detectCursorState = (target: Element | null): DetectedCursorState => {
      if (!target) return { mode: "idle", customText: "" };

      // Check for explicit custom text override
      const textAttrEl = target.closest<HTMLElement>("[data-cursor-text]");
      const customText = textAttrEl?.getAttribute("data-cursor-text") || "";

      // Check for disabled states
      if (
        target.closest(":disabled") ||
        target.closest("[aria-disabled='true']") ||
        target.closest(".cursor-not-allowed")
      ) {
        return { mode: "disabled", customText: customText || "LOCKED" };
      }

      // Check for destructive / danger actions
      if (
        target.closest("[data-cursor='danger']") ||
        target.closest(".hold-delete-button") ||
        target.closest(".text-destructive") ||
        target.closest(".bg-destructive") ||
        target.closest("[data-destructive]")
      ) {
        return { mode: "danger", customText: customText || "WARN" };
      }

      // Check for success / solution actions
      if (
        target.closest("[data-cursor='success']") ||
        target.closest("[data-solution]") ||
        target.closest(".text-[#a6da95]")
      ) {
        return { mode: "success", customText: customText || "SOLVED" };
      }

      // Check for editable text inputs / editors
      if (
        target.closest(
          "input:not([type='submit']):not([type='button']):not([type='checkbox']):not([type='radio'])",
        ) ||
        target.closest("textarea") ||
        target.closest(".tiptap") ||
        target.closest("[contenteditable='true']")
      ) {
        return { mode: "text", customText: customText || "INPUT" };
      }

      // Check for clickable / interactive controls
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
        return { mode: "pointer", customText };
      }

      return { mode: "idle", customText };
    };

    const handleMouseMove = (e: MouseEvent) => {
      pos.current.targetX = e.clientX;
      pos.current.targetY = e.clientY;

      if (!pos.current.isHoveringWindow) {
        pos.current.isHoveringWindow = true;
        pos.current.followerX = e.clientX;
        pos.current.followerY = e.clientY;
        htmlEl.classList.add("hud-cursor-active");
      }

      // SAFETY: MouseEvent target in DOM is either an Element or null in the browser document context.
      const targetElement = e.target as Element | null;
      const { mode, customText } = detectCursorState(targetElement);
      pos.current.mode = mode;
      pos.current.customText = customText;
    };

    const handleMouseDown = (e: MouseEvent) => {
      pos.current.isClicking = true;

      // Trigger radar ripple animation at click location
      if (rippleRef.current) {
        const ripple = rippleRef.current;
        ripple.style.setProperty("--ripple-x", `${e.clientX}px`);
        ripple.style.setProperty("--ripple-y", `${e.clientY}px`);
        ripple.className = `hud-cursor-ripple ${
          pos.current.mode === "danger"
            ? "ripple-danger"
            : pos.current.mode === "success"
              ? "ripple-success"
              : ""
        }`;
        // Force reflow to restart animation on consecutive clicks
        void ripple.offsetWidth;
      }
    };

    const handleMouseUp = () => {
      pos.current.isClicking = false;
    };

    const handleMouseLeave = () => {
      pos.current.isHoveringWindow = false;
      htmlEl.classList.remove("hud-cursor-active");
    };

    const handleMouseEnter = (e: MouseEvent) => {
      pos.current.isHoveringWindow = true;
      pos.current.targetX = e.clientX;
      pos.current.targetY = e.clientY;
      pos.current.followerX = e.clientX;
      pos.current.followerY = e.clientY;
      htmlEl.classList.add("hud-cursor-active");
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    window.addEventListener("mousedown", handleMouseDown, { passive: true });
    window.addEventListener("mouseup", handleMouseUp, { passive: true });
    document.addEventListener("mouseleave", handleMouseLeave);
    document.addEventListener("mouseenter", handleMouseEnter);

    // 60-120fps direct DOM render loop (no React state updates)
    let lastRenderedMode: CursorMode = "idle";
    let lastRenderedClicking = false;
    let lastRenderedText = "";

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

        // Instant Lead Dot Update
        if (dotRef.current) {
          dotRef.current.style.setProperty("--cursor-x", `${state.targetX}px`);
          dotRef.current.style.setProperty("--cursor-y", `${state.targetY}px`);
        }

        // Smooth Lerp Follower Reticle
        const lerpFactor = state.hasReducedMotion ? 1 : 0.22;
        state.followerX += (state.targetX - state.followerX) * lerpFactor;
        state.followerY += (state.targetY - state.followerY) * lerpFactor;

        if (reticleRef.current) {
          reticleRef.current.style.setProperty("--follower-x", `${state.followerX}px`);
          reticleRef.current.style.setProperty("--follower-y", `${state.followerY}px`);
        }

        // Update classes only on change
        if (
          state.mode !== lastRenderedMode ||
          state.isClicking !== lastRenderedClicking ||
          state.customText !== lastRenderedText
        ) {
          lastRenderedMode = state.mode;
          lastRenderedClicking = state.isClicking;
          lastRenderedText = state.customText;

          if (reticleRef.current) {
            reticleRef.current.className = `hud-cursor-reticle reticle-${state.mode} ${
              state.isClicking ? "reticle-clicking" : ""
            }`;
          }

          if (dotRef.current) {
            dotRef.current.className = `hud-cursor-dot ${
              state.isClicking ? "dot-clicking" : ""
            } ${state.mode === "text" ? "dot-text" : ""} ${
              state.mode === "danger" ? "dot-danger" : ""
            } ${state.mode === "success" ? "dot-success" : ""}`;
          }

          if (badgeRef.current) {
            if (state.customText) {
              badgeRef.current.textContent = state.customText;
              badgeRef.current.style.display = "block";
            } else {
              badgeRef.current.style.display = "none";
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
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div ref={containerRef} className="hud-cursor-container" aria-hidden="true">
      {/* Precision Instant Lead Dot */}
      <div ref={dotRef} className="hud-cursor-dot" />

      {/* Smooth Trailing Follower Reticle */}
      <div ref={reticleRef} className="hud-cursor-reticle reticle-idle">
        <span className="hud-corner hud-corner-tl" />
        <span className="hud-corner hud-corner-tr" />
        <span className="hud-corner hud-corner-bl" />
        <span className="hud-corner hud-corner-br" />
        <span className="hud-reticle-ring" />
        <span className="hud-text-beam" />
        <span ref={badgeRef} className="hud-target-badge" style={{ display: "none" }} />
      </div>

      {/* Click Radar Ripple Burst */}
      <div ref={rippleRef} className="hud-cursor-ripple" />
    </div>
  );
}

export default HudCursor;
