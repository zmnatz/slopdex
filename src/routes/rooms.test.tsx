import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createFakeRoomLink } from "../test-utils/fakeRoomLink";
import { renderWithRouter } from "../test-utils/renderWithRouter";
import { dealDurationMs, MISMATCH_DELAY_MS } from "../utils/memoryGame";
import { GameRoute } from "./GameRoute";
import { MemoryRoute } from "./MemoryRoute";

const holder = vi.hoisted(() => ({ link: null as unknown }));
const link = () => holder.link as ReturnType<typeof createFakeRoomLink>;

vi.mock("../utils/roomLink", () => ({
  openRoom: (...args: unknown[]) =>
    (link().module.openRoom as (...a: unknown[]) => unknown)(...args),
  joinRoom: (...args: unknown[]) =>
    (link().module.joinRoom as (...a: unknown[]) => unknown)(...args),
}));

const pokemonData = (id: string) => ({
  name: `mon-${id}`,
  sprites: {
    front_default: `art-${id}`,
    other: { "official-artwork": { front_default: `art-${id}` } },
  },
  cries: { latest: "", legacy: "" },
  types: [],
  stats: [],
  abilities: [],
  moves: [],
  game_indices: [],
  height: 1,
  weight: 1,
  base_experience: 1,
});

vi.mock("../utils/api", () => ({
  pokeApi: {
    getPokemon: async (id: string) => pokemonData(id),
    getSpecies: async () => ({
      generation: { name: "generation-i" },
      evolution_chain: { url: "" },
      flavor_text_entries: [],
      genera: [],
    }),
    getArtworkBase64: async (url: string) => `data:${url}`,
    artworkUrl: (id: number) => `art-${id}`,
  },
}));

vi.stubGlobal(
  "Audio",
  class {
    play() {
      return Promise.resolve();
    }
    pause() {}
  },
);

const AREA = { width: 400, height: 400 };

beforeEach(() => {
  holder.link = createFakeRoomLink();
  localStorage.clear();
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(AREA.width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(AREA.height);
});
afterEach(() => vi.restoreAllMocks());

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const cardButtons = () => screen.getAllByTestId("memory-card") as HTMLButtonElement[];
const cardsEnabled = () => cardButtons().some((c) => !c.disabled);
const score = (player: number) => screen.getByLabelText(`Player ${player} score`).textContent;

async function host() {
  click("Play on several devices");
  click("Host");
  link().open();
}

async function closeDialog() {
  click("Done");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}

/** Tap three Pokémon in the Join dialog, and connect. */
async function join() {
  click("Play on several devices");
  click("Join");
  ["Mudkip", "Eevee", "Pikachu"].forEach((name) => click(name));
  await link().acceptJoin();
}

/** Two card indexes that aren't a Pair, then two that are. */
function picks(ids: number[]) {
  const partner = ids.indexOf(ids[0], 1);
  return { miss: [0, ids.findIndex((id) => id !== ids[0])], pair: [0, partner] };
}

describe("hosting Memory Match", () => {
  async function hostWithGuest(localPlayers = 1) {
    await renderWithRouter(<MemoryRoute />, "/memory");
    await screen.findByRole("button", { name: "Start" });
    if (localPlayers > 1) click(`${localPlayers} players`);
    await host();
    const guest = link().connectGuest("guest-a", AREA);
    await closeDialog();
    return guest;
  }

  async function start(guest: ReturnType<ReturnType<typeof createFakeRoomLink>["connectGuest"]>) {
    guest.send({ type: "loaded", boardId: guest.shared().game.board.id });
    click("Start");
    await waitFor(() => expect(guest.shared().game.phase).toBe("playing"), {
      timeout: dealDurationMs(4) + 500,
    });
  }

  it("shows three Pokémon to join with", async () => {
    await renderWithRouter(<MemoryRoute />, "/memory");
    await host();
    const code = screen.getByRole("list", { name: "Your game's Pokémon" });
    expect(within(code).getAllByRole("listitem")).toHaveLength(3);
  });

  it("waits for the guest to load the Board before Start", async () => {
    const guest = await hostWithGuest();
    const button = screen.getByRole("button", { name: /getting players ready/i });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    guest.send({ type: "loaded", boardId: guest.shared().game.board.id });
    expect(screen.getByRole("button", { name: "Start" })).toBeTruthy();
  });

  it("keeps several players on the host, then disables its cards on the guest's turn", async () => {
    const guest = await hostWithGuest(2);
    expect(guest.shared().players).toBe(3);
    await start(guest);
    const { miss, pair } = picks(guest.shared().game.board.pokemonIds);

    for (const next of [1, 2]) {
      expect(cardsEnabled()).toBe(true);
      miss.forEach((index) => fireEvent.click(cardButtons()[index]));
      await waitFor(() => expect(guest.shared().game.currentPlayer).toBe(next), {
        timeout: MISMATCH_DELAY_MS + 500,
      });
    }
    expect(cardsEnabled()).toBe(false);

    const boardId = guest.shared().game.board.id;
    // Sent together, before the host has rendered the first.
    pair.forEach((index) => guest.send({ type: "flip", boardId, index }));
    expect(score(3)).toBe("1");
  });

  it("ignores a guest's flip out of turn, or of a card that isn't there", async () => {
    const guest = await hostWithGuest();
    await start(guest);
    const boardId = guest.shared().game.board.id;
    guest.send({ type: "flip", boardId, index: 0 });
    expect(guest.shared().game.flipped).toEqual([]);
    const { miss } = picks(guest.shared().game.board.pokemonIds);
    miss.forEach((index) => fireEvent.click(cardButtons()[index]));
    await waitFor(() => expect(guest.shared().game.currentPlayer).toBe(1), {
      timeout: MISMATCH_DELAY_MS + 500,
    });
    guest.send({ type: "flip", boardId, index: 99 });
    expect(guest.shared().game.flipped).toEqual([]);
  });

  it("skips a guest who drops out, and gives them their place back", async () => {
    const guest = await hostWithGuest();
    await start(guest);
    const { miss } = picks(guest.shared().game.board.pokemonIds);
    miss.forEach((index) => fireEvent.click(cardButtons()[index]));
    await waitFor(() => expect(cardsEnabled()).toBe(false), { timeout: MISMATCH_DELAY_MS + 500 });
    guest.drop();
    expect(cardsEnabled()).toBe(true);
    expect(screen.getByText("(left)")).toBeTruthy();

    expect(link().connectGuest("stranger", AREA).inbox).toEqual([
      { kind: "refused", reason: "started" },
    ]);
    expect(link().connectGuest("guest-a", AREA).shared().seats).toEqual(["guest-a"]);
    expect(screen.queryByText("(left)")).toBeNull();
  });

  it("turns away a fifth player, and a device on another game", async () => {
    await hostWithGuest(3);
    expect(link().connectGuest("b", AREA).inbox).toEqual([{ kind: "refused", reason: "full" }]);
    expect(link().connectGuest("c", AREA, "whos-that").inbox).toEqual([
      { kind: "refused", reason: "other-game" },
    ]);
    const four = screen.getByRole("button", { name: "4 players" }) as HTMLButtonElement;
    expect(four.disabled).toBe(true);
  });

  it("deals a Board that suits a smaller guest's screen", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1000);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(800);
    const guest = await hostWithGuest();
    await waitFor(() => expect(guest.shared().game?.board.pokemonIds).toHaveLength(4));
  });
});

