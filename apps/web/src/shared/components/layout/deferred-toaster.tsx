import { lazy, Suspense, useEffect, useState } from "react";
import { useLocation } from "@tanstack/react-router";

const Toaster = lazy(() =>
  import("@c2i_forum/ui/components/sonner").then((module) => ({
    default: module.Toaster,
  })),
);

export default function DeferredToaster() {
  const location = useLocation();
  const [activated, setActivated] = useState(location.pathname !== "/login");

  useEffect(() => {
    if (activated) return;

    const activate = () => setActivated(true);
    window.addEventListener("pointerdown", activate, { once: true, passive: true });
    window.addEventListener("keydown", activate, { once: true });

    return () => {
      window.removeEventListener("pointerdown", activate);
      window.removeEventListener("keydown", activate);
    };
  }, [activated]);

  if (!activated) return null;

  return (
    <Suspense fallback={null}>
      <Toaster richColors />
    </Suspense>
  );
}
