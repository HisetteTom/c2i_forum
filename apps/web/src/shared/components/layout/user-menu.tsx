import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@c2i_forum/ui/components/dropdown-menu";
import { Skeleton } from "@c2i_forum/ui/components/skeleton";
import { Button } from "@c2i_forum/ui/components/button";
import { Link, useNavigate } from "@tanstack/react-router";
import { cn } from "@c2i_forum/ui/lib/utils";
import { HudUser } from "@/shared/components/hud/hud-icons";
import { ChevronDown, LogOut } from "lucide-react";

import { authClient, clearSessionQuery, type AuthSessionData } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n";

export default function UserMenu({ session }: { session: AuthSessionData | undefined }) {
  const navigate = useNavigate();
  const { t } = useI18n();

  if (session === undefined) {
    return <Skeleton className="h-9 w-24" />;
  }

  if (!session) {
    return (
      <Link to="/login">
        <Button variant="outline" className="font-mono text-xs font-semibold">
          {t("common.signIn")}
        </Button>
      </Link>
    );
  }

  // SAFETY: Better-Auth session user contains the role field configured in schema.
  const userRole = (session.user as { role?: string }).role;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "group relative inline-flex items-center justify-between gap-2 h-9 px-3 rounded border font-mono text-xs font-semibold cursor-pointer select-none transition-all duration-200 ease-out outline-none active:scale-[0.97] active:translate-y-px",
          "bg-card border-border/70 hover:border-primary/50 hover:bg-muted/20 text-foreground",
        )}
      >
        <div className="flex items-center gap-2 max-w-[140px] sm:max-w-[200px] min-w-0">
          <HudUser className="size-3.5 text-primary/80 shrink-0" />
          <span className="truncate">{session.user.name}</span>
        </div>
        <ChevronDown className="size-3.5 text-muted-foreground group-hover:text-foreground transition-transform duration-250 ease-[cubic-bezier(0.175,0.885,0.32,1.5)] group-data-popup-open:rotate-180 group-aria-expanded:rotate-180 shrink-0 ml-1" />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={6}
        className="w-auto min-w-[260px] sm:min-w-[280px] max-w-[calc(100vw-32px)] font-mono text-xs bg-card/95 backdrop-blur-xl border border-border/80 p-1.5 shadow-lg rounded-md animate-in fade-in-0 zoom-in-95 data-[side=bottom]:slide-in-from-top-2 duration-200 overflow-x-hidden"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-[10px] font-bold text-primary px-2.5 py-1 tracking-wider uppercase">
            // OPERATOR_SESSION
          </DropdownMenuLabel>
          <DropdownMenuSeparator className="my-1 bg-border/50" />

          {/* User profile summary block */}
          <div className="px-2.5 py-2 space-y-1 rounded-sm bg-muted/20 border border-border/40 my-1">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground font-bold">
              <span>{t("common.myAccount")}</span>
              {userRole && (
                <span className="text-primary text-[9px] px-1.5 py-0.5 rounded bg-primary/10 border border-primary/30">
                  [{t(`role.${userRole}`)}]
                </span>
              )}
            </div>
            <div className="font-bold text-foreground truncate" title={session.user.name}>
              {session.user.name}
            </div>
            <div className="text-[11px] text-muted-foreground truncate" title={session.user.email}>
              {session.user.email}
            </div>
          </div>

          <DropdownMenuSeparator className="my-1 bg-border/50" />

          <DropdownMenuItem
            variant="destructive"
            className="flex items-center justify-between px-2.5 py-2 rounded-sm cursor-pointer transition-all duration-150 group text-destructive hover:bg-destructive/15 hover:text-destructive hover:translate-x-1 font-semibold"
            onClick={() => {
              authClient.signOut({
                fetchOptions: {
                  onSuccess: () => {
                    clearSessionQuery();
                    navigate({
                      to: "/",
                    });
                  },
                },
              });
            }}
          >
            <div className="flex items-center gap-2">
              <LogOut className="size-3.5 shrink-0" />
              <span>{t("common.signOut")}</span>
            </div>
            <span className="text-[10px] text-destructive/70">[EXIT]</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
