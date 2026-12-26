import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Fade from "@mui/material/Fade";
import Paper from "@mui/material/Paper";
import Slider from "@mui/material/Slider";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Confetti } from "../components/Celebration";
import { MemoryCard } from "../components/MemoryCard";
import { MemoryShowdown } from "../components/MemoryShowdown";
import { PlayerAvatar, PlayerBadges, ShowTurn } from "../components/PlayerAvatar";
import { RoomButton } from "../components/RoomButton";
import { ShortcutsHelp } from "../components/ShortcutsHelp";
import { TOTAL_POKEMON } from "../hooks/useGameRound";
import { readScreenAngle, useMemoryGame } from "../hooks/useMemoryGame";
import { usePlayerNames } from "../hooks/RoomContext";
import { useReceivedMemoryGame } from "../hooks/useReceivedMemoryGame";
import { useRoom } from "../hooks/useRoom";
import { useSelectedCard } from "../hooks/useSelectedCard";
import { LinkedIconButton } from "../utils/linkedComponents";
import {
  type Area,
  arrangeCards,
  CARD_GAP,
  cardSizeSteps,
  cardSideFor,
  commonArea,
  DEAL_FLIGHT_MS,
  dealStaggerMs,
  defaultCardSize,
  fitGrid,
  formatElapsed,
  type GameState,
  type Grid,
  type Phase,
  type PlayerCount,
  MIN_CARD_SIZE,
  PLAYER_COUNTS,
  quarterTurns,
  sameGrid,
  shareGame,
  type SharedGame,
  teams,
  winners,
} from "../utils/memoryGame";
import { MENU_BAR_SX, MENU_ICON_SX } from "../theme";
import { hostPlayerKey } from "../utils/avatars";
import { PLAYER_COLORS } from "../utils/players";
import { MEMORY_SHORTCUTS } from "../utils/shortcuts";

const SOLO_MATCH_COLOR = "#43a047";

const BUTTON_FOCUS_SX = { outline: "4px solid #1c1c2e", outlineOffset: 3 } as const;

const MAX_PLAYERS = 4;

/** `prev` when `next` holds the same values, so nothing that depends on it runs again. */
function keepIfSame<T>(prev: T, next: T): T {
  return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
}

/** What the host shares: `seats` are the guests' ids, in turn order after the host's players. */
interface SharedMemory {
  game: SharedGame | null;
  players: PlayerCount;
  seats: string[];
}

type MemoryMessage =
  | { type: "loaded"; boardId: number }
  | { type: "flip"; boardId: number; index: number };

function Scoreboard({
  players,
  game,
  here,
  playerKeys,
}: {
  players: number;
  game: GameState | null;
  /** The players using this device, when others are on other devices. */
  here: number[] | null;
  playerKeys: string[];
}) {
  const nameOf = usePlayerNames(playerKeys);
  return (
    <Box
      data-testid="scoreboard"
      sx={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: { xs: 0.5, sm: 2 },
        py: 0.75,
        px: 1,
        flexShrink: 0,
      }}
    >
      {Array.from({ length: players }, (_, player) => {
        const away = game?.away.includes(player) ?? false;
        const active = game?.phase === "playing" && game.currentPlayer === player;
        return (
          <Box
            key={player}
            aria-current={active ? "true" : undefined}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: { xs: 0.5, sm: 1 },
              px: { xs: 0.5, sm: 2 },
              py: 0.5,
              fontSize: { xs: 13, sm: 16 },
              borderRadius: 2,
              fontWeight: 900,
              color: active ? "#fff" : PLAYER_COLORS[player],
              bgcolor: active ? PLAYER_COLORS[player] : "transparent",
              border: `3px solid ${PLAYER_COLORS[player]}`,
              transition: "background-color 0.2s, color 0.2s",
              opacity: away ? 0.4 : 1,
            }}
          >
            <PlayerAvatar playerKey={playerKeys[player]} size={24} />
            <span>{nameOf(player)}</span>
            {away && <span>(left)</span>}
            {here?.includes(player) && <span>({here.length > 1 ? "here" : "you"})</span>}
            <span aria-label={`${nameOf(player)} score`}>{game?.scores[player] ?? 0}</span>
          </Box>
        );
      })}
    </Box>
  );
}

