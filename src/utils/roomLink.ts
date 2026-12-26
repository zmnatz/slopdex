import type { DataConnection, Peer } from "peerjs";
import type { RoomCode } from "./roomCode";

/**
 * The app's only seam against PeerJS. Its public broker introduces two devices
 * to each other; after that, everything goes directly between them over WebRTC.
 */

export interface Connection {
  send: (data: unknown) => void;
  close: () => void;
}

export interface ConnectionHandlers {
  onData: (data: unknown) => void;
  /** The other device went away. Not called after closing this end. */
  onClose: () => void;
}

/** `not-found`: nobody hosts this code. `blocked`: found, but unreachable. */
export type JoinProblem = "not-found" | "blocked" | "offline";

const CONNECT_TIMEOUT_MS = 20_000;
const RECONNECT_DELAY_MS = 3000;

const peerId = (code: RoomCode) => `slopdex-room-${code.join("-")}`;

function wrap(connection: DataConnection): Connection {
  return {
    send: (data) => {
      if (connection.open) void connection.send(data);
    },
    close: () => {
      connection.removeAllListeners();
      connection.close();
    },
  };
}

function listen(connection: DataConnection, handlers: ConnectionHandlers) {
  connection.on("data", handlers.onData);
  connection.on("close", handlers.onClose);
}

/** Host a room at `code`. Returns a function that closes it. */
export function openRoom(
  code: RoomCode,
  handlers: {
    onOpen: () => void;
    /** Another host is using this code. */
    onTaken: () => void;
    onError: () => void;
    onConnection: (connection: Connection) => ConnectionHandlers;
  },
): () => void {
  let peer: Peer | null = null;
  let closed = false;
  let opened = false;
  let retry: ReturnType<typeof setTimeout>;

  const close = () => {
    closed = true;
    clearTimeout(retry);
    peer?.destroy();
  };
  const fail = (report: () => void) => {
    if (closed) return;
    close();
    report();
  };

  import("peerjs").then(
    ({ Peer }) => {
      if (closed) return;
      const host = new Peer(peerId(code));
      peer = host;
      host.on("open", () => {
        if (closed || opened) return;
        opened = true;
        handlers.onOpen();
      });
      host.on("connection", (connection) => {
        listen(connection, handlers.onConnection(wrap(connection)));
      });
      host.on("error", (error) => {
        // Once open, errors concern a single guest or the broker, not the room.
        if (!opened) fail(error.type === "unavailable-id" ? handlers.onTaken : handlers.onError);
      });
      // Only the broker is lost: connected guests stay, but no one new can join.
      host.on("disconnected", () => {
        if (closed || !opened) return;
        clearTimeout(retry);
        retry = setTimeout(() => !host.destroyed && host.reconnect(), RECONNECT_DELAY_MS);
      });
    },
    () => fail(handlers.onError),
  );

  return close;
}

/** Join the room at `code`. Returns a function that leaves it. */
export function joinRoom(
  code: RoomCode,
  handlers: ConnectionHandlers & {
    onOpen: (connection: Connection) => void;
    onProblem: (problem: JoinProblem) => void;
  },
): () => void {
  let peer: Peer | null = null;
  let closed = false;
  let opened = false;

  const close = () => {
    closed = true;
    clearTimeout(timeout);
    peer?.destroy();
  };
  const fail = (problem: JoinProblem) => {
    if (closed || opened) return;
    close();
    handlers.onProblem(problem);
  };
  let reachedBroker = false;
  const timeout = setTimeout(() => fail(reachedBroker ? "blocked" : "offline"), CONNECT_TIMEOUT_MS);

  import("peerjs").then(
    ({ Peer }) => {
      if (closed) return;
      const guest = new Peer();
      peer = guest;
      guest.on("open", () => {
        if (closed || reachedBroker) return;
        reachedBroker = true;
        const connection = guest.connect(peerId(code), { reliable: true });
        listen(connection, {
          onData: (data) => !closed && handlers.onData(data),
          onClose: () => {
            if (closed) return;
            if (!opened) return fail("blocked");
            close();
            handlers.onClose();
          },
        });
        connection.on("open", () => {
          if (closed) return;
          opened = true;
          clearTimeout(timeout);
          handlers.onOpen(wrap(connection));
        });
        connection.on("error", () => fail("blocked"));
      });
      guest.on("error", (error) => {
        if (error.type === "peer-unavailable") fail("not-found");
        else fail(reachedBroker ? "blocked" : "offline");
      });
    },
    () => fail("offline"),
  );

  return close;
}
