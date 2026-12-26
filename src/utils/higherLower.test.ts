import { describe, expect, it } from "vite-plus/test";
import {
  answerQuestion,
  MATCH_LENGTH,
  newHigherLower,
  nextQuestion,
  rightAnswers,
  setAnswerersAway,
  viewHigherLower,
} from "./higherLower";
import type { PokemonData } from "./types";

const weighing = (weight: number) => ({ weight, height: 1, stats: [] }) as unknown as PokemonData;

describe("Higher or Lower", () => {
  it("marks answers, taking either when the values are equal", () => {
    const game = { answers: ["higher", "lower", null] as const, stat: "weight" as const };
    const marks = (a: number, b: number) =>
      rightAnswers({ ...game, answers: [...game.answers] }, weighing(a), weighing(b));
    expect(marks(10, 20)).toEqual([true, false, false]);
    expect(marks(20, 10)).toEqual([false, true, false]);
    expect(marks(10, 10)).toEqual([true, true, false]);
  });

  it("alone, carries on from a right answer and ends on a wrong one", () => {
    const game = answerQuestion(newHigherLower(1), 0, 1, "higher");
    expect(game.phase).toBe("revealed");
    const next = nextQuestion(game, 1, [true]);
    expect(next).toMatchObject({ known: game.asked, asked: game.upcoming, round: 2, scores: [1] });
    expect(new Set([next.known, next.asked, next.upcoming]).size).toBe(3);
    expect(nextQuestion(game, 1, [false])).toMatchObject({ phase: "finished", scores: [0] });
  });

  it("waits for everyone still here, hiding what's been answered", () => {
    const one = answerQuestion(newHigherLower(3), 0, 1, "lower");
    expect(viewHigherLower(one)).toMatchObject({
      phase: "asking",
      answered: [true, false, false],
      answers: [null, null, null],
    });
    const two = answerQuestion(one, 1, 1, "higher");
    expect(setAnswerersAway(two, [2]).phase).toBe("revealed");
  });

  it("ends a match after its last question, however the answers went", () => {
    let game = newHigherLower(2);
    for (let round = 1; round <= MATCH_LENGTH; round++) {
      expect(game.phase).toBe("asking");
      game = answerQuestion(answerQuestion(game, 0, round, "higher"), 1, round, "lower");
      game = nextQuestion(game, round, [true, false]);
    }
    expect(game).toMatchObject({ phase: "finished", scores: [MATCH_LENGTH, 0] });
  });
});
