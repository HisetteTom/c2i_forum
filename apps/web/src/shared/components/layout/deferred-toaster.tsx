import { Suspense, lazy, useEffect, useState } from "react";

// sonner (~70 KB of source) only matters once something calls toast(), which
// always follows a user action. Mount it when the browser is idle instead of
// shipping it in the entry bundle.
const Toaster = lazy(() =>
  import("@c2i_forum/ui/components/sonner").then((mod) => ({ default: mod.Toaster })),
);

export function DeferredToaster() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const idle = globalThis.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1500));
    const cancel = globalThis.cancelIdleCallback ?? clearTimeout;
    const handle = idle(() => setReady(true), { timeout: 3000 });
    return () => cancel(handle as never);
  }, []);

  if (!ready) return null;
  return (
    <Suspense fallback={null}>
      <Toaster richColors />
    </Suspense>
  );
}