describe("joining Memory Match", () => {
  const shared = (game: object) => ({
    players: 2,
    seats: [(link().sentToHost[0] as { id: string }).id],
    game: {
      board: { id: 77, cols: 2, rows: 2, landscape: false, pokemonIds: [1, 2, 1, 2] },
      phase: "playing",
      flipped: [],
      matchedIds: [],
      firstMoveMade: false,
      players: 2,
      currentPlayer: 0,
      away: [],
      scores: [0, 0],
      matchedBy: {},
      startedAt: Date.now(),
      finishedAt: null,
      ...game,
    },
  });

  it("sends flips only on its own turn, and says when the Board is loaded", async () => {
    await renderWithRouter(<MemoryRoute />, "/memory");
    await join();
    link().share(shared({}));
    await waitFor(() =>
      expect(link().sentToHost).toContainEqual({
        kind: "message",
        message: { type: "loaded", boardId: 77 },
      }),
    );
    expect(cardsEnabled()).toBe(false);
    fireEvent.keyDown(document.body, { key: "Enter" });
    fireEvent.keyDown(document.body, { key: "Enter" });

    link().share(shared({ currentPlayer: 1 }));
    expect(cardsEnabled()).toBe(true);
    expect(screen.getByText("(you)")).toBeTruthy();
    fireEvent.click(cardButtons()[2]);
    const flips = link().sentToHost.filter(
      (p) => (p as { message?: { type: string } }).message?.type === "flip",
    );
    expect(flips).toEqual([{ kind: "message", message: { type: "flip", boardId: 77, index: 2 } }]);
  });

  it("leaves starting to the host", async () => {
    await renderWithRouter(<MemoryRoute />, "/memory");
    await join();
    link().share(shared({ phase: "ready" }));
    expect(await screen.findByText("Waiting for the host to start")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Start" })).toBeNull();
  });

  it("explains a refusal, and offers to rejoin after losing the host", async () => {
    await renderWithRouter(<MemoryRoute />, "/memory");
    await join();
    link().refuse("full");
    expect(screen.getByRole("alert").textContent).toMatch(/full/);
    click("Try again");
    await link().acceptJoin();
    link().share(shared({ currentPlayer: 1 }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    link().loseHost();
    expect(screen.getByRole("alert").textContent).toMatch(/lost the connection/i);
  });
});

describe("Who's That Pokémon? on several devices", () => {
  const masked = () => screen.getByTestId("flip-card").dataset.masked;

  it("lets a guest reveal the host's card", async () => {
    await renderWithRouter(<GameRoute />);
    await screen.findByTestId("flip-card");
    await host();
    const guest = link().connectGuest("guest-a", null, "whos-that");
    await closeDialog();
    const [id] = guest.shared().upcoming;
    guest.send({ type: "reveal", id: id + 1, revealed: true });
    expect(masked()).toBe("true");
    guest.send({ type: "reveal", id, revealed: true });
    expect(masked()).toBe("false");
    guest.send({ type: "next", id });
    await waitFor(() => expect(guest.shared().upcoming[0]).not.toBe(id));
    expect(guest.shared().revealed).toBe(false);
  });

  it("follows the host's rounds, and asks the host to flip", async () => {
    await renderWithRouter(<GameRoute />);
    await join();
    link().share({ upcoming: [25, 1], revealed: false, flipping: false });
    // Both the own round and the host's start hidden, so wait for the host's to load.
    await waitFor(() => {
      fireEvent.click(screen.getByTestId("flip-card"));
      expect(link().sentToHost).toContainEqual({
        kind: "message",
        message: { type: "reveal", id: 25, revealed: true },
      });
    });
    expect(masked()).toBe("true");
    link().share({ upcoming: [25, 1], revealed: true, flipping: false });
    expect(masked()).toBe("false");
    expect(screen.getByText("mon-25")).toBeTruthy();
  });
});