/** The dashed outline of an empty spot on the Board. */
function SpotOutline({ side }: { side: number }) {
  return (
    <Box
      aria-hidden
      data-testid="card-spot"
      sx={{
        position: "absolute",
        inset: 0,
        borderRadius: `${Math.round(side * 0.12)}px`,
        border: "2px dashed rgba(0, 0, 0, 0.25)",
      }}
    />
  );
}

/** The outlines of a grid's spots, with no cards: previews a card size. */
function GridPreview({ grid, side }: { grid: Grid; side: number }) {
  return (
    <Box
      data-testid="size-preview"
      sx={{
        display: "grid",
        gridTemplateColumns: `repeat(${grid.cols}, ${side}px)`,
        gap: `${CARD_GAP}px`,
      }}
    >
      {Array.from({ length: grid.cols * grid.rows }, (_, i) => (
        <Box key={i} sx={{ position: "relative", width: side, height: side }}>
          <SpotOutline side={side} />
        </Box>
      ))}
    </Box>
  );
}

/**
 * One spot on the Board. Before Start the spot shows only its outline, so the
 * card size can be previewed, and its card waits in the deck on the top-left
 * spot. On Start each card flies from the deck to its spot in reading order.
 */
function CardSpot({
  position,
  cardCount,
  cols,
  side,
  phase,
  raised,
  children,
}: {
  /** Index in on-screen reading order, which is also the order cards are dealt. */
  position: number;
  cardCount: number;
  cols: number;
  side: number;
  phase: Phase;
  /** Lifts the selected card's ring over its neighbors. */
  raised: boolean;
  children: React.ReactNode;
}) {
  const inDeck = phase === "ready";
  const pitch = side + CARD_GAP;
  const x = -(position % cols) * pitch;
  const y = -Math.floor(position / cols) * pitch;
  const delay = `${position * dealStaggerMs(cardCount)}ms`;
  return (
    // Above every dealt card, whose z-indexes stay below twice the card count.
    <Box sx={{ position: "relative", zIndex: raised ? cardCount * 3 : undefined }}>
      {(inDeck || phase === "dealing") && <SpotOutline side={side} />}
      <Box
        sx={{
          position: "relative",
          // In the deck, the next card to be dealt is on top. As each card leaves the
          // deck it jumps above every card dealt before it, so it flies over them.
          zIndex: inDeck ? cardCount - position : cardCount + position + 1,
          transform: inDeck ? `translate(${x}px, ${y}px)` : "none",
          // Kept on once dealt, so a card still in flight when play begins lands smoothly.
          transition: !inDeck
            ? `transform ${DEAL_FLIGHT_MS}ms cubic-bezier(0.2, 0.7, 0.3, 1) ${delay}, z-index 0ms ${delay}`
            : "none",
          // Matches the hook, which starts play at once under reduced motion.
          "@media (prefers-reduced-motion: reduce)": { transform: "none", transition: "none" },
        }}
      >
        {children}
      </Box>
    </Box>
  );
}

