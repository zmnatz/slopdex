import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { renderWithRouter } from "../test-utils/renderWithRouter";
import { dealDurationMs, MISMATCH_DELAY_MS, SHOWDOWN_MS } from "../utils/memoryGame";
import { MemoryRoute } from "./MemoryRoute";

const { getPokemon, getArtworkBase64, audioInstances } = vi.hoisted(() => ({
  getPokemon: vi.fn(),
  getArtworkBase64: vi.fn(),
  audioInstances: [] as { src: string; volume: number; paused: boolean }[],
}));

vi.mock("../utils/api", () => ({ pokeApi: { getPokemon, getArtworkBase64 } }));

vi.stubGlobal(
  "Audio",
  class {
    volume = 1;
    paused = false;
    src: string;
    constructor(src: string) {
      this.src = src;
      audioInstances.push(this);
    }
    play() {
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
  },
);

const pokemonData = (id: string) => ({
  name: `mon-${id}`,
  sprites: {
    front_default: `art-${id}`,
    other: { "official-artwork": { front_default: `art-${id}` } },
  },
  cries: { latest: `cry-${id}`, legacy: "" },
});

function setBoardArea(width: number, height: number) {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(height);
}

/** Dealt cards, each knowing which Pokémon it hides (from its artwork). */
function cards() {
  return screen.getAllByTestId("memory-card").map((element) => ({
    element,
    art: element.querySelector("img")?.getAttribute("src") ?? "",
  }));
}

function pairedCards() {
  const all = cards();
  const first = all[0];
  const partner = all.find((c) => c !== first && c.art === first.art);
  const other = all.find((c) => c.art !== first.art);
  if (!partner || !other) throw new Error("expected at least two Pairs");
  return { first, partner, other };
}

/** The player whose turn the scoreboard highlights. */
function activePlayer() {
  return within(screen.getByTestId("scoreboard"))
    .getAllByText(/^Player \d$/)
    .find((el) => el.parentElement?.getAttribute("aria-current") === "true")?.textContent;
}

/** Flip two cards that aren't a Pair, and wait for the turn to pass to `next`. */
async function missUntil(next: string, ...picked: ReturnType<typeof cards>) {
  const [first, other] = picked.length ? picked : [pairedCards().first, pairedCards().other];
  fireEvent.click(first.element);
  fireEvent.click(other.element);
  await waitFor(() => expect(activePlayer()).toBe(next), { timeout: MISMATCH_DELAY_MS + 500 });
}

/** The dealt cards grouped into their Pairs. */
function pairs() {
  const all = cards();
  return [...new Set(all.map((c) => c.art))].map((art) => all.filter((c) => c.art === art));
}

/** Match each of the `toMatch` Pairs (by default all), in the current player's turn. */
function matchAll(toMatch = pairs()) {
  toMatch.flat().forEach((card) => fireEvent.click(card.element));
}

async function renderDealt() {
  await renderWithRouter(<MemoryRoute />, "/memory");
  return screen.findByRole("button", { name: "Start" }, { timeout: 5000 });
}

/** Press Start and wait for the deal to finish, so the cards can be flipped. */
async function startAndDeal(startButton: HTMLElement) {
  fireEvent.click(startButton);
  await waitFor(() => expect((cards()[0].element as HTMLButtonElement).disabled).toBe(false), {
    timeout: dealDurationMs(cards().length) + 500,
  });
}

/** The Board is laid out and in play: no Start button, no Deal, cards flippable. */
function expectInPlay() {
  expect(screen.queryByRole("button", { name: "Start" })).toBeNull();
  expect(screen.getByTestId("memory-board").getAttribute("aria-busy")).toBe("false");
  expect(cards().every((c) => !(c.element as HTMLButtonElement).disabled)).toBe(true);
}

/** Drag the card size slider to `step` (0 = smallest cards) and release it. */
async function resizeTo(step: number) {
  const slider = screen.getByRole("slider", { name: "Card size" });
  await act(async () => {
    fireEvent.change(slider, { target: { value: step } });
  });
}

beforeEach(() => {
  localStorage.clear();
  audioInstances.length = 0;
  setBoardArea(400, 400); // 2×2 at the default card size: two Pairs.
  getPokemon.mockReset().mockImplementation(async (id: string) => pokemonData(id));
  getArtworkBase64.mockReset().mockImplementation(async (url: string) => `data:${url}`);
});

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(window.screen, "orientation");
});

