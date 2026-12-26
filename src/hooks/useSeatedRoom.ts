import { useEffect, useMemo, useState } from "react";
import { hostPlayerKey } from "../utils/avatars";
import type { RoomGame } from "./RoomContext";
import { useRoom } from "./useRoom";

/** One player per device, the host included. */
export const MAX_DEVICES = 4;

/**
 * A room for a game with one player per device. The host is player 0; guests are
 * dealt in, in the order they joined, when a match starts. Until it ends, a guest
 * who drops out keeps their seat and no one new can join.
 */
export function useSeatedRoom<View, Message>({
  game,
  view,
  inProgress,
  onAway,
  onMessage,
}: {
  game: RoomGame;
  /** The host's match as every device may see it. Must keep its identity until it changes. */
  view: View | null;
  inProgress: boolean;
  /** Hosting: which players' devices have dropped out. Must keep its identity. */
  onAway: (players: number[]) => void;
  onMessage: (player: number, message: Message) => void;
}) {
  const [seats, setSeats] = useState<string[]>([]);
  const shared = useMemo(() => ({ view, seats }), [view, seats]);
  const room = useRoom<{ view: View | null; seats: string[] }, null, Message>({
    game,
    shared,
    info: null,
    refuse: (guestId, others) => {
      if (inProgress) return seats.includes(guestId) ? null : "started";
      return others >= MAX_DEVICES - 1 ? "full" : null;
    },
    onMessage: (guestId, message) => {
      const seat = seats.indexOf(guestId);
      if (seat >= 0) onMessage(seat + 1, message);
    },
  });

  const { guests, state, received, guestId } = room;
  useEffect(() => {
    const here = new Set(guests.map((guest) => guest.id));
    onAway(seats.flatMap((id, seat) => (here.has(id) ? [] : [seat + 1])));
  }, [guests, seats, onAway]);

  const isGuest = state.role === "guest" && (received !== null || state.status === "joined");
  const playerKeys = [hostPlayerKey(0), ...((isGuest ? received?.seats : seats) ?? [])];
  const seat = received?.seats.indexOf(guestId) ?? -1;
  return {
    room,
    /** Who each player is, to look up their Pokémon. */
    playerKeys,
    isGuest,
    /** Whether this device can act: always when hosting or alone. */
    connected: !isGuest || (state.role === "guest" && state.status === "joined"),
    /** The match to show, or null for a guest who hasn't been dealt in. */
    view: isGuest ? (seat >= 0 ? (received?.view ?? null) : null) : view,
    player: isGuest ? seat + 1 : 0,
    /** Hosting: seat everyone connected. Returns how many players that makes. */
    seatEveryone: () => {
      setSeats(guests.map((guest) => guest.id));
      return guests.length + 1;
    },
  };
}
