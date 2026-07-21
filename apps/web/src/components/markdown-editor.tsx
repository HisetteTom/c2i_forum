import { useEffect } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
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
  Markdown,
];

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
}: {
  value: string;
  onChange: (markdown: string) => void;
  placeholder: string;
  disabled?: boolean;
  minHeight?: string;
  id?: string;
}) {
  const editor = useEditor({
    extensions: editorExtensions,
    content: value,
    contentType: "markdown",
    editable: !disabled,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: `tiptap ${minHeight} w-full rounded border border-border/70 bg-black/30 p-3 font-sans text-xs leading-relaxed text-foreground outline-none focus-within:border-primary/50`,
        "aria-label": placeholder,
        "data-placeholder": placeholder,
        ...(id ? { id } : {}),
      },
    },
    onUpdate: ({ editor: nextEditor }) => onChange(nextEditor.getMarkdown()),
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
    updateEditorMarkdown(editor, value);
  }, [disabled, editor, value]);

  return <EditorContent editor={editor} />;
}

export function MarkdownViewer({ value, className = "" }: { value: string; className?: string }) {
  const editor = useEditor({
    extensions: editorExtensions,
    content: value,
    contentType: "markdown",
    editable: false,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: `tiptap ${className} font-sans text-xs leading-relaxed text-foreground`,
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    updateEditorMarkdown(editor, value);
  }, [editor, value]);

  return <EditorContent editor={editor} />;
}
