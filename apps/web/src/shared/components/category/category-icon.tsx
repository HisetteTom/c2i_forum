import { lazy, Suspense } from "react";

import { cn } from "@c2i_forum/ui/lib/utils";

import { resolveCategoryIcon } from "./category-icon-catalog";

const CategoryIconPack = lazy(() => import("./category-icon-pack"));

export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  const resolvedName = resolveCategoryIcon(name);

  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex size-4 shrink-0", className)}
      data-category-icon={resolvedName}
    >
      <Suspense fallback={null}>
        <CategoryIconPack name={resolvedName} className="size-full" />
      </Suspense>
    </span>
  );
}
