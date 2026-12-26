import { describe, expect, it } from "vite-plus/test";
import {
  arrangeCards,
  canFlip,
  cardSideFor,
  cardSizeSteps,
  commonArea,
  dealBoard,
  dealDurationMs,
  dealStaggerMs,
  fitGrid,
  formatElapsed,
  gameReducer,
  newGame,
  quarterTurns,
  receiveBoard,
  receivedOrientation,
  shareGame,
  stepInGrid,
  teams,
  type GameState,
  type MemoryPokemon,
  type PlayerCount,
  winners,
} from "./memoryGame";
import type { PokemonData } from "./types";

const pokemon = (id: number): MemoryPokemon => ({
  id,
  name: `p${id}`,
  artworkSrc: `data:${id}`,
  pokeData: {} as PokemonData,
});
const upright = { angle: 0, landscape: true };

function gameWith(ids: number[], players: PlayerCount = 1): GameState {
  const board = dealBoard(ids.map(pokemon), { cols: ids.length, rows: 2 }, upright);
  // Unshuffled so tests can address cards directly: [a, a, b, b, ...].
  board.cards = ids.flatMap((id) => [
    { key: `${id}-a`, pokemon: pokemon(id) },
    { key: `${id}-b`, pokemon: pokemon(id) },
  ]);
  const dealing = gameReducer(newGame(board, players), { type: "start" });
  return gameReducer(dealing, { type: "dealt", now: 1000 });
}
const flip = (state: GameState, index: number, now = 2000) =>
  gameReducer(state, { type: "flip", index, now });

describe("fitGrid", () => {
  it("fits as many cards of the requested size as the area holds", () => {
    expect(fitGrid({ width: 460, height: 300 }, 100)).toEqual({ cols: 4, rows: 2 });
  });

  it("gets more cards from a smaller card size", () => {
    const area = { width: 800, height: 600 };
    const big = fitGrid(area, 200);
    const small = fitGrid(area, 100);
    expect(small.cols * small.rows).toBeGreaterThan(big.cols * big.rows);
  });

  it("always deals an even number of cards", () => {
    for (let width = 100; width < 1500; width += 37) {
      for (const size of [64, 80, 140, 200]) {
        const { cols, rows } = fitGrid({ width, height: 730 }, size);
        expect((cols * rows) % 2).toBe(0);
      }
    }
  });

  it("fills even a very large area, with no limit on the number of cards", () => {
    // 53×29 small cards fit; that's odd, and dropping a column leaves cards as large.
    expect(fitGrid({ width: 3840, height: 2100 }, 64)).toEqual({ cols: 52, rows: 29 });
  });

  it("deals at least a 2×2 Board even when the card size exceeds the area", () => {
    expect(fitGrid({ width: 100, height: 100 }, 200)).toEqual({ cols: 2, rows: 2 });
  });

  it("drops the row or column that leaves the larger cards when the count is odd", () => {
    const area = { width: 700, height: 300 };
    const grid = fitGrid(area, 90);
    expect(grid).toEqual({ cols: 6, rows: 3 });
    expect(cardSideFor(area, grid)).toBeGreaterThanOrEqual(90);
  });
});

describe("cardSizeSteps", () => {
  it("offers the smallest card size that deals each different grid, smallest first", () => {
    // 300×300: 4×4 up to 69px, then 3×3 trimmed to 2×3, then 2×2 from 95px.
    expect(cardSizeSteps({ width: 300, height: 300 })).toEqual([64, 70, 95]);
  });

  it("goes up to cards big enough for a handful on even a large screen", () => {
    const area = { width: 3840, height: 2100 };
    const largest = cardSizeSteps(area).at(-1) ?? 0;
    const { cols, rows } = fitGrid(area, largest);
    expect(cols * rows).toBeLessThanOrEqual(6);
  });

  it("leaves out sizes that need more cards than there are to deal", () => {
    expect(cardSizeSteps({ width: 300, height: 300 }, 15)).toEqual([70, 95]);
  });

  it("never offers two sizes that deal the same grid", () => {
    for (const area of [
      { width: 375, height: 600 },
      { width: 1280, height: 720 },
      { width: 1920, height: 1080 },
      { width: 3840, height: 2100 },
    ]) {
      const grids = cardSizeSteps(area).map((size) => JSON.stringify(fitGrid(area, size)));
      expect(new Set(grids).size).toBe(grids.length);
      expect(grids.length).toBeGreaterThan(1);
    }
  });
});

