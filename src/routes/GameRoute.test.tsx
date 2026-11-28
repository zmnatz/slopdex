import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { renderWithRouter } from "../test-utils/renderWithRouter";
import type { PokemonData, SpeciesData } from "../utils/types";
import { GameRoute } from "./GameRoute";

const { useGameRoundMock, buildQueueMock, refillQueueMock, usePrefetchBatchMock, useArtworkMock } =
  vi.hoisted(() => ({
    useGameRoundMock: vi.fn(),
    buildQueueMock: vi.fn(() => [94]),
    refillQueueMock: vi.fn(() => [25]),
    usePrefetchBatchMock: vi.fn(),
    useArtworkMock: vi.fn(() => "data:image/png;base64,QUJD"),
  }));

vi.mock("../hooks/useGameRound", () => ({
  useGameRound: useGameRoundMock,
  buildQueue: buildQueueMock,
  refillQueue: refillQueueMock,
  usePrefetchBatch: usePrefetchBatchMock,
}));

vi.mock("../hooks/useArtwork", () => ({
  useArtwork: useArtworkMock,
}));

vi.stubGlobal(
  "Audio",
  class {
    volume = 1;
    play() {
      return Promise.resolve();
    }
    pause() {}
  },
);

const mockPokemon: PokemonData = {
  name: "gengar",
  sprites: {
    front_default: "https://example.com/gengar.png",
    other: { "official-artwork": { front_default: "https://example.com/gengar-art.png" } },
  },
  types: [{ slot: 1, type: { name: "ghost" } }],
  stats: [{ base_stat: 130, stat: { name: "special-attack" } }],
  abilities: [{ ability: { name: "cursed-body" }, is_hidden: false, slot: 1 }],
  height: 15,
  weight: 405,
  cries: { latest: "https://example.com/gengar.ogg", legacy: "" },
  base_experience: 225,
  moves: [{ move: { name: "shadow-ball" } }],
  game_indices: [{ version: { name: "red" } }],
};

const mockSpecies: SpeciesData = {
  generation: { name: "generation-i" },
  evolution_chain: { url: "" },
  flavor_text_entries: [
    {
      flavor_text: "It steals heat from its surroundings.",
      language: { name: "en" },
      version: { name: "red" },
    },
  ],
  genera: [{ genus: "Shadow Pokémon", language: { name: "en" } }],
};

function renderGame() {
  return renderWithRouter(<GameRoute />);
}

beforeEach(() => {
  useGameRoundMock.mockReturnValue({
    pokeData: mockPokemon,
    speciesData: mockSpecies,
    isPending: false,
  });
  buildQueueMock.mockReturnValue([94]);
  refillQueueMock.mockReturnValue([25]);
});

describe("GameRoute", () => {
  it("renders the clue side: mystery silhouette, ??? name, clues visible", async () => {
    await renderGame();
    expect(screen.getByRole("heading", { name: /who's that pokémon/i })).toBeTruthy();
    expect(screen.getByAltText("Mystery Pokémon")).toBeTruthy();
    expect(screen.getByText("???")).toBeTruthy();
    expect(screen.getByText("Shadow Pokémon")).toBeTruthy();
  });

  it("reveals the answer when the card is clicked while masked", async () => {
    await renderGame();
    expect(screen.getByAltText("Mystery Pokémon")).toBeTruthy();
    fireEvent.click(screen.getByTestId("flip-card"));
    expect(screen.getByText("gengar")).toBeTruthy();
  });

  it("does not reveal when a control in the details card is clicked", async () => {
    await renderGame();
    fireEvent.click(screen.getByRole("button", { name: "View Moves" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("???")).toBeTruthy();
  });

  it("draws a fresh round by clicking the revealed card, flipping the whole card over", async () => {
    vi.useFakeTimers();
    try {
      await renderGame();
      const card = screen.getByTestId("flip-card");
      fireEvent.click(card);
      expect(screen.getByText("gengar")).toBeTruthy();
      fireEvent.click(card);
      act(() => vi.advanceTimersByTime(700));
      expect(screen.getByText("???")).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders the card artwork from the base64 hook", async () => {
    await renderGame();
    expect(useArtworkMock).toHaveBeenCalledWith(94);
    expect(screen.getByAltText("Mystery Pokémon").getAttribute("src")).toBe(
      "data:image/png;base64,QUJD",
    );
  });
});

describe("GameRoute keyboard", () => {
  const press = (key: string) =>
    fireEvent.keyDown(document.activeElement ?? document.body, { key });
  const masked = () => screen.queryByRole("button", { name: "Flip" }) && card().dataset.masked;
  const card = () => screen.getByTestId("flip-card");

  it("selects the card on arrival", async () => {
    await renderGame();
    expect(document.activeElement).toBe(card());
  });

  it.each([" ", "Enter"])("reveals, then draws the next Pokémon, with %j", async (key) => {
    vi.useFakeTimers();
    try {
      await renderGame();
      press(key);
      expect(masked()).toBe("false");
      press(key);
      act(() => vi.advanceTimersByTime(700));
      expect(masked()).toBe("true");
    } finally {
      vi.useRealTimers();
    }
  });

  it("flips between hidden and revealed with F", async () => {
    await renderGame();
    press("f");
    expect(masked()).toBe("false");
    press("F");
    expect(masked()).toBe("true");
  });

  it("replays the cry with C", async () => {
    const play = vi.spyOn(Audio.prototype, "play");
    await renderGame();
    play.mockClear();
    press("c");
    expect(play).toHaveBeenCalledTimes(1);
    play.mockRestore();
  });

  it("leaves Space and Enter to a focused button", async () => {
    await renderGame();
    act(() => screen.getByRole("button", { name: "View Moves" }).focus());
    press("Enter");
    press(" ");
    expect(masked()).toBe("true");
  });

  it("takes focus back after a mouse click on a button", async () => {
    await renderGame();
    const button = screen.getByRole("button", { name: "Play cry" });
    act(() => button.focus());
    fireEvent.click(button, { detail: 1 });
    await vi.waitFor(() => expect(document.activeElement).toBe(card()));
  });

  it("takes focus back when the Moves dialog closes, ignoring keys while it's open", async () => {
    await renderGame();
    const button = screen.getByRole("button", { name: "View Moves" });
    act(() => button.focus());
    fireEvent.click(button);
    press("f");
    expect(masked()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await vi.waitFor(() => expect(document.activeElement).toBe(card()));
    expect(masked()).toBe("true");
  });
});
