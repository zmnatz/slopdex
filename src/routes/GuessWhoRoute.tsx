import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useEffect, useMemo, useState } from "react";
import { MatchEnd, Reaction } from "../components/Celebration";
import { GamePanel, LoadingPokemon, MultiDeviceGame } from "../components/MultiDeviceGame";
import { ShowTurn } from "../components/PlayerAvatar";
import { PokemonTile } from "../components/PokemonTile";
import { useRoomContext } from "../hooks/RoomContext";
import { usePokemonSet } from "../hooks/usePokemonSet";
import { useRoom } from "../hooks/useRoom";
import { hostPlayerKey } from "../utils/avatars";
import {
  type GuessWhoGame,
  type GuessWhoMove,
  type GuessWhoView,
  newGuessWho,
  otherSide,
  playGuessWho,
  type Side,
  viewGuessWho,
} from "../utils/guessWho";
import { pokemonName } from "../utils/pokemon";

type GuessWhoMessage = GuessWhoMove | { type: "playAgain"; gameId: number };

export function GuessWhoRoute() {
  const [game, setGame] = useState<GuessWhoGame | null>(null);
  const [opponent, setOpponent] = useState<string | null>(null);

  const act = (side: Side, message: GuessWhoMessage) =>
    setGame((g) => {
      if (!g) return g;
      if (message.type !== "playAgain") return playGuessWho(g, side, message);
      // Whoever lost asks first.
      if (g.winner === null || g.id !== message.gameId) return g;
      return newGuessWho(otherSide(g.winner));
    });

  const shared = useMemo(() => game && viewGuessWho(game, 1), [game]);
  const room = useRoom<GuessWhoView | null, null, GuessWhoMessage>({
    game: "guess-who",
    shared,
    info: null,
    refuse: (_, others) => (others > 0 ? "full" : null),
    onMessage: (_, message) => act(1, message),
  });

  // The same opponent coming back carries on; a new one gets a new game.
  const guestId = room.guests[0]?.id;
  useEffect(() => {
    if (!guestId || guestId === opponent) return;
    setOpponent(guestId);
    setGame(newGuessWho(Math.random() < 0.5 ? 0 : 1));
  }, [guestId, opponent]);

  const isGuest = room.state.role === "guest";
  const side: Side = isGuest ? 1 : 0;
  const view = isGuest ? room.received : game && viewGuessWho(game, 0);
  const connected = isGuest
    ? room.state.role === "guest" && room.state.status === "joined"
    : guestId !== undefined;

  return (
    <MultiDeviceGame title="Guess Who?">
      {view && (connected || room.state.role !== null) ? (
        <Table
          // A new game starts with nothing ruled out.
          key={view.id}
          view={view}
          side={side}
          playerKey={isGuest ? room.guestId : hostPlayerKey(0)}
          opponentKey={isGuest ? hostPlayerKey(0) : (guestId ?? opponent ?? "")}
          connected={connected}
          onMove={(message) => (isGuest ? room.send(message) : act(0, message))}
        />
      ) : (
        <GamePanel>
          <Typography sx={{ fontWeight: 900, fontSize: 20 }}>For two devices</Typography>
          <Typography>
            You each get a secret Pokémon. Take turns asking yes-or-no questions out loud, rule out
            the ones it can&apos;t be, and guess the other player&apos;s first.
          </Typography>
          <Typography>Tap the Wi-Fi button in the menu bar to host or join.</Typography>
        </GamePanel>
      )}
    </MultiDeviceGame>
  );
}