describe("deal timing", () => {
  it("deals a small Board card by card, a fixed beat apart", () => {
    expect(dealStaggerMs(4)).toBe(40);
    expect(dealDurationMs(4)).toBe(3 * 40 + 350);
  });

  it("deals faster the more cards there are, never taking more than five seconds", () => {
    expect(dealStaggerMs(300)).toBeLessThan(dealStaggerMs(150));
    expect(dealStaggerMs(1508)).toBeLessThan(dealStaggerMs(300));
    for (const count of [150, 300, 1508, 2050]) {
      expect(dealDurationMs(count)).toBeLessThanOrEqual(5000);
    }
  });
});

describe("dealBoard", () => {
  it("holds each Pokémon exactly twice", () => {
    const board = dealBoard([1, 2, 3].map(pokemon), { cols: 3, rows: 2 }, upright);
    const ids = board.cards.map((c) => c.pokemon.id).sort();
    expect(ids).toEqual([1, 1, 2, 2, 3, 3]);
    expect(new Set(board.cards.map((c) => c.key)).size).toBe(6);
  });
});

describe("gameReducer", () => {
  it("ignores flips until the game is started", () => {
    const board = dealBoard([pokemon(1), pokemon(2)], { cols: 2, rows: 2 }, upright);
    const ready = newGame(board);
    expect(canFlip(ready, 0)).toBe(false);
    expect(flip(ready, 0)).toBe(ready);
  });

  it("deals the cards on Start, keeping them unflippable and the clock stopped until dealt", () => {
    const board = dealBoard([pokemon(1), pokemon(2)], { cols: 2, rows: 2 }, upright);
    const dealing = gameReducer(newGame(board), { type: "start" });
    expect(dealing.phase).toBe("dealing");
    expect(dealing.startedAt).toBeNull();
    expect(canFlip(dealing, 0)).toBe(false);

    const playing = gameReducer(dealing, { type: "dealt", now: 1000 });
    expect(playing.phase).toBe("playing");
    expect(playing.startedAt).toBe(1000);
    expect(gameReducer(playing, { type: "dealt", now: 5000 })).toBe(playing);
  });

  it("records when the timer started", () => {
    const state = gameWith([1, 2]);
    expect(state.phase).toBe("playing");
    expect(state.startedAt).toBe(1000);
  });

  it("does nothing on a second tap of the same card", () => {
    const once = flip(gameWith([1, 2]), 0);
    expect(flip(once, 0)).toBe(once);
  });

  it("keeps a matched Pair face up and no longer flippable", () => {
    const state = flip(flip(gameWith([1, 2]), 0), 1);
    expect(state.matchedIds).toEqual([1]);
    expect(state.flipped).toEqual([]);
    expect(canFlip(state, 0)).toBe(false);
    expect(canFlip(state, 2)).toBe(true);
  });

  it("holds a mismatch, ignoring other flips, until it is settled", () => {
    const mismatch = flip(flip(gameWith([1, 2, 3]), 0), 2);
    expect(mismatch.flipped).toEqual([0, 2]);
    expect(flip(mismatch, 4)).toBe(mismatch);
    const settled = gameReducer(mismatch, { type: "settleMismatch" });
    expect(settled.flipped).toEqual([]);
    expect(settled.matchedIds).toEqual([]);
  });

  it("finishes and stops the clock on the final match only", () => {
    let state = flip(flip(gameWith([1, 2]), 0), 1);
    expect(state.phase).toBe("playing");
    state = flip(flip(state, 2), 3, 9000);
    expect(state.phase).toBe("finished");
    expect(state.finishedAt).toBe(9000);
  });
});

