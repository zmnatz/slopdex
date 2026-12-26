import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { playCry } from "../utils/cry";
import {
  type Area,
  type Board,
  canFlip,
  type GameState,
  type MemoryPokemon,
  receiveBoard,
  receivedOrientation,
  type SharedGame,
} from "../utils/memoryGame";
import { loadOne, readScreenAngle } from "./useMemoryGame";

const LOAD_CONCURRENCY = 6;

/**
 * A guest's view of the host's Memory Match: loads each Board's Pokémon, then
 * follows the host's game on it. Flips are only requested; the host makes them.
 */
export function useReceivedMemoryGame(
  shared: SharedGame | null,
  clockShift: number,
  area: Area | null,
  requestFlip: (boardId: number, index: number) => void,
) {
  const client = useQueryClient();
  const [board, setBoard] = useState<Board | null>(null);
  const [failedBoardId, setFailedBoardId] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const cry = useRef<HTMLAudioElement | null>(null);

  const latest = useRef({ shared, area });
  useLayoutEffect(() => {
    latest.current = { shared, area };
  });

  const boardId = shared?.board.id ?? null;
  useEffect(() => {
    const incoming = latest.current.shared?.board;
    setBoard(null);
    setFailedBoardId(null);
    if (boardId === null || !incoming) return;
    let current = true;
    const waiting = [...new Set(incoming.pokemonIds)];
    const loaded = new Map<number, MemoryPokemon>();
    const worker = async () => {
      for (let id = waiting.pop(); id !== undefined; id = waiting.pop()) {
        if (!current) return;
        loaded.set(id, await loadOne(client, id));
      }
    };
    Promise.all(Array.from({ length: LOAD_CONCURRENCY }, worker)).then(
      () => {
        if (!current) return;
        const screen = latest.current.area;
        const orientation = receivedOrientation(incoming.landscape, {
          angle: readScreenAngle(),
          landscape: screen ? screen.width > screen.height : incoming.landscape,
        });
        setBoard(receiveBoard(incoming, loaded, orientation));
      },
      () => current && setFailedBoardId(boardId),
    );
    return () => {
      current = false;
    };
  }, [boardId, client, attempt]);

  useEffect(() => () => cry.current?.pause(), []);

  const game = useMemo((): GameState | null => {
    if (!shared || board?.id !== shared.board.id) return null;
    const shift = (time: number | null) => (time === null ? null : time + clockShift);
    return {
      ...shared,
      board,
      startedAt: shift(shared.startedAt),
      finishedAt: shift(shared.finishedAt),
    };
  }, [shared, board, clockShift]);

  const failed = boardId !== null && failedBoardId === boardId;
  return {
    game,
    status: failed ? ("error" as const) : game ? ("idle" as const) : ("loading" as const),
    /** The Board this device is ready to play. */
    loadedBoardId: board?.id ?? null,
    flip: (index: number) => {
      if (!game || !canFlip(game, index)) return;
      cry.current?.pause();
      cry.current = playCry(game.board.cards[index].pokemon.pokeData);
      requestFlip(game.board.id, index);
    },
    retry: useCallback(() => setAttempt((n) => n + 1), []),
  };
}
