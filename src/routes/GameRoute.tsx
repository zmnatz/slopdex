import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import Typography from "@mui/material/Typography";
import { useCallback, useEffect, useRef, useState } from "react";
import { DetailBody, DetailCard } from "../components/DetailView";
import { GameIdentityCard } from "../components/GameIdentityCard";
import { useArtwork } from "../hooks/useArtwork";
import { buildQueue, refillQueue, useGameRound, usePrefetchBatch } from "../hooks/useGameRound";
import { playCry } from "../utils/cry";
import { focusContent } from "../utils/keyboard";
import type { PokemonData, SpeciesData } from "../utils/types";

interface Round {
  id: number;
  pokeData: PokemonData;
  speciesData: SpeciesData;
}

export function GameRoute() {
  const [queue, setQueue] = useState<number[]>(() => buildQueue());
  const [round, setRound] = useState<Round | null>(null);
  const [flipping, setFlipping] = useState(false);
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
          display: { xs: "none", sm: "block" },
          fontWeight: 900,
          textTransform: "uppercase",
          color: "primary.dark",
          mb: 0.5,
        }}
      >
        Who&apos;s That Pokémon?
      </Typography>
      <Typography sx={{ display: { xs: "none", sm: "block" }, color: "#666", mb: 3 }}>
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
            onNext={drawPokemon}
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
