import { shuffle } from "./shuffle";
import type { PokemonData } from "./types";

export const MIN_CARD_SIZE = 64;
export const CARD_GAP = 8;
export const MISMATCH_DELAY_MS = 1000;
/** How long a multiplayer Showdown runs, from the final match until the winner is declared. */
export const SHOWDOWN_MS = 3000;
/** Gap between one card leaving the deck and the next, when dealing a small Board. */
const DEAL_STAGGER_MS = 40;
/** How long one card takes to fly from the deck to its spot. */
export const DEAL_FLIGHT_MS = 350;
/** The longest a whole Deal may take; bigger Boards deal faster to stay within it. */
const MAX_DEAL_MS = 5000;

/** Gap between one card leaving the deck and the next, when dealing `cardCount` cards. */
export function dealStaggerMs(cardCount: number): number {
  return cardCount < 2
    ? 0
    : Math.min(DEAL_STAGGER_MS, (MAX_DEAL_MS - DEAL_FLIGHT_MS) / (cardCount - 1));
}

/** How long dealing `cardCount` cards takes, from Start until the last card lands. */
export function dealDurationMs(cardCount: number): number {
  return cardCount === 0 ? 0 : (cardCount - 1) * dealStaggerMs(cardCount) + DEAL_FLIGHT_MS;
}

const MIN_GRID_SIDE = 2;

export interface Area {
  width: number;
  height: number;
}

export interface Grid {
  cols: number;
  rows: number;
}

/** A Pokémon ready to be dealt: everything a card needs is already in memory. */
export interface MemoryPokemon {
  id: number;
  name: string;
  artworkSrc: string;
  pokeData: PokemonData;
}

export interface MemoryCardData {
  /** Unique per card; the two cards of a Pair share `pokemon` but not `key`. */
  key: string;
  pokemon: MemoryPokemon;
}

/** How the screen was held when a Board was dealt; rotation is measured from it. */
export interface DealOrientation {
  angle: number;
  landscape: boolean;
}

export interface Board extends Grid {
  /** Tells one dealt Board from another. */
  id: number;
  cards: MemoryCardData[];
  orientation: DealOrientation;
}

export const PLAYER_COUNTS = [1, 2, 3, 4] as const;
export type PlayerCount = (typeof PLAYER_COUNTS)[number];

/** `dealing`: Start was pressed and the cards are flying from the deck to the Board. */
export type Phase = "ready" | "dealing" | "playing" | "finished";

export interface GameState {
  board: Board;
  phase: Phase;
  /** Indexes into `board.cards` of the unresolved face-up cards (at most two). */
  flipped: number[];
  matchedIds: number[];
  /** Whether any card has been flipped, which locks the card size and player count. */
  firstMoveMade: boolean;
  /** One player (timed solo play) or several (taking turns, scoring Pairs). */
  players: PlayerCount;
  /** Index of the player whose turn it is. Always 0 in solo play. */
  currentPlayer: number;
  /** Players whose device has dropped out: their turns are skipped. */
  away: number[];
  /** Pairs matched by each player; index = player. */
  scores: number[];
  /** Which player matched each Pokémon (keyed by id), for coloring matches. */
  matchedBy: Record<number, number>;
  startedAt: number | null;
  finishedAt: number | null;
}

export type GameAction =
  | { type: "start" }
  | { type: "dealt"; now: number }
  | { type: "flip"; index: number; now: number }
  | { type: "settleMismatch" }
  | { type: "setPlayers"; players: PlayerCount }
  | { type: "setAway"; away: number[] };

export function sameGrid(a: Grid, b: Grid): boolean {
  return a.cols === b.cols && a.rows === b.rows;
}

/** The largest square card that fits `grid` inside `area`, in whole pixels. */
export function cardSideFor(area: Area, grid: Grid): number {
  const sideFor = (space: number, count: number) => (space - CARD_GAP * (count - 1)) / count;
  return Math.max(
    0,
    Math.floor(Math.min(sideFor(area.width, grid.cols), sideFor(area.height, grid.rows))),
  );
}

/**
 * The grid a Board is dealt on: as many `cardSize` cards as fit in `area`. An
 * odd count loses the row or column that leaves the larger cards, so the Board
 * keeps filling `area` and every card has a partner.
 */
export function fitGrid(area: Area, cardSize: number): Grid {
  const fit = (space: number) =>
    Math.max(MIN_GRID_SIDE, Math.floor((space + CARD_GAP) / (cardSize + CARD_GAP)));
  const grid: Grid = { cols: fit(area.width), rows: fit(area.height) };
  if ((grid.cols * grid.rows) % 2 === 0) return grid;

  // An odd count means both sides are odd, and so at least 3: either can lose one.
  const fewerCols: Grid = { cols: grid.cols - 1, rows: grid.rows };
  const fewerRows: Grid = { cols: grid.cols, rows: grid.rows - 1 };
  return cardSideFor(area, fewerCols) >= cardSideFor(area, fewerRows) ? fewerCols : fewerRows;
}

