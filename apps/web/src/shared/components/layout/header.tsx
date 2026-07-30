import { Button } from "@c2i_forum/ui/components/button";
import { Link, useLocation, useRouterState } from "@tanstack/react-router";

import type { AuthSessionData } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n";
import { useTelemetry } from "@/lib/telemetry";
import { C2ILogo } from "./c2i-logo";
import { ModeToggle } from "./mode-toggle";
import UserMenu from "./user-menu";

export default function Header() {
  const isPublic = useLocation().pathname === "/login";
  const { language, t, toggleLanguage } = useI18n();
  const { isOnline, dbConnected, latencyMs } = useTelemetry();
  const session = useRouterState({
    select: (state): AuthSessionData | undefined => {
      const authMatch = state.matches.find((match) => match.routeId === "/_auth");
      return (authMatch?.context as { session?: { data?: AuthSessionData } } | undefined)?.session
        ?.data;
    },
  });
  const links = [
    { to: "/dashboard", search: { nav: "all-tickets" }, label: t("common.dashboard"), code: "01" },
    { to: "/dashboard", search: { nav: "about-us" }, label: t("nav.aboutUs"), code: "02" },
    { to: "/dashboard", search: { nav: "legal-notice" }, label: t("nav.legalNotice"), code: "03" },
  ] as const;

  return (
    <div className="border-b border-border bg-card/45 backdrop-blur-md">
      <div className="flex flex-row items-center justify-between px-2.5 py-1.5 sm:px-6 sm:py-3">
        <div className="flex items-center gap-6">
          <Link to="/" className="transition-transform active:scale-[0.96]">
            <C2ILogo />
          </Link>
          {!isPublic && (
            <div className="hidden items-center border-l border-border/60 pl-6 font-mono text-xs text-muted-foreground md:flex">
              <span>
                [<span className="font-semibold text-primary">SYS:</span>{" "}
                <span className={isOnline ? "text-[#a6da95]" : "text-destructive"}>
                  {isOnline ? "ONLINE" : "OFFLINE"}
                </span>{" "}
                DB:{" "}
                <span className={dbConnected ? "text-[#a6da95]" : "text-destructive"}>
                  {dbConnected ? "CONNECTED" : "DISCONNECTED"}
                </span>{" "}
                LATENCY:{" "}
                <span className="text-[#7dc4e4]">
                  {latencyMs !== null ? `${latencyMs}ms` : "---"}
                </span>
                ]
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-6">
          {!isPublic && (
            <nav className="hidden gap-4 font-mono text-sm md:flex">
              {links.map(({ to, search, label, code }) => (
                <Link
                  key={code}
                  to={to}
                  search={search}
                  className="relative rounded-sm border border-transparent px-3 py-1.5 text-muted-foreground transition-[border-color,color,transform] hover:border-primary/30 hover:text-primary active:scale-[0.96]"
                  activeProps={{
                    className:
                      "border-primary/50! text-primary! shadow-[0_0_8px_rgba(245,169,127,0.15)]",
                  }}
                >
                  <span className="mr-1 text-[10px] text-primary opacity-70">[{code}]</span>
                  {label}
                </Link>
              ))}
            </nav>
          )}
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="icon"
              onClick={toggleLanguage}
              aria-label={t("common.switchLanguage")}
              title={t("common.switchLanguage")}
              className="font-mono text-xs font-semibold"
            >
              {language === "en" ? "FR" : "EN"}
            </Button>
            <ModeToggle />
            {!isPublic && <UserMenu session={session} />}
          </div>
        </div>
      </div>
    </div>
  );
}
