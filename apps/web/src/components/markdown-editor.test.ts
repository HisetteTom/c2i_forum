import { describe, expect, test } from "vitest";

const attachmentPattern = /^attachment:\/\/([0-9a-f-]{36})$/i;
const markdownImagePattern =
  /!\[([^\]]*)\]\(\s*(?:<([^>]+)>|([^\s)]*))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/gi;
const unsafeLinkStartPattern = /\[([^\]]*)\]\(\s*(?:<\s*)?(?:javascript|data|vbscript|file):/gi;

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

describe("sanitizeMarkdown", () => {
  test("preserves valid attachment:// URLs", () => {
    const input =
      "For the love of god ![photo.png](attachment://c77bebfd-6bca-43bc-b34e-4fdf8073eb43)";
    const result = sanitizeMarkdown(input);
    expect(result).toBe(
      "For the love of god ![photo.png](attachment://c77bebfd-6bca-43bc-b34e-4fdf8073eb43)",
    );
  });

  test("strips external image URLs", () => {
    const input = "Hello ![photo.png](https://evil.example/pic.png)";
    const result = sanitizeMarkdown(input);
    expect(result).toBe("Hello photo.png");
  });
});
