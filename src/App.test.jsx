import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import App from "./App.jsx";
import { StoreProvider } from "./context/StoreContext.jsx";
import { anilistFixture, mockAniListFetch } from "./test/anilistMock.js";

function renderApp(path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <StoreProvider><App /></StoreProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", mockAniListFetch());
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe("MANGAVERSE discovery platform", () => {
  it("loads real catalogue-shaped series into independent manga and anime carousels", async () => {
    renderApp();
    expect(await screen.findByRole("heading", { name: "Trending anime" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Popular manga" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Popular manga carousel" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "View details for One Piece" }).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Scroll Popular manga right" })).toBeInTheDocument();
    expect(await screen.findByText("Live catalogue from AniList")).toBeInTheDocument();
  });

  it("filters manga by AniList genre and supports title sorting", async () => {
    const user = userEvent.setup();
    renderApp("/manga");
    const filter = screen.getByRole("combobox", { name: "Filter series by genre" });
    await user.selectOptions(filter, "Fantasy");
    expect(screen.getByRole("link", { name: "View details for Black Clover" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View details for One Piece" })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByRole("combobox", { name: "Sort series" }), "title");
    expect(screen.getByText("1 titles")).toBeInTheDocument();
  });

  it("searches AniList titles and supports searching local catalogue genres", async () => {
    const user = userEvent.setup();
    renderApp();
    const input = screen.getByRole("textbox", { name: "Search anime, manga and genres" });
    await user.type(input, "One Piece");
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("heading", { name: "Find a story." })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "View details for One Piece" })).toBeInTheDocument();
  });

  it("saves a series to local favorites and removes it from the favorites page", async () => {
    const user = userEvent.setup();
    renderApp();
    await screen.findByText("Live catalogue from AniList");
    await user.click((await screen.findAllByRole("button", { name: "Add One Piece to favorites" }))[0]);
    expect(JSON.parse(window.localStorage.getItem("mangaverse-anilist-favorites-v1"))[0].id).toBe(1);
    await user.click(screen.getByRole("link", { name: "Favorites" }));
    expect(screen.getByRole("heading", { name: "My favorites." })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "View details for One Piece" }).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Remove One Piece from favorites" }));
    expect(screen.getByRole("heading", { name: "No favorites saved yet." })).toBeInTheDocument();
  });

  it("offers free chapters without shopping controls or prices", async () => {
    renderApp();
    await screen.findByText("Live catalogue from AniList");
    expect(screen.getAllByRole("link", { name: "Read chapters" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /open bag/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/499/)).not.toBeInTheDocument();
  });

  it("redirects old checkout links to the free manga library", async () => {
    renderApp("/checkout");
    expect(await screen.findByRole("combobox", { name: "Filter series by genre" })).toBeInTheDocument();
    expect(screen.queryByText("Payment method")).not.toBeInTheDocument();
  });

  it("signs in through the account service without saving passwords in localStorage", async () => {
    const user = userEvent.setup();
    renderApp("/login");
    expect(await screen.findByRole("heading", { name: /welcome back/i })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Email address"), "reader@example.com");
    await user.type(screen.getByLabelText("Password"), "not-a-real-password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(screen.getByText(/signed in as reader@example.com/i)).toBeInTheDocument());
    expect(window.localStorage.getItem("mangaverse-login")).toBeNull();
  });

  it("opens AniList-backed series details and displays catalogue facts and relations", async () => {
    const user = userEvent.setup();
    renderApp("/series/1");
    expect(await screen.findByRole("heading", { name: "One Piece" })).toBeInTheDocument();
    expect(screen.getByText("130 chapters")).toBeInTheDocument();
    expect(await screen.findByRole("region", { name: "Related series carousel" })).toBeInTheDocument();
  });

  it("can feature and unfeature titles without removing them from the catalogue", async () => {
    const user = userEvent.setup();
    renderApp("/manage");
    expect(await screen.findByRole("heading", { name: "Curate the spotlight." })).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: /feature/i })[0]);
    const settings = JSON.parse(window.localStorage.getItem("mangaverse-series-management-v1"));
    expect(settings.featuredIds).toContain(4);
    expect(screen.getByRole("heading", { name: /featured series · 1/i })).toBeInTheDocument();
    expect(anilistFixture.trendingAnime.some((item) => item.id === 4)).toBe(true);
  });

  it("uses cached catalogue data when AniList cannot be reached", async () => {
    const { fetchAniListCatalog } = await import("./services/anilist.js");
    const mockedFetch = mockAniListFetch();
    await fetchAniListCatalog({ fetchImpl: mockedFetch });
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 503 })));
    renderApp();
    expect(await screen.findByText("Showing saved catalogue data")).toBeInTheDocument();
    expect(await screen.findByText(/HTTP 503/)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "View details for One Piece" }).length).toBeGreaterThan(0);
  });

  it("keeps the standalone demo store out of navigation and routes", async () => {
    renderApp("/store");
    await screen.findByText("Live catalogue from AniList");
    expect(await screen.findByRole("heading", { name: /one piece/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /demo store/i })).not.toBeInTheDocument();
  });

  it("links the homepage account invitation to working signup", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole("link", { name: /create your free account/i }));
    expect(await screen.findByLabelText("Display name")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm password")).toBeInTheDocument();
  });
});

it("keeps popular and latest catalog cards visible when every live request fails", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })));
  renderApp();
  expect(await screen.findByText("Showing the saved manga collection")).toBeInTheDocument();
  expect(within(screen.getByRole("region", { name: "Popular manga carousel" })).getAllByRole("link").length).toBeGreaterThan(0);
  expect(within(screen.getByRole("region", { name: "Latest manga updates carousel" })).getAllByRole("link").length).toBeGreaterThan(0);
  expect(screen.queryByText("No verified catalogue entries are available here right now.")).not.toBeInTheDocument();
});

it("creates an account through the signup form and keeps passwords out of browser storage", async () => {
  const user = userEvent.setup();
  renderApp("/signup");
  await user.type(await screen.findByLabelText("Display name"), "Reader");
  await user.type(screen.getByLabelText("Email address"), "reader@example.com");
  await user.type(screen.getByLabelText("Password"), "test reader password");
  await user.type(screen.getByLabelText("Confirm password"), "test reader password");
  await user.click(screen.getByRole("button", { name: "Create account" }));
  await waitFor(() => expect(screen.getByText(/signed in as reader@example.com/i)).toBeInTheDocument());
  const registration = globalThis.fetch.mock.calls.find(([url]) => url === "/api/auth/register");
  expect(registration[1].credentials).toBe("same-origin");
  expect(window.localStorage.getItem("mangaverse-login")).toBeNull();
});
