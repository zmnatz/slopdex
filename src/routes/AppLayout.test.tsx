import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { FiltersProvider } from "../hooks/FiltersContext";
import { AppPage } from "../test-utils/AppPage";

vi.mock("../utils/api", () => ({
  pokeApi: {
    listAll: async () => ({
      results: [
        [1, "bulbasaur"],
        [4, "charmander"],
        [152, "chikorita"],
      ].map(([id, name]) => ({ name, url: `https://pokeapi.co/api/v2/pokemon/${id}/` })),
    }),
    getTypeList: async () => ({ results: [] }),
    // The detail page stays loading: these tests are about getting to it.
    getPokemon: () => new Promise(() => {}),
    getSpecies: () => new Promise(() => {}),
  },
}));

async function renderApp() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FiltersProvider>
        <AppPage>
          <p>Home</p>
        </AppPage>
      </FiltersProvider>
    </QueryClientProvider>,
  );
  await screen.findByRole("link", { name: /bulbasaur/ });
}

const press = (key: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key });
const search = () => screen.getByPlaceholderText<HTMLInputElement>("Search all generations...");
const row = (name: string) => screen.getByRole("link", { name: new RegExp(name) });
const heading = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name} ?\\d`) });
const focused = () => document.activeElement;
const toggle = () => screen.getByRole("button", { name: /^(Hide|Show) sidebar$/ });

beforeEach(() => {
  localStorage.clear();
  // A desktop-width window.
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});

describe("AppLayout keyboard", () => {
  it("jumps to search with /", async () => {
    await renderApp();
    press("/");
    expect(focused()).toBe(search());
  });

  it("types shortcut characters into the search box instead of acting on them", async () => {
    await renderApp();
    press("/");
    press("s");
    press("?");
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows and hides the sidebar with S or its button, remembering the choice", async () => {
    await renderApp();
    press("s");
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(localStorage.getItem("slopdex.sidebar.open")).toBe("false");
    fireEvent.click(toggle());
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(localStorage.getItem("slopdex.sidebar.open")).toBe("true");
  });

  it("starts hidden when it was left hidden, and / brings it back", async () => {
    localStorage.setItem("slopdex.sidebar.open", "false");
    render(
      <QueryClientProvider client={new QueryClient()}>
        <FiltersProvider>
          <AppPage>
            <p>Home</p>
          </AppPage>
        </FiltersProvider>
      </QueryClientProvider>,
    );
    await screen.findByText("Home");
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    press("/");
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(focused()).toBe(search());
  });

  it("moves focus to the page when S hides the sidebar it was in", async () => {
    await renderApp();
    act(() => row("bulbasaur").focus());
    press("s");
    expect(focused()).toBe(screen.getByRole("main"));
  });

  it("walks from search through results and generation headings", async () => {
    await renderApp();
    press("/");
    press("ArrowDown");
    expect(focused()).toBe(row("bulbasaur"));
    press("ArrowUp");
    expect(focused()).toBe(heading("Generation I"));
    press("ArrowUp");
    expect(focused()).toBe(heading("Generation I"));
    press("ArrowDown");
    press("ArrowDown");
    press("ArrowDown");
    expect(focused()).toBe(heading("Generation II"));
  });

  it("skips the Pokémon of a folded generation", async () => {
    await renderApp();
    act(() => heading("Generation I").focus());
    fireEvent.click(heading("Generation I"));
    press("ArrowDown");
    expect(focused()).toBe(heading("Generation II"));
  });

  it("makes the whole list a single Tab stop", async () => {
    await renderApp();
    const stops = () =>
      Array.from(document.querySelectorAll<HTMLElement>("[data-nav]")).filter(
        (el) => el.tabIndex === 0,
      );
    expect(stops()).toEqual([heading("Generation I")]);
    act(() => row("charmander").focus());
    expect(stops()).toEqual([row("charmander")]);
  });

  it("opens the first match on Enter and leaves focus on it", async () => {
    await renderApp();
    press("/");
    fireEvent.change(search(), { target: { value: "ch" } });
    press("Enter");
    expect(focused()).toBe(row("charmander"));
    await waitFor(() => expect(row("charmander").className).toContain("Mui-selected"));
  });

  it("does nothing on Enter with an empty search", async () => {
    await renderApp();
    press("/");
    press("Enter");
    expect(focused()).toBe(search());
  });

  it("clears the search on Escape, then leaves for the page", async () => {
    await renderApp();
    press("/");
    fireEvent.change(search(), { target: { value: "ch" } });
    press("Escape");
    expect(search().value).toBe("");
    expect(focused()).toBe(search());
    press("Escape");
    expect(focused()).toBe(screen.getByRole("main"));
  });

  it("lists the sidebar's keys on ?", async () => {
    await renderApp();
    press("?");
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Search")).toBeTruthy();
    expect(within(dialog).queryByText("Flip the card")).toBeNull();
  });
});
