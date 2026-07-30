import { lazy, Suspense } from "react";
import { useLocation } from "@tanstack/react-router";

import PublicHeader from "./public-header";

const AuthenticatedHeader = lazy(() => import("./authenticated-header"));

export default function Header() {
  const location = useLocation();
  if (location.pathname === "/login" || location.pathname === "/register") return <PublicHeader />;

  return (
    <Suspense fallback={<PublicHeader />}>
      <AuthenticatedHeader />
    </Suspense>
  );
}
