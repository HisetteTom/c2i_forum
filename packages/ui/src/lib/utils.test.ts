import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("UI classnames helper (cn)", () => {
  it("merges class names and resolves tailwind conflicts", () => {
    expect(cn("px-2 py-1", "bg-red-500")).toBe("px-2 py-1 bg-red-500");
    expect(cn("p-4", "p-2")).toBe("p-2");
    const isBlue = false;
    expect(cn("text-red-500", isBlue && "text-blue-500", undefined, null, "font-bold")).toBe(
      "text-red-500 font-bold",
    );
  });
});
