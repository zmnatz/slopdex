import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import Snackbar from "@mui/material/Snackbar";
import { useBlocker, useMatchRoute, useNavigate } from "@tanstack/react-router";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type Avatar,
  cleanName,
  hostPlayerKey,
  MAX_NAME_LENGTH,
  type Profile,
  readAvatars,
  readNames,
  saveAvatars,
  saveNames,
} from "../utils/avatars";
import { drawPokemonIds } from "../utils/drawPokemon";
import { playerName } from "../utils/players";
import { drawRoomCode, readInvite, type RoomCode } from "../utils/roomCode";
import { type Connection, joinRoom, type JoinProblem, openRoom } from "../utils/roomLink";

const GAME_PATHS = {
  memory: "/memory",
  "whos-that": "/game",
  "guess-who": "/guess-who",
  "type-showdown": "/type-showdown",
  "higher-lower": "/higher-lower",
} as const;
export type RoomGame = keyof typeof GAME_PATHS;

/** Why a guest is in the room but not in the game being played. */
export type WaitReason = "full" | "started";
export type RoomProblem = JoinProblem | "full" | "lost";

export type RoomState =
  | { role: null }
  | { role: "host"; status: "opening" | "open" | "failed"; code: RoomCode }
  | {
      role: "guest";
      status: "connecting" | "joined" | "failed";
      code: RoomCode;
      problem?: RoomProblem;
    };

/** Profiles by player: a guest's id, or hostPlayerKey. */
type Profiles = Record<string, Profile>;

/** The players on this device, and which of them is to act. */
export interface Turn {
  players: string[];
  active: string | null;
}

type FromGuest =
  | { kind: "hello"; id: string; profile: Profile }
  | { kind: "profile"; profile: Profile }
  /** The guest is showing the host's game. `info` is whatever that game asks of a guest. */
  | { kind: "ready"; session: number; info: unknown }
  | { kind: "message"; session: number; message: unknown };

type FromHost =
  /** What the host has open; null between games. Sent on joining and on every change. */
  | { kind: "game"; game: RoomGame | null; session: number; sentAt: number }
  | { kind: "profiles"; profiles: Profiles }
  | { kind: "shared"; session: number; shared: unknown }
  | { kind: "waiting"; session: number; reason: WaitReason }
  | { kind: "refused" };

/** What a guest knows of the host's game. */
interface Incoming {
  game: RoomGame | null;
  session: number;
  /** New each time the host announces a game, even the same one after a reconnection. */
  arrival: number;
  shared: unknown;
  waiting: WaitReason | null;
}

/** The game the host has open. A new `session` each time one is opened. */
export interface HostedGame {
  game: RoomGame;
  session: number;
  onReady: (guestId: string, info: unknown) => void;
  onMessage: (guestId: string, message: unknown) => void;
  onGone: (guestId: string) => void;
}

interface RoomContextValue {
  state: RoomState;
  /** The room of the invite link this page was opened with, until it's joined or dismissed. */
  invite: RoomCode | null;
  dismissInvite: () => void;
  /** Hosting: how many devices are connected, whether or not they fit in the game. */
  connected: number;
  guestId: string;
  incoming: Incoming | null;
  /** Add to a time from the host to get this device's time. */
  clockShift: number;
  host: () => void;
  join: (code: RoomCode) => void;
  leave: () => void;
  /** Make `hosted` the game this device would host. Returns a function that closes it. */
  openGame: (hosted: HostedGame) => () => void;
  sendToGuest: (guestId: string, packet: FromHost) => void;
  sendToHost: (packet: FromGuest) => void;
  /** Every player, as far as this device knows. */
  profiles: Profiles;
  /** The Pokémon of the players on this device, with what each can switch to. */
  ownAvatars: Avatar[];
  /** Switch a player on this device to `pokemonId`, or to one at random. */
  chooseAvatar: (player: number, pokemonId: number | null) => void;
  /** The names of the players on this device. */
  ownNames: string[];
  setName: (player: number, name: string) => void;
  /** What the menu bar shows; null outside a shared game. */
  turn: Turn | null;
  showTurn: (turn: Turn | null) => void;
}

const RoomContext = createContext<RoomContextValue | null>(null);

// oxlint-disable-next-line react/only-export-components
export function useRoomContext(): RoomContextValue {
  const value = useContext(RoomContext);
  if (!value) throw new Error("useRoomContext needs a RoomProvider");
  return value;
}

/** What to call each of the players in `keys`: their name, or "Player 1" and so on. */
// oxlint-disable-next-line react/only-export-components
export function usePlayerNames(keys: readonly string[]): (player: number) => string {
  const { profiles } = useRoomContext();
  return (player) => profiles[keys[player]]?.name || playerName(player);
}

const MAX_GUESTS = 7;
const MAX_CODE_DRAWS = 5;
/** Going straight from one game to another shouldn't send guests home in between. */
const BETWEEN_GAMES_MS = 300;
const GUEST_ID_KEY = "slopdex.room.guestId";
const NOT_IN_ROOM: RoomState = { role: null };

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

