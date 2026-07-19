import { ComponentProps } from "react";

type SVGProps = ComponentProps<"svg">;

export function HudWifi({ className, ...props }: SVGProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      {...props}
    >
      <path d="M8 13v-8 M5 8l3-3 3 3 M2 11l6-6 6 6" strokeLinecap="square" />
      <rect x="7" y="13" width="2" height="2" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function HudCpu({ className, ...props }: SVGProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      {...props}
    >
      <rect x="3" y="3" width="10" height="10" />
      <path d="M1 5h2 M1 8h2 M1 11h2 M13 5h2 M13 8h2 M13 11h2 M5 1v2 M8 1v2 M11 1v2 M5 13v2 M8 13v2 M11 13v2" />
    </svg>
  );
}

export function HudLaptop({ className, ...props }: SVGProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      {...props}
    >
      <rect x="2" y="3" width="12" height="8" />
      <path d="M1 13h14 M5 11l-1 2 M11 11l1 2" strokeLinecap="square" />
    </svg>
  );
}

export function HudKey({ className, ...props }: SVGProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      {...props}
    >
      <circle cx="5" cy="8" r="3" />
      <path d="M8 8h6 M11 8v2 M13 8v2" strokeLinecap="square" />
    </svg>
  );
}

export function HudTicket({ className, ...props }: SVGProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      {...props}
    >
      <rect x="2" y="3" width="12" height="10" />
      <path d="M2 6h12 M5 9h6 M5 11h4" strokeLinecap="square" />
    </svg>
  );
}

export function HudUser({ className, ...props }: SVGProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      {...props}
    >
      <circle cx="8" cy="5" r="3" />
      <path d="M3 13c0-3 2.5-4 5-4s5 1 5 4" strokeLinecap="square" />
    </svg>
  );
}

export function HudPlus({ className, ...props }: SVGProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      {...props}
    >
      <path d="M8 2v12 M2 8h12" strokeLinecap="square" />
    </svg>
  );
}

export function HudArchives({ className, ...props }: SVGProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      {...props}
    >
      <path d="M2 4h12 M2 8h12 M2 12h12 M2 4v8 M14 4v8" strokeLinecap="square" />
    </svg>
  );
}

export function HudTerminal({ className, ...props }: SVGProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      {...props}
    >
      <path d="M3 4l4 4-4 4 M7 12h6" strokeLinecap="square" />
    </svg>
  );
}

export function HudMessage({ className, ...props }: SVGProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      {...props}
    >
      <path d="M2 3h12v8H6l-3 3V3z" strokeLinecap="square" />
    </svg>
  );
}

export function HudClock({ className, ...props }: SVGProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      {...props}
    >
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4v4h3" strokeLinecap="square" />
    </svg>
  );
}

export function HudShieldCheck({ className, ...props }: SVGProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      {...props}
    >
      <path d="M8 2l5 2v5c0 3.5-2.5 5.5-5 6-2.5-.5-5-2.5-5-6V4l5-2z" strokeLinecap="square" />
      <path d="M5 8l2 2 4-4" strokeLinecap="square" />
    </svg>
  );
}

export function HudSearch({ className, ...props }: SVGProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      {...props}
    >
      <circle cx="6.5" cy="6.5" r="4" />
      <path d="M9.5 9.5l4.5 4.5" strokeLinecap="square" />
    </svg>
  );
}

export function HudSend({ className, ...props }: SVGProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      {...props}
    >
      <path d="M1 8l14-6-6 12-2-4-6-2z M8 8l6-6" strokeLinecap="square" />
    </svg>
  );
}
