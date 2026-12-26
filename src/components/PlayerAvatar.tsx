import EditIcon from "@mui/icons-material/Edit";
import { keyframes } from "@emotion/react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { usePokemonSet } from "../hooks/usePokemonSet";
import { useRoomContext } from "../hooks/RoomContext";
import { hostPlayerKey, MAX_NAME_LENGTH } from "../utils/avatars";
import { getArtworkUrl, pokemonName } from "../utils/pokemon";
import { PokemonTile } from "./PokemonTile";

/** A player's Pokémon in a white circle. Blank until it loads. */
export function PlayerAvatar({ playerKey, size }: { playerKey: string; size: number }) {
  const { profiles } = useRoomContext();
  const id = profiles[playerKey]?.pokemonId;
  const { pokemon } = usePokemonSet(id === undefined ? [] : [id]);
  const pokeData = id === undefined ? undefined : pokemon.get(id);
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        flexShrink: 0,
        width: size,
        height: size,
        borderRadius: "50%",
        bgcolor: "#fff",
        overflow: "hidden",
      }}
    >
      {pokeData && (
        <Box
          component="img"
          src={getArtworkUrl(pokeData)}
          alt={pokemonName(pokeData.name)}
          draggable={false}
          sx={{ width: "100%", height: "100%", objectFit: "contain" }}
        />
      )}
    </Box>
  );
}

/** A name, and six Pokémon to go by, `player` counts those on this device. */
export function AvatarPicker({
  player,
  onSubmit,
}: {
  player: number;
  /** Enter was pressed on the name. */
  onSubmit: () => void;
}) {
  const { ownAvatars, chooseAvatar, ownNames, setName } = useRoomContext();
  const { chosen, choices } = ownAvatars[player];
  const { pokemon, status, retry } = usePokemonSet(choices);
  return (
    <Box role="group" aria-label="Your Pokémon">
      <TextField
        label="Name"
        size="small"
        fullWidth
        autoComplete="off"
        value={ownNames[player]}
        onKeyDown={(event) => {
          // Enter can also be finishing a composed character.
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          onSubmit();
        }}
        onChange={(event) => setName(player, event.target.value)}
        slotProps={{ htmlInput: { maxLength: MAX_NAME_LENGTH, enterKeyHint: "done" } }}
        sx={{ mt: 1, mb: 2 }}
      />
      {status === "error" && (
        <Button onClick={retry}>Couldn&apos;t load every Pokémon. Try again</Button>
      )}
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 1 }}>
        {choices.map((id) => {
          const pokeData = pokemon.get(id);
          return pokeData ? (
            <PokemonTile
              key={id}
              pokeData={pokeData}
              artSize={96}
              highlight={id === chosen ? "#ffb300" : undefined}
              onClick={() => chooseAvatar(player, id)}
            />
          ) : (
            <Box key={id} sx={{ height: 110, display: "grid", placeItems: "center" }}>
              <CircularProgress size={24} />
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

const pulse = keyframes`
  0%, 100% { box-shadow: 0 0 0 0 rgba(255, 214, 0, 0.9); }
  50% { box-shadow: 0 0 0 7px rgba(255, 214, 0, 0); }
`;

/**
 * The players on this device, for the menu bar: each one's Pokémon, lit up when
 * it's their turn. Empty when playing alone. Tapping one changes its Pokémon.
 */
export function PlayerBadges() {
  const { state, profiles, guestId, turn } = useRoomContext();
  const [picking, setPicking] = useState<number | null>(null);
  const joined = state.role === "guest" && state.status === "joined";
  const inRoom = joined || (state.role === "host" && state.status === "open");
  const keys = turn?.players ?? (inRoom ? [joined ? guestId : hostPlayerKey(0)] : []);
  const { pokemon } = usePokemonSet(keys.flatMap((key) => profiles[key]?.pokemonId ?? []));
  if (keys.length === 0) return null;

  return (
    <>
      <Box
        data-testid="player-badges"
        aria-live="polite"
        sx={{ display: "flex", justifyContent: "center", gap: 1, minWidth: 0 }}
      >
        {keys.map((key, player) => {
          const active = turn?.active === key;
          const profile = profiles[key];
          const name = profile?.name || pokemonName(pokemon.get(profile?.pokemonId)?.name ?? "");
          return (
            <ButtonBase
              key={key}
              aria-label={`${name}${active ? ", your turn" : ""}: change name or Pokémon`}
              data-active={active}
              onClick={() => setPicking(player)}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 0.75,
                minWidth: 0,
                p: 0.25,
                pr: keys.length > 2 ? { xs: 0.25, sm: 1.25 } : 1.25,
                borderRadius: 6,
                textAlign: "left",
                color: active ? "#1c1c2e" : "inherit",
                bgcolor: active ? "#ffd600" : "rgba(0, 0, 0, 0.25)",
                animation: active ? `${pulse} 1.4s ease-in-out infinite` : "none",
                "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                "&:focus-visible": { outline: "3px solid #fff", outlineOffset: 2 },
              }}
            >
              <PlayerAvatar playerKey={key} size={40} />
              <Box
                sx={{
                  minWidth: 0,
                  // With this many, only the pictures fit on a phone.
                  display: keys.length > 2 ? { xs: "none", sm: "block" } : "block",
                }}
              >
                <Typography noWrap sx={{ fontWeight: 900, fontSize: 14, lineHeight: 1.2 }}>
                  {name}
                </Typography>
                <Typography noWrap sx={{ fontWeight: 700, fontSize: 11, lineHeight: 1.2 }}>
                  {active ? "Your turn!" : <EditIcon sx={{ fontSize: 11, display: "block" }} />}
                </Typography>
              </Box>
            </ButtonBase>
          );
        })}
      </Box>
      <Dialog open={picking !== null} onClose={() => setPicking(null)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 900 }}>Who are you?</DialogTitle>
        <DialogContent>
          {picking !== null && <AvatarPicker player={picking} onSubmit={() => setPicking(null)} />}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPicking(null)}>Done</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

/** Tells the menu bar who is playing on this device, and whose turn it is among them. */
export function ShowTurn({ players, active }: { players: string[]; active: string | null }) {
  const { showTurn } = useRoomContext();
  const joinedKeys = players.join(" ");
  useEffect(() => {
    showTurn({ players: joinedKeys ? joinedKeys.split(" ") : [], active });
  }, [joinedKeys, active, showTurn]);
  useEffect(() => () => showTurn(null), [showTurn]);
  return null;
}
