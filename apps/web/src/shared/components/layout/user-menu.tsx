import { Skeleton } from "@c2i_forum/ui/components/skeleton";
import { Button } from "@c2i_forum/ui/components/button";
import { Link } from "@tanstack/react-router";
import { Suspense, lazy, useState } from "react";

import type { AuthSessionData } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n";
import { UserMenuTriggerContent, userMenuTriggerClassName } from "./user-menu-trigger";

const loadDropdown = () => import("./user-menu-dropdown");
const UserMenuDropdown = lazy(loadDropdown);

export default function UserMenu({ session }: { session: AuthSessionData | undefined }) {
  const { t } = useI18n();
  // Mount the real (lazy) dropdown only after the user shows intent; until
  // then render an identical static button so base-ui stays out of the entry.
  const [activated, setActivated] = useState(false);

  if (session === undefined) {
    return <Skeleton className="h-9 w-24" />;
  }

  if (!session) {
    return (
      <Link to="/login">
        <Button
          variant="outline"
          className="font-sans text-xs font-medium rounded-md h-8 px-2.5 sm:h-9 sm:px-3"
        >
          {t("common.signIn")}
        </Button>
      </Link>
    );
  }

  const placeholder = (
    <button
      type="button"
      aria-haspopup="menu"
      aria-expanded={false}
      className={userMenuTriggerClassName}
      onPointerEnter={() => void loadDropdown()}
      onFocus={() => void loadDropdown()}
      onClick={() => setActivated(true)}
    >
      <UserMenuTriggerContent name={session.user.name} />
    </button>
  );

  if (!activated) return placeholder;

  return (
    <Suspense fallback={placeholder}>
      <UserMenuDropdown session={session} defaultOpen />
    </Suspense>
  );
}
