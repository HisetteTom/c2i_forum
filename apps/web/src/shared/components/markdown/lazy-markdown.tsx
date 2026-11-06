import { Suspense, lazy, type ComponentProps } from "react";
import { cn } from "@c2i_forum/ui/lib/utils";

// TipTap + ProseMirror is ~150 KB gzipped. Loading it lazily lets ticket /
// comment text paint immediately (as plain text, rendered by React — no HTML
// injection) instead of waiting for the editor chunk, which dominated LCP on
// the ticket detail page.
const loadMarkdown = () => import("./markdown-editor");

const LazyViewer = lazy(() => loadMarkdown().then((m) => ({ default: m.MarkdownViewer })));
const LazyEditor = lazy(() => loadMarkdown().then((m) => ({ default: m.MarkdownEditor })));

export function preloadMarkdown() {
  void loadMarkdown();
}

type ViewerProps = ComponentProps<typeof LazyViewer>;
type EditorProps = ComponentProps<typeof LazyEditor>;

// Hide "![...](...)" image syntax in the plain-text fallback; the real viewer
// renders attachments as thumbnails.
const imageSyntax = /!\[[^\]]*\]\([^)]*\)/g;

export function MarkdownViewer(props: ViewerProps) {
  const fallback = (
    <div
      className={cn(
        "tiptap font-mono text-sm md:text-base leading-relaxed text-foreground whitespace-pre-wrap break-words",
        props.className,
      )}
    >
      {props.value.replace(imageSyntax, "").trim()}
    </div>
  );
  return (
    <Suspense fallback={fallback}>
      <LazyViewer {...props} />
    </Suspense>
  );
}

export function MarkdownEditor(props: EditorProps) {
  return (
    <Suspense
      fallback={
        <div
          aria-busy="true"
          className={cn(
            "w-full rounded border border-border/70 bg-card/40 animate-pulse",
            props.minHeight ?? "min-h-40",
          )}
        />
      }
    >
      <LazyEditor {...props} />
    </Suspense>
  );
}
