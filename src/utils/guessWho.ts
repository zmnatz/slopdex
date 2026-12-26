import { drawPokemonIds } from "./drawPokemon";

export const GUESS_WHO_SIZE = 24;

/** 0 is the host, 1 the guest. */
export type Side = 0 | 1;
export const otherSide = (side: Side): Side => (side === 0 ? 1 : 0);

/** The parts of a game both devices may see. */
export interface GuessWhoTable {
  id: number;
  pokemonIds: number[];
  turn: Side;
  winner: Side | null;
  lastGuess: { side: Side; pokemonId: number } | null;
}

export interface GuessWhoGame extends GuessWhoTable {
  /** The Pokémon each side holds, for the other to work out. */
  secrets: [number, number];
}

/** `secrets` as one side sees them: the other's is null until the game is over. */
export interface GuessWhoView extends GuessWhoTable {
  secrets: [number | null, number | null];
}

export type GuessWhoMove =
  | { type: "endTurn"; gameId: number }
  | { type: "guess"; gameId: number; pokemonId: number };

export function newGuessWho(first: Side): GuessWhoGame {
  const pokemonIds = drawPokemonIds(GUESS_WHO_SIZE);
  // Drawn separately, so knowing your own says nothing about the other.
  const secret = () => pokemonIds[Math.floor(Math.random() * pokemonIds.length)];
  return {
    id: Math.random(),
    pokemonIds,
    secrets: [secret(), secret()],
    turn: first,
    winner: null,
    lastGuess: null,
  };
}

/** Make a move for `side`; ignored if it's out of turn or from an earlier game. */
export function playGuessWho(game: GuessWhoGame, side: Side, move: GuessWhoMove): GuessWhoGame {
  if (game.winner !== null || game.turn !== side || move.gameId !== game.id) return game;
  const next = otherSide(side);
  if (move.type === "endTurn") return { ...game, turn: next, lastGuess: null };
  if (!game.pokemonIds.includes(move.pokemonId)) return game;
  const lastGuess = { side, pokemonId: move.pokemonId };
  return move.pokemonId === game.secrets[next]
    ? { ...game, lastGuess, winner: side }
    : { ...game, lastGuess, turn: next };
}

export function viewGuessWho(game: GuessWhoGame, side: Side): GuessWhoView {
  const show = (of: Side) => (of === side || game.winner !== null ? game.secrets[of] : null);
  return { ...game, secrets: [show(0), show(1)] };
}
