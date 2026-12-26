import { act } from "@testing-library/react";
import type { joinRoom, openRoom } from "../utils/roomLink";

/** Stands in for utils/roomLink, so a test can play the device at the other end. */
export function createFakeRoomLink() {
  let hosting: Parameters<typeof openRoom>[1] | null = null;
  let joining: Parameters<typeof joinRoom>[1] | null = null;
  const sentToHost: unknown[] = [];
  let session = 0;

  const module = {
    openRoom: ((_, handlers) => {
      hosting = handlers;
      return () => {};
    }) as typeof openRoom,
    joinRoom: ((_, handlers) => {
      joining = handlers;
      return () => {};
    }) as typeof joinRoom,
  };

  return {
    module,
    sentToHost,
    open: () => act(() => hosting?.onOpen()),
    /** Connect a guest to the host under test. */
    connectGuest: (
      id: string,
      info: unknown,
      profile = { pokemonId: 1, name: "" },
      follows = true,
    ) => {
      // oxlint-disable-next-line typescript/no-explicit-any
      const inbox: any[] = [];
      const handlers = hosting!.onConnection({ send: (d) => inbox.push(d), close: () => {} });
      const last = (kind: string) => inbox.findLast((packet) => packet.kind === kind);
      const session = () => last("game")?.session;
      /** Show the game the host has open, as a guest's device does by itself. */
      const follow = () => act(() => handlers.onData({ kind: "ready", session: session(), info }));
      act(() => handlers.onData({ kind: "hello", id, profile }));
      if (last("game")?.game && follows) follow();
      return {
        inbox,
        follow,
        game: () => last("game")?.game,
        waiting: () => inbox.at(-1)?.kind === "waiting" && inbox.at(-1).reason,
        shared: () => last("shared")?.shared,
        send: (message: unknown) =>
          act(() => handlers.onData({ kind: "message", session: session(), message })),
        drop: () => act(() => handlers.onClose()),
      };
    },
    /** Accept the guest under test. */
    acceptJoin: () =>
      act(() => joining?.onOpen({ send: (d) => sentToHost.push(d), close: () => {} })),
    /** The host opens a game, or goes between games. */
    hostOpens: (game: string | null) =>
      act(async () => {
        joining?.onData({ kind: "game", game, session: ++session, sentAt: Date.now() });
      }),
    share: (shared: unknown) => act(() => joining?.onData({ kind: "shared", session, shared })),
    keepWaiting: (reason: string) =>
      act(() => joining?.onData({ kind: "waiting", session, reason })),
    refuse: () => act(() => joining?.onData({ kind: "refused" })),
    loseHost: () => act(() => joining?.onClose()),
  };
}
