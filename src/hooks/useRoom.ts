import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { drawRoomCode, type RoomCode } from "../utils/roomCode";
import { type Connection, joinRoom, type JoinProblem, openRoom } from "../utils/roomLink";

export type RoomGame = "memory" | "whos-that";

/** Why a host turned a device away. */
export type Refusal = "full" | "started" | "other-game";

export type RoomProblem = JoinProblem | Refusal | "lost";

export type RoomState =
  | { role: null }
  | { role: "host"; status: "opening" | "open" | "failed"; code: RoomCode }
  | {
      role: "guest";
      status: "connecting" | "joined" | "failed";
      code: RoomCode;
      problem?: RoomProblem;
    };

export interface Guest<Info> {
  id: string;
  info: Info;
}

type FromGuest<Info, Message> =
  | { kind: "hello"; game: RoomGame; id: string; info: Info }
  | { kind: "message"; message: Message };

type FromHost<Shared> =
  | { kind: "shared"; shared: Shared; sentAt: number }
  | { kind: "refused"; reason: Refusal };

const GUEST_ID_KEY = "slopdex.room.guestId";
const NOT_IN_ROOM: RoomState = { role: null };
const MAX_CODE_DRAWS = 5;

/** Identifies this tab, so a guest who drops out or reloads gets their place back. */
function readGuestId(): string {
  const fresh = Array.from(crypto.getRandomValues(new Uint32Array(3)), (n) => n.toString(36)).join(
    "",
  );
  try {
    const saved = sessionStorage.getItem(GUEST_ID_KEY);
    if (saved) return saved;
    sessionStorage.setItem(GUEST_ID_KEY, fresh);
  } catch {
    // Without storage, a reloaded guest is simply a new one.
  }
  return fresh;
}

/**
 * One game played across several devices. The host runs the game and shares its
 * state whenever it changes; guests show that state and send the host messages.
 */
export function useRoom<Shared, Info, Message>(options: {
  game: RoomGame;
  /** What the host sends every guest. Must keep its identity until it changes. */
  shared: Shared;
  /** What a guest tells the host about itself on joining. */
  info: Info;
  /** Whether to turn away a device, given how many others are connected. */
  refuse: (guestId: string, others: number) => Refusal | null;
  onMessage: (guestId: string, message: Message) => void;
}) {
  const [state, setState] = useState<RoomState>(NOT_IN_ROOM);
  const [guests, setGuests] = useState<Guest<Info>[]>([]);
  const [received, setReceived] = useState<Shared | null>(null);
  const [clockShift, setClockShift] = useState(0);
  const [guestId] = useState(readGuestId);
  const connections = useRef(new Map<string, Connection>());
  const toHost = useRef<Connection | null>(null);
  const closeLink = useRef<(() => void) | null>(null);

  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });

  const disconnect = useCallback(() => {
    closeLink.current?.();
    closeLink.current = null;
    toHost.current = null;
    connections.current.clear();
  }, []);

  const leave = useCallback(() => {
    disconnect();
    setGuests([]);
    setReceived(null);
    setState(NOT_IN_ROOM);
  }, [disconnect]);

  // Closing the link as the page goes tells the other devices at once.
  useEffect(() => {
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      disconnect();
    };
  }, [leave, disconnect]);

  const { shared } = options;
  useEffect(() => {
    const update: FromHost<Shared> = { kind: "shared", shared, sentAt: Date.now() };
    for (const connection of connections.current.values()) connection.send(update);
  }, [shared]);

  const welcome = (connection: Connection) => {
    let joinedAs: string | null = null;
    const isCurrent = () => joinedAs !== null && connections.current.get(joinedAs) === connection;
    return {
      onData: (data: unknown) => {
        const packet = data as FromGuest<Info, Message>;
        if (packet?.kind === "message" && joinedAs !== null && isCurrent()) {
          latest.current.onMessage(joinedAs, packet.message);
        }
        if (packet?.kind !== "hello" || joinedAs !== null) return;

        const { id, info, game } = packet;
        const others = [...connections.current.keys()].filter((key) => key !== id).length;
        const reason =
          game === latest.current.game ? latest.current.refuse(id, others) : "other-game";
        if (reason) {
          // The guest hangs up once it has read this.
          connection.send({ kind: "refused", reason } satisfies FromHost<Shared>);
          return;
        }
        joinedAs = id;
        // A returning guest may be back before its old connection is noticed missing.
        connections.current.get(id)?.close();
        connections.current.set(id, connection);
        connection.send({
          kind: "shared",
          shared: latest.current.shared,
          sentAt: Date.now(),
        } satisfies FromHost<Shared>);
        setGuests((all) =>
          all.some((g) => g.id === id)
            ? all.map((g) => (g.id === id ? { id, info } : g))
            : [...all, { id, info }],
        );
      },
      onClose: () => {
        if (joinedAs === null || !isCurrent()) return;
        connections.current.delete(joinedAs);
        setGuests((all) => all.filter((g) => g.id !== joinedAs));
      },
    };
  };

  const host = (draws = 1) => {
    leave();
    const code = drawRoomCode();
    setState({ role: "host", status: "opening", code });
    closeLink.current = openRoom(code, {
      onOpen: () => setState({ role: "host", status: "open", code }),
      onTaken: () =>
        draws < MAX_CODE_DRAWS
          ? host(draws + 1)
          : setState({ role: "host", status: "failed", code }),
      onError: () => setState({ role: "host", status: "failed", code }),
      onConnection: welcome,
    });
  };

  const join = (code: RoomCode) => {
    disconnect();
    setGuests([]);
    setState({ role: "guest", status: "connecting", code });
    let synced = false;
    const fail = (problem: RoomProblem) => {
      disconnect();
      setState({ role: "guest", status: "failed", code, problem });
    };
    closeLink.current = joinRoom(code, {
      onOpen: (connection) => {
        toHost.current = connection;
        const { game, info } = latest.current;
        connection.send({ kind: "hello", game, id: guestId, info } satisfies FromGuest<
          Info,
          Message
        >);
      },
      onData: (data) => {
        const packet = data as FromHost<Shared>;
        if (packet.kind === "refused") return fail(packet.reason);
        if (!synced) {
          synced = true;
          setClockShift(Date.now() - packet.sentAt);
        }
        setReceived(packet.shared);
        setState((s) =>
          s.role === "guest" && s.status === "joined"
            ? s
            : { role: "guest", status: "joined", code },
        );
      },
      onClose: () => fail("lost"),
      onProblem: fail,
    });
  };

  return {
    state,
    /** Hosting: the devices connected now, in the order they joined. */
    guests,
    /** This device's id when it's a guest. */
    guestId,
    /** The host's state, once this device has joined. Kept while the connection is lost. */
    received: state.role === "guest" ? received : null,
    /** Add to a time from the host to get this device's time. */
    clockShift,
    host: () => host(),
    join,
    leave,
    send: (message: Message) =>
      toHost.current?.send({ kind: "message", message } satisfies FromGuest<Info, Message>),
  };
}

export type RoomControls = Pick<
  ReturnType<typeof useRoom<unknown, unknown, unknown>>,
  "state" | "host" | "join" | "leave"
> & { guests: readonly { id: string }[] };
