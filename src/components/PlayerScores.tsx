import Box from "@mui/material/Box";
import { PlayerAvatar } from "./PlayerAvatar";
import { usePlayerNames } from "../hooks/RoomContext";
import { PLAYER_COLORS } from "../utils/players";

/** Every player's score, for games with one player per device. */
export function PlayerScores({
  scores,
  playerKeys,
  player,
  away,
}: {
  scores: number[];
  playerKeys: string[];
  /** The player on this device. */
  player: number;
  away: number[];
}) {
  const nameOf = usePlayerNames(playerKeys);
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 1 }}>
      {scores.map((score, i) => (
        <Box
          key={i}
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 0.75,
            px: 1.5,
            py: 0.5,
            borderRadius: 2,
            border: `3px solid ${PLAYER_COLORS[i]}`,
            color: PLAYER_COLORS[i],
            fontWeight: 900,
            opacity: away.includes(i) ? 0.4 : 1,
          }}
        >
          <PlayerAvatar playerKey={playerKeys[i]} size={28} />
          {nameOf(i)}
          {i === player && " (you)"}
          {away.includes(i) && " (left)"} <span aria-label={`${nameOf(i)} score`}>{score}</span>
        </Box>
      ))}
    </Box>
  );
}
