import { Link } from "@tanstack/react-router";

import { ModeToggle } from "./mode-toggle";
import UserMenu from "./user-menu";

export function C2ILogo() {
  return (
    <svg
      viewBox="0 0 110 40"
      className="h-6 fill-current text-foreground select-none"
      aria-label="C2I Logo"
    >
      {/* C */}
      <path d="M 0 0 H 30 V 10 H 10 V 30 H 30 V 40 H 0 Z" />
      {/* 2 */}
      <path d="M 40 0 H 70 V 20 H 50 V 30 H 70 V 40 H 40 V 20 H 60 V 10 H 40 Z" />
      {/* I */}
      <path d="M 80 0 H 110 V 10 H 99 V 30 H 110 V 40 H 80 V 30 H 91 V 10 H 80 Z" />
    </svg>
  );
}

export default function Header() {
  const links = [
    { to: "/", label: "HOME", code: "01" },
    { to: "/dashboard", label: "DASHBOARD", code: "02" },
  ] as const;

  return (
    <div className="border-b border-border bg-card/45 backdrop-blur-md">
      <div className="flex flex-row items-center justify-between px-6 py-3">
        {/* Left Side: Logo & System Ticker */}
        <div className="flex items-center gap-6">
          <Link to="/" className="transition-transform active:scale-[0.96]">
            <C2ILogo />
          </Link>
          <div className="hidden md:flex items-center gap-2 font-mono text-xs text-muted-foreground border-l border-border/60 pl-6">
            <span className="inline-block w-2 h-2 rounded-full bg-[#a6da95] animate-pulse" />
            <span>[SYS: ONLINE // USER_DB: CONNECTED // LATENCY: 14ms]</span>
          </div>
        </div>

        {/* Center/Right Side: Navigation and User Actions */}
        <div className="flex items-center gap-6">
          <nav className="flex gap-4 font-mono text-sm">
            {links.map(({ to, label, code }) => {
              return (
                <Link
                  key={to}
                  to={to}
                  className="relative px-3 py-1.5 border border-transparent hover:border-primary/30 rounded-sm hover:text-primary transition-[border-color,color,transform] active:scale-[0.96] text-muted-foreground"
                  activeProps={{
                    className:
                      "border-primary/50! text-primary! shadow-[0_0_8px_rgba(245,169,127,0.15)]",
                  }}
                >
                  <span className="text-primary mr-1 text-[10px] opacity-70">[{code}]</span>
                  {label}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-3">
            <ModeToggle />
            <UserMenu />
          </div>
        </div>
      </div>
    </div>
  );
}
