import { afterEach, describe, expect, test, vi } from "vitest";
import {
  ApiError,
  buildTicketListUrl,
  claimTicket,
  clearSolution,
  compactTicketId,
  createComment,
  createReport,
  deleteComment,
  emptyTicketDraft,
  formatTicketDate,
  readCategories,
  readTicketDraft,
  readTicketStatusHistory,
  selectSolution,
  statusHistoryQueryOptions,
  ticketDraftStorageKey,
  updateComment,
  updateTicketStatus,
  uploadForumImage,
} from "@/features/dashboard/api";

const originalFetch = globalThis.fetch;
const originalLocalStorage = globalThis.localStorage;

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalLocalStorage === undefined) {
    // SAFETY: Global test cleanup resets localStorage property.
    delete (globalThis as { localStorage?: Storage }).localStorage;
  } else {
    globalThis.localStorage = originalLocalStorage;
  }
});

describe("dashboard API helpers", () => {
  test("builds ticket list URLs for navigation and filters", () => {
    expect(
      buildTicketListUrl({
        activeNav: "all-tickets",
        activeCategory: "hardware",
        searchQuery: "  printer  ",
        statusFilter: "CLOSED",
        cursor: "next-page",
      }).search,
    ).toBe("?status=CLOSED&category=hardware&search=printer&cursor=next-page");
    expect(
      buildTicketListUrl({
        activeNav: "my-tickets",
        activeCategory: null,
        searchQuery: "",
        statusFilter: "RESOLVED",
      }).search,
    ).toBe("?status=RESOLVED&mine=true");
    expect(
      buildTicketListUrl({
        activeNav: "all",
        activeCategory: null,
        searchQuery: "",
        statusFilter: "ALL",
      }).search,
    ).toBe("");
  });

  test("reads categories and includes archived categories when requested", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ categories: [] }))));
    // SAFETY: vi.fn mock matches the global fetch signature for testing.
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(readCategories(true)).resolves.toEqual([]);
    await expect(readCategories(false)).resolves.toEqual([]);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("includeArchived=true");
    expect(String(fetchMock.mock.calls[1]?.[0])).not.toContain("includeArchived");
  });

  test("rejects failed category requests", async () => {
    // SAFETY: vi.fn mock matches the global fetch signature for testing.
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 500 })) as typeof fetch;
    await expect(readCategories(false)).rejects.toThrow("Category request failed");
  });

  test("formats identifiers and dates in both supported languages", () => {
    expect(compactTicketId("abcdef12-0000-0000-0000-000000000000")).toBe("TKT-ABCDEF12");
    expect(formatTicketDate("2024-01-02T03:04:00.000Z", "en")).toContain("02/01/2024");
    expect(formatTicketDate("2024-01-02T03:04:00.000Z", "fr")).toContain("02/01/2024");
  });

  test("reads valid, empty, malformed, and partial ticket drafts", () => {
    const values = new Map<string, string>([
      ["valid", JSON.stringify({ title: "Title", body: "Body", categorySlug: "help" })],
    ]);
    globalThis.localStorage = {
      getItem: (key) => values.get(key) ?? null,
      setItem: () => undefined,
      removeItem: () => undefined,
      clear: () => undefined,
      key: () => null,
      length: 0,
    };
    expect(readTicketDraft("missing")).toEqual(emptyTicketDraft);
    expect(readTicketDraft("valid")).toEqual({
      title: "Title",
      body: "Body",
      categorySlug: "help",
    });
    values.set("partial", JSON.stringify({ title: 3, body: "Body" }));
    expect(readTicketDraft("partial")).toEqual({ title: "", body: "Body", categorySlug: "" });
    values.set("broken", "{");
    expect(readTicketDraft("broken")).toEqual(emptyTicketDraft);
    expect(ticketDraftStorageKey("user-1")).toBe("c2i-forum:new-ticket-draft:user-1");
  });

  test("uses an empty draft when localStorage is unavailable", () => {
    // SAFETY: Simulating browser environment where localStorage is absent.
    delete (globalThis as { localStorage?: Storage }).localStorage;
    expect(readTicketDraft("missing")).toEqual(emptyTicketDraft);
  });
});

