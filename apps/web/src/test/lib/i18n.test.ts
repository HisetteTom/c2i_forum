import { describe, expect, test } from "vitest";
import {
  getInitialLanguage,
  languageStorageKey,
  persistLanguage,
  translate,
  translateError,
} from "@/lib/i18n-core";

function storage(values: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(values));
  return {
    length: data.size,
    clear: () => data.clear(),
    key: (index: number) => Array.from(data.keys())[index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
}

describe("forum language contract", () => {
  test("prefers a stored supported language over the browser preference", () => {
    expect(getInitialLanguage(storage({ [languageStorageKey]: "en" }), ["fr-FR"])).toBe("en");
    expect(getInitialLanguage(storage({ [languageStorageKey]: "fr" }), ["en-US"])).toBe("fr");
  });

  test("selects French browser preferences and falls back to English", () => {
    expect(getInitialLanguage(storage(), ["de-DE", "fr-CA"])).toBe("fr");
    expect(getInitialLanguage(storage(), ["de-DE"])).toBe("en");
    expect(getInitialLanguage(storage({ [languageStorageKey]: "de" }), ["de-DE"])).toBe("en");
    const failingStorage: Storage = {
      length: 0,
      clear: () => {},
      key: () => null,
      removeItem: () => {},
      setItem: () => {},
      getItem: () => {
        throw new Error("storage unavailable");
      },
    };
    expect(getInitialLanguage(failingStorage, ["fr-FR"])).toBe("fr");
  });

  test("persists an explicit language selection", () => {
    const preferred = storage();
    persistLanguage(preferred, "fr");
    expect(preferred.getItem(languageStorageKey)).toBe("fr");
  });

  test("translates system state without changing API enum values", () => {
    expect(translate("fr", "status.OPEN")).toBe("OUVERT");
    expect(translate("fr", "feed.databaseInspect", { count: 3 })).toContain("3");
    expect(translateError("fr", "TICKET_CREATE_FAILED")).toBe("Le ticket n'a pas pu être créé.");
    expect(translate("fr", "unknown.key")).toBe("unknown.key");
  });
});