/**
 * The card sizes a player can pick in `area`: the smallest size that deals each
 * different grid, smallest first. Sizes in between would deal the same Board.
 * They go up to two cards across the area's short side, so any screen can deal
 * a Board of a few big cards. Sizes whose grid needs more than `maxCards` are left out.
 */
export function cardSizeSteps(area: Area, maxCards = Number.POSITIVE_INFINITY): number[] {
  const steps: number[] = [];
  const seen = new Set<string>();
  const shortSide = Math.min(area.width, area.height);
  const largest = Math.max(MIN_CARD_SIZE, Math.floor((shortSide - CARD_GAP) / MIN_GRID_SIDE));
  for (let size = MIN_CARD_SIZE; size <= largest; size++) {
    const grid = fitGrid(area, size);
    const key = `${grid.cols}×${grid.rows}`;
    if (grid.cols * grid.rows > maxCards || seen.has(key)) continue;
    seen.add(key);
    steps.push(size);
  }
  return steps;
}

/**
 * The space a Board must suit when it's shown on several screens: no longer or
 * wider than any of them allows, whichever way each is held. Turned like `own`.
 */
export function commonArea(own: Area, others: readonly Area[]): Area {
  const all = [own, ...others];
  const long = Math.min(...all.map((a) => Math.max(a.width, a.height)));
  const short = Math.min(...all.map((a) => Math.min(a.width, a.height)));
  return own.width > own.height ? { width: long, height: short } : { width: short, height: long };
}

let boardsDealt = 0;

/** Deal a shuffled Board holding each Pokémon exactly twice. */
export function dealBoard(
  pokemon: readonly MemoryPokemon[],
  grid: Grid,
  orientation: DealOrientation,
): Board {
  const cards = pokemon.flatMap((p) => [
    { key: `${p.id}-a`, pokemon: p },
    { key: `${p.id}-b`, pokemon: p },
  ]);
  return { ...grid, id: ++boardsDealt, cards: shuffle(cards), orientation };
}

function newScores(players: PlayerCount): number[] {
  return Array.from({ length: players }, () => 0);
}

export function newGame(board: Board, players: PlayerCount = 1): GameState {
  return {
    board,
    phase: "ready",
    flipped: [],
    matchedIds: [],
    firstMoveMade: false,
    players,
    currentPlayer: 0,
    away: [],
    scores: newScores(players),
    matchedBy: {},
    startedAt: null,
    finishedAt: null,
  };
}

/** The player(s) with the highest score: one winner, or several on a tie. */
export function winners(state: GameState): number[] {
  const best = Math.max(...state.scores);
  return state.scores.flatMap((score, player) => (score === best ? [player] : []));
}

/** Each player's team: the Pokémon of the Pairs they matched, in the order matched. */
export function teams(state: GameState): MemoryPokemon[][] {
  const byId = new Map(state.board.cards.map((card) => [card.pokemon.id, card.pokemon]));
  const result = state.scores.map((): MemoryPokemon[] => []);
  for (const id of state.matchedIds) {
    const pokemon = byId.get(id);
    if (pokemon) result[state.matchedBy[id] ?? 0].push(pokemon);
  }
  return result;
}

/** The next player still here, or the current one if everyone else is away. */
function nextPlayer({ players, currentPlayer, away }: GameState): number {
  for (let step = 1; step < players; step++) {
    const player = (currentPlayer + step) % players;
    if (!away.includes(player)) return player;
  }
  return currentPlayer;
}

export function canFlip(state: GameState, index: number): boolean {
  return (
    state.phase === "playing" &&
    state.flipped.length < 2 &&
    !state.flipped.includes(index) &&
    !state.matchedIds.includes(state.board.cards[index].pokemon.id)
  );
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case "start":
      if (state.phase !== "ready") return state;
      return { ...state, phase: "dealing" };

    case "dealt":
      if (state.phase !== "dealing") return state;
      return { ...state, phase: "playing", startedAt: action.now };

    case "flip": {
      if (!canFlip(state, action.index)) return state;
      const flipped = [...state.flipped, action.index];
      if (flipped.length < 2) return { ...state, flipped, firstMoveMade: true };

      const [first, second] = flipped.map((i) => state.board.cards[i].pokemon.id);
      if (first !== second) return { ...state, flipped };

      // A player who finds a Pair keeps the turn.
      const matchedIds = [...state.matchedIds, first];
      const scores = state.scores.map((score, player) =>
        player === state.currentPlayer ? score + 1 : score,
      );
      const finished = matchedIds.length * 2 === state.board.cards.length;
      return {
        ...state,
        flipped: [],
        matchedIds,
        scores,
        matchedBy: { ...state.matchedBy, [first]: state.currentPlayer },
        phase: finished ? "finished" : "playing",
        finishedAt: finished ? action.now : null,
      };
    }

    case "settleMismatch":
      if (state.flipped.length !== 2) return state;
      return {
        ...state,
        flipped: [],
        currentPlayer: nextPlayer(state),
      };

    case "setPlayers":
      if (state.firstMoveMade) return state;
      // Nothing is scored before the first move, so only the scoreboard changes.
      return { ...state, players: action.players, scores: newScores(action.players) };

    case "setAway": {
      const next = { ...state, away: action.away };
      // Two face-up cards are a mismatch, which passes the turn when it settles.
      const passes = action.away.includes(state.currentPlayer) && state.flipped.length < 2;
      return passes ? { ...next, flipped: [], currentPlayer: nextPlayer(next) } : next;
    }
  }
}

