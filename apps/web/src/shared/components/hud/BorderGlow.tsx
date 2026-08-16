import { useRef, useCallback, useEffect, type ReactNode } from "react";
import "./BorderGlow.css";

interface BorderGlowProps {
  children?: ReactNode;
  className?: string;
  edgeSensitivity?: number;
  glowColor?: string;
  backgroundColor?: string;
  borderRadius?: number;
  glowRadius?: number;
  glowIntensity?: number;
  coneSpread?: number;
  animated?: boolean;
  colors?: string[];
  fillOpacity?: number;
}

type HSL = { h: number; s: number; l: number };

function parseHSL(hslStr: string): HSL {
  const match = hslStr.match(/([\d.]+)\s*([\d.]+)%?\s*([\d.]+)%?/);
  if (!match) return { h: 40, s: 80, l: 80 };
  return { h: parseFloat(match[1]), s: parseFloat(match[2]), l: parseFloat(match[3]) };
}

function buildGlowVars(glowColor: string, intensity: number) {
  const { h, s, l } = parseHSL(glowColor);
  const base = `${h}deg ${s}% ${l}%`;
  const opacities = [100, 60, 50, 40, 30, 20, 10];
  const keys = ["", "-60", "-50", "-40", "-30", "-20", "-10"];
  const vars: Record<string, string> = {};
  for (let i = 0; i < opacities.length; i++) {
    vars[`--glow-color${keys[i]}`] = `hsl(${base} / ${Math.min(opacities[i] * intensity, 100)}%)`;
  }
  return vars;
}

const GRADIENT_POSITIONS = [
  "80% 55%",
  "69% 34%",
  "8% 6%",
  "41% 38%",
  "86% 85%",
  "82% 18%",
  "51% 4%",
];
const GRADIENT_KEYS = [
  "--gradient-one",
  "--gradient-two",
  "--gradient-three",
  "--gradient-four",
  "--gradient-five",
  "--gradient-six",
  "--gradient-seven",
];
const COLOR_MAP = [0, 1, 2, 0, 1, 2, 1];

function buildGradientVars(colors: string[]) {
  const vars: Record<string, string> = {};
  for (let i = 0; i < 7; i++) {
    const c = colors[Math.min(COLOR_MAP[i], colors.length - 1)];
    vars[GRADIENT_KEYS[i]] =
      `radial-gradient(at ${GRADIENT_POSITIONS[i]}, ${c} 0px, transparent 50%)`;
  }
  vars["--gradient-base"] = `linear-gradient(${colors[0]} 0 100%)`;
  return vars;
}

function easeOutCubic(value: number) {
  return 1 - Math.pow(1 - value, 3);
}

function easeInCubic(value: number) {
  return value * value * value;
}

const BorderGlow: React.FC<BorderGlowProps> = ({
  children,
  className = "",
  edgeSensitivity = 30,
  glowColor = "21 86 73",
  backgroundColor = "#1e2030",
  borderRadius = 8,
  glowRadius = 40,
  glowIntensity = 1.0,
  coneSpread = 25,
  animated = false,
  colors = ["#f5a97f", "#c6a0f6", "#7dc4e4"],
  fillOpacity = 0.5,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const pointerPosition = useRef({ clientX: 0, clientY: 0 });
  const pointerFrame = useRef<number | null>(null);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    pointerPosition.current = { clientX: e.clientX, clientY: e.clientY };
    if (pointerFrame.current !== null) return;

    pointerFrame.current = requestAnimationFrame(() => {
      pointerFrame.current = null;
      const card = cardRef.current;
      if (!card) return;

      const rect = card.getBoundingClientRect();
      const x = pointerPosition.current.clientX - rect.left;
      const y = pointerPosition.current.clientY - rect.top;
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;
      const deltaX = x - centerX;
      const deltaY = y - centerY;
      const scaleX = deltaX === 0 ? Infinity : centerX / Math.abs(deltaX);
      const scaleY = deltaY === 0 ? Infinity : centerY / Math.abs(deltaY);
      const edge = Math.min(Math.max(1 / Math.min(scaleX, scaleY), 0), 1);
      const angle = (Math.atan2(deltaY, deltaX) * 180) / Math.PI + 90;

      card.style.setProperty("--edge-proximity", `${(edge * 100).toFixed(3)}`);
      card.style.setProperty(
        "--cursor-angle",
        `${(angle < 0 ? angle + 360 : angle).toFixed(3)}deg`,
      );
    });
  }, []);

  useEffect(() => {
    return () => {
      if (pointerFrame.current !== null) cancelAnimationFrame(pointerFrame.current);
    };
  }, []);

  useEffect(() => {
    const card = cardRef.current;
    if (!animated || !card || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const angleStart = 110;
    const angleEnd = 465;
    const angleMidpoint = angleStart + (angleEnd - angleStart) / 2;
    const startedAt = performance.now();
    let animationFrame = 0;

    card.classList.add("sweep-active");
    card.style.setProperty("--cursor-angle", `${angleStart}deg`);
    card.style.setProperty("--edge-proximity", "0");

    const animateSweep = (now: number) => {
      const elapsed = now - startedAt;

      if (elapsed <= 500) {
        card.style.setProperty(
          "--edge-proximity",
          `${easeOutCubic(Math.max(elapsed, 0) / 500) * 100}`,
        );
      } else if (elapsed >= 2500) {
        const fadeProgress = Math.min((elapsed - 2500) / 1500, 1);
        card.style.setProperty("--edge-proximity", `${100 - easeInCubic(fadeProgress) * 100}`);
      } else {
        card.style.setProperty("--edge-proximity", "100");
      }

      if (elapsed <= 1500) {
        const angleProgress = easeInCubic(Math.max(elapsed, 0) / 1500);
        card.style.setProperty(
          "--cursor-angle",
          `${angleStart + (angleMidpoint - angleStart) * angleProgress}deg`,
        );
      } else {
        const angleProgress = easeOutCubic(Math.min((elapsed - 1500) / 2250, 1));
        card.style.setProperty(
          "--cursor-angle",
          `${angleMidpoint + (angleEnd - angleMidpoint) * angleProgress}deg`,
        );
      }

      if (elapsed < 4000) {
        animationFrame = requestAnimationFrame(animateSweep);
      } else {
        card.style.setProperty("--edge-proximity", "0");
        card.classList.remove("sweep-active");
      }
    };

    animationFrame = requestAnimationFrame(animateSweep);

    return () => {
      cancelAnimationFrame(animationFrame);
      card.style.setProperty("--edge-proximity", "0");
      card.classList.remove("sweep-active");
    };
  }, [animated]);

  const glowVars = buildGlowVars(glowColor, glowIntensity);

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      className={`border-glow-card ${className}`}
      // SAFETY: CSS custom properties and gradient strings are valid React CSSProperties on DOM elements.
      style={
        {
          "--card-bg": backgroundColor,
          "--edge-sensitivity": edgeSensitivity,
          "--border-radius": `${borderRadius}px`,
          "--glow-padding": `${glowRadius}px`,
          "--cone-spread": coneSpread,
          "--fill-opacity": fillOpacity,
          ...glowVars,
          ...buildGradientVars(colors),
        } as React.CSSProperties
      }
    >
      <span className="edge-light" />
      <div className="border-glow-inner">{children}</div>
    </div>
  );
};

export default BorderGlow;
