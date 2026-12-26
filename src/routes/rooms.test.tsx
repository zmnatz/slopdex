import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { PlayerBadges } from "../components/PlayerAvatar";
import { RoomButton } from "../components/RoomButton";
import { createFakeRoomLink } from "../test-utils/fakeRoomLink";
import { renderWithRouter } from "../test-utils/renderWithRouter";
import { dealDurationMs, MISMATCH_DELAY_MS } from "../utils/memoryGame";
import { GameRoute } from "./GameRoute";
import { GuessWhoRoute } from "./GuessWhoRoute";
import { HigherLowerRoute } from "./HigherLowerRoute";
import { IndexRoute } from "./IndexRoute";
import { MemoryRoute } from "./MemoryRoute";
import { TypeShowdownRoute } from "./TypeShowdownRoute";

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

/** These pages get the Wi-Fi button and their players from AppLayout's menu bar. */
const withMenuBar = (page: ReactNode) => (
  <>
    <PlayerBadges />
    <RoomButton />
    {page}
  </>
);
const renderPage = (page: ReactNode) => renderWithRouter(withMenuBar(page));

const AREA = { width: 400, height: 400 };

beforeEach(() => {
  holder.link = createFakeRoomLink();
  localStorage.clear();
  sessionStorage.clear();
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
async function join(game = "memory") {
  click("Play on several devices");
  click("Join");
  ["Mudkip", "Eevee", "Pikachu"].forEach((name) => click(name));
  await link().acceptJoin();
  await link().hostOpens(game);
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
    // A Deal and two mismatches take 2.5 s of real time, too near the usual 5 s on a slow machine.
  }, 10_000);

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

    const stranger = link().connectGuest("stranger", AREA);
    expect(stranger.waiting()).toBe("started");
    expect(stranger.shared()).toBeUndefined();
    expect(link().connectGuest("guest-a", AREA).shared().seats).toEqual(["guest-a"]);
    expect(screen.queryByText("(left)")).toBeNull();
  });

  it("keeps a fifth player waiting until there's room", async () => {
    const guest = await hostWithGuest(3);
    const fifth = link().connectGuest("b", AREA);
    expect(fifth.waiting()).toBe("full");
    const four = screen.getByRole("button", { name: "4 players" }) as HTMLButtonElement;
    expect(four.disabled).toBe(true);
    guest.drop();
    await waitFor(() => expect(fifth.shared()?.seats).toEqual(["b"]));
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
        session: expect.any(Number),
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
    expect(flips).toMatchObject([{ message: { type: "flip", boardId: 77, index: 2 } }]);
    expect(flips).toHaveLength(1);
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
    link().refuse();
    expect(screen.getByRole("alert").textContent).toMatch(/too many/i);
    click("Try again");
    await link().acceptJoin();
    await link().hostOpens("memory");
    link().share(shared({ currentPlayer: 1 }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    link().loseHost();
    expect(screen.getByRole("alert").textContent).toMatch(/lost the connection/i);
  });
});

describe("Who's That Pokémon? on several devices", () => {
  const masked = () => screen.getByTestId("flip-card").dataset.masked;

  it("lets a guest reveal the host's card", async () => {
    await renderPage(<GameRoute />);
    await screen.findByTestId("flip-card");
    await host();
    const guest = link().connectGuest("guest-a", null);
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
    await renderPage(<GameRoute />);
    await join("whos-that");
    link().share({ upcoming: [25, 1], revealed: false, flipping: false });
    // Both the own round and the host's start hidden, so wait for the host's to load.
    await waitFor(() => {
      fireEvent.click(screen.getByTestId("flip-card"));
      expect(link().sentToHost).toContainEqual({
        kind: "message",
        message: { type: "reveal", id: 25, revealed: true },
        session: expect.any(Number),
      });
    });
    expect(masked()).toBe("true");
    link().share({ upcoming: [25, 1], revealed: true, flipping: false });
    expect(masked()).toBe("false");
    expect(screen.getByText("mon-25")).toBeTruthy();
  });
});

