import ShareIcon from "@mui/icons-material/Share";
import WifiIcon from "@mui/icons-material/Wifi";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { MENU_ICON_SX } from "../theme";
import { AvatarPicker } from "./PlayerAvatar";
import { type RoomProblem, useRoomContext } from "../hooks/RoomContext";
import { pokeApi } from "../utils/api";
import { pokemonName } from "../utils/pokemon";
import {
  inviteLink,
  CODE_LENGTH,
  ROOM_POKEMON,
  type RoomCode,
  roomPokemonName,
} from "../utils/roomCode";

const PROBLEMS: Record<RoomProblem, string> = {
  "not-found": "No game found with those Pokémon. Check their order and try again.",
  blocked: "Found the game but couldn't connect. This Wi-Fi may keep devices apart.",
  offline: "Couldn't connect. Check that you're online.",
  full: "Too many devices have joined that host.",
  lost: "Lost the connection to the host.",
};

function CodePokemon({ id, size }: { id: number; size: number }) {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", minWidth: 0 }}>
      <Box
        component="img"
        src={pokeApi.artworkUrl(id)}
        alt=""
        draggable={false}
        sx={{ width: size, height: size, maxWidth: "100%", objectFit: "contain" }}
      />
      <Typography sx={{ fontWeight: 800, fontSize: size > 80 ? 16 : 12 }}>
        {pokemonName(roomPokemonName(id))}
      </Typography>
    </Box>
  );
}

/** The host's code, numbered because the order matters. */
function CodeDisplay({ code, label }: { code: RoomCode; label: string }) {
  return (
    <Box
      component="ol"
      aria-label={label}
      sx={{ display: "flex", justifyContent: "center", gap: 2, p: 0, m: 0, listStyle: "none" }}
    >
      {code.map((id, i) => (
        <Box component="li" key={id} sx={{ textAlign: "center", minWidth: 0 }}>
          <Typography sx={{ fontWeight: 900, color: "primary.main" }}>{i + 1}</Typography>
          <CodePokemon id={id} size={96} />
        </Box>
      ))}
    </Box>
  );
}

/** Sends the invite with the device's share sheet, or copies it where there isn't one. */
function InviteButton({ code }: { code: RoomCode }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const url = inviteLink(code);
  const send = async () => {
    if (navigator.share) {
      // Rejects when the player closes the sheet, which needs no response.
      await navigator.share({ title: "Join my Pokémon game", url }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setFailed(true);
    }
  };
  return (
    <Box sx={{ mt: 2, textAlign: "center" }}>
      <Button variant="outlined" startIcon={<ShareIcon />} onClick={() => void send()}>
        {copied ? "Link copied" : "Send invite link"}
      </Button>
      {failed && (
        <Typography sx={{ mt: 1, fontSize: 13, overflowWrap: "anywhere", userSelect: "all" }}>
          {url}
        </Typography>
      )}
    </Box>
  );
}

function CodePicker({ onPicked }: { onPicked: (code: RoomCode) => void }) {
  const [picks, setPicks] = useState<number[]>([]);
  const toggle = (id: number) => {
    const next = picks.includes(id) ? picks.filter((p) => p !== id) : [...picks, id];
    setPicks(next);
    if (next.length === CODE_LENGTH) onPicked(next);
  };
  return (
    <>
      <Typography sx={{ mb: 2 }}>Tap the host&apos;s {CODE_LENGTH} Pokémon in order.</Typography>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 1 }}>
        {ROOM_POKEMON.map(({ id, name }) => {
          const place = picks.indexOf(id) + 1;
          return (
            <ButtonBase
              key={id}
              aria-pressed={place > 0}
              aria-label={pokemonName(name) + (place ? `, pick ${place}` : "")}
              onClick={() => toggle(id)}
              sx={{
                position: "relative",
                p: 0.5,
                borderRadius: 2,
                border: "3px solid",
                borderColor: place ? "primary.main" : "transparent",
                bgcolor: "#f5f5f5",
                "&:focus-visible": { outline: "3px solid #1c1c2e", outlineOffset: 2 },
              }}
            >
              <CodePokemon id={id} size={64} />
              {place > 0 && (
                <Box
                  aria-hidden
                  sx={{
                    position: "absolute",
                    top: 2,
                    left: 2,
                    width: 24,
                    height: 24,
                    lineHeight: "24px",
                    borderRadius: "50%",
                    fontWeight: 900,
                    bgcolor: "primary.main",
                    color: "primary.contrastText",
                  }}
                >
                  {place}
                </Box>
              )}
            </ButtonBase>
          );
        })}
      </Box>
    </>
  );
}

function Waiting({ children }: { children: React.ReactNode }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 2, py: 2 }}>
      <CircularProgress size={28} />
      <Typography>{children}</Typography>
    </Box>
  );
}

