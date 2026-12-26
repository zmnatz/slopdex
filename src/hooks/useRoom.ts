import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { type RoomGame, useRoomContext, type WaitReason } from "./RoomContext";

export interface Guest<Info> {
  id: string;
  info: Info;
}

/** How long to hold a start for a device that hasn't followed: it may be asleep. */
const ARRIVAL_GRACE_MS = 5000;

/**
 * One game's part in the room. The host runs the game and shares its state
 * whenever it changes; guests show that state and send the host messages.
 */
export function useRoom<Shared, Info, Message>(options: {
  game: RoomGame;
  /** What the host sends every guest. Must keep its identity until it changes. */
  shared: Shared;
  /** What a guest tells the host about itself on arriving. */
  info: Info;
  /**
   * Whether to keep a device waiting, given how many others are in the game.
   * Asked again on every render, so it gets in as soon as this allows.
   */
  refuse: (guestId: string, others: number) => WaitReason | null;
  onMessage: (guestId: string, message: Message) => void;
}) {
  const { state, connected, guestId, incoming, clockShift, openGame, sendToGuest, sendToHost } =
    useRoomContext();
  const { game, shared } = options;
  const [guests, setGuests] = useState<Guest<Info>[]>([]);
  const [waiting, setWaiting] = useState<Guest<Info>[]>([]);
  const [session] = useState(() => Math.random());

  const latest = useRef({ options, guests });
  useLayoutEffect(() => {
    latest.current = { options, guests };
  });

  useEffect(() => {
    const remove = (id: string) => (all: Guest<Info>[]) => all.filter((g) => g.id !== id);
    return openGame({
      game,
      session,
      onReady: (id, info) => setWaiting((all) => [...remove(id)(all), { id, info: info as Info }]),
      onMessage: (id, message) => {
        if (!latest.current.guests.some((g) => g.id === id)) return;
        latest.current.options.onMessage(id, message as Message);
      },
      onGone: (id) => {
        setWaiting(remove(id));
        setGuests(remove(id));
      },
    });
  }, [openGame, game, session]);

  // Let in whoever the game has room for, in the order they arrived.
  const inGame = [...guests];
  const kept: { guest: Guest<Info>; reason: WaitReason }[] = [];
  for (const guest of waiting) {
    const place = inGame.findIndex((g) => g.id === guest.id);
    const others = inGame.length - (place >= 0 ? 1 : 0);
    const reason = options.refuse(guest.id, others);
    if (reason) kept.push({ guest, reason });
    else if (place >= 0) inGame[place] = guest;
    else inGame.push(guest);
  }
  const letIn = kept.length < waiting.length;
  useEffect(() => {
    if (!letIn) return;
    setGuests(inGame);
    setWaiting(kept.map(({ guest }) => guest));
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [letIn, waiting]);

  const keptWaiting = kept.map(({ guest, reason }) => `${guest.id} ${reason}`).join();
  useEffect(() => {
    for (const { guest, reason } of kept) {
      sendToGuest(guest.id, { kind: "waiting", session, reason });
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [keptWaiting, sendToGuest, session]);

  useEffect(() => {
    for (const { id } of guests) sendToGuest(id, { kind: "shared", session, shared });
  }, [guests, shared, sendToGuest, session]);

  const missing = connected - guests.length - waiting.length;
  const [gaveUpOn, setGaveUpOn] = useState(0);
  useEffect(() => {
    if (missing <= 0) return;
    const timer = setTimeout(() => setGaveUpOn(missing), ARRIVAL_GRACE_MS);
    return () => clearTimeout(timer);
  }, [missing]);

  // Following the host: this device is ready once it's showing the same game.
  const here = state.role === "guest" && incoming?.game === game ? incoming : null;
  const arrival = here?.arrival;
  useEffect(() => {
    if (!here) return;
    const { info } = latest.current.options;
    sendToHost({ kind: "ready", session: here.session, info });
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [arrival, sendToHost]);

  return {
    state,
    /** Hosting: the devices in this game, in the order they joined it. */
    guests,
    /** Hosting: a connected device is still on its way to this game, so don't start yet. */
    arriving: missing > gaveUpOn,
    /** This device's id when it's a guest. */
    guestId,
    /** The host's state, once this device is in the game. Kept while the connection is lost. */
    received: (here?.shared ?? null) as Shared | null,
    clockShift,
    send: (message: Message) => {
      if (here) sendToHost({ kind: "message", session: here.session, message });
    },
  };
}
