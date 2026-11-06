import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@c2i_forum/ui/components/dropdown-menu";
import { useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";

import { authClient, clearSessionQuery, type AuthSessionData } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n";
import { UserMenuTriggerContent, userMenuTriggerClassName } from "./user-menu-trigger";

// Lazy-loaded by ./user-menu.tsx on first interaction: base-ui Menu +
// floating-ui are ~300 KB of source that no page needs before a click.
export default function UserMenuDropdown({
  session,
  defaultOpen = false,
}: {
  session: NonNullable<AuthSessionData>;
  defaultOpen?: boolean;
}) {
  const navigate = useNavigate();
  const { t } = useI18n();

  const userRole = (session.user as { role?: string }).role;

  return (
    <DropdownMenu defaultOpen={defaultOpen}>
      <DropdownMenuTrigger className={userMenuTriggerClassName}>
        <UserMenuTriggerContent name={session.user.name} />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={6}
        className="w-auto min-w-[260px] sm:min-w-[280px] max-w-[calc(100vw-32px)] font-sans text-xs bg-card/95 backdrop-blur-xl border border-border/80 p-1.5 shadow-lg rounded-md overflow-x-hidden"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-xs font-semibold text-muted-foreground px-2.5 py-1 tracking-wider uppercase">
            {t("common.myAccount")}
          </DropdownMenuLabel>
          <DropdownMenuSeparator className="my-1 bg-border/50" />

          {/* User profile summary block */}
          <div className="px-2.5 py-2 space-y-1 rounded-sm bg-muted/20 border border-border/40 my-1">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground font-bold">
              <span>{t("common.role")}</span>
              {userRole && (
                <span className="text-primary text-[9px] px-1.5 py-0.5 rounded bg-primary/10 border border-primary/30 font-semibold">
                  {t(`role.${userRole}`)}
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
            className="flex items-center justify-between px-2.5 py-2 rounded-sm cursor-pointer transition-[color,background-color,transform] duration-150 group text-destructive hover:bg-destructive/15 hover:text-destructive hover:translate-x-1 font-semibold"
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
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