const disabled = (name: string | RegExp) =>
  (screen.getByRole("button", { name }) as HTMLButtonElement).disabled;

describe("Guess Who?", () => {
  it("hands the turn over, disabling the board, until the guest guesses right", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.4); // The host goes first.
    // jsdom has no scrollIntoView, and browsers have begun returning a promise from it.
    const scrollIntoView = vi.fn(() => Promise.resolve());
    Object.assign(Element.prototype, { scrollIntoView });
    onTestFinished(() => void Reflect.deleteProperty(Element.prototype, "scrollIntoView"));
    await renderPage(<GuessWhoRoute />);
    await host();
    const guest = link().connectGuest("guest-a", null);
    await closeDialog();
    const board = await screen.findByRole("group", { name: "Pokémon in play" });
    const tiles = within(board).getAllByRole("button") as HTMLButtonElement[];
    expect(tiles).toHaveLength(24);

    fireEvent.click(tiles[0]);
    expect(tiles[0].getAttribute("aria-label")).toMatch(/ruled out/);
    fireEvent.click(tiles[0]);
    expect(tiles[0].getAttribute("aria-label")).not.toMatch(/ruled out/);

    expect(guest.shared().secrets[0]).toBeNull();
    click("End turn");
    expect(tiles.every((tile) => tile.disabled)).toBe(true);
    expect(disabled("Make a guess")).toBe(true);

    const mine = screen.getByText("Your Pokémon").nextElementSibling?.getAttribute("aria-label");
    const pokemonId = Number(/Mon-(\d+)/.exec(mine ?? "")?.[1]);
    guest.send({ type: "guess", gameId: guest.shared().id, pokemonId });
    expect(screen.getByText(/you lose/i)).toBeTruthy();
    expect(guest.shared().secrets[0]).toBe(pokemonId);
    const end = screen.getByTestId("match-end");
    const outcomes = [...end.querySelectorAll<HTMLElement>("[data-outcome]")];
    expect(outcomes.map((e) => e.dataset.outcome)).toEqual(["lose", "win"]);
    expect(screen.queryByTestId("confetti")).toBeNull();

    click("Play again");
    expect(await screen.findByText(/Your turn\. /)).toBeTruthy();
    expect(screen.queryByTestId("match-end")).toBeNull();
  });
});

describe("Type Showdown", () => {
  it("locks a pick in, then reveals both", async () => {
    await renderPage(<TypeShowdownRoute />);
    await host();
    expect(screen.queryByRole("button", { name: "Start" })).toBeNull();
    const guest = link().connectGuest("guest-a", null);
    await closeDialog();
    click("Start");
    const hand = await screen.findByRole("group", { name: "Your hand" });
    fireEvent.click(within(hand).getAllByRole("button")[0]);
    expect(
      within(hand)
        .getAllByRole("button")
        .every((b) => (b as HTMLButtonElement).disabled),
    ).toBe(true);
    expect(guest.shared().view.picked).toEqual([true, false]);

    const { id, hands } = guest.shared().view;
    guest.send({ type: "pick", gameId: id, round: 0, pokemonId: hands[1][0] });
    const revealed = screen.getByRole("group", { name: "Revealed Pokémon" });
    expect(within(revealed).getAllByRole("img")).toHaveLength(2);
    guest.send({ type: "next", gameId: id, round: 1 });
    expect(screen.getByText(/Round 2 of 5/)).toBeTruthy();
  });
});