function ResultCard({
  game,
  nameOf,
  onPlayAgain,
  delayMs = 0,
}: {
  game: GameState;
  nameOf: (player: number) => string;
  /** Absent on a guest's device: the host deals the next Board. */
  onPlayAgain?: () => void;
  delayMs?: number;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Focused only once the result has faded in, so a quick second press of the
  // key that flipped the last card doesn't deal a new Board.
  useEffect(() => {
    const timer = setTimeout(() => buttonRef.current?.focus(), delayMs + 300);
    return () => clearTimeout(timer);
  }, [delayMs]);

  return (
    <Fade in timeout={300} style={{ transitionDelay: `${delayMs}ms` }}>
      <Paper
        role="status"
        elevation={8}
        sx={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 2,
          px: 5,
          py: 3,
          borderRadius: 3,
        }}
      >
        <Typography variant="h5" component="p" sx={{ fontWeight: 900 }}>
          {finalMessage(game, nameOf)}
        </Typography>
        {game.players > 1 && (
          <Typography sx={{ fontWeight: 700, fontSize: 20 }}>
            Final score: {game.scores.join(" – ")}
          </Typography>
        )}
        {onPlayAgain ? (
          <Button
            ref={buttonRef}
            variant="contained"
            color="secondary"
            size="large"
            onClick={onPlayAgain}
            sx={{ fontWeight: 900, "&:focus-visible": BUTTON_FOCUS_SX }}
          >
            Play Again
          </Button>
        ) : (
          <Typography>Waiting for the host to play again</Typography>
        )}
      </Paper>
    </Fade>
  );
}

function finalMessage(game: GameState, nameOf: (player: number) => string): string {
  const time = formatElapsed((game.finishedAt ?? 0) - (game.startedAt ?? 0));
  if (game.players === 1) return `All matched! ${time}`;
  const leaders = winners(game);
  if (leaders.length === 1) return `${nameOf(leaders[0])} wins!`;
  if (leaders.length === game.players) return "It's a tie!";
  return `${leaders.map(nameOf).join(" & ")} tie!`;
}

const CARD_SIZE_STORAGE_KEY = "slopdex.memory.cardSize";

function readSavedCardSize(): number | null {
  try {
    const saved = Number(localStorage.getItem(CARD_SIZE_STORAGE_KEY));
    return Number.isFinite(saved) && saved >= MIN_CARD_SIZE ? saved : null;
  } catch {
    return null;
  }
}

function saveCardSize(size: number) {
  try {
    localStorage.setItem(CARD_SIZE_STORAGE_KEY, String(size));
  } catch {
    // Without storage the size just isn't remembered.
  }
}

function subscribeToScreenAngle(onChange: () => void) {
  const orientation = window.screen.orientation;
  orientation?.addEventListener("change", onChange);
  return () => orientation?.removeEventListener("change", onChange);
}

function useMeasuredArea() {
  const ref = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState<Area | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element;
      setArea((prev) => {
        if (!width || !height) return null;
        return prev?.width === width && prev.height === height ? prev : { width, height };
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, area };
}

/** Isolated so its ticks don't re-render the Board. */
function Timer({ game }: { game: GameState | null }) {
  const startedAt = game?.startedAt ?? null;
  const finishedAt = game?.finishedAt ?? null;
  const [now, setNow] = useState(() => Date.now());
  const running = startedAt !== null && finishedAt === null;

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [running]);

  const elapsed = startedAt === null ? 0 : Math.max(0, (finishedAt ?? now) - startedAt);
  return (
    <Typography
      role="timer"
      aria-label="Time"
      sx={{
        fontWeight: 900,
        fontVariantNumeric: "tabular-nums",
        minWidth: "3.5em",
        textAlign: "right",
      }}
    >
      {formatElapsed(elapsed)}
    </Typography>
  );
}

function CenteredOverlay({ children }: { children: React.ReactNode }) {
  return (
    <Box
      sx={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: "none",
        "& > *": { pointerEvents: "auto" },
      }}
    >
      {children}
    </Box>
  );
}

