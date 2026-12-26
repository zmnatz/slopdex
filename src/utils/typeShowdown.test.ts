import { describe, expect, it } from "vite-plus/test";
import {
  HAND_SIZE,
  newTypeShowdown,
  nextRound,
  pickPokemon,
  remainingHand,
  roundResults,
  setPlayersAway,
  totalScores,
  viewTypeShowdown,
} from "./typeShowdown";

const TYPES: Record<number, string[]> = { 1: ["water"], 2: ["fire"], 3: ["grass"] };
const typesOf = (id: number) => TYPES[id] ?? ["normal"];

describe("Type Showdown", () => {
  it("deals every player different Pokémon", () => {
    const { hands } = newTypeShowdown(4);
    expect(hands.map((hand) => hand.length)).toEqual([HAND_SIZE, HAND_SIZE, HAND_SIZE, HAND_SIZE]);
    expect(new Set(hands.flat()).size).toBe(4 * HAND_SIZE);
  });

  it("keeps picks secret until everyone has picked, and final", () => {
    const start = newTypeShowdown(2);
    const [mine, other] = start.hands[0];
    const one = pickPokemon(start, 0, 0, mine);
    expect(viewTypeShowdown(one).picked).toEqual([true, false]);
    expect(viewTypeShowdown(one)).not.toHaveProperty("picks");
    expect(pickPokemon(one, 0, 0, other)).toBe(one);
    expect(pickPokemon(one, 1, 0, mine)).toBe(one); // Not in their hand.
    const both = pickPokemon(one, 1, 0, start.hands[1][0]);
    expect(both.phase).toBe("revealed");
    expect(remainingHand(both, 0)).not.toContain(mine);
  });

  it("finishes once every hand is played", () => {
    let game = newTypeShowdown(2);
    for (let round = 0; round < HAND_SIZE; round++) {
      for (const player of [0, 1]) {
        game = pickPokemon(game, player, round, remainingHand(game, player)[0]);
      }
      game = nextRound(game, round + 1);
    }
    expect(game.phase).toBe("finished");
  });

  it("goes on without a player who left, but not with nobody to play", () => {
    const three = newTypeShowdown(3);
    const picked = pickPokemon(
      pickPokemon(three, 0, 0, three.hands[0][0]),
      1,
      0,
      three.hands[1][0],
    );
    expect(setPlayersAway(picked, [2]).phase).toBe("revealed");
    const two = newTypeShowdown(2);
    const alone = setPlayersAway(pickPokemon(two, 0, 0, two.hands[0][0]), [1]);
    expect(alone.phase).toBe("picking");
  });

  it("scores a point for each opponent beaten", () => {
    expect(roundResults([1, 2, 2], typesOf)).toEqual([[1, 2], [], []]);
    expect(roundResults([1, null, 3], typesOf)).toEqual([[], [], [0]]);
    const game = {
      hands: [[], [], []],
      rounds: [
        [1, 2, 2],
        [1, null, 3],
      ],
    };
    expect(totalScores(game, typesOf)).toEqual([2, 0, 1]);
  });
});