/** The button and dialog for playing a game together with other devices. */
export function RoomButton({ labelled = false }: { labelled?: boolean }) {
  const room = useRoomContext();
  const { state, connected } = room;
  const { invite, dismissInvite } = room;
  const [open, setOpen] = useState(invite !== null);
  const [picking, setPicking] = useState(false);

  // The game itself takes over once this device is in, and is interrupted if it drops out.
  const joined = state.role === "guest" && state.status === "joined";
  const failed = state.role === "guest" && state.status === "failed";
  useEffect(() => {
    if (joined) {
      setOpen(false);
      setPicking(false);
    }
    if (failed) setOpen(true);
  }, [joined, failed]);

  const status =
    state.role === "host"
      ? `Hosting, ${connected} connected`
      : joined
        ? "Joined a game"
        : "Play on several devices";
  const guestCount = connected === 1 ? "1 device has joined" : `${connected} devices joined`;

  const leave = () => {
    room.leave();
    setPicking(false);
  };
  const close = () => {
    setOpen(false);
    setPicking(false);
    if (invite) dismissInvite();
    // Nothing worth keeping: a failed attempt would only reopen as it was.
    if (state.role && state.status === "failed") room.leave();
  };

  const acceptInvite = () => {
    if (!invite) return;
    dismissInvite();
    room.join(invite);
  };

  return (
    <>
      {labelled ? (
        <Button
          color="inherit"
          variant="outlined"
          startIcon={<WifiIcon />}
          onClick={() => setOpen(true)}
          sx={{ height: 40, bgcolor: state.role ? "rgba(0, 0, 0, 0.25)" : undefined }}
        >
          {status}
        </Button>
      ) : (
        <IconButton
          aria-label={status}
          title={status}
          color="inherit"
          onClick={() => setOpen(true)}
          sx={{ ...MENU_ICON_SX, bgcolor: state.role ? "rgba(0, 0, 0, 0.25)" : undefined }}
        >
          <WifiIcon />
        </IconButton>
      )}
      <Dialog open={open} onClose={close} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 900 }}>
          {state.role === "host"
            ? "Hosting"
            : invite
              ? "You're invited!"
              : picking
                ? "Join a game"
                : "Play on several devices"}
        </DialogTitle>
        <DialogContent>
          {state.role === null && invite && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <CodeDisplay code={invite} label="The game's Pokémon" />
              <Typography sx={{ fontWeight: 900 }}>Who will you be?</Typography>
              <AvatarPicker player={0} onSubmit={acceptInvite} />
              <Button variant="contained" size="large" onClick={acceptInvite}>
                Join this game
              </Button>
            </Box>
          )}
          {state.role === null && !invite && !picking && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <Typography>
                One device hosts. The others join with its {CODE_LENGTH} Pokémon.
              </Typography>
              <Typography sx={{ fontWeight: 900 }}>Who will you be?</Typography>
              <AvatarPicker player={0} onSubmit={close} />
              <Button variant="contained" size="large" onClick={room.host}>
                Host
              </Button>
              <Button variant="outlined" size="large" onClick={() => setPicking(true)}>
                Join
              </Button>
            </Box>
          )}
          {state.role === null && picking && <CodePicker onPicked={room.join} />}

          {state.role === "host" && state.status === "opening" && (
            <Waiting>Opening your game...</Waiting>
          )}
          {state.role === "host" && state.status === "failed" && (
            <Alert severity="error">
              Couldn&apos;t open a game. Check that you&apos;re online.
            </Alert>
          )}
          {state.role === "host" && state.status === "open" && (
            <>
              <Typography sx={{ mb: 2 }}>
                On the other devices, tap the Wi-Fi button, choose Join, and tap these in order:
              </Typography>
              <CodeDisplay code={state.code} label="Your game's Pokémon" />
              <InviteButton code={state.code} />
              <Typography role="status" sx={{ mt: 2, textAlign: "center", fontWeight: 700 }}>
                {guestCount}
              </Typography>
              <Typography sx={{ mt: 1, textAlign: "center", color: "text.secondary" }}>
                Whichever game you open, everyone goes with you.
              </Typography>
            </>
          )}

          {state.role === "guest" && state.status === "connecting" && (
            <Waiting>
              Joining {state.code.map(roomPokemonName).map(pokemonName).join(", ")}...
            </Waiting>
          )}
          {failed && state.problem && <Alert severity="error">{PROBLEMS[state.problem]}</Alert>}
          {joined && (
            <>
              <Typography>You&apos;re following the host, who picks the games.</Typography>
              <InviteButton code={state.code} />
            </>
          )}
        </DialogContent>
        <DialogActions>
          {failed && (
            <>
              <Button
                onClick={() => {
                  room.leave();
                  setPicking(true);
                }}
              >
                Pick again
              </Button>
              <Button variant="contained" onClick={() => room.join(state.code)}>
                Try again
              </Button>
            </>
          )}
          {state.role === "host" && state.status === "failed" && (
            <Button variant="contained" onClick={room.host}>
              Try again
            </Button>
          )}
          {state.role !== null && (
            <Button color="error" onClick={leave}>
              {state.role === "host" ? "Stop hosting" : "Disconnect"}
            </Button>
          )}
          <Button onClick={close}>{state.role === "host" ? "Done" : "Close"}</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