describe("MemoryRoute", () => {
  it("deals every Pokémon as a Pair, face down, with the timer at 0:00", async () => {
    await renderDealt();
    const dealt = cards();
    expect(dealt).toHaveLength(4);
    expect(new Set(dealt.map((c) => c.art)).size).toBe(2);
    expect(screen.getAllByLabelText(/face down/)).toHaveLength(4);
    expect(screen.getByRole("timer").textContent).toBe("0:00");
  });

  it("outlines the grid it will deal while the cards load", async () => {
    getPokemon.mockImplementation(() => new Promise(() => {}));
    await renderWithRouter(<MemoryRoute />, "/memory");
    await waitFor(() => expect(screen.getAllByTestId("card-spot")).toHaveLength(4));
    expect(screen.queryAllByTestId("memory-card")).toHaveLength(0);
  });

  it("shows only artwork on a flipped card, not a name or types", async () => {
    await startAndDeal(await renderDealt());
    fireEvent.click(cards()[0].element);
    const card = cards()[0].element;
    expect(card.textContent).toBe("");
    expect(card.querySelector("img")).toBeTruthy();
  });

  it("does not let cards flip before Start", async () => {
    await renderDealt();
    fireEvent.click(cards()[0].element);
    expect(screen.getAllByLabelText(/face down/)).toHaveLength(4);
    expect(audioInstances).toHaveLength(0);
  });

  it("deals the cards on Start, holding play and the timer until the last card lands", async () => {
    fireEvent.click(await renderDealt());
    expect(screen.queryByRole("button", { name: "Start" })).toBeNull();
    expect(screen.getByTestId("memory-board").getAttribute("aria-busy")).toBe("true");
    fireEvent.click(cards()[0].element);
    expect(screen.getAllByLabelText(/face down/)).toHaveLength(4);
    expect(audioInstances).toHaveLength(0);

    await waitFor(
      () => expect(screen.getByTestId("memory-board").getAttribute("aria-busy")).toBe("false"),
      { timeout: dealDurationMs(4) + 500 },
    );
    fireEvent.click(cards()[0].element);
    expect(screen.getAllByLabelText(/face down/)).toHaveLength(3);
  });

  it("locks the slider and player count on the first move, not on Start", async () => {
    const startButton = await renderDealt();
    const slider = screen.getByRole("slider", { name: "Card size" }) as HTMLInputElement;
    const twoPlayers = screen.getByRole("button", { name: "2 players" }) as HTMLButtonElement;

    await startAndDeal(startButton);
    expect(slider.disabled).toBe(false);
    expect(twoPlayers.disabled).toBe(false);

    fireEvent.click(cards()[0].element);
    expect(slider.disabled).toBe(true);
    expect(twoPlayers.disabled).toBe(true);
  });

  it("keeps a matched Pair face up", async () => {
    await startAndDeal(await renderDealt());
    const { first, partner } = pairedCards();
    fireEvent.click(first.element);
    fireEvent.click(partner.element);
    expect(screen.getAllByLabelText(/matched/)).toHaveLength(2);
    expect(first.element.getAttribute("aria-disabled")).toBe("true");
  });

  it("flips a mismatch back after the delay", async () => {
    await startAndDeal(await renderDealt());
    const { first, other } = pairedCards();
    fireEvent.click(first.element);
    fireEvent.click(other.element);
    expect(screen.getAllByLabelText(/face down/)).toHaveLength(2);
    await waitFor(() => expect(screen.getAllByLabelText(/face down/)).toHaveLength(4), {
      timeout: MISMATCH_DELAY_MS + 500,
    });
  });

  it("plays a cry on each flip at the shared volume, cutting off the previous one", async () => {
    await startAndDeal(await renderDealt());
    const { first, partner } = pairedCards();
    fireEvent.click(first.element);
    expect(audioInstances).toHaveLength(1);
    expect(audioInstances[0].volume).toBe(0.3);
    fireEvent.click(partner.element);
    expect(audioInstances).toHaveLength(2);
    expect(audioInstances[0].paused).toBe(true);
  });

  it("finishes after the last match, then Play Again deals a new Board and unlocks the slider", async () => {
    await startAndDeal(await renderDealt());
    const dealtBefore = cards();
    for (const art of new Set(dealtBefore.map((c) => c.art))) {
      for (const card of dealtBefore.filter((c) => c.art === art)) fireEvent.click(card.element);
    }
    const status = await screen.findByRole("status");
    expect(status.textContent).toMatch(/All matched! 0:0\d/);

    fireEvent.click(screen.getByRole("button", { name: "Play Again" }));
    await screen.findByRole("button", { name: "Start" });
    expect(screen.getByRole("timer").textContent).toBe("0:00");
    expect((screen.getByRole("slider") as HTMLInputElement).disabled).toBe(false);
  });

  it("quietly replaces a Pokémon that fails to load", async () => {
    getPokemon.mockImplementationOnce(async () => {
      throw new Error("boom");
    });
    await renderDealt();
    expect(cards()).toHaveLength(4);
    expect(screen.queryByText(/Couldn't load/)).toBeNull();
  }, 5000);

  it("shows Try again when too many Pokémon fail, and recovers", async () => {
    getPokemon.mockRejectedValue(new Error("offline"));
    await renderWithRouter(<MemoryRoute />, "/memory");
    const retry = await screen.findByRole("button", { name: "Try again" }, { timeout: 8000 });
    expect(screen.getByText("Couldn't load the cards")).toBeTruthy();

    getPokemon.mockImplementation(async (id: string) => pokemonData(id));
    fireEvent.click(retry);
    await screen.findByRole("button", { name: "Start" }, { timeout: 8000 });
  }, 20000);

  it("re-deals at the new size when the slider is released, remembering the size", async () => {
    setBoardArea(760, 400);
    await renderDealt();
    const slider = screen.getByRole("slider", { name: "Card size" });
    expect(slider.getAttribute("aria-valuetext")).toBe("10 cards");
    await act(async () => {
      fireEvent.change(slider, { target: { value: 0 } });
    });
    await waitFor(() => expect(cards().length).toBeGreaterThan(10));
    expect(slider.getAttribute("aria-valuetext")).toBe(`${cards().length} cards`);
    expect(localStorage.getItem("slopdex.memory.cardSize")).toBe("64");
  });

  it("steps the slider only between sizes that deal a different Board", async () => {
    setBoardArea(760, 400);
    await renderDealt();
    const slider = screen.getByRole("slider", { name: "Card size" });
    const counts: string[] = [];
    for (
      let step = Number(slider.getAttribute("min"));
      step <= Number(slider.getAttribute("max"));
      step++
    ) {
      await act(async () => {
        fireEvent.change(slider, { target: { value: step } });
      });
      counts.push(slider.getAttribute("aria-valuetext") ?? "");
    }
    expect(counts.length).toBeGreaterThan(2);
    expect(new Set(counts).size).toBe(counts.length);
  });

  it.each([
    { change: "smaller cards", step: 0 },
    { change: "bigger cards", step: 99 },
  ])(
    "puts $change picked after Start straight into play, without dealing",
    async ({ step }) => {
      setBoardArea(760, 400);
      await startAndDeal(await renderDealt());
      const before = cards().length;
      await new Promise((resolve) => setTimeout(resolve, 1100));
      expect(screen.getByRole("timer").textContent).toBe("0:01");

      await resizeTo(step);
      await waitFor(() => expect(cards().length).not.toBe(before));
      expectInPlay();
      expect(screen.getByRole("timer").textContent).toBe("0:00");
      fireEvent.click(cards()[0].element);
      expect(screen.getAllByLabelText(/face down/)).toHaveLength(cards().length - 1);
    },
    15000,
  );

  it("ends the Deal when a new size is picked while the cards are still being dealt", async () => {
    setBoardArea(760, 400);
    fireEvent.click(await renderDealt());
    await resizeTo(0);
    await waitFor(() => expect(cards().length).toBeGreaterThan(10));
    expectInPlay();
  }, 15000);

  it("changes the player count after Start, before the first move", async () => {
    await startAndDeal(await renderDealt());
    fireEvent.click(screen.getByRole("button", { name: "2 players" }));
    expect(screen.getByLabelText("Player 2 score").textContent).toBe("0");
    expect(screen.queryByRole("button", { name: "Start" })).toBeNull();
    expect((cards()[0].element as HTMLButtonElement).disabled).toBe(false);
  });

  it("keeps Start pressed through Try again when a resized Board fails to load", async () => {
    setBoardArea(760, 400);
    await startAndDeal(await renderDealt());
    getPokemon.mockRejectedValue(new Error("offline"));
    await resizeTo(0);
    const retry = await screen.findByRole("button", { name: "Try again" }, { timeout: 8000 });

    getPokemon.mockImplementation(async (id: string) => pokemonData(id));
    fireEvent.click(retry);
    await waitFor(() => expect(screen.queryAllByTestId("memory-card").length).toBeGreaterThan(0), {
      timeout: 8000,
    });
    expectInPlay();
  }, 30000);

  it("keeps the scoreboard up while a resized Board loads", async () => {
    setBoardArea(760, 400);
    await renderDealt();
    fireEvent.click(screen.getByRole("button", { name: "4 players" }));
    getPokemon.mockImplementation(() => new Promise(() => {}));
    await resizeTo(0);

    await screen.findByText("Dealing cards...");
    expect(screen.getAllByLabelText(/^Player \d score$/)).toHaveLength(4);
  });

  it("rearranges the same cards when the device turns, without a new Board", async () => {
    setBoardArea(760, 400);
    let angle = 0;
    const listeners = new Set<() => void>();
    Object.defineProperty(window.screen, "orientation", {
      configurable: true,
      value: {
        get angle() {
          return angle;
        },
        addEventListener: (_: string, fn: () => void) => listeners.add(fn),
        removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
      },
    });

    await startAndDeal(await renderDealt());
    const before = cards().map((c) => c.art);
    const board = screen.getByTestId("memory-board");
    const columns = () => getComputedStyle(board).gridTemplateColumns.match(/repeat\((\d+)/)?.[1];
    const dealtCols = columns();

    fireEvent.click(cards()[0].element);
    act(() => {
      angle = 90;
      listeners.forEach((fn) => fn());
    });

    expect(columns()).not.toBe(dealtCols);
    expect(
      cards()
        .map((c) => c.art)
        .sort(),
    ).toEqual([...before].sort());
    expect(screen.getByRole("button", { name: /^Card \d+, mon-/ })).toBeTruthy();
  });

  it("plays two players: turns alternate on a mismatch, matches score, and the final score shows", async () => {
    const startButton = await renderDealt();
    fireEvent.click(screen.getByRole("button", { name: "2 players" }));
    expect(screen.getByLabelText("Player 1 score").textContent).toBe("0");
    await startAndDeal(startButton);

    expect(activePlayer()).toBe("Player 1");

    await missUntil("Player 2");
    expect(screen.getByRole("button", { name: "2 players" }).getAttribute("aria-pressed")).toBe(
      "true",
    );

    matchAll();

    // The teams fight first: Player 2's two Pokémon against Player 1's none.
    const winningTeam = screen.getByRole("group", { name: "Player 2's team" });
    expect(
      within(winningTeam)
        .getAllByRole("img")
        .map((img) => img.getAttribute("alt")),
    ).toEqual(
      expect.arrayContaining([expect.stringMatching(/^mon-/), expect.stringMatching(/^mon-/)]),
    );
    expect(within(winningTeam).getAllByRole("img")).toHaveLength(2);
    expect(screen.queryByRole("status")).toBeNull();

    // Then the winner is declared, within a few seconds.
    const status = await screen.findByRole("status", undefined, { timeout: SHOWDOWN_MS + 1000 });
    expect(status.textContent).toMatch(/Player 2 wins!/);
    expect(status.textContent).toMatch(/Final score: 0 – 2/);
  }, 10000);

  it.each([3, 4])(
    "plays %i players: turns go round, and every team joins the Showdown",
    async (count) => {
      const startButton = await renderDealt();
      fireEvent.click(screen.getByRole("button", { name: `${count} players` }));
      expect(screen.getAllByLabelText(/^Player \d score$/)).toHaveLength(count);
      await startAndDeal(startButton);

      for (let player = 2; player <= count; player++) await missUntil(`Player ${player}`);
      matchAll();

      expect(screen.getAllByRole("group", { name: /^Player \d's team$/ })).toHaveLength(count);
      const status = await screen.findByRole("status", undefined, { timeout: SHOWDOWN_MS + 1000 });
      expect(status.textContent).toContain(`Player ${count} wins!`);
      const finalScore = [...Array<number>(count - 1).fill(0), 2].join(" – ");
      expect(status.textContent).toContain(`Final score: ${finalScore}`);
    },
    15000,
  );

  it("names the players who share the lead when only some of them tie", async () => {
    setBoardArea(600, 400); // 4×2 at the default card size: four Pairs.
    const startButton = await renderDealt();
    fireEvent.click(screen.getByRole("button", { name: "3 players" }));
    await startAndDeal(startButton);

    const dealt = pairs();
    matchAll(dealt.slice(0, 2)); // Player 1 matches two Pairs,
    await missUntil("Player 2", dealt[2][0], dealt[3][0]);
    matchAll(dealt.slice(2)); // then Player 2 the other two.

    const status = await screen.findByRole("status", undefined, { timeout: SHOWDOWN_MS + 1000 });
    expect(status.textContent).toContain("Player 1 & Player 2 tie!");
    expect(status.textContent).toContain("Final score: 2 – 2 – 0");
  }, 15000);
});

describe("MemoryRoute keyboard", () => {
  const press = (key: string, options: KeyboardEventInit = {}) =>
    fireEvent.keyDown(document.activeElement ?? document.body, { key, ...options });

  /** The position (1-based) of the marked card, or null when none is marked. */
  const marked = () => {
    const all = screen.getAllByTestId("memory-card");
    const found = all.filter((card) => card.dataset.selected);
    expect(found.length).toBeLessThanOrEqual(1);
    return found.length ? all.indexOf(found[0]) + 1 : null;
  };

  /** Deal a 3×2 Board and wait until it's in play. Starting by keyboard marks a card. */
  async function startBoard() {
    setBoardArea(450, 300);
    await startAndDeal(await renderDealt());
    expect(screen.getAllByTestId("memory-card")).toHaveLength(6);
  }

  it("selects Start on load, then the top-left card once dealt", async () => {
    const startButton = await renderDealt();
    await waitFor(() => expect(document.activeElement).toBe(startButton));
    await startAndDeal(startButton);
    await waitFor(() => expect(marked()).toBe(1));
    expect(document.activeElement).toBe(cards()[0].element);
  });

  it("moves with the arrow keys, stopping at the edges", async () => {
    await startBoard();
    press("ArrowLeft");
    press("ArrowUp");
    expect(marked()).toBe(1);
    press("ArrowRight");
    press("ArrowRight");
    press("ArrowRight");
    expect(marked()).toBe(3);
    press("ArrowDown");
    press("ArrowDown");
    expect(marked()).toBe(6);
    expect(document.activeElement).toBe(cards()[5].element);
  });

  it("is a single Tab stop", async () => {
    await startBoard();
    press("ArrowRight");
    expect(cards().map((c) => c.element.tabIndex)).toEqual([-1, 0, -1, -1, -1, -1]);
  });

  it.each([" ", "Enter"])("flips the selected card with %j", async (key) => {
    await startBoard();
    press("ArrowRight");
    press(key);
    expect(cards()[1].element.getAttribute("aria-label")).not.toContain("face down");
    expect(audioInstances).toHaveLength(1);
  });

  it("moves onto matched cards, which can't be flipped again", async () => {
    await startBoard();
    const [pair] = pairs();
    matchAll([pair]);
    const target = cards().findIndex((c) => c.element === pair[0].element);
    act(() => pair[0].element.focus());
    press("Enter");
    expect(marked()).toBe(target + 1);
    expect(audioInstances).toHaveLength(2);
  });

  it("marks nothing after a mouse start until a key is used, which doesn't move yet", async () => {
    const startButton = await renderDealt();
    fireEvent.click(startButton, { detail: 1 });
    await waitFor(() => expect(cards()[0].element.getAttribute("aria-disabled")).toBe("false"), {
      timeout: dealDurationMs(4) + 500,
    });
    expect(marked()).toBeNull();
    press("ArrowRight");
    expect(marked()).toBe(1);
    press("ArrowRight");
    expect(marked()).toBe(2);
  });

  it("moves the same mark with the mouse", async () => {
    await startBoard();
    fireEvent.pointerMove(cards()[4].element);
    expect(marked()).toBe(5);
    press("ArrowLeft");
    expect(marked()).toBe(4);
  });

  it("leaves the arrow keys to the card size slider", async () => {
    await startBoard();
    act(() => screen.getByRole("slider", { name: "Card size" }).focus());
    press("ArrowRight");
    expect(marked()).toBe(1);
  });

  it("ignores keys with Ctrl, Cmd or Alt", async () => {
    await startBoard();
    press("ArrowRight", { ctrlKey: true });
    press("ArrowRight", { metaKey: true });
    press("ArrowRight", { altKey: true });
    expect(marked()).toBe(1);
  });

  it("lists its keys on ?, and ignores the Board's keys while the list is open", async () => {
    await startBoard();
    press("?");
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Choose a card")).toBeTruthy();
    expect(within(dialog).queryByText("Search")).toBeNull();
    press("ArrowRight");
    expect(marked()).toBe(1);
  });

  it("selects Play Again once the Board is finished", async () => {
    await startAndDeal(await renderDealt());
    matchAll();
    const playAgain = await screen.findByRole("button", { name: "Play Again" });
    await waitFor(() => expect(document.activeElement).toBe(playAgain), { timeout: 2000 });
  });
});