describe("multiplayer game", () => {
  const settle = (state: GameState) => gameReducer(state, { type: "settleMismatch" });

  it("gathers each player's matched Pokémon into their team, in the order matched", () => {
    let state = flip(flip(gameWith([1, 2, 3], 2), 0), 1); // Player 1 matches 1.
    state = settle(flip(flip(state, 2), 4)); // A mismatch passes the turn.
    state = flip(flip(state, 4), 5); // Player 2 matches 3,
    state = flip(flip(state, 2), 3); // then 2.
    expect(teams(state).map((team) => team.map((p) => p.id))).toEqual([[1], [3, 2]]);
  });

  it("starts with player 1 and zero scores", () => {
    const state = gameWith([1, 2], 2);
    expect(state.currentPlayer).toBe(0);
    expect(state.scores).toEqual([0, 0]);
  });

  it("passes the turn after a mismatch, back and forth", () => {
    let state = settle(flip(flip(gameWith([1, 2, 3], 2), 0), 2));
    expect(state.currentPlayer).toBe(1);
    state = settle(flip(flip(state, 0), 2));
    expect(state.currentPlayer).toBe(0);
  });

  it("passes the turn round all four players in order", () => {
    let state = gameWith([1, 2, 3], 4);
    expect(state.scores).toEqual([0, 0, 0, 0]);
    const turns = Array.from({ length: 4 }, () => {
      state = settle(flip(flip(state, 0), 2));
      return state.currentPlayer;
    });
    expect(turns).toEqual([1, 2, 3, 0]);
  });

  it("scores a match for the current player, records who matched, and keeps their turn", () => {
    let state = settle(flip(flip(gameWith([1, 2, 3], 2), 0), 2)); // P2's turn
    state = flip(flip(state, 0), 1);
    expect(state.scores).toEqual([0, 1]);
    expect(state.matchedBy).toEqual({ 1: 1 });
    expect(state.currentPlayer).toBe(1);
  });

  it("finishes with the higher score as the winner, or both on a tie", () => {
    let state = flip(flip(gameWith([1, 2, 3], 2), 0), 1);
    state = flip(flip(state, 2), 3);
    state = flip(flip(state, 4), 5);
    expect(state.phase).toBe("finished");
    expect(state.scores).toEqual([3, 0]);
    expect(winners(state)).toEqual([0]);
    expect(winners({ ...state, scores: [2, 2] })).toEqual([0, 1]);
  });

  it("changes the player count until the first move, keeping the deal and the clock", () => {
    const board = dealBoard([pokemon(1), pokemon(2)], { cols: 2, rows: 2 }, upright);
    const two = (state: GameState) => gameReducer(state, { type: "setPlayers", players: 2 });

    const ready = two(newGame(board));
    expect(ready.phase).toBe("ready");
    expect(ready.scores).toEqual([0, 0]);

    expect(two(gameReducer(newGame(board), { type: "start" })).phase).toBe("dealing");

    const playing = two(gameWith([1, 2]));
    expect(playing.players).toBe(2);
    expect(playing.phase).toBe("playing");
    expect(playing.startedAt).toBe(1000);
  });

  it("locks the player count from the first move, even after that move is settled", () => {
    const flipped = flip(gameWith([1, 2, 3], 2), 0);
    expect(gameReducer(flipped, { type: "setPlayers", players: 1 })).toBe(flipped);

    const settled = settle(flip(flipped, 2));
    expect(gameReducer(settled, { type: "setPlayers", players: 1 })).toBe(settled);
  });

  it("does not switch turns in solo play", () => {
    expect(settle(flip(flip(gameWith([1, 2, 3]), 0), 2)).currentPlayer).toBe(0);
  });
});

describe("quarterTurns", () => {
  it("follows the device's rotation", () => {
    const dealt = { angle: 0, landscape: false };
    expect(quarterTurns(dealt, { angle: 90, landscape: true })).toBe(1);
    expect(quarterTurns(dealt, { angle: 270, landscape: true })).toBe(3);
    expect(quarterTurns({ angle: 90, landscape: true }, { angle: 270, landscape: true })).toBe(2);
    expect(quarterTurns({ angle: 270, landscape: true }, { angle: 0, landscape: false })).toBe(1);
  });

  it("turns clockwise for a window reshaped past square, and undoes it on the way back", () => {
    const dealt = { angle: 0, landscape: true };
    expect(quarterTurns(dealt, { angle: 0, landscape: false })).toBe(3);
    expect(quarterTurns(dealt, { angle: 0, landscape: true })).toBe(0);
  });
});

