import { describe, expect, test } from "vitest";
import { markdownExcerpt } from "./markdown-utils";

describe("markdownExcerpt", () => {
  test("excludes attached-image syntax and Markdown markers from ticket previews", () => {
    expect(
      markdownExcerpt(
        "Voici mon message avec du `code` et ![bg.png](attachment://da5a207e-2353-4cb7-adbf-7b8805b6dcca)",
      ),
    ).toBe("Voici mon message avec du code et");
  });
});
