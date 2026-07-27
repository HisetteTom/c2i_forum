import { afterEach, describe, expect, test, vi } from "vitest";
import { uploadForumImage } from "@/features/dashboard/api";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("uploadForumImage", () => {
  test("keeps the preview local while the uploaded image is quarantined", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            image: { id: "c4b7ef15-cc12-40ec-a21a-6d5ca632170a" },
            upload: { url: "https://storage.test/upload", method: "PUT", headers: {} },
          }),
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(
      uploadForumImage(new File(["image"], "diagnostic.png", { type: "image/png" })),
    ).resolves.toEqual({
      attachment: "attachment://c4b7ef15-cc12-40ec-a21a-6d5ca632170a",
      originalName: "diagnostic.png",
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls.map(([url]) => String(url))).not.toContain(
      expect.stringContaining("/url"),
    );
  });
});