export function MemoryRoute() {
  const theme = useTheme();
  const { ref: boardAreaRef, area } = useMeasuredArea();
  const [cardSize, setCardSize] = useState(
    () =>
      readSavedCardSize() ??
      defaultCardSize({ width: window.innerWidth, height: window.innerHeight }),
  );
  const [committedSize, setCommittedSize] = useState(cardSize);

  /** Players on this device; each joined device adds one more. */
  const [localPlayers, setLocalPlayers] = useState<PlayerCount>(1);
  /** The guests with a place on the current Board, even if they have since dropped out. */
  const [seats, setSeats] = useState<string[]>([]);
  const [loadedBy, setLoadedBy] = useState<Record<string, number>>({});
  const [guestAreas, setGuestAreas] = useState<Area[]>([]);
  const dealArea = useMemo(() => area && commonArea(area, guestAreas), [area, guestAreas]);

  // Each slider step is a card size that deals a different grid in this area.
  // Every card needs a partner, so no Board can hold more than two of each Pokémon.
  const sizeSteps = useMemo(
    () => (dealArea ? cardSizeSteps(dealArea, TOTAL_POKEMON * 2) : []),
    [dealArea],
  );
  const stepIndex = Math.max(
    0,
    sizeSteps.findLastIndex((size) => size <= cardSize),
  );
  // The size on the slider's current step; a saved size between steps snaps to one.
  const stepSize = sizeSteps[stepIndex] ?? cardSize;
  const cardCountLabel = (step: number) => {
    if (!dealArea || sizeSteps.length === 0) return "";
    const { cols, rows } = fitGrid(dealArea, sizeSteps[step]);
    return `${cols * rows} cards`;
  };

  const local = useMemoryGame(dealArea, stepSize);
  const { setPlayers, setAway, start, resize, playAgain } = local;
  const localLocked = local.game?.firstMoveMade ?? false;

  const sharedGame = useMemo(() => local.game && shareGame(local.game), [local.game]);
  const shared = useMemo(
    (): SharedMemory => ({ game: sharedGame, players: local.players, seats }),
    [sharedGame, local.players, seats],
  );
  const room = useRoom<SharedMemory, Area | null, MemoryMessage>({
    game: "memory",
    shared,
    info: area,
    refuse: (guestId, others) => {
      if (localLocked) return seats.includes(guestId) ? null : "started";
      return localPlayers + others >= MAX_PLAYERS ? "full" : null;
    },
    onMessage: (guestId, message) => {
      if (message.type === "loaded") {
        setLoadedBy((all) => ({ ...all, [guestId]: message.boardId }));
      } else {
        const seat = seats.indexOf(guestId);
        if (seat >= 0) local.flipFor(localPlayers + seat, message.boardId, message.index);
      }
    },
  });
  const { guests, received } = room;

  // Places are settled at the first move; whoever drops out after that is away.
  useEffect(() => {
    if (!localLocked)
      setSeats((prev) =>
        keepIfSame(
          prev,
          guests.map((guest) => guest.id),
        ),
      );
  }, [localLocked, guests]);
  useEffect(() => {
    setPlayers(Math.min(MAX_PLAYERS, localPlayers + seats.length) as PlayerCount);
  }, [localPlayers, seats, setPlayers]);
  useEffect(() => {
    if (!localLocked) return;
    const connected = new Set(guests.map((guest) => guest.id));
    setAway(seats.flatMap((id, seat) => (connected.has(id) ? [] : [localPlayers + seat])));
  }, [localLocked, guests, seats, localPlayers, setAway]);
  useEffect(() => {
    if (!localLocked)
      setGuestAreas((prev) =>
        keepIfSame(
          prev,
          guests.flatMap((guest) => guest.info ?? []),
        ),
      );
  }, [localLocked, guests]);

  // A device joining or leaving can change which Board suits every screen.
  const dealtForAreas = useRef(guestAreas);
  useEffect(() => {
    if (dealtForAreas.current === guestAreas || !dealArea) return;
    dealtForAreas.current = guestAreas;
    const dealt = local.game?.board;
    if (!dealt || !sameGrid(fitGrid(dealArea, stepSize), dealt)) resize(stepSize);
    // Only the other screens matter: resizing this one must not deal again.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [guestAreas]);

  const isGuest = received !== null;
  const remote = useReceivedMemoryGame(
    received?.game ?? null,
    room.clockShift,
    area,
    (boardId, index) => room.send({ type: "flip", boardId, index }),
  );
  const joined = room.state.role === "guest" && room.state.status === "joined";
  const { loadedBoardId } = remote;
  const { send } = room;
  useEffect(() => {
    if (joined && loadedBoardId !== null) send({ type: "loaded", boardId: loadedBoardId });
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [joined, loadedBoardId]);

  const { game, status, retry } = isGuest ? remote : local;
  const players = received?.players ?? local.players;
  const guestSeat = received?.seats.indexOf(room.guestId) ?? -1;
  const guestPlayer = received && guestSeat >= 0 ? players - received.seats.length + guestSeat : -1;
  const playersHere = isGuest
    ? [guestPlayer]
    : Array.from({ length: localPlayers }, (_, player) => player);
  const myTurn = game !== null && playersHere.includes(game.currentPlayer) && (!isGuest || joined);
  const allSeats = received?.seats ?? seats;
  const playerKeys = [
    ...Array.from({ length: players - allSeats.length }, (_, i) => hostPlayerKey(i)),
    ...allSeats,
  ];
  const nameOf = usePlayerNames(playerKeys);
  const turnKey =
    game && myTurn && game.phase === "playing" ? playerKeys[game.currentPlayer] : null;
  const flip = (index: number) => {
    if (!myTurn) return;
    if (isGuest) remote.flip(index);
    else local.flip(index);
  };
  const waitingForGuests =
    !isGuest &&
    (room.arriving || guests.some((guest) => loadedBy[guest.id] !== local.game?.board.id));
  const screenAngle = useSyncExternalStore(subscribeToScreenAngle, readScreenAngle);

  const commitCardSize = (size: number) => {
    const previous = committedSize;
    setCommittedSize(size);
    if (size === previous) return;
    saveCardSize(size);
    // A size on the same grid would deal a new Board that looks no different.
    if (dealArea && sameGrid(fitGrid(dealArea, size), fitGrid(dealArea, previous))) return;
    resize(size);
  };

  const board = game?.board;
  const arrangement =
    board && area
      ? arrangeCards(
          board,
          quarterTurns(board.orientation, {
            angle: screenAngle,
            landscape: area.width > area.height,
          }),
        )
      : null;
  const side = arrangement && area ? cardSideFor(area, arrangement) : 0;
  const { boardRef, selected, marked, hover, follow, show } = useSelectedCard(
    game,
    arrangement,
    flip,
    myTurn,
  );
  const selectColor =
    game && game.players > 1 ? PLAYER_COLORS[game.currentPlayer] : theme.palette.primary.main;

  // Start takes focus whenever a Board is waiting for it and nothing else has it.
  const startRef = useRef<HTMLButtonElement>(null);
  const readyBoardId = game?.phase === "ready" ? game.board.id : null;
  useEffect(() => {
    if (readyBoardId !== null && document.activeElement === document.body) {
      startRef.current?.focus();
    }
  }, [readyBoardId, waitingForGuests]);
  const locked = isGuest || localLocked;
  // While the slider is dragged, or a Board is loading, outline the grid it will deal.
  const previewGrid =
    dealArea && !isGuest && status !== "error" && (cardSize !== committedSize || !board)
      ? fitGrid(dealArea, stepSize)
      : null;

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        width: "100vw",
        height: "100dvh",
        background: "radial-gradient(circle, #ffffff 0%, #dcdcdc 100%)",
      }}
    >
      <Box
        component="header"
        sx={{
          display: "flex",
          alignItems: "center",
          gap: { xs: 1, sm: 2 },
          flexShrink: 0,
          bgcolor: "primary.main",
          color: "primary.contrastText",
          ...MENU_BAR_SX,
          // On a phone, the players get a line of their own.
          flexWrap: isGuest ? "nowrap" : { xs: "wrap", md: "nowrap" },
          pl: "max(8px, env(safe-area-inset-left))",
          pr: "max(16px, env(safe-area-inset-right))",
        }}
      >
        {/* A guest goes where the host goes. */}
        {!isGuest && (
          <LinkedIconButton
            to="/"
            aria-label="Back to Pokédex"
            color="inherit"
            sx={{ ...MENU_ICON_SX, my: 1 }}
          >
            <ArrowBackRoundedIcon />
          </LinkedIconButton>
        )}
        {/* The host sets these for everyone. */}
        {!isGuest && (
          <>
            <ToggleButtonGroup
              exclusive
              size="small"
              aria-label="Players"
              value={localPlayers}
              disabled={locked}
              onChange={(_, value: PlayerCount | null) => value && setLocalPlayers(value)}
              sx={{
                "& .MuiToggleButton-root": {
                  color: "inherit",
                  borderColor: "currentColor",
                  height: 40,
                  px: { xs: 0.75, sm: 1.25 },
                  py: 0.25,
                  fontWeight: 700,
                  "&.Mui-selected": { color: "inherit", bgcolor: "rgba(255,255,255,0.3)" },
                  "&.Mui-disabled": { color: "inherit", opacity: 0.5 },
                },
              }}
            >
              {PLAYER_COUNTS.map((count) => (
                <ToggleButton
                  key={count}
                  value={count}
                  // The joined devices need their places too.
                  disabled={locked || count + guests.length > MAX_PLAYERS}
                  aria-label={`${count} player${count > 1 ? "s" : ""}`}
                >
                  {count}P
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            <Box sx={{ flex: 1, display: "flex", justifyContent: "center", minWidth: 0 }}>
              <Slider
                aria-label="Card size"
                size="small"
                min={0}
                max={Math.max(0, sizeSteps.length - 1)}
                step={1}
                // Too many ticks would blur into a line.
                marks={sizeSteps.length <= 24}
                value={stepIndex}
                disabled={locked || sizeSteps.length < 2}
                getAriaValueText={cardCountLabel}
                onChange={(_, step) => setCardSize(sizeSteps[step as number])}
                onChangeCommitted={(_, step) => commitCardSize(sizeSteps[step as number])}
                sx={{
                  maxWidth: 320,
                  color: "inherit",
                  "&.Mui-disabled": { color: "inherit", opacity: 0.4 },
                }}
              />
            </Box>
          </>
        )}
        {players > 1 && (
          <>
            <ShowTurn players={playersHere.flatMap((i) => playerKeys[i] ?? [])} active={turnKey} />
            <Box
              sx={
                isGuest
                  ? { flex: 1, minWidth: 0, display: "flex" }
                  : {
                      order: { xs: 1, md: 0 },
                      flexBasis: { xs: "100%", md: "auto" },
                      pb: { xs: 0.75, md: 0 },
                    }
              }
            >
              <PlayerBadges />
            </Box>
          </>
        )}
        <RoomButton />
        <ShortcutsHelp sections={[MEMORY_SHORTCUTS]} />
        <Timer game={game} />
      </Box>

      {players > 1 && (
        <Scoreboard
          players={players}
          game={game}
          playerKeys={playerKeys}
          here={isGuest || seats.length > 0 ? playersHere : null}
        />
      )}

      <Box sx={{ flex: 1, minHeight: 0, position: "relative", p: 1 }}>
        <Box
          ref={boardAreaRef}
          sx={{
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {previewGrid && area && (
            <GridPreview grid={previewGrid} side={cardSideFor(area, previewGrid)} />
          )}
          {board && arrangement && (
            <Box
              ref={boardRef}
              onKeyUp={(event) => event.key === "Tab" && show()}
              // A new Board gets new elements, so no card carries on a flight from the last one.
              key={`${isGuest ? "host" : "own"}-${board.id}`}
              data-testid="memory-board"
              aria-busy={game.phase === "dealing"}
              sx={{
                // Hidden, not removed, under a preview: a Deal in progress carries on.
                display: "grid",
                visibility: previewGrid ? "hidden" : "visible",
                position: previewGrid ? "absolute" : "static",
                // Keeps the deck's z-indexes inside the Board, under the Start button.
                isolation: "isolate",
                gridTemplateColumns: `repeat(${arrangement.cols}, ${side}px)`,
                gap: `${CARD_GAP}px`,
              }}
            >
              {arrangement.order.map((cardIndex, position) => {
                const card = board.cards[cardIndex];
                const matched = game.matchedIds.includes(card.pokemon.id);
                return (
                  <CardSpot
                    key={card.key}
                    position={position}
                    cardCount={board.cards.length}
                    cols={arrangement.cols}
                    side={side}
                    phase={game.phase}
                    raised={marked === cardIndex}
                  >
                    <MemoryCard
                      index={cardIndex}
                      position={cardIndex + 1}
                      name={card.pokemon.name}
                      artworkSrc={card.pokemon.artworkSrc}
                      side={side}
                      matched={matched}
                      matchColor={
                        game.players > 1
                          ? PLAYER_COLORS[game.matchedBy[card.pokemon.id] ?? 0]
                          : SOLO_MATCH_COLOR
                      }
                      faceUp={matched || game.flipped.includes(cardIndex)}
                      disabled={game.phase !== "playing" || !myTurn}
                      selected={marked === cardIndex}
                      selectColor={selectColor}
                      tabStop={selected === cardIndex}
                      onHover={hover}
                      onFocusCard={follow}
                      onFlip={flip}
                    />
                  </CardSpot>
                );
              })}
            </Box>
          )}
        </Box>

        {status === "loading" && (
          <CenteredOverlay>
            <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
              <CircularProgress color="primary" size={50} />
              <Typography sx={{ color: "#666", fontWeight: "bold" }}>Dealing cards...</Typography>
            </Box>
          </CenteredOverlay>
        )}

        {status === "error" && (
          <CenteredOverlay>
            <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
              <Typography sx={{ fontSize: 22, color: "#888", fontWeight: 300 }}>
                Couldn&apos;t load the cards
              </Typography>
              <Button variant="outlined" color="secondary" onClick={retry}>
                Try again
              </Button>
            </Box>
          </CenteredOverlay>
        )}

        {game?.phase === "ready" && isGuest && (
          <CenteredOverlay>
            <Paper elevation={6} role="status" sx={{ px: 4, py: 2, fontWeight: 900 }}>
              Waiting for the host to start
            </Paper>
          </CenteredOverlay>
        )}

        {game?.phase === "ready" && !isGuest && (
          <CenteredOverlay>
            <Button
              ref={startRef}
              variant="contained"
              color="secondary"
              size="large"
              disabled={waitingForGuests}
              onClick={(event) => {
                // Started from the keyboard, so mark the first card as soon as it's dealt.
                if (event.detail === 0) show();
                start();
              }}
              sx={{
                fontWeight: 900,
                fontSize: 24,
                px: 5,
                py: 1.5,
                boxShadow: 6,
                "&:focus-visible": BUTTON_FOCUS_SX,
              }}
            >
              {waitingForGuests ? "Getting players ready..." : "Start"}
            </Button>
          </CenteredOverlay>
        )}

        {game?.phase === "finished" && game.players === 1 && (
          <CenteredOverlay>
            {/* Delayed so the final card finishes flipping first. */}
            <Confetti delayMs={450} />
            <ResultCard
              nameOf={nameOf}
              game={game}
              onPlayAgain={isGuest ? undefined : playAgain}
              delayMs={450}
            />
          </CenteredOverlay>
        )}

        {game?.phase === "finished" && game.players > 1 && (
          <MemoryShowdown
            key={game.finishedAt}
            teams={teams(game)}
            labels={game.scores.map((_, player) => nameOf(player))}
            colors={PLAYER_COLORS}
            winners={winners(game)}
          >
            {winners(game).some((i) => playersHere.includes(i)) && <Confetti />}
            <CenteredOverlay>
              <ResultCard
                nameOf={nameOf}
                game={game}
                onPlayAgain={isGuest ? undefined : playAgain}
              />
            </CenteredOverlay>
          </MemoryShowdown>
        )}
      </Box>
    </Box>
  );
}
