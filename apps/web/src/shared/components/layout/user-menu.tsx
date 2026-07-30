import { Button } from "@c2i_forum/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@c2i_forum/ui/components/dropdown-menu";
import { Skeleton } from "@c2i_forum/ui/components/skeleton";
import { Link, useNavigate } from "@tanstack/react-router";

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
        <Button variant="outline">{t("common.signIn")}</Button>
      </Link>
    );
  }

  const userRole = (session.user as { role?: string }).role;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" />}>
        {session.user.name}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto min-w-[260px] font-mono text-xs bg-card border-border p-2">
        <DropdownMenuGroup>
          <div className="px-2 py-1.5 space-y-1">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground/80 font-bold">
              <span>{t("common.myAccount")}</span>
              {userRole && (
                <span className="text-[#b7bdf8] text-[9px] px-1 py-0.5 rounded bg-primary/10 border border-primary/20">
                  [{t(`role.${userRole}`)}]
                </span>
              )}
            </div>
            <div className="font-semibold text-foreground truncate" title={session.user.name}>
              {session.user.name}
            </div>
            <div className="text-[11px] text-muted-foreground truncate" title={session.user.email}>
              {session.user.email}
            </div>
          </div>
          <DropdownMenuSeparator className="my-1.5" />
          <DropdownMenuItem
            variant="destructive"
            className="cursor-pointer whitespace-nowrap text-xs font-semibold"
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
            {t("common.signOut")}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
