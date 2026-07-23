import { memo, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import Image from "@tiptap/extension-image";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { useI18n } from "@/lib/i18n";

const maxImageBytes = 10 * 1024 * 1024;
const maxImagesPerContent = 5;
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const attachmentPattern = /^attachment:\/\/([0-9a-f-]{36})$/i;
const markdownImagePattern =
  /!\[([^\]]*)\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/gi;
const unsafeLinkStartPattern = /\[([^\]]*)\]\(\s*(?:<\s*)?(?:javascript|data|vbscript|file):/gi;
const externalImagePattern =
  /<img\b[^>]*\bsrc\s*=\s*["']?(?!attachment:\/\/)[^\s"'>]+|!\[[^\]]*\]\(\s*(?:<\s*)?(?!attachment:\/\/)/i;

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
export function sanitizeMarkdown(markdown: string, imageUrls: Record<string, string> = {}) {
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
  Image.configure({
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
  uploadImage?: (file: File) => Promise<string>;
  onUploadError?: (message: string) => void;
}) {
  const { t } = useI18n();
  const [isUploading, setIsUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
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
    onUpdate: ({ editor: nextEditor }) => onChange(sanitizeMarkdown(nextEditor.getMarkdown())),
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
    if (!editor.isFocused) {
      updateEditorMarkdown(editor, value);
    }
  }, [disabled, editor, value]);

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
      const source = await uploadImage(file);
      editor.chain().focus().setImage({ src: source, alt: file.name }).run();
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

export const MarkdownViewer = memo(function MarkdownViewer({
  value,
  className = "",
  imageUrls = DEFAULT_IMAGE_URLS,
}: {
  value: string;
  className?: string;
  imageUrls?: Record<string, string>;
}) {
  const displayValue = sanitizeMarkdown(value, imageUrls);
  const editor = useEditor({
    extensions: editorExtensions,
    content: displayValue,
    contentType: "markdown",
    editable: false,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: `tiptap ${className} font-mono text-xs leading-relaxed text-foreground`,
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    updateEditorMarkdown(editor, displayValue, imageUrls);
  }, [displayValue, editor, imageUrls]);

  return <EditorContent editor={editor} />;
});
