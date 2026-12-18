import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveManga, chapterFeed, chapterPages, clearMangaDexCache } from "./mangadex.js";
const id = "00000000-0000-0000-0000-000000000001";
const response = (body) => ({ ok: true, json: async () => body });
afterEach(() => { vi.unstubAllGlobals(); clearMangaDexCache(); });
describe("MangaDex reading", () => {
  it("matches catalog title aliases without selecting an unrelated search hit", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ data: [
      { id: "wrong", attributes: { title: { en: "One Piece Party" } } },
      { id, attributes: { title: { ja: "ワンピース" }, altTitles: [{ en: "One Piece" }] } },
    ] })));
    expect((await resolveManga({ displayTitle: "One Piece" })).id).toBe(id);
  });
  it("requests paginated English chapters in reading order", async () => {
    const fetch = vi.fn().mockResolvedValue(response({ data: [], total: 120 }));
    vi.stubGlobal("fetch", fetch);
    expect((await chapterFeed(id, 100)).total).toBe(120);
    expect(fetch.mock.calls[0][0]).toContain("offset=100");
    expect(fetch.mock.calls[0][0]).toContain("translatedLanguage%5B%5D=en");
  });
  it("constructs data saver page URLs from the temporary server manifest", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ baseUrl: "https://uploads.mangadex.org", chapter: { hash: "hash", dataSaver: ["1.jpg", "2.jpg"] } })));
    expect((await chapterPages(id)).pages).toEqual(["https://uploads.mangadex.org/data-saver/hash/1.jpg", "https://uploads.mangadex.org/data-saver/hash/2.jpg"]);
  });
  it("reports rate limits and rejects malformed chapter links", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 429 }));
    await expect(chapterFeed(id)).rejects.toThrow("busy");
    await expect(chapterPages("bad-id")).rejects.toThrow("Invalid chapter");
  });
});
