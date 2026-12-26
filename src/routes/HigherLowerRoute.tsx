import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useCallback, useMemo, useState } from "react";
import { MatchEnd, PopIn, Reaction } from "../components/Celebration";
import { GamePanel, LoadingPokemon, MultiDeviceGame } from "../components/MultiDeviceGame";
import { ShowTurn } from "../components/PlayerAvatar";
import { PlayerScores } from "../components/PlayerScores";
import { PokemonTile } from "../components/PokemonTile";
import { usePlayerNames } from "../hooks/RoomContext";
import { usePokemonSet } from "../hooks/usePokemonSet";
import { MAX_DEVICES, useSeatedRoom } from "../hooks/useSeatedRoom";
import {
  type Answer,
  answerQuestion,
  type HigherLowerGame,
  type HigherLowerView,
  MATCH_LENGTH,
  newHigherLower,
  nextQuestion,
  rightAnswers,
  setAnswerersAway,
  STATS,
  viewHigherLower,
} from "../utils/higherLower";
import { leadersOf, matchResult, PLAYER_COLORS } from "../utils/players";
import { pokemonName } from "../utils/pokemon";

const BEST_KEY = "slopdex.higherLower.best";

function readBest(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(best: number) {
  try {
    localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // Without storage the best streak just isn't remembered.
  }
}

type HigherLowerMessage =
  | { type: "answer"; gameId: number; round: number; answer: Answer }
  | { type: "next"; gameId: number; round: number };

export function HigherLowerRoute() {
  const [game, setGame] = useState<HigherLowerGame>(() => newHigherLower(1));
  const [best, setBest] = useState(readBest);
  const { pokemon } = usePokemonSet([game.known, game.asked]);

  const act = (player: number, message: HigherLowerMessage) => {
    if (message.gameId !== game.id) return;
    if (message.type === "answer") {
      setGame((g) => answerQuestion(g, player, message.round, message.answer));
      return;
    }
    const known = pokemon.get(game.known);
    const asked = pokemon.get(game.asked);
    if (!known || !asked) return;
    const next = nextQuestion(game, message.round, rightAnswers(game, known, asked));
    setGame(next);
    if (next.scores.length === 1 && next.scores[0] > best) {
      setBest(next.scores[0]);
      saveBest(next.scores[0]);
    }
  };

  const together = game.scores.length > 1;
  const onAway = useCallback((away: number[]) => setGame((g) => setAnswerersAway(g, away)), []);
  const shown = useMemo(() => viewHigherLower(game), [game]);
  const { room, isGuest, connected, view, player, playerKeys, seatEveryone } = useSeatedRoom<
    HigherLowerView,
    HigherLowerMessage
  >({
    game: "higher-lower",
    view: shown,
    inProgress: together && game.phase !== "finished",
    onAway,
    onMessage: act,
  });

  const start = () => setGame(newHigherLower(seatEveryone()));
  // Playing alone gives way to a match as soon as someone joins.
  const gathering = !isGuest && !together && room.guests.length > 0;

  return (
    <MultiDeviceGame title="Higher or Lower">
      {view && !gathering ? (
        <Question
          view={view}
          playerKeys={playerKeys}
          player={player}
          connected={connected}
          best={best}
          onMove={(message) => (isGuest ? room.send(message) : act(0, message))}
          onPlayAgain={isGuest ? undefined : start}
        />
      ) : (
        <GamePanel>
          <Typography sx={{ fontWeight: 900, fontSize: 20 }}>
            {MATCH_LENGTH} questions, most right answers wins
          </Typography>
          {isGuest ? (
            <Typography role="status">Waiting for the host to start</Typography>
          ) : (
            <>
              <Typography role="status">
                {room.guests.length + 1} of {MAX_DEVICES} players here
              </Typography>
              <Button
                variant="contained"
                color="secondary"
                disabled={room.arriving}
                onClick={start}
              >
                Start
              </Button>
            </>
          )}
        </GamePanel>
      )}
    </MultiDeviceGame>
  );
}

function Question({
  view,
  playerKeys,
  player,
  connected,
  best,
  onMove,
  onPlayAgain,
}: {
  view: HigherLowerView;
  playerKeys: string[];
  player: number;
  connected: boolean;
  best: number;
  onMove: (message: HigherLowerMessage) => void;
  onPlayAgain?: () => void;
}) {
  const nameOf = usePlayerNames(playerKeys);
  const { pokemon, status, retry } = usePokemonSet([view.known, view.asked]);
  // Loaded ahead, so the next question appears at once.
  usePokemonSet([view.upcoming]);
  const known = pokemon.get(view.known);
  const asked = pokemon.get(view.asked);
  if (!known || !asked) return <LoadingPokemon failed={status === "error"} onRetry={retry} />;

  const { phase, round, answers, answered, away } = view;
  const gameId = view.id;
  const alone = view.scores.length === 1;
  const stat = STATS[view.stat];
  const revealed = phase !== "asking";
  const right = rightAnswers(view, known, asked);
  // A finished game has already counted its last answers.
  const scores = view.scores.map((s, i) => s + (phase === "revealed" && right[i] ? 1 : 0));
  const newBest = alone && scores[0] > 0 && scores[0] >= best;
  const canAnswer = connected && phase === "asking" && !answered[player];
  const waitingFor = answered.flatMap((done, i) => (done || away.includes(i) ? [] : [i]));

  const message = !connected
    ? "Lost the host."
    : phase === "finished"
      ? alone
        ? `${newBest ? "Best streak yet" : "Streak over"}: ${scores[0]} right`
        : matchResult(scores, player, nameOf)
      : phase === "revealed"
        ? right[player]
          ? "Right!"
          : answers[player]
            ? "Wrong!"
            : "No answer"
        : canAnswer
          ? `Is ${pokemonName(asked.name)}'s ${stat.label} higher or lower?`
          : `Waiting for ${waitingFor.map(nameOf).join(" & ")}`;

  const card = (which: "known" | "asked") => {
    const data = which === "known" ? known : asked;
    const visible = which === "known" || revealed;
    return (
      <Box sx={{ flex: 1, minWidth: 0, maxWidth: 300, textAlign: "center" }}>
        {which === "asked" && phase === "revealed" ? (
          <Reaction key={round} good={right[player]}>
            <PokemonTile pokeData={data} artSize={280} />
          </Reaction>
        ) : (
          <PokemonTile pokeData={data} artSize={280} />
        )}
        <Typography
          data-testid={`${which}-value`}
          sx={{ mt: 1, fontWeight: 900, fontSize: 24, color: "primary.dark" }}
        >
          {!visible ? (
            "?"
          ) : (
            <PopIn key={`${round} ${which}`}>
              {stat.value(data)}
              {stat.unit}
            </PopIn>
          )}
        </Typography>
        <Typography sx={{ color: "#666", textTransform: "capitalize" }}>{stat.label}</Typography>
      </Box>
    );
  };

  return (
    <>
      {alone ? (
        <Typography sx={{ textAlign: "center", fontWeight: 700 }}>
          Streak: {scores[0]} · Best: {Math.max(best, scores[0])}
        </Typography>
      ) : (
        <>
          <ShowTurn players={[playerKeys[player]]} active={canAnswer ? playerKeys[player] : null} />
          <PlayerScores playerKeys={playerKeys} scores={scores} player={player} away={away} />
          <Typography sx={{ textAlign: "center", color: "#666" }}>
            Question {round} of {MATCH_LENGTH}
          </Typography>
        </>
      )}
      {phase === "finished" ? (
        <MatchEnd
          playerKeys={playerKeys.slice(0, scores.length)}
          winners={alone ? (newBest ? [0] : []) : leadersOf(scores)}
          player={player}
          message={message}
        />
      ) : (
        <Typography
          role="status"
          sx={{
            textAlign: "center",
            fontWeight: 900,
            fontSize: 20,
            color:
              phase === "revealed" ? (right[player] ? "success.main" : "error.main") : undefined,
          }}
        >
          {message}
        </Typography>
      )}
      <Box sx={{ display: "flex", justifyContent: "center", gap: { xs: 1, sm: 2 } }}>
        {card("known")}
        {card("asked")}
      </Box>
      <Box sx={{ display: "flex", justifyContent: "center", gap: 2 }}>
        {phase === "asking" &&
          (["higher", "lower"] as const).map((answer) => (
            <Button
              key={answer}
              variant="contained"
              size="large"
              color={answer === "higher" ? "primary" : "secondary"}
              startIcon={
                answer === "higher" ? <ArrowUpwardRoundedIcon /> : <ArrowDownwardRoundedIcon />
              }
              disabled={!canAnswer}
              onClick={() => onMove({ type: "answer", gameId, round, answer })}
            >
              {answer}
            </Button>
          ))}
        {phase === "revealed" && (
          <Button
            variant="contained"
            size="large"
            color="secondary"
            disabled={!connected}
            onClick={() => onMove({ type: "next", gameId, round })}
          >
            {alone
              ? right[0]
                ? "Next"
                : "See the result"
              : round === MATCH_LENGTH
                ? "See the result"
                : "Next"}
          </Button>
        )}
        {phase === "finished" &&
          (onPlayAgain ? (
            <Button variant="contained" size="large" color="secondary" onClick={onPlayAgain}>
              Play again
            </Button>
          ) : (
            <Typography>Waiting for the host to play again</Typography>
          ))}
      </Box>
      {!alone && phase === "revealed" && (
        <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 2 }}>
          {answers.map(
            (answer, i) =>
              answer && (
                <Typography key={i} sx={{ fontWeight: 700, color: PLAYER_COLORS[i] }}>
                  {nameOf(i)}: {answer} {right[i] ? "✓" : "✗"}
                </Typography>
              ),
          )}
        </Box>
      )}
    </>
  );
}
