import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { Fragment, useCallback, useMemo, useState } from "react";
import { Battle } from "../components/Battle";
import { battleMs } from "../utils/battle";
import { MatchEnd, PopIn, STAGE } from "../components/Celebration";
import { GamePanel, LoadingPokemon, MultiDeviceGame } from "../components/MultiDeviceGame";
import { ShowTurn } from "../components/PlayerAvatar";
import { PlayerScores } from "../components/PlayerScores";
import { PokemonTile } from "../components/PokemonTile";
import { TypeBadge } from "../components/TypeBadge";
import { usePlayerNames } from "../hooks/RoomContext";
import { usePokemonSet } from "../hooks/usePokemonSet";
import { MAX_DEVICES, useSeatedRoom } from "../hooks/useSeatedRoom";
import { leadersOf, matchResult, PLAYER_COLORS } from "../utils/players";
import {
  HAND_SIZE,
  newTypeShowdown,
  nextRound,
  pickPokemon,
  remainingHand,
  roundResults,
  setPlayersAway,
  totalScores,
  type TypeShowdownGame,
  type TypeShowdownView,
  viewTypeShowdown,
} from "../utils/typeShowdown";

type ShowdownMessage =
  | { type: "pick"; gameId: number; round: number; pokemonId: number }
  | { type: "next"; gameId: number; round: number };

export function TypeShowdownRoute() {
  const [game, setGame] = useState<TypeShowdownGame | null>(null);
  const inProgress = game !== null && game.phase !== "finished";

  const act = (player: number, message: ShowdownMessage) =>
    setGame((g) => {
      if (!g || g.id !== message.gameId) return g;
      return message.type === "pick"
        ? pickPokemon(g, player, message.round, message.pokemonId)
        : nextRound(g, message.round);
    });

  const onAway = useCallback((away: number[]) => setGame((g) => g && setPlayersAway(g, away)), []);
  const own = useMemo(() => game && viewTypeShowdown(game), [game]);
  const { room, isGuest, connected, view, player, playerKeys, seatEveryone } = useSeatedRoom<
    TypeShowdownView,
    ShowdownMessage
  >({ game: "type-showdown", view: own, inProgress, onAway, onMessage: act });
  const { guests } = room;
  const start = () => setGame(newTypeShowdown(seatEveryone()));

  const startButton = (label: string) => (
    <Button
      variant="contained"
      color="secondary"
      disabled={guests.length === 0 || room.arriving}
      onClick={start}
    >
      {label}
    </Button>
  );

  return (
    <MultiDeviceGame title="Type Showdown">
      {view && room.state.role !== null ? (
        <Match
          view={view}
          playerKeys={playerKeys}
          player={player}
          connected={connected}
          onMove={(message) => (isGuest ? room.send(message) : act(0, message))}
          playAgain={
            isGuest ? (
              <Typography>Waiting for the host to play again</Typography>
            ) : (
              startButton("Play again")
            )
          }
        />
      ) : (
        <GamePanel>
          <Typography sx={{ fontWeight: 900, fontSize: 20 }}>For two to four devices</Typography>
          <Typography>
            Everyone gets {HAND_SIZE} Pokémon and can see each other&apos;s. Each round, secretly
            pick one. You score a point for every opponent whose types yours hit harder than they
            hit back.
          </Typography>
          {isGuest ? (
            <Typography role="status">Waiting for the host to start</Typography>
          ) : room.state.role === "host" ? (
            <>
              <Typography role="status">
                {guests.length + 1} of {MAX_DEVICES} players here
              </Typography>
              {startButton("Start")}
            </>
          ) : (
            <Typography>Tap the Wi-Fi button in the menu bar to host or join.</Typography>
          )}
        </GamePanel>
      )}
    </MultiDeviceGame>
  );
}