describe("arrangeCards", () => {
  // Dealt as:  0 1 2
  //            3 4 5
  const grid = { cols: 3, rows: 2 };

  it("leaves an unturned Board as dealt", () => {
    expect(arrangeCards(grid, 0)).toEqual({ cols: 3, rows: 2, order: [0, 1, 2, 3, 4, 5] });
  });

  it("rotates counter-clockwise, so the top-right card becomes top-left", () => {
    expect(arrangeCards(grid, 1)).toEqual({ cols: 2, rows: 3, order: [2, 5, 1, 4, 0, 3] });
  });

  it("rotates a half turn", () => {
    expect(arrangeCards(grid, 2)).toEqual({ cols: 3, rows: 2, order: [5, 4, 3, 2, 1, 0] });
  });

  it("rotates clockwise as three counter-clockwise turns", () => {
    expect(arrangeCards(grid, 3)).toEqual({ cols: 2, rows: 3, order: [3, 0, 4, 1, 5, 2] });
  });
});

describe("formatElapsed", () => {
  it("formats as m:ss", () => {
    expect(formatElapsed(0)).toBe("0:00");
    expect(formatElapsed(9999)).toBe("0:09");
    expect(formatElapsed(154000)).toBe("2:34");
    expect(formatElapsed(3725000)).toBe("62:05");
  });
});

describe("stepInGrid", () => {
  const grid = { cols: 3, rows: 2 };

  it("steps a column or a row in reading order", () => {
    expect(stepInGrid(grid, 0, { dx: 1, dy: 0 })).toBe(1);
    expect(stepInGrid(grid, 1, { dx: 0, dy: 1 })).toBe(4);
  });

  it("stops at the edges without wrapping", () => {
    expect(stepInGrid(grid, 2, { dx: 1, dy: 0 })).toBe(2);
    expect(stepInGrid(grid, 3, { dx: -1, dy: 0 })).toBe(3);
    expect(stepInGrid(grid, 1, { dx: 0, dy: -1 })).toBe(1);
    expect(stepInGrid(grid, 4, { dx: 0, dy: 1 })).toBe(4);
  });
});

describe("away players", () => {
  const away = (state: GameState, players: number[]) =>
    gameReducer(state, { type: "setAway", away: players });
  const miss = (state: GameState) =>
    gameReducer(flip(flip(state, 0), 2), { type: "settleMismatch" });

  it("skips their turns until they're back", () => {
    const state = away(gameWith([1, 2], 3), [1]);
    expect(miss(state).currentPlayer).toBe(2);
    expect(miss(away(state, [])).currentPlayer).toBe(1);
  });

  it("passes the turn, turning their card back, when they leave during it", () => {
    const state = away(flip(gameWith([1, 2], 2), 0), [0]);
    expect(state.currentPlayer).toBe(1);
    expect(state.flipped).toEqual([]);
  });

  it("leaves a mismatch showing until it settles", () => {
    const state = away(flip(flip(gameWith([1, 2], 2), 0), 2), [0]);
    expect(state.flipped).toEqual([0, 2]);
    expect(gameReducer(state, { type: "settleMismatch" }).currentPlayer).toBe(1);
  });

  it("keeps the turn with the only player left", () => {
    expect(miss(away(gameWith([1, 2], 3), [1, 2])).currentPlayer).toBe(0);
  });
});

describe("a Board on several devices", () => {
  it("suits the smallest screen, held the host's way", () => {
    const laptop = { width: 1200, height: 700 };
    const phone = { width: 380, height: 650 };
    expect(commonArea(laptop, [phone])).toEqual({ width: 650, height: 380 });
    expect(commonArea(phone, [laptop])).toEqual(phone);
    expect(commonArea(laptop, [])).toEqual(laptop);
  });

  it("is rebuilt with the same cards in the same places", () => {
    const { board } = gameWith([1, 2, 3]);
    const loaded = new Map([1, 2, 3].map((id) => [id, pokemon(id)]));
    expect(receiveBoard(shareGame(gameWith([1, 2, 3])).board, loaded, upright).cards).toEqual(
      board.cards,
    );
  });

  it("turns to fit a phone held the other way, and back when the phone turns", () => {
    const portrait = { angle: 0, landscape: false };
    const dealt = receivedOrientation(true, portrait);
    expect(quarterTurns(dealt, portrait) % 2).toBe(1);
    expect(quarterTurns(dealt, { angle: 90, landscape: true }) % 2).toBe(0);
    expect(quarterTurns(dealt, { angle: 270, landscape: true }) % 2).toBe(0);
    expect(quarterTurns(receivedOrientation(false, portrait), portrait)).toBe(0);
  });
});
