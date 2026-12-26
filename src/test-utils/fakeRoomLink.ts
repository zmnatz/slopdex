import { act } from "@testing-library/react";
import type { joinRoom, openRoom } from "../utils/roomLink";

/** Stands in for utils/roomLink, so a test can play the device at the other end. */
export function createFakeRoomLink() {
  let hosting: Parameters<typeof openRoom>[1] | null = null;
  let joining: Parameters<typeof joinRoom>[1] | null = null;
  const sentToHost: unknown[] = [];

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
    connectGuest: (id: string, info: unknown, game = "memory") => {
      // oxlint-disable-next-line typescript/no-explicit-any
      const inbox: any[] = [];
      const handlers = hosting!.onConnection({ send: (d) => inbox.push(d), close: () => {} });
      act(() => handlers.onData({ kind: "hello", game, id, info }));
      return {
        inbox,
        shared: () => inbox.at(-1)?.shared,
        send: (message: unknown) => act(() => handlers.onData({ kind: "message", message })),
        drop: () => act(() => handlers.onClose()),
      };
    },
    /** Accept the guest under test. */
    acceptJoin: () =>
      act(() => joining?.onOpen({ send: (d) => sentToHost.push(d), close: () => {} })),
    share: (shared: unknown) =>
      act(() => joining?.onData({ kind: "shared", shared, sentAt: Date.now() })),
    refuse: (reason: string) => act(() => joining?.onData({ kind: "refused", reason })),
    loseHost: () => act(() => joining?.onClose()),
  };
}