function Match({
  view,
  playerKeys,
  player,
  connected,
  onMove,
  playAgain,
}: {
  view: TypeShowdownView;
  playerKeys: string[];
  player: number;
  connected: boolean;
  onMove: (message: ShowdownMessage) => void;
  playAgain: React.ReactNode;
}) {
  // Only this device knows its pick until the round is revealed.
  const [pick, setPick] = useState<{ gameId: number; round: number; id: number } | null>(null);
  const nameOf = usePlayerNames(playerKeys);
  const { pokemon, typesOf, status, retry } = usePokemonSet(view.hands.flat());
  if (status !== "ready") return <LoadingPokemon failed={status === "error"} onRetry={retry} />;

  const { phase, away, rounds, picked } = view;
  const gameId = view.id;
  const round = rounds.length;
  const players = view.hands.map((_, i) => i);
  const scores = totalScores(view, typesOf);
  const label = (i: number) => (i === player ? "You" : nameOf(i));
  const alone = players.every((i) => i === player || away.includes(i));
  const canPick = connected && phase === "picking" && !picked[player] && !alone;
  const chosen = pick?.gameId === gameId && pick.round === round ? pick.id : null;
  const waitingFor = players.filter((i) => !picked[i] && !away.includes(i));

  const message = !connected
    ? "Lost the host."
    : phase === "finished"
      ? matchResult(scores, player, nameOf)
      : alone
        ? "Waiting for someone to come back."
        : phase === "revealed"
          ? `Round ${round} of ${HAND_SIZE}`
          : canPick
            ? `Round ${round + 1} of ${HAND_SIZE}: pick a Pokémon`
            : `Waiting for ${waitingFor.map(nameOf).join(" & ")}`;

  const lastPicks = phase === "picking" ? null : rounds[round - 1];
  const results = lastPicks && roundResults(lastPicks, typesOf);
  const fighting = players.filter((i) => lastPicks && lastPicks[i] !== null);
  const noPoints = results?.every((beaten) => beaten.length === 0);

  return (
    <>
      <ShowTurn players={[playerKeys[player]]} active={canPick ? playerKeys[player] : null} />
      <PlayerScores playerKeys={playerKeys} scores={scores} player={player} away={away} />
      {phase === "finished" ? (
        <MatchEnd
          playerKeys={playerKeys}
          teams={players.map((i) =>
            rounds.flatMap((picks) => (picks[i] === null ? [] : [pokemon.get(picks[i])!])),
          )}
          winners={leadersOf(scores)}
          player={player}
          message={message}
        />
      ) : (
        <Typography role="status" sx={{ textAlign: "center", fontWeight: 900, fontSize: 20 }}>
          {message}
        </Typography>
      )}

      {phase === "revealed" && lastPicks && results && (
        <Box
          role="group"
          aria-label="Revealed Pokémon"
          sx={{ borderRadius: 3, overflow: "hidden", background: STAGE }}
        >
          <Battle
            key={`${gameId} ${round}`}
            teams={fighting.map((i) => ({
              label: label(i),
              color: PLAYER_COLORS[i],
              outcome: noPoints ? "tie" : results[i].length > 0 ? "win" : "lose",
              fighters: (
                <Box sx={{ width: fighting.length > 2 ? { xs: 88, sm: 120 } : 120 }}>
                  <PokemonTile pokeData={pokemon.get(lastPicks[i]!)!} showTypes />
                </Box>
              ),
            }))}
            sx={{ pt: 3, pb: 4, rowGap: 2 }}
          />
          <Box sx={{ pb: 2, px: 1, textAlign: "center", color: "#fff" }}>
            <PopIn key={`${gameId} ${round}`} delayMs={battleMs(fighting.length)}>
              {fighting.map((i) => (
                <Typography key={i} sx={{ fontWeight: 800, my: 0.5 }}>
                  {label(i)} {/* Again here, as the losers' tiles have gone grey. */}
                  {typesOf(lastPicks[i]!).map((type) => (
                    <Fragment key={type}>
                      <TypeBadge type={type} />{" "}
                    </Fragment>
                  ))}
                  {results[i].length > 0
                    ? `+${results[i].length}, beats ${results[i]
                        .map((other) => (other === player ? "you" : nameOf(other)))
                        .join(" & ")}`
                    : "no points"}
                </Typography>
              ))}
            </PopIn>
          </Box>
        </Box>
      )}

      <Box sx={{ display: "flex", justifyContent: "center" }}>
        {phase === "revealed" && (
          <Button
            variant="contained"
            color="secondary"
            disabled={!connected}
            onClick={() => onMove({ type: "next", gameId, round })}
          >
            {round === HAND_SIZE ? "See the result" : "Next round"}
          </Button>
        )}
        {phase === "finished" && playAgain}
      </Box>

      {phase !== "finished" &&
        [player, ...players.filter((i) => i !== player)].map((i) => (
          <Box key={i} role="group" aria-label={i === player ? "Your hand" : `${nameOf(i)}'s hand`}>
            <Typography sx={{ fontWeight: 900, color: PLAYER_COLORS[i], mb: 0.5 }}>
              {i === player ? "Your hand" : nameOf(i)}
              {phase === "picking" && picked[i] && " ✓ picked"}
            </Typography>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: `repeat(${HAND_SIZE}, minmax(0, 1fr))`,
                gap: 1,
              }}
            >
              {remainingHand(view, i).map((id) => (
                <PokemonTile
                  key={id}
                  pokeData={pokemon.get(id)!}
                  showTypes
                  highlight={i === player && id === chosen ? PLAYER_COLORS[i] : undefined}
                  disabled={!canPick}
                  onClick={
                    i === player
                      ? () => {
                          setPick({ gameId, round, id });
                          onMove({ type: "pick", gameId, round, pokemonId: id });
                        }
                      : undefined
                  }
                />
              ))}
            </Box>
          </Box>
        ))}
    </>
  );
}
