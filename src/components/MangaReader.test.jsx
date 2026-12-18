import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ChapterList, MangaReader } from "./MangaReader.jsx";
import { resolveManga, chapterFeed, chapterPages } from "../services/mangadex.js";
vi.mock("../services/mangadex.js", () => ({ resolveManga: vi.fn(), chapterFeed: vi.fn(), chapterPages: vi.fn() }));
beforeEach(() => { vi.spyOn(window, "scrollTo").mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
it("opens hosted chapters locally and publisher chapters externally", async () => {
  resolveManga.mockResolvedValue({ id: "manga", relationships: [] });
  chapterFeed.mockResolvedValue({ total: 2, chapters: [
    { id: "chapter", attributes: { chapter: "1" } },
    { id: "external", attributes: { chapter: "2", externalUrl: "https://publisher.example/chapter" } },
  ] });
  render(<MemoryRouter><ChapterList media={{ id: 1, displayTitle: "One Piece" }} /></MemoryRouter>);
  expect(await screen.findByRole("button", { name: /Chapter 1/ })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Chapter 2/ })).toHaveAttribute("href", "https://publisher.example/chapter");
});
it("shows a helpful empty state when the series has no match", async () => {
  resolveManga.mockResolvedValue(null);
  render(<MemoryRouter><ChapterList media={{ id: 2 }} /></MemoryRouter>);
  expect(await screen.findByText(/No chapters are available/)).toBeInTheDocument();
});
it("renders actual chapter pages from the manifest", async () => {
  chapterPages.mockResolvedValue({ pages: ["https://example.test/page.jpg"] });
  render(<MemoryRouter initialEntries={["/read/chapter"]}><Routes><Route path="/read/:chapterId" element={<MangaReader />} /></Routes></MemoryRouter>);
  expect(await screen.findByRole("img", { name: "Manga page 1" })).toHaveAttribute("src", "https://example.test/page.jpg");
});

it("keeps an unavailable chapter on the series page and explains the missing pages", async () => {
  resolveManga.mockResolvedValue({ id: "manga", relationships: [] });
  chapterFeed.mockResolvedValue({ total: 1, chapters: [{ id: "gone", attributes: { chapter: "1" } }] });
  chapterPages.mockRejectedValue(new Error("Page images are unavailable from MangaDex."));
  render(<MemoryRouter><ChapterList media={{ id: 3 }} /></MemoryRouter>);
  await userEvent.click(await screen.findByRole("button", { name: /Chapter 1/ }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Page images are unavailable");
});

it("renders a recoverable feed network error without crashing", async () => {
  resolveManga.mockRejectedValueOnce(new Error("Cannot reach the manga service."));
  render(<MemoryRouter><ChapterList media={{ id: 4 }} /></MemoryRouter>);
  expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the manga service");
  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
});