/**
 * Counter-clockwise quarter-turns to apply to a Board so its cards stay in the
 * same physical spots as the device turns. The screen's angle says exactly how
 * far a device has turned; a desktop window's angle never changes, so reshaping
 * the window past square is treated as one clockwise turn, undone on the way back.
 */
export function quarterTurns(dealt: DealOrientation, current: DealOrientation): number {
  const deviceTurns = ((Math.round((current.angle - dealt.angle) / 90) % 4) + 4) % 4;
  if (deviceTurns !== 0) return deviceTurns;
  return current.landscape === dealt.landscape ? 0 : 3;
}

export interface Arrangement extends Grid {
  /** Card indexes in on-screen reading order. */
  order: number[];
}

/** Lay out a dealt grid after `turns` counter-clockwise quarter-turns. */
export function arrangeCards({ cols, rows }: Grid, turns: number): Arrangement {
  const displayCols = turns % 2 === 0 ? cols : rows;
  const displayRows = turns % 2 === 0 ? rows : cols;
  const order = new Array<number>(cols * rows);

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      let r = row;
      let c = col;
      let side = cols;
      let otherSide = rows;
      for (let turn = 0; turn < turns; turn++) {
        [r, c] = [side - 1 - c, r];
        [side, otherSide] = [otherSide, side];
      }
      order[r * displayCols + c] = row * cols + col;
    }
  }
  return { cols: displayCols, rows: displayRows, order };
}

/**
 * The position reached by stepping `dx` columns and `dy` rows from `position`
 * (in reading order), stopping at the edges of the grid.
 */
export function stepInGrid(
  { cols, rows }: Grid,
  position: number,
  { dx, dy }: { dx: number; dy: number },
): number {
  const clamp = (value: number, count: number) => Math.min(count - 1, Math.max(0, value));
  const col = clamp((position % cols) + dx, cols);
  const row = clamp(Math.floor(position / cols) + dy, rows);
  return row * cols + col;
}

export function formatElapsed(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

export function defaultCardSize(viewport: Area): number {
  return Math.min(viewport.width, viewport.height) < 600 ? 80 : 140;
}

/** A game as its host sends it: each device loads the Pokémon for itself. */
export interface SharedGame extends Omit<GameState, "board"> {
  board: Grid & { id: number; landscape: boolean; pokemonIds: number[] };
}

export function shareGame({ board, ...rest }: GameState): SharedGame {
  const { id, cols, rows, cards, orientation } = board;
  return {
    ...rest,
    board: {
      id,
      cols,
      rows,
      landscape: orientation.landscape,
      pokemonIds: cards.map((card) => card.pokemon.id),
    },
  };
}

/**
 * How a device showing someone else's Board should treat it as having been
 * dealt. On a screen held the other way, the Board starts out three
 * quarter-turns round, and is upright once the device is turned to match.
 */
export function receivedOrientation(
  boardLandscape: boolean,
  device: DealOrientation,
): DealOrientation {
  const turned = boardLandscape !== device.landscape;
  return { angle: device.angle - (turned ? 270 : 0), landscape: boardLandscape };
}

/** Rebuild a host's Board from Pokémon loaded on this device. */
export function receiveBoard(
  { id, cols, rows, pokemonIds }: SharedGame["board"],
  pokemon: ReadonlyMap<number, MemoryPokemon>,
  orientation: DealOrientation,
): Board {
  const seen = new Set<number>();
  const cards = pokemonIds.map((pokemonId): MemoryCardData => {
    const found = pokemon.get(pokemonId);
    if (!found) throw new Error(`Pokémon ${pokemonId} hasn't been loaded`);
    const key = `${pokemonId}-${seen.has(pokemonId) ? "b" : "a"}`;
    seen.add(pokemonId);
    return { key, pokemon: found };
  });
  return { id, cols, rows, cards, orientation };
}