function Table({
  view,
  side,
  playerKey,
  opponentKey,
  connected,
  onMove,
}: {
  view: GuessWhoView;
  side: Side;
  playerKey: string;
  opponentKey: string;
  connected: boolean;
  onMove: (message: GuessWhoMessage) => void;
}) {
  const { profiles } = useRoomContext();
  const them = profiles[opponentKey]?.name;
  const [ruledOut, setRuledOut] = useState<ReadonlySet<number>>(new Set());
  const [guessing, setGuessing] = useState(false);
  const { pokemon, status, retry } = usePokemonSet(view.pokemonIds);
  if (status !== "ready") return <LoadingPokemon failed={status === "error"} onRetry={retry} />;

  const { winner, lastGuess } = view;
  const gameId = view.id;
  const mine = view.secrets[side];
  const theirs = view.secrets[otherSide(side)];
  const myTurn = connected && winner === null && view.turn === side;
  const nameOf = (id: number) => pokemonName(pokemon.get(id)?.name ?? "");

  const tap = (id: number) => {
    const next = new Set(ruledOut);
    if (guessing) {
      onMove({ type: "guess", gameId, pokemonId: id });
      setGuessing(false);
      // Right or wrong, there's no reason to guess it again.
      next.add(id);
    } else if (!next.delete(id)) next.add(id);
    setRuledOut(next);
  };

  const message = !connected
    ? "Waiting for the other device to come back."
    : winner !== null
      ? winner === side
        ? "You win!"
        : `${them || "They"} got it. You lose!`
      : guessing
        ? "Tap the Pokémon you think they have."
        : myTurn
          ? "Your turn. Ask a question out loud, then tap the ones it can't be."
          : `${them ? `${them}'s` : "Their"} turn. Answer their question.`;

  return (
    <>
      <ShowTurn players={[playerKey]} active={myTurn ? playerKey : null} />
      {winner !== null && (
        <MatchEnd
          playerKeys={side === 0 ? [playerKey, opponentKey] : [opponentKey, playerKey]}
          teams={view.secrets.map((id) => (id === null ? [] : [pokemon.get(id)!]))}
          winners={[winner]}
          player={side}
          message={message}
        />
      )}
      <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
        {mine !== null && (
          <Box sx={{ width: 104, flexShrink: 0, textAlign: "center" }}>
            <Typography sx={{ fontWeight: 800, fontSize: 13 }}>Your Pokémon</Typography>
            <PokemonTile pokeData={pokemon.get(mine)!} showTypes />
          </Box>
        )}
        <Box role="status" sx={{ flex: 1 }}>
          {lastGuess && winner === null && (
            // Keyed so that each wrong guess shakes.
            <Reaction key={`${lastGuess.side} ${lastGuess.pokemonId}`} good={false}>
              <Typography sx={{ color: "error.main", fontWeight: 800 }}>
                {lastGuess.side === side ? "You" : them || "They"} guessed{" "}
                {nameOf(lastGuess.pokemonId)}. Wrong!
              </Typography>
            </Reaction>
          )}
          {winner === null && (
            <Typography sx={{ fontWeight: 900, fontSize: 18 }}>{message}</Typography>
          )}
        </Box>
        {winner !== null && theirs !== null && (
          <Box sx={{ width: 104, flexShrink: 0, textAlign: "center" }}>
            <Typography sx={{ fontWeight: 800, fontSize: 13 }}>
              {them ? `${them}'s` : "Their"} Pokémon
            </Typography>
            <PokemonTile pokeData={pokemon.get(theirs)!} showTypes />
          </Box>
        )}
      </Box>

      <Box sx={{ display: "flex", gap: 1, justifyContent: "center" }}>
        {winner !== null ? (
          <Button
            variant="contained"
            color="secondary"
            disabled={!connected}
            onClick={() => onMove({ type: "playAgain", gameId })}
          >
            Play again
          </Button>
        ) : (
          <>
            <Button variant="outlined" disabled={!myTurn} onClick={() => setGuessing(!guessing)}>
              {guessing ? "Cancel guess" : "Make a guess"}
            </Button>
            <Button
              variant="contained"
              color="secondary"
              disabled={!myTurn || guessing}
              onClick={() => onMove({ type: "endTurn", gameId })}
            >
              End turn
            </Button>
          </>
        )}
      </Box>

      <Box
        role="group"
        aria-label="Pokémon in play"
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "repeat(4, minmax(0, 1fr))", sm: "repeat(6, minmax(0, 1fr))" },
          gap: 1,
        }}
      >
        {view.pokemonIds.map((id) => (
          <PokemonTile
            key={id}
            pokeData={pokemon.get(id)!}
            showTypes
            ruledOut={ruledOut.has(id)}
            disabled={!myTurn}
            onClick={() => tap(id)}
          />
        ))}
      </Box>
    </>
  );
}
