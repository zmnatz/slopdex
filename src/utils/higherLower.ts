import { drawPokemonIds } from "./drawPokemon";
import type { PokemonData } from "./types";

/** Questions in a match between several players. Alone, play goes on until a mistake. */
export const MATCH_LENGTH = 10;

export type Answer = "higher" | "lower";

export const STATS = {
  weight: { label: "weight", value: (p: PokemonData) => p.weight / 10, unit: " kg" },
  height: { label: "height", value: (p: PokemonData) => p.height / 10, unit: " m" },
  speed: {
    label: "speed",
    value: (p: PokemonData) => p.stats.find((s) => s.stat.name === "speed")?.base_stat ?? 0,
    unit: "",
  },
} as const;
export type StatName = keyof typeof STATS;
const STAT_NAMES = Object.keys(STATS) as StatName[];

export interface HigherLowerGame {
  id: number;
  /** Counts from 1. */
  round: number;
  /** The Pokémon whose value is shown, the one being asked about, and the one after. */
  known: number;
  asked: number;
  upcoming: number;
  stat: StatName;
  /** Each player's answer to this question. */
  answers: (Answer | null)[];
  /** Right answers by each player to the questions before this one. */
  scores: number[];
  phase: "asking" | "revealed" | "finished";
  away: number[];
}

/** As every device sees it: until the reveal, who has answered but not what. */
export interface HigherLowerView extends HigherLowerGame {
  answered: boolean[];
}

const randomStat = () => STAT_NAMES[Math.floor(Math.random() * STAT_NAMES.length)];
const noAnswers = (players: number) => Array.from({ length: players }, () => null);

export function newHigherLower(players: number): HigherLowerGame {
  const [known, asked, upcoming] = drawPokemonIds(3);
  return {
    id: Math.random(),
    round: 1,
    known,
    asked,
    upcoming,
    stat: randomStat(),
    answers: noAnswers(players),
    scores: Array.from({ length: players }, () => 0),
    phase: "asking",
    away: [],
  };
}

function revealIfReady(game: HigherLowerGame): HigherLowerGame {
  const waiting = game.answers.some((a, player) => a === null && !game.away.includes(player));
  return game.phase === "asking" && !waiting ? { ...game, phase: "revealed" } : game;
}

/** Answer for `player`. `round` is the question they saw, to ignore a late answer. */
export function answerQuestion(
  game: HigherLowerGame,
  player: number,
  round: number,
  answer: Answer,
): HigherLowerGame {
  if (game.phase !== "asking" || game.round !== round || game.answers[player] !== null) return game;
  return revealIfReady({ ...game, answers: game.answers.with(player, answer) });
}

export function setAnswerersAway(game: HigherLowerGame, away: number[]): HigherLowerGame {
  return revealIfReady({ ...game, away });
}

/** Which players were right. Equal values make either answer right. */
export function rightAnswers(
  { answers, stat }: Pick<HigherLowerGame, "answers" | "stat">,
  known: PokemonData,
  asked: PokemonData,
): boolean[] {
  const difference = STATS[stat].value(asked) - STATS[stat].value(known);
  return answers.map((a) => (a === "higher" ? difference >= 0 : a === "lower" && difference <= 0));
}

/** Count the revealed answers, then ask the next question or finish. */
export function nextQuestion(
  game: HigherLowerGame,
  round: number,
  right: boolean[],
): HigherLowerGame {
  if (game.phase !== "revealed" || game.round !== round) return game;
  const scores = game.scores.map((score, player) => score + (right[player] ? 1 : 0));
  const over = scores.length === 1 ? !right[0] : round === MATCH_LENGTH;
  if (over) return { ...game, scores, phase: "finished" };
  const [drawn] = drawPokemonIds(3).filter((id) => id !== game.asked && id !== game.upcoming);
  return {
    ...game,
    round: round + 1,
    known: game.asked,
    asked: game.upcoming,
    upcoming: drawn,
    stat: randomStat(),
    answers: noAnswers(scores.length),
    scores,
    phase: "asking",
  };
}

export function viewHigherLower(game: HigherLowerGame): HigherLowerView {
  const answered = game.answers.map((a) => a !== null);
  return {
    ...game,
    answered,
    answers: game.phase === "asking" ? noAnswers(answered.length) : game.answers,
  };
}
