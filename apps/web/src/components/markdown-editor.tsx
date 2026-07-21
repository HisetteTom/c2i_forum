import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import Image from "@tiptap/extension-image";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";

const editorExtensions = [
  StarterKit.configure({
    link: {
      autolink: false,
      openOnClick: false,
      protocols: ["http", "https"],
    },
  }),
  Image.configure({ allowBase64: false }),
  Markdown,
];
const externalImageMarkdownPattern = /!\[[^\]]*\]\((?!attachment:\/\/)[^)]+\)/i;

function updateEditorMarkdown(editor: Editor, markdown: string) {
  if (editor.getMarkdown() === markdown) return;
  editor.commands.setContent(markdown, { contentType: "markdown" });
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
  const [isUploading, setIsUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const editor = useEditor({
    extensions: editorExtensions,
    content: value,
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
        if (externalImageMarkdownPattern.test(pastedText)) {
          onUploadError?.("EXTERNAL_IMAGE_URL");
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: nextEditor }) => onChange(nextEditor.getMarkdown()),
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
    updateEditorMarkdown(editor, value);
  }, [disabled, editor, value]);

  const handleImageChange = async (file: File | undefined) => {
    if (!file || !editor || !uploadImage || isUploading) return;
    setIsUploading(true);
    try {
      const source = await uploadImage(file);
      editor.chain().focus().setImage({ src: source, alt: file.name }).run();
    } catch {
      onUploadError?.("IMAGE_UPLOAD_FAILED");
    } finally {
      setIsUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-1.5">
      <EditorContent editor={editor} />
      {uploadImage && (
        <div className="flex items-center justify-between">
          <button
            type="button"
            disabled={disabled || isUploading}
            onClick={() => inputRef.current?.click()}
            className="border border-border/60 px-2 py-1 font-mono text-[9px] text-muted-foreground hover:border-primary/50 hover:text-primary disabled:opacity-50"
          >
            {isUploading ? "VALIDATING_IMAGE..." : "ATTACH_IMAGE"}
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

export function MarkdownViewer({
  value,
  className = "",
  imageUrls = {},
}: {
  value: string;
  className?: string;
  imageUrls?: Record<string, string>;
}) {
  const displayValue = value.replace(
    /attachment:\/\/([0-9a-f-]{36})/gi,
    (reference, id: string) => {
      return imageUrls[id] ?? reference;
    },
  );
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
    updateEditorMarkdown(editor, displayValue);
  }, [displayValue, editor]);

  return <EditorContent editor={editor} />;
}