describe("uploadForumImage", () => {
  test("rejects an image larger than 10 MB before making a request", async () => {
    const fetchMock = vi.fn();
    // SAFETY: vi.fn mock matches the global fetch signature for testing.
    globalThis.fetch = fetchMock as typeof fetch;
    await expect(
      uploadForumImage(new File([new Uint8Array(10 * 1024 * 1024 + 1)], "large.png")),
    ).rejects.toThrow("IMAGE_TOO_LARGE");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test.each([
    ["authorization", "IMAGE_AUTHORIZE_FAILED"],
    ["upload", "IMAGE_UPLOAD_FAILED"],
    ["completion", "IMAGE_VALIDATE_FAILED"],
  ])("maps %s failures", async (stage, message) => {
    const fetchMock = vi.fn();
    if (stage === "authorization") {
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 400 }));
    } else if (stage === "upload") {
      fetchMock
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              image: { id: "c4b7ef15-cc12-40ec-a21a-6d5ca632170a" },
              upload: { url: "https://storage.test/upload", method: "PUT", headers: {} },
            }),
            { status: 201 },
          ),
        )
        .mockResolvedValueOnce(new Response(null, { status: 400 }));
    } else {
      fetchMock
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
        .mockResolvedValueOnce(new Response(null, { status: 400 }));
    }
    // SAFETY: vi.fn mock matches the global fetch signature for testing.
    globalThis.fetch = fetchMock as typeof fetch;

    await expect(uploadForumImage(new File(["image"], "diagnostic.png"))).rejects.toThrow(message);
  });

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
    // SAFETY: vi.fn mock matches the global fetch signature for testing.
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

describe("dashboard typed API mutation helpers", () => {
  test("createComment sends POST request and returns comment", async () => {
    const mockComment = { id: "c-1", body: "Hello", isAuthor: true };
    // SAFETY: vi.fn mock matches the global fetch signature for testing.
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ comment: mockComment }), { status: 201 }),
      ) as typeof fetch;

    const result = await createComment("t-1", "Hello");
    expect(result).toEqual(mockComment);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: "/api/tickets/t-1/comments" }),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ body: "Hello" }),
      }),
    );
  });

  test("updateTicketStatus sends POST request and returns updated ticket info", async () => {
    const mockTicket = { id: "t-1", status: "IN_PROGRESS", updatedAt: "2026-01-01" };
    // SAFETY: vi.fn mock matches the global fetch signature for testing.
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ ticket: mockTicket }), { status: 200 }),
      ) as typeof fetch;

    const result = await updateTicketStatus("t-1", "IN_PROGRESS");
    expect(result).toEqual(mockTicket);
  });

  test("claimTicket sends POST request and returns assignee info", async () => {
    const mockClaim = { ticketId: "t-1", assigneeId: "u-1" };
    // SAFETY: vi.fn mock matches the global fetch signature for testing.
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(mockClaim), { status: 200 })) as typeof fetch;

    const result = await claimTicket("t-1");
    expect(result).toEqual(mockClaim);
  });

  test("selectSolution and clearSolution send appropriate requests", async () => {
    // SAFETY: vi.fn mock matches the global fetch signature for testing.
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ commentId: "c-1", isSolution: true }), { status: 200 }),
      ) as typeof fetch;

    const selectRes = await selectSolution("t-1", "c-1");
    expect(selectRes.isSolution).toBe(true);

    // SAFETY: vi.fn mock matches the global fetch signature for testing.
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ isSolution: false }), { status: 200 }),
      ) as typeof fetch;

    const clearRes = await clearSolution("t-1");
    expect(clearRes.isSolution).toBe(false);
  });

  test("deleteComment and updateComment send DELETE and PATCH requests", async () => {
    // SAFETY: vi.fn mock matches the global fetch signature for testing.
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ success: true }), { status: 200 }),
      ) as typeof fetch;

    await expect(deleteComment("t-1", "c-1")).resolves.toBeUndefined();

    const mockUpdated = { id: "c-1", body: "Updated" };
    // SAFETY: vi.fn mock matches the global fetch signature for testing.
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ comment: mockUpdated }), { status: 200 }),
      ) as typeof fetch;

    const updateRes = await updateComment("t-1", "c-1", "Updated");
    expect(updateRes).toEqual(mockUpdated);
  });

  test("createReport sends POST request with report data", async () => {
    // SAFETY: vi.fn mock matches the global fetch signature for testing.
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ report: { id: "r-1" } }), { status: 201 }),
      ) as typeof fetch;

    await expect(
      createReport({ ticketId: "t-1", reason: "SPAM", detail: "Spam content" }),
    ).resolves.toBeUndefined();
  });

  test("readTicketStatusHistory returns history array and configures query options", async () => {
    const mockHistory = [{ id: "h-1", fromStatus: "OPEN", toStatus: "IN_PROGRESS" }];
    // SAFETY: vi.fn mock matches the global fetch signature for testing.
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ history: mockHistory }), { status: 200 }),
      ) as typeof fetch;

    const history = await readTicketStatusHistory("t-1");
    expect(history).toEqual(mockHistory);

    const options = statusHistoryQueryOptions("t-1", true);
    expect(options.queryKey).toEqual(["ticket-status-history", "t-1"]);
    expect(options.enabled).toBe(true);

    const disabledOptions = statusHistoryQueryOptions(null, false);
    expect(disabledOptions.enabled).toBe(false);
  });

  test("handles 401 unauthorized errors with ApiError", async () => {
    // SAFETY: vi.fn mock matches the global fetch signature for testing.
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 401 })) as typeof fetch;

    await expect(claimTicket("t-1")).rejects.toThrow(ApiError);
  });
});
