import { describe, expect, it } from "vite-plus/test";
import { GUESS_WHO_SIZE, newGuessWho, playGuessWho, viewGuessWho } from "./guessWho";

const game = {
  ...newGuessWho(0),
  id: 1,
  pokemonIds: [1, 2, 3],
  secrets: [1, 2] as [number, number],
};

describe("Guess Who", () => {
  it("deals different Pokémon, with both secrets among them", () => {
    const dealt = newGuessWho(1);
    expect(new Set(dealt.pokemonIds).size).toBe(GUESS_WHO_SIZE);
    expect(dealt.secrets.every((id) => dealt.pokemonIds.includes(id))).toBe(true);
    expect(dealt.turn).toBe(1);
  });

  it("wins on a right guess, and passes the turn on a wrong one", () => {
    const guess = (pokemonId: number) =>
      playGuessWho(game, 0, { type: "guess", gameId: 1, pokemonId });
    expect(guess(2).winner).toBe(0);
    expect(guess(3)).toMatchObject({ winner: null, turn: 1, lastGuess: { side: 0, pokemonId: 3 } });
  });

  it("ignores moves out of turn, from another game, or of a Pokémon not in play", () => {
    expect(playGuessWho(game, 1, { type: "endTurn", gameId: 1 })).toBe(game);
    expect(playGuessWho(game, 0, { type: "endTurn", gameId: 9 })).toBe(game);
    expect(playGuessWho(game, 0, { type: "guess", gameId: 1, pokemonId: 99 })).toBe(game);
  });

  it("keeps the other side's Pokémon secret until the game is over", () => {
    expect(viewGuessWho(game, 1).secrets).toEqual([null, 2]);
    expect(viewGuessWho({ ...game, winner: 0 }, 1).secrets).toEqual([1, 2]);
  });
});
