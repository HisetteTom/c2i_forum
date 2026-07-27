import { describe, expect, test } from "vitest";
import { markdownExcerpt } from "@/shared/components/markdown/markdown-utils";

describe("markdownExcerpt", () => {
  test("excludes attached-image syntax and Markdown markers from ticket previews", () => {
    expect(
      markdownExcerpt(
        "Voici mon message avec du `code` et ![bg.png](attachment://da5a207e-2353-4cb7-adbf-7b8805b6dcca)",
      ),
    ).toBe("Voici mon message avec du code et");
  });

  test("strips empty image tags ![]() from ticket previews", () => {
    expect(markdownExcerpt("I HAVE A DREAM ![]()")).toBe("I HAVE A DREAM");
    expect(markdownExcerpt("TEST ![alt]() TEXT")).toBe("TEST TEXT");
  });
});