const WAIT_MESSAGES: Record<WaitReason, string> = {
  started: "This game has already started. You'll be in the next one.",
  full: "This game is full. You'll be in when there's room, or when the host changes games.",
};

/**
 * Keeps devices together across games. The host's navigation drives the room:
 * guests are taken to whichever game the host opens, and can't
 * go anywhere else until they disconnect. Must be inside the router.
 */
export function RoomProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<RoomState>(NOT_IN_ROOM);
  const [invite, setInvite] = useState(() => readInvite(window.location.search));
  const [connected, setConnected] = useState(0);
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const [clockShift, setClockShift] = useState(0);
  const [guestId] = useState(readGuestId);
  const [ownAvatars, setOwnAvatars] = useState(readAvatars);
  const [ownNames, setOwnNames] = useState(readNames);
  const [guestProfiles, setGuestProfiles] = useState<Profiles>({});
  const [hostProfiles, setHostProfiles] = useState<Profiles>({});
  const [turn, showTurn] = useState<Turn | null>(null);
  /** The player who joins when this device is a guest. */
  const profile = useMemo(
    (): Profile => ({ pokemonId: ownAvatars[0].chosen, name: ownNames[0].trim() }),
    [ownAvatars, ownNames],
  );
  const latestProfile = useRef(profile);
  const connections = useRef(new Map<string, Connection>());
  const toHost = useRef<Connection | null>(null);
  const closeLink = useRef<(() => void) | null>(null);
  const hosted = useRef<HostedGame | null>(null);
  const goingHome = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const disconnect = useCallback(() => {
    closeLink.current?.();
    closeLink.current = null;
    toHost.current = null;
    const ids = [...connections.current.keys()];
    connections.current.clear();
    setConnected(0);
    for (const id of ids) hosted.current?.onGone(id);
  }, []);

  const leave = useCallback(() => {
    disconnect();
    setIncoming(null);
    setState(NOT_IN_ROOM);
  }, [disconnect]);

  const dismissInvite = useCallback(() => {
    setInvite(null);
    // Otherwise the address would go on inviting to a game that's over.
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);

  // Closing the link as the page goes tells the other devices at once.
  useEffect(() => {
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      clearTimeout(goingHome.current);
      disconnect();
    };
  }, [leave, disconnect]);

  const controls = useMemo(() => {
    const announcement = (): FromHost => ({
      kind: "game",
      game: hosted.current?.game ?? null,
      session: hosted.current?.session ?? 0,
      sentAt: Date.now(),
    });
    const announce = () => {
      for (const connection of connections.current.values()) connection.send(announcement());
    };

    const keepProfile = (id: string, { pokemonId, name }: Profile) =>
      setGuestProfiles((all) => ({ ...all, [id]: { pokemonId, name: cleanName(name) } }));

    const welcome = (connection: Connection) => {
      let id: string | null = null;
      const isCurrent = () => id !== null && connections.current.get(id) === connection;
      return {
        onData: (data: unknown) => {
          const packet = data as FromGuest;
          if (packet?.kind === "hello" && id === null) {
            const known = connections.current.get(packet.id);
            if (!known && connections.current.size >= MAX_GUESTS) {
              // The guest hangs up once it has read this.
              connection.send({ kind: "refused" } satisfies FromHost);
              return;
            }
            id = packet.id;
            // A returning guest may be back before its old connection is noticed missing.
            known?.close();
            keepProfile(packet.id, packet.profile);
            connections.current.set(id, connection);
            setConnected(connections.current.size);
            connection.send(announcement());
            return;
          }
          const game = hosted.current;
          if (id === null || !isCurrent()) return;
          if (packet?.kind === "profile") keepProfile(id, packet.profile);
          if (!game) return;
          if (packet?.kind === "ready" && packet.session === game.session) {
            game.onReady(id, packet.info);
          } else if (packet?.kind === "message" && packet.session === game.session) {
            game.onMessage(id, packet.message);
          }
        },
        onClose: () => {
          if (id === null || !isCurrent()) return;
          connections.current.delete(id);
          setConnected(connections.current.size);
          hosted.current?.onGone(id);
        },
      };
    };

    const host = (draws = 1) => {
      leave();
      const code = drawRoomCode();
      setState({ role: "host", status: "opening", code });
      const fail = () => setState({ role: "host", status: "failed", code });
      closeLink.current = openRoom(code, {
        onOpen: () => setState({ role: "host", status: "open", code }),
        onTaken: () => (draws < MAX_CODE_DRAWS ? host(draws + 1) : fail()),
        onError: fail,
        onConnection: welcome,
      });
    };

    const join = (code: RoomCode) => {
      disconnect();
      setState({ role: "guest", status: "connecting", code });
      const fail = (problem: RoomProblem) => {
        disconnect();
        setState({ role: "guest", status: "failed", code, problem });
      };
      closeLink.current = joinRoom(code, {
        onOpen: (connection) => {
          toHost.current = connection;
          connection.send({
            kind: "hello",
            id: guestId,
            profile: latestProfile.current,
          } satisfies FromGuest);
        },
        onData: (data) => {
          const packet = data as FromHost;
          if (packet.kind === "refused") return fail("full");
          if (packet.kind === "profiles") return setHostProfiles(packet.profiles);
          if (packet.kind === "game") {
            const { game, session, sentAt } = packet;
            setClockShift(Date.now() - sentAt);
            setIncoming({ game, session, arrival: Math.random(), shared: null, waiting: null });
            setState({ role: "guest", status: "joined", code });
            return;
          }
          setIncoming((now) =>
            now?.session !== packet.session
              ? now
              : packet.kind === "waiting"
                ? { ...now, shared: null, waiting: packet.reason }
                : { ...now, shared: packet.shared, waiting: null },
          );
        },
        onClose: () => fail("lost"),
        onProblem: fail,
      });
    };

    return {
      host: () => host(),
      join,
      leave,
      openGame: (game: HostedGame) => {
        clearTimeout(goingHome.current);
        hosted.current = game;
        announce();
        return () => {
          if (hosted.current !== game) return;
          hosted.current = null;
          goingHome.current = setTimeout(announce, BETWEEN_GAMES_MS);
        };
      },
      sendToGuest: (id: string, packet: FromHost) => connections.current.get(id)?.send(packet),
      sendToHost: (packet: FromGuest) => toHost.current?.send(packet),
    };
  }, [disconnect, leave, guestId]);

  useEffect(() => saveAvatars(ownAvatars), [ownAvatars]);
  useEffect(() => saveNames(ownNames), [ownNames]);
  useEffect(() => {
    latestProfile.current = profile;
    toHost.current?.send({ kind: "profile", profile } satisfies FromGuest);
  }, [profile]);

  const isGuest = state.role === "guest";
  const profiles = useMemo((): Profiles => {
    // Its own is right even before the host has passed it on.
    if (isGuest) return { ...hostProfiles, [guestId]: profile };
    const local = ownAvatars.map(({ chosen }, player) => [
      hostPlayerKey(player),
      { pokemonId: chosen, name: ownNames[player].trim() },
    ]);
    return { ...guestProfiles, ...Object.fromEntries(local) };
  }, [isGuest, hostProfiles, guestProfiles, ownAvatars, ownNames, profile, guestId]);
  // `connected` too: a guest who comes back as before still has to be told.
  useEffect(() => {
    for (const connection of connections.current.values()) {
      connection.send({ kind: "profiles", profiles } satisfies FromHost);
    }
  }, [profiles, connected]);

  const setName = useCallback(
    (player: number, name: string) =>
      setOwnNames((all) => all.with(player, name.slice(0, MAX_NAME_LENGTH))),
    [],
  );

  const chooseAvatar = useCallback((player: number, pokemonId: number | null) => {
    const [random] = drawPokemonIds(1);
    setOwnAvatars((all) =>
      all.with(player, {
        // One drawn at random takes the first place, so it can be seen and kept.
        choices: pokemonId ? all[player].choices : [random, ...all[player].choices.slice(1)],
        chosen: pokemonId ?? random,
      }),
    );
  }, []);

  const joined = state.role === "guest" && state.status === "joined";
  const target = !joined || !incoming ? null : incoming.game ? GAME_PATHS[incoming.game] : "/";
  const matchRoute = useMatchRoute();
  const thereAlready = target !== null && Boolean(matchRoute({ to: target }));
  const navigate = useNavigate();
  // Added to the history, not replaced, so the back button has somewhere to be stopped.
  useEffect(() => {
    if (target && !thereAlready) void navigate({ to: target });
  }, [target, thereAlready, navigate]);

  // Only the host moves a guest around: links and the back button do nothing.
  const [strayed, setStrayed] = useState(false);
  useBlocker({
    disabled: target === null,
    enableBeforeUnload: false,
    shouldBlockFn: ({ next }) => {
      if (next.fullPath === target) return false;
      setStrayed(true);
      return true;
    },
  });

  const value = useMemo(
    () => ({
      state,
      invite,
      dismissInvite,
      connected,
      guestId,
      incoming,
      clockShift,
      profiles,
      ownAvatars,
      chooseAvatar,
      ownNames,
      setName,
      turn,
      showTurn,
      ...controls,
    }),
    [
      state,
      invite,
      dismissInvite,
      connected,
      guestId,
      incoming,
      clockShift,
      profiles,
      ownAvatars,
      chooseAvatar,
      ownNames,
      setName,
      turn,
      controls,
    ],
  );
  const waiting = joined ? incoming?.waiting : null;

  return (
    <RoomContext.Provider value={value}>
      {children}
      <Dialog open={Boolean(waiting)}>
        <DialogContent>
          <Box role="status">{waiting && WAIT_MESSAGES[waiting]}</Box>
        </DialogContent>
        <DialogActions>
          <Button color="error" onClick={leave}>
            Disconnect
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar
        open={strayed && joined}
        autoHideDuration={5000}
        onClose={() => setStrayed(false)}
        message="You're following the host. Disconnect to look around."
        action={
          <Button color="inherit" size="small" onClick={leave}>
            Disconnect
          </Button>
        }
      />
    </RoomContext.Provider>
  );
}
