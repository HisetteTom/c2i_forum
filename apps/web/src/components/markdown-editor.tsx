import { memo, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  EditorContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  useEditor,
  useEditorState,
  type Editor,
  type NodeViewProps,
} from "@tiptap/react";
import { useQuery } from "@tanstack/react-query";
import Image from "@tiptap/extension-image";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { env } from "@c2i_forum/env/web";
import { cn } from "@c2i_forum/ui/lib/utils";
import { useI18n } from "@/lib/i18n";
import type { UploadedForumImage } from "@/components/dashboard/api";
import type { ImageAsset } from "@/components/dashboard/types";

const maxImageBytes = 10 * 1024 * 1024;
const maxImagesPerContent = 5;
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const attachmentPattern = /^attachment:\/\/([0-9a-f-]{36})$/i;
const markdownImagePattern =
  /!\[([^\]]*)\]\(\s*(?:<([^>]+)>|([^\s)]*))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/gi;
const unsafeLinkStartPattern = /\[([^\]]*)\]\(\s*(?:<\s*)?(?:javascript|data|vbscript|file):/gi;
const externalImagePattern =
  /<img\b[^>]*\bsrc\s*=\s*["']?(?!attachment:\/\/)[^\s"'>]+|!\[[^\]]*\]\(\s*(?:<\s*)?(?!attachment:\/\/)/i;

async function fetchImageUrl(imageId: string) {
  const response = await fetch(new URL(`/api/images/${imageId}/url`, env.VITE_SERVER_URL), {
    credentials: "include",
  });
  if (!response.ok) return null;
  const result = (await response.json()) as { url?: unknown };
  return typeof result.url === "string" ? result.url : null;
}

function isSafeHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function removeUnsafeLinks(markdown: string) {
  let result = "";
  let cursor = 0;

  for (const match of markdown.matchAll(unsafeLinkStartPattern)) {
    const start = match.index ?? 0;
    result += markdown.slice(cursor, start) + match[1];

    let position = start + match[0].length;
    let depth = 1;
    while (position < markdown.length && depth > 0) {
      if (markdown[position] === "(") depth += 1;
      if (markdown[position] === ")") depth -= 1;
      position += 1;
    }
    cursor = position;
  }

  return result + markdown.slice(cursor);
}

/**
 * Keep the browser editor and viewer inside the same safe subset as the API.
 * The server remains authoritative; this only prevents unsafe content from
 * being rendered while a response is being refreshed or a draft is restored.
 */
function sanitizeMarkdown(markdown: string, imageUrls: Record<string, string> = {}) {
  const withoutRawHtml = markdown.replace(/<!--[\s\S]*?-->/g, "").replace(/<\/?[a-z][^>]*>/gi, "");

  const withoutExternalImages = withoutRawHtml.replace(
    markdownImagePattern,
    (_match, alt: string, wrappedSource: string | undefined, bareSource: string | undefined) => {
      const source = (wrappedSource ?? bareSource ?? "").trim();
      const attachment = source.match(attachmentPattern);
      if (!attachment) return alt;

      const resolvedSource = imageUrls[attachment[1]] ?? source;
      return isSafeHttpUrl(resolvedSource) || attachmentPattern.test(resolvedSource)
        ? `![${alt}](${resolvedSource})`
        : alt;
    },
  );

  return removeUnsafeLinks(withoutExternalImages);
}

function countImageNodes(node: unknown): number {
  if (!node || typeof node !== "object") return 0;
  const record = node as { type?: unknown; content?: unknown };
  const ownImage = record.type === "image" ? 1 : 0;
  if (!Array.isArray(record.content)) return ownImage;
  return (
    ownImage + record.content.reduce<number>((total, child) => total + countImageNodes(child), 0)
  );
}

function updateEditorMarkdown(
  editor: Editor,
  markdown: string,
  imageUrls?: Record<string, string>,
) {
  const safeMarkdown = sanitizeMarkdown(markdown, imageUrls);
  if (editor.getMarkdown() === safeMarkdown) return;
  editor.commands.setContent(safeMarkdown, { contentType: "markdown" });
}

function AttachmentImageNode({ node }: NodeViewProps) {
  const attachmentId =
    typeof node.attrs.src === "string" ? node.attrs.src.match(attachmentPattern)?.[1] : undefined;
  const previewSource =
    typeof node.attrs.previewSrc === "string" && node.attrs.previewSrc
      ? node.attrs.previewSrc
      : null;
  const { data: refreshedSource } = useQuery({
    queryKey: ["attachment-image-url", attachmentId],
    queryFn: () => fetchImageUrl(attachmentId ?? ""),
    enabled: Boolean(attachmentId && !previewSource),
  });

  const source = previewSource ?? refreshedSource ?? (attachmentId ? null : node.attrs.src);

  return (
    <NodeViewWrapper
      as="span"
      role="button"
      tabIndex={0}
      data-image-preview
      data-image-id={attachmentId}
      aria-label={node.attrs.alt ?? "Image preview"}
      className="my-2 block w-fit max-w-full outline-none focus-visible:ring-2 focus-visible:ring-primary/70"
      contentEditable={false}
    >
      {source ? (
        <img
          src={source}
          alt={node.attrs.alt ?? ""}
          className="max-h-80 max-w-full cursor-zoom-in rounded-sm outline outline-1 outline-white/10 transition-[opacity,transform] duration-150 hover:opacity-95"
        />
      ) : (
        <span className="block min-h-12 min-w-24 animate-pulse rounded-sm bg-muted/40" />
      )}
    </NodeViewWrapper>
  );
}

const AttachmentImage = Image.extend({
  name: "image",
  addAttributes() {
    return {
      ...this.parent?.(),
      previewSrc: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-preview-src"),
        renderHTML: (attributes) =>
          attributes.previewSrc ? { "data-preview-src": attributes.previewSrc } : {},
      },
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(AttachmentImageNode);
  },
  addStorage() {
    return {
      ...this.parent?.(),
      markdown: {
        serialize(
          state: { write: (text: string) => void; esc: (str: string) => string },
          node: { attrs: { alt?: string; src?: string } },
        ) {
          const alt = state.esc(node.attrs.alt || "");
          const src = state.esc(node.attrs.src || "");
          state.write(`![${alt}](${src})`);
        },
      },
    };
  },
});

const editorExtensions = [
  StarterKit.configure({
    link: {
      autolink: false,
      linkOnPaste: false,
      openOnClick: false,
      protocols: ["http", "https"],
      isAllowedUri: (url) => isSafeHttpUrl(url),
      shouldAutoLink: (url) => isSafeHttpUrl(url),
    },
  }),
  AttachmentImage.configure({
    allowBase64: false,
    HTMLAttributes: { loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" },
  }),
  Markdown,
];

type ToolbarState = {
  bold: boolean;
  italic: boolean;
  code: boolean;
  codeBlock: boolean;
  quote: boolean;
  bulletList: boolean;
  orderedList: boolean;
};

type ToolbarCommand = {
  label: string;
  ariaLabel?: string;
  stateKey: keyof ToolbarState;
  run: (editor: Editor) => boolean;
};

function MarkdownToolbar({ editor, disabled }: { editor: Editor | null; disabled: boolean }) {
  const { t } = useI18n();
  const state = useEditorState({
    editor,
    selector: ({ editor: currentEditor }): ToolbarState | null =>
      currentEditor
        ? {
            bold: currentEditor.isActive("bold"),
            italic: currentEditor.isActive("italic"),
            code: currentEditor.isActive("code"),
            codeBlock: currentEditor.isActive("codeBlock"),
            quote: currentEditor.isActive("blockquote"),
            bulletList: currentEditor.isActive("bulletList"),
            orderedList: currentEditor.isActive("orderedList"),
          }
        : null,
  });

  const commands: ToolbarCommand[] = editor
    ? [
        {
          label: "B",
          stateKey: "bold",
          run: (currentEditor) => currentEditor.chain().focus().toggleBold().run(),
        },
        {
          label: "I",
          stateKey: "italic",
          run: (currentEditor) => currentEditor.chain().focus().toggleItalic().run(),
        },
        {
          label: "</>",
          ariaLabel: t("editor.code"),
          stateKey: "code",
          run: (currentEditor) => {
            if (currentEditor.state.selection.empty && !currentEditor.isActive("code")) {
              return currentEditor.chain().focus().insertContent("`code`").run();
            }
            return currentEditor.chain().focus().toggleCode().run();
          },
        },
        {
          label: "```",
          ariaLabel: "Code Block",
          stateKey: "codeBlock",
          run: (currentEditor) => currentEditor.chain().focus().toggleCodeBlock().run(),
        },
        {
          label: t("editor.quoteButton"),
          ariaLabel: t("editor.quote"),
          stateKey: "quote",
          run: (currentEditor) => currentEditor.chain().focus().toggleBlockquote().run(),
        },
        {
          label: t("editor.bulletListButton"),
          ariaLabel: t("editor.bulletList"),
          stateKey: "bulletList",
          run: (currentEditor) => currentEditor.chain().focus().toggleBulletList().run(),
        },
        {
          label: t("editor.orderedListButton"),
          ariaLabel: t("editor.orderedList"),
          stateKey: "orderedList",
          run: (currentEditor) => currentEditor.chain().focus().toggleOrderedList().run(),
        },
      ]
    : [];

  return (
    <div
      aria-label={t("editor.formatting")}
      className="flex flex-wrap items-center gap-1 border-x border-b border-border/60 bg-black/20 px-1.5 py-1.5 font-mono"
      data-editor-toolbar
      role="toolbar"
    >
      {commands.map((command) => {
        const active = state?.[command.stateKey] ?? false;
        return (
          <button
            key={command.label}
            type="button"
            disabled={disabled || !editor}
            aria-label={t("editor.toggle", { format: command.ariaLabel ?? command.label })}
            aria-pressed={active}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              if (editor) command.run(editor);
            }}
            className={`min-h-10 min-w-10 border px-2 text-[9px] font-bold transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40 ${active ? "border-primary/70 bg-primary/10 text-primary" : "border-border/60 text-muted-foreground hover:border-primary/50 hover:text-primary"}`}
          >
            {command.label}
          </button>
        );
      })}
    </div>
  );
}

export function MarkdownEditor({
  value,
  onChange,
  placeholder,
  disabled = false,
  minHeight = "min-h-40",
  id,
  uploadImage,
  onUploadError,
}: {
  value: string;
  onChange: (markdown: string) => void;
  placeholder: string;
  disabled?: boolean;
  minHeight?: string;
  id?: string;
  uploadImage?: (file: File) => Promise<UploadedForumImage>;
  onUploadError?: (message: string) => void;
}) {
  const { t } = useI18n();
  const [isUploading, setIsUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const previewUrlsRef = useRef(new Set<string>());
  const lastEmittedMarkdownRef = useRef<string | null>(null);
  if (lastEmittedMarkdownRef.current === null) {
    lastEmittedMarkdownRef.current = sanitizeMarkdown(value);
  }

  const editor = useEditor({
    extensions: editorExtensions,
    content: sanitizeMarkdown(value),
    contentType: "markdown",
    editable: !disabled,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: `tiptap ${minHeight} w-full rounded border border-border/70 bg-black/30 p-3 font-mono text-xs leading-relaxed text-foreground outline-none focus-within:border-primary/50`,
        "aria-label": placeholder,
        "data-placeholder": placeholder,
        ...(id ? { id } : {}),
      },
      handlePaste: (_view, event) => {
        const pastedText = event.clipboardData?.getData("text/plain") ?? "";
        if (externalImagePattern.test(pastedText)) {
          onUploadError?.("EXTERNAL_IMAGE_URL");
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: nextEditor }) => {
      const markdown = sanitizeMarkdown(nextEditor.getMarkdown());
      lastEmittedMarkdownRef.current = markdown;
      onChange(markdown);
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
    const sanitizedIncoming = sanitizeMarkdown(value);
    const sanitizedLastEmitted = lastEmittedMarkdownRef.current;
    if (sanitizedIncoming !== sanitizedLastEmitted) {
      lastEmittedMarkdownRef.current = sanitizedIncoming;
      updateEditorMarkdown(editor, value);
    }
  }, [disabled, editor, value]);

  useEffect(
    () => () => {
      for (const url of previewUrlsRef.current) URL.revokeObjectURL(url);
    },
    [],
  );

  const handleImageChange = async (file: File | undefined) => {
    if (!file || !editor || !uploadImage || isUploading) return;
    const rejectImage = (code: string) => {
      onUploadError?.(code);
      if (inputRef.current) inputRef.current.value = "";
    };
    if (!allowedImageTypes.has(file.type)) {
      rejectImage("IMAGE_TYPE_NOT_ALLOWED");
      return;
    }
    if (file.size > maxImageBytes) {
      rejectImage("IMAGE_TOO_LARGE");
      return;
    }
    if (countImageNodes(editor.getJSON()) >= maxImagesPerContent) {
      rejectImage("IMAGE_LIMIT_EXCEEDED");
      return;
    }

    setIsUploading(true);
    try {
      const image = await uploadImage(file);
      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.add(previewUrl);
      editor
        .chain()
        .focus()
        .insertContent({
          type: "image",
          attrs: { src: image.attachment, alt: image.originalName, previewSrc: previewUrl },
        })
        .run();

      const nextMarkdown = sanitizeMarkdown(editor.getMarkdown());
      lastEmittedMarkdownRef.current = nextMarkdown;
      onChange(nextMarkdown);
    } catch (error) {
      onUploadError?.(error instanceof Error ? error.message : "IMAGE_UPLOAD_FAILED");
    } finally {
      setIsUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-1.5">
      <MarkdownToolbar editor={editor} disabled={disabled || isUploading} />
      <EditorContent editor={editor} />
      {uploadImage && (
        <div className="flex items-center justify-between">
          <button
            type="button"
            disabled={disabled || isUploading}
            onClick={() => inputRef.current?.click()}
            className="min-h-10 border border-border/60 px-2 py-1 font-mono text-[9px] text-muted-foreground transition-[border-color,color,transform] duration-150 active:scale-[0.96] hover:border-primary/50 hover:text-primary disabled:opacity-50"
          >
            {isUploading ? t("editor.validatingImage") : t("editor.attachImage")}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={(event) => void handleImageChange(event.target.files?.[0])}
          />
        </div>
      )}
    </div>
  );
}

const DEFAULT_IMAGE_URLS: Record<string, string> = {};
const EMPTY_IMAGES: ImageAsset[] = [];

function attachmentImages(value: string, images: ImageAsset[]) {
  const byId = new Map(images.map((image) => [image.id, image]));
  const result: ImageAsset[] = [];
  const included = new Set<string>();
  for (const match of value.matchAll(markdownImagePattern)) {
    const source = (match[2] ?? match[3] ?? "").trim();
    const id = source.match(attachmentPattern)?.[1];
    if (!id || included.has(id)) continue;
    included.add(id);
    const image = byId.get(id);
    if (image) {
      result.push(image);
    } else {
      result.push({
        id,
        url: "",
        mimeType: "image/*",
        width: 0,
        height: 0,
        originalName: match[1] || "Attachment",
        expiresIn: 0,
      });
    }
  }
  return result;
}

function withoutAttachedImages(markdown: string) {
  return markdown.replace(
    markdownImagePattern,
    (_match, _alt: string, wrappedSource: string | undefined, bareSource: string | undefined) => {
      const source = (wrappedSource ?? bareSource ?? "").trim();
      return attachmentPattern.test(source) ? "" : _match;
    },
  );
}

function AttachedImageThumbnail({
  image,
  onOpen,
}: {
  image: ImageAsset;
  onOpen: (trigger: HTMLElement) => void;
}) {
  const refreshAttempted = useRef<string | null>(null);
  const downloadUrl = new URL(`/api/images/${image.id}/download`, env.VITE_SERVER_URL).toString();
  const imageUrlQuery = useQuery({
    queryKey: ["attachment-image-url", image.id, image.url],
    queryFn: () => fetchImageUrl(image.id),
    enabled: !image.url,
    placeholderData: image.url || undefined,
  });
  const source = imageUrlQuery.data ?? "";

  const refreshImageUrl = () => {
    const refreshKey = `${image.id}:${image.url}`;
    if (refreshAttempted.current === refreshKey) return;
    refreshAttempted.current = refreshKey;
    void imageUrlQuery.refetch().catch(() => {
      // Keep the current thumbnail when its preview cannot be refreshed.
    });
  };

  return (
    <div className="my-3 w-fit max-w-full border border-border/60 bg-black/20 p-2">
      <button
        type="button"
        onClick={(event) => onOpen(event.currentTarget)}
        className="block max-w-full cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-primary/70"
        aria-label={image.originalName}
      >
        {source ? (
          <img
            src={source}
            alt={image.originalName}
            onError={refreshImageUrl}
            className="max-h-80 max-w-full outline outline-1 outline-white/10"
          />
        ) : (
          <span className="block min-h-12 min-w-24 animate-pulse rounded-sm bg-muted/40" />
        )}
      </button>
      <div className="mt-2 flex items-center justify-between gap-3 font-mono text-[10px]">
        <span className="truncate text-muted-foreground">{image.originalName}</span>
        <a
          href={downloadUrl}
          className="shrink-0 text-primary underline underline-offset-2 hover:text-primary/80"
        >
          DOWNLOAD
        </a>
      </div>
    </div>
  );
}

function ImagePreviewDialog({
  images,
  activeIndex,
  onClose,
  onIndexChange,
}: {
  images: ImageAsset[];
  activeIndex: number;
  onClose: () => void;
  onIndexChange: (index: number) => void;
}) {
  const { t } = useI18n();
  const [refreshedUrls, setRefreshedUrls] = useState<Record<string, string>>({});
  const refreshAttempted = useRef(new Set<string>());
  const dialogRef = useRef<HTMLDialogElement>(null);
  const active = images[activeIndex];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft" && images.length > 1) {
        onIndexChange((activeIndex - 1 + images.length) % images.length);
      }
      if (event.key === "ArrowRight" && images.length > 1) {
        onIndexChange((activeIndex + 1) % images.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, images.length, onClose, onIndexChange]);

  if (!active || typeof document === "undefined") return null;
  const imageUrl = refreshedUrls[active.id] ?? active.url;
  const downloadUrl = new URL(`/api/images/${active.id}/download`, env.VITE_SERVER_URL).toString();
  const refreshImageUrl = () => {
    if (refreshAttempted.current.has(active.id)) return;
    refreshAttempted.current.add(active.id);
    void fetch(new URL(`/api/images/${active.id}/url`, env.VITE_SERVER_URL), {
      credentials: "include",
    })
      .then(async (response) => (response.ok ? ((await response.json()) as { url: string }) : null))
      .then((result) => {
        if (result) setRefreshedUrls((current) => ({ ...current, [active.id]: result.url }));
      });
  };

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-label={active.originalName}
      onCancel={onClose}
      onClose={onClose}
      className="fixed inset-0 z-50 m-0 grid h-full w-full max-h-none max-w-none place-items-center bg-black/80 p-3 backdrop:bg-black/80 backdrop:backdrop-blur-sm"
    >
      <form method="dialog" className="absolute inset-0">
        <button
          type="submit"
          aria-label={t("imageViewer.close")}
          className="absolute inset-0 cursor-default"
        />
      </form>
      <section className="relative z-10 flex max-h-full w-full max-w-6xl flex-col border border-primary/50 bg-card/95 p-3 shadow-[0_0_32px_rgba(245,169,127,0.18)]">
        <header className="mb-2 flex items-center justify-between gap-2 border-b border-border/60 pb-2 font-mono text-[10px]">
          <span className="truncate text-foreground">{active.originalName}</span>
          <div className="flex items-center gap-1.5">
            {images.length > 1 && (
              <span className="text-muted-foreground">
                {t("imageViewer.count", { current: activeIndex + 1, total: images.length })}
              </span>
            )}
            <a
              href={downloadUrl}
              className="min-h-10 border border-primary/50 px-2 py-1.5 text-primary transition-[background-color,transform] duration-150 hover:bg-primary/10 active:scale-[0.96]"
            >
              {t("imageViewer.download")}
            </a>
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 border border-border/60 px-2 py-1.5 text-muted-foreground transition-[border-color,color,transform] duration-150 hover:border-primary/50 hover:text-primary active:scale-[0.96]"
            >
              {t("imageViewer.close")}
            </button>
          </div>
        </header>
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto bg-black/30">
          <img
            src={imageUrl}
            alt={active.originalName}
            onError={refreshImageUrl}
            className="max-h-[calc(100vh-11rem)] max-w-full object-contain outline outline-1 outline-white/10"
          />
          {images.length > 1 && (
            <>
              <button
                type="button"
                aria-label={t("imageViewer.previous")}
                onClick={() => onIndexChange((activeIndex - 1 + images.length) % images.length)}
                className="absolute left-2 min-h-10 min-w-10 border border-border/60 bg-card/90 font-mono text-primary transition-[background-color,transform] duration-150 hover:bg-primary/15 active:scale-[0.96]"
              >
                ←
              </button>
              <button
                type="button"
                aria-label={t("imageViewer.next")}
                onClick={() => onIndexChange((activeIndex + 1) % images.length)}
                className="absolute right-2 min-h-10 min-w-10 border border-border/60 bg-card/90 font-mono text-primary transition-[background-color,transform] duration-150 hover:bg-primary/15 active:scale-[0.96]"
              >
                →
              </button>
            </>
          )}
        </div>
      </section>
    </dialog>,
    document.body,
  );
}

export const MarkdownViewer = memo(function MarkdownViewer({
  value,
  className = "",
  imageUrls = DEFAULT_IMAGE_URLS,
  images = EMPTY_IMAGES,
}: {
  value: string;
  className?: string;
  imageUrls?: Record<string, string>;
  images?: ImageAsset[];
}) {
  const displayValue = sanitizeMarkdown(withoutAttachedImages(value), imageUrls);
  const triggerRef = useRef<HTMLElement | null>(null);
  const [activeImageIndex, setActiveImageIndex] = useState<number | null>(null);
  const displayImages = useMemo(() => attachmentImages(value, images), [images, value]);
  const editor = useEditor({
    extensions: editorExtensions,
    content: displayValue,
    contentType: "markdown",
    editable: false,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: cn(
          "tiptap font-mono text-sm md:text-base leading-relaxed text-foreground",
          className,
        ),
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    updateEditorMarkdown(editor, displayValue, imageUrls);
  }, [displayValue, editor, imageUrls]);

  return (
    <div>
      <EditorContent editor={editor} />
      {displayImages.map((image, index) => (
        <AttachedImageThumbnail
          key={image.id}
          image={image}
          onOpen={(trigger) => {
            triggerRef.current = trigger;
            setActiveImageIndex(index);
          }}
        />
      ))}
      {activeImageIndex !== null && (
        <ImagePreviewDialog
          images={displayImages}
          activeIndex={activeImageIndex}
          onClose={() => {
            setActiveImageIndex(null);
            triggerRef.current?.focus();
          }}
          onIndexChange={setActiveImageIndex}
        />
      )}
    </div>
  );
});