describe("Higher or Lower", () => {
  it("is played alone, keeping a streak", async () => {
    // Every mock Pokémon has the same values, so any answer is right.
    await renderPage(<HigherLowerRoute />);
    fireEvent.click(await screen.findByRole("button", { name: "higher" }));
    expect(screen.getByText("Right!")).toBeTruthy();
    click("Next");
    expect(await screen.findByText("Streak: 1 · Best: 1")).toBeTruthy();
  });

  it("starts a match with the devices that joined, revealing once all have answered", async () => {
    await renderPage(<HigherLowerRoute />);
    await screen.findByRole("button", { name: "higher" });
    await host();
    const guest = link().connectGuest("guest-a", null);
    await closeDialog();
    click("Start");
    fireEvent.click(await screen.findByRole("button", { name: "lower" }));
    expect(disabled("higher")).toBe(true);
    expect(guest.shared().view.answers).toEqual([null, null]);
    guest.send({ type: "answer", gameId: guest.shared().view.id, round: 1, answer: "higher" });
    expect(score(1)).toBe("1");
    expect(score(2)).toBe("1");
    guest.drop();
    expect(screen.getByText(/\(left\)/)).toBeTruthy();
  });
});

describe("following the host", () => {
  /** The real routes, so moving between games opens and closes them. */
  async function renderApp(path: string) {
    const { router } = await renderWithRouter(null, path, {
      "/": withMenuBar(<IndexRoute />),
      "/memory": <MemoryRoute />,
      "/guess-who": withMenuBar(<GuessWhoRoute />),
      "/higher-lower": withMenuBar(<HigherLowerRoute />),
    });
    return router;
  }

  it("keeps guests connected when the host changes games", async () => {
    const router = await renderApp("/guess-who");
    await host();
    const guest = link().connectGuest("guest-a", AREA);
    expect(guest.game()).toBe("guess-who");
    await closeDialog();

    await act(() => router.navigate({ to: "/memory" }));
    expect(guest.game()).toBe("memory");
    expect(guest.inbox.some((p) => p.kind === "game" && p.game === null)).toBe(false);
    guest.follow();
    expect(guest.shared().seats).toEqual(["guest-a"]);

    await act(() => router.navigate({ to: "/" }));
    await waitFor(() => expect(guest.game()).toBeNull());
    expect(screen.getByText("Pick a game and everyone goes with you")).toBeTruthy();
  });

  it("holds Start for a device that's still on its way", async () => {
    await renderPage(<TypeShowdownRoute />);
    await host();
    link().connectGuest("a", null);
    const slow = link().connectGuest("b", null, undefined, false);
    await closeDialog();
    expect(disabled("Start")).toBe(true);
    slow.follow();
    expect(disabled("Start")).toBe(false);
  });

  it("takes a guest from home to each game, and back", async () => {
    const router = await renderApp("/");
    await join("higher-lower");
    const at = (path: string) => waitFor(() => expect(router.state.location.pathname).toBe(path));
    await at("/higher-lower");
    expect(await screen.findByText("Waiting for the host to start")).toBeTruthy();
    await link().hostOpens("guess-who");
    await at("/guess-who");
    await link().hostOpens(null);
    await at("/");
    expect(await screen.findByText("Waiting for the host to pick a game")).toBeTruthy();
  });

  it("keeps a guest where the host is until it disconnects", async () => {
    const router = await renderApp("/");
    await join("guess-who");
    await waitFor(() => expect(router.state.location.pathname).toBe("/guess-who"));
    await act(async () => void router.navigate({ to: "/memory" }));
    expect(await screen.findByText(/you're following the host/i)).toBeTruthy();
    expect(router.state.location.pathname).toBe("/guess-who");

    click("Disconnect");
    await act(() => router.navigate({ to: "/memory" }));
    expect(router.state.location.pathname).toBe("/memory");
  });

  it("tells a guest why it isn't in the game yet", async () => {
    await renderApp("/guess-who");
    await join("guess-who");
    link().keepWaiting("full");
    expect(screen.getByText(/this game is full/i)).toBeTruthy();
  });
});

describe("players' Pokémon", () => {
  const badge = () => within(screen.getByTestId("player-badges")).getAllByRole("button");

  it("lights up the player whose turn it is, among several on one device", async () => {
    await renderWithRouter(<MemoryRoute />, "/memory");
    const start = await screen.findByRole("button", { name: "Start" });
    expect(screen.queryByTestId("player-badges")).toBeNull();
    click("2 players");
    expect(badge()).toHaveLength(2);
    fireEvent.click(start);
    const lit = () => badge().map((b) => b.dataset.active);
    await waitFor(() => expect(lit()).toEqual(["true", "false"]), {
      timeout: dealDurationMs(4) + 500,
    });
    const arts = cardButtons().map((c) => c.querySelector("img")?.getAttribute("src"));
    fireEvent.click(cardButtons()[0]);
    fireEvent.click(cardButtons()[arts.findIndex((art) => art !== arts[0])]);
    await waitFor(() => expect(lit()).toEqual(["false", "true"]), {
      timeout: MISMATCH_DELAY_MS + 500,
    });
  });

  it("offers six to pick from, and tells the host", async () => {
    await renderPage(<GuessWhoRoute />);
    click("Play on several devices");
    const choices = within(screen.getByRole("group", { name: "Your Pokémon" }));
    const tiles = await waitFor(() => {
      const found = choices.getAllByRole("button", { name: /^Mon-/ });
      expect(found).toHaveLength(6);
      return found;
    });
    fireEvent.click(tiles[3]);
    fireEvent.change(choices.getByLabelText("Name"), { target: { value: "Ash" } });
    expect(localStorage.getItem("slopdex.playerNames")).toContain("Ash");
    const picked = Number(/Mon-(\d+)/.exec(tiles[3].getAttribute("aria-label") ?? "")?.[1]);
    click("Join");
    ["Mudkip", "Eevee", "Pikachu"].forEach((name) => click(name));
    await link().acceptJoin();
    expect(link().sentToHost[0]).toMatchObject({
      kind: "hello",
      profile: { pokemonId: picked, name: "Ash" },
    });
  });

  it("closes the form on Enter, keeping the name", async () => {
    await renderPage(<IndexRoute />);
    click("Play on several devices");
    const name = screen.getByLabelText("Name");
    fireEvent.change(name, { target: { value: "Brock" } });
    fireEvent.keyDown(name, { key: "Enter" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(localStorage.getItem("slopdex.playerNames")).toContain("Brock");
  });

  it("passes everyone's name and Pokémon on, and shows names in place of numbers", async () => {
    localStorage.setItem("slopdex.playerNames", JSON.stringify(["Misty"]));
    await renderPage(<TypeShowdownRoute />);
    await host();
    const a = link().connectGuest("a", null, { pokemonId: 25, name: "Ash" });
    link().connectGuest("b", null, { pokemonId: 133, name: "x".repeat(99) });
    const { profiles } = a.inbox.findLast((packet) => packet.kind === "profiles");
    expect(profiles).toMatchObject({
      a: { pokemonId: 25, name: "Ash" },
      b: { pokemonId: 133, name: "x".repeat(16) },
      "host-0": { name: "Misty" },
    });
    await closeDialog();
    click("Start");
    expect(await screen.findByLabelText("Ash score")).toBeTruthy();
    expect(screen.getByLabelText("Misty score")).toBeTruthy();
  });
});

describe("invite links", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("opens on a join screen for that room, once", async () => {
    window.history.replaceState(null, "", "/?join=mudkip-eevee-pikachu");
    const joinRoom = vi.spyOn(link().module, "joinRoom");
    await renderPage(<IndexRoute />);
    expect(screen.getByText("You're invited!")).toBeTruthy();
    click("Join this game");
    expect(joinRoom.mock.calls[0][0]).toEqual([258, 133, 25]);
    expect(window.location.search).toBe("");
  });

  it("copies the link where there's no share sheet", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal(
      "navigator",
      Object.assign(Object.create(navigator), { clipboard: { writeText } }),
    );
    await renderPage(<IndexRoute />);
    await host();
    click("Send invite link");
    expect(await screen.findByRole("button", { name: "Link copied" })).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\?join=\w+-\w+-\w+$/));
  });
});
