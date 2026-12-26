import { drawPokemonIds } from "./drawPokemon";
import { beats } from "./typeChart";

export const HAND_SIZE = 5;

/** What each player chose in one round; null for a player who was away. */
export type Picks = (number | null)[];

export interface TypeShowdownGame {
  id: number;
  /** The Pokémon dealt to each player, all face up. */
  hands: number[][];
  /** The rounds revealed so far. */
  rounds: Picks[];
  /** The round being chosen, kept secret until everyone here has picked. */
  picks: Picks;
  phase: "picking" | "revealed" | "finished";
  /** Players whose device has dropped out: rounds go on without them. */
  away: number[];
}

/** A game as every device sees it: who has picked, but not what. */
export interface TypeShowdownView extends Omit<TypeShowdownGame, "picks"> {
  picked: boolean[];
}

const noPicks = (players: number): Picks => Array.from({ length: players }, () => null);

export function newTypeShowdown(players: number): TypeShowdownGame {
  const drawn = drawPokemonIds(players * HAND_SIZE);
  return {
    id: Math.random(),
    hands: Array.from({ length: players }, (_, player) =>
      drawn.slice(player * HAND_SIZE, (player + 1) * HAND_SIZE),
    ),
    rounds: [],
    picks: noPicks(players),
    phase: "picking",
    away: [],
  };
}

/** The Pokémon a player hasn't used yet. */
export function remainingHand(
  { hands, rounds }: Pick<TypeShowdownGame, "hands" | "rounds">,
  player: number,
): number[] {
  return hands[player].filter((id) => !rounds.some((round) => round[player] === id));
}

/** Reveal the round once everyone here has picked, if there's anyone to play against. */
function revealIfReady(game: TypeShowdownGame): TypeShowdownGame {
  const here = game.picks.filter((_, player) => !game.away.includes(player));
  if (game.phase !== "picking" || here.length < 2 || here.includes(null)) return game;
  return {
    ...game,
    rounds: [...game.rounds, game.picks],
    picks: noPicks(game.hands.length),
    phase: "revealed",
  };
}

/** Choose for `player`. `round` counts the rounds they had seen, to ignore a late pick. */
export function pickPokemon(
  game: TypeShowdownGame,
  player: number,
  round: number,
  pokemonId: number,
): TypeShowdownGame {
  if (game.phase !== "picking" || round !== game.rounds.length) return game;
  if (game.picks[player] !== null || !remainingHand(game, player).includes(pokemonId)) return game;
  return revealIfReady({ ...game, picks: game.picks.with(player, pokemonId) });
}

export function nextRound(game: TypeShowdownGame, round: number): TypeShowdownGame {
  if (game.phase !== "revealed" || round !== game.rounds.length) return game;
  return { ...game, phase: game.rounds.length === HAND_SIZE ? "finished" : "picking" };
}

export function setPlayersAway(game: TypeShowdownGame, away: number[]): TypeShowdownGame {
  return revealIfReady({ ...game, away });
}

export function viewTypeShowdown({ picks, ...game }: TypeShowdownGame): TypeShowdownView {
  return { ...game, picked: picks.map((pick) => pick !== null) };
}

/** The players each player beat in a round: one point for each. */
export function roundResults(
  picks: Picks,
  typesOf: (pokemonId: number) => readonly string[],
): number[][] {
  return picks.map((mine) =>
    mine === null
      ? []
      : picks.flatMap((theirs, player) =>
          theirs !== null && beats(typesOf(mine), typesOf(theirs)) ? [player] : [],
        ),
  );
}

export function totalScores(
  { hands, rounds }: Pick<TypeShowdownGame, "hands" | "rounds">,
  typesOf: (pokemonId: number) => readonly string[],
): number[] {
  const results = rounds.map((picks) => roundResults(picks, typesOf));
  return hands.map((_, player) => results.reduce((sum, round) => sum + round[player].length, 0));
}
