import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import Typography from "@mui/material/Typography";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DetailBody, DetailCard } from "../components/DetailView";
import { GameIdentityCard } from "../components/GameIdentityCard";
import { RoomButton } from "../components/RoomButton";
import { useArtwork } from "../hooks/useArtwork";
import { buildQueue, refillQueue, useGameRound, usePrefetchBatch } from "../hooks/useGameRound";
import { useRoom } from "../hooks/useRoom";
import { playCry } from "../utils/cry";
import { focusContent } from "../utils/keyboard";
import type { PokemonData, SpeciesData } from "../utils/types";

interface Round {
  id: number;
  pokeData: PokemonData;
  speciesData: SpeciesData;
}

const MAX_GUESTS = 7;

interface SharedRounds {
  /** The current Pokémon, then the next few, for guests to load ahead. */
  upcoming: number[];
  revealed: boolean;
  flipping: boolean;
}

/** Anyone may flip the card. `id` is the Pokémon they saw, so late presses are ignored. */
type RoundMessage =
  | { type: "reveal"; id: number; revealed: boolean }
  | { type: "next"; id: number };

export function GameRoute() {
  const [ownQueue, setQueue] = useState<number[]>(() => buildQueue());
  const [round, setRound] = useState<Round | null>(null);
  const [ownFlipping, setFlipping] = useState(false);
  const [ownRevealed, setOwnRevealed] = useState(false);

  const shared = useMemo(
    (): SharedRounds => ({
      upcoming: ownQueue.slice(0, 6),
      revealed: ownRevealed,
      flipping: ownFlipping,
    }),
    [ownQueue, ownRevealed, ownFlipping],
  );
  const room = useRoom<SharedRounds, null, RoundMessage>({
    game: "whos-that",
    shared,
    info: null,
    refuse: (_, others) => (others >= MAX_GUESTS ? "full" : null),
    onMessage: (_, message) => {
      if (message.id !== ownQueue[0] || ownFlipping) return;
      if (message.type === "reveal") setOwnRevealed(message.revealed);
      else if (ownRevealed) drawPokemon();
    },
  });
  const { received } = room;
  const queue = received?.upcoming ?? ownQueue;
  const flipping = received?.flipping ?? ownFlipping;
  const revealed = received?.revealed ?? ownRevealed;
  const targetId = queue[0];
  const { pokeData, speciesData } = useGameRound(targetId);

  usePrefetchBatch(queue.slice(1, 6));

  // Artwork for the displayed round: base64 data URL when the artwork query
  // has resolved, else the raw URL. Computed at the game boundary and threaded
  // down — the detail page never passes artworkSrc, so it keeps raw URLs.
  const displayedId = round?.id ?? targetId;
  const artworkSrc = useArtwork(displayedId);

  const drawPokemon = useCallback(() => {
    setFlipping(true);
    setTimeout(() => {
      setOwnRevealed(false);
      setQueue((prev) => {
        const shifted = prev.slice(1);
        return shifted.length < 100 ? refillQueue(shifted) : shifted;
      });
    }, 300);
    setTimeout(() => setFlipping(false), 620);
  }, []);

  const drawnForId = useRef<number | null>(null);
  useEffect(() => {
    if (!pokeData || !speciesData) return;
    if (round?.id === targetId) return;
    if (drawnForId.current === targetId) return;
    drawnForId.current = targetId;
    setRound({ id: targetId, pokeData, speciesData });
    playCry(pokeData);
  }, [pokeData, speciesData, targetId, round]);

  return (
    <Box
      sx={{
        width: "100%",
        maxWidth: 900,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
      }}
    >
      <Typography
        variant="h4"
        component="h2"
        sx={{
          display: { xs: "none", md: "block" },
          fontWeight: 900,
          textTransform: "uppercase",
          color: "primary.dark",
          mb: 0.5,
        }}
      >
        Who&apos;s That Pokémon?
      </Typography>
      <Box sx={{ color: "primary.dark", mb: { xs: 1, md: 0 } }}>
        <RoomButton room={room} />
      </Box>
      <Typography sx={{ display: { xs: "none", md: "block" }, color: "#666", mb: 3 }}>
        Guess who it is from the clues, then click the card or press Space to flip it over. Do it
        again for the next Pokémon.
      </Typography>

      {round ? (
        <>
          <GameIdentityCard
            pokemonId={round.id}
            pokeData={round.pokeData}
            speciesData={round.speciesData}
            flipping={flipping}
            artworkSrc={artworkSrc}
            // A Pokémon still on screen while the next one loads isn't what was revealed.
            revealed={revealed && round.id === targetId}
            onRevealedChange={(next) =>
              received
                ? room.send({ type: "reveal", id: round.id, revealed: next })
                : setOwnRevealed(next)
            }
            onNext={() => (received ? room.send({ type: "next", id: round.id }) : drawPokemon())}
          />
          <DetailCard>
            <DetailBody
              pokeData={round.pokeData}
              speciesData={round.speciesData}
              evoChain={[]}
              onDialogClose={focusContent}
            />
          </DetailCard>
        </>
      ) : (
        <Box
          sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, py: 10 }}
        >
          <CircularProgress color="primary" size={50} />
          <Typography sx={{ color: "#666", fontWeight: "bold" }}>Drawing a Pokémon...</Typography>
        </Box>
      )}
    </Box>
  );
}
