import { keyframes } from "@emotion/react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { usePlayerNames, useRoomContext } from "../hooks/RoomContext";
import { usePokemonSet } from "../hooks/usePokemonSet";
import { PLAYER_COLORS } from "../utils/players";
import { getArtworkUrl, pokemonName } from "../utils/pokemon";
import type { PokemonData } from "../utils/types";
import { battleMs, outcomeOf } from "../utils/battle";
import { Battle } from "./Battle";

const REDUCED_MOTION = "@media (prefers-reduced-motion: reduce)";
/** Behind Pokémon as they battle. */
export const STAGE = "radial-gradient(circle at 50% 35%, #3a3a6a 0%, #14142a 75%)";

const fall = keyframes`
  0% { transform: translate3d(0, -12vh, 0) rotate(0); opacity: 1; }
  85% { opacity: 1; }
  100% { transform: translate3d(var(--drift), 108vh, 0) rotate(var(--spin)); opacity: 0; }
`;

/** Confetti over the whole screen, for the winner's device. None under reduced motion. */
export function Confetti({ delayMs = 0 }: { delayMs?: number }) {
  const [pieces] = useState(() =>
    Array.from({ length: 70 }, (_, i) => ({
      left: Math.random() * 100,
      delay: delayMs + Math.random() * 900,
      duration: 2200 + Math.random() * 1600,
      drift: `${Math.random() * 30 - 15}vw`,
      spin: `${Math.random() * 1440 - 720}deg`,
      color: ["#ffd600", "#dc0a2d", "#2ca0dc", "#43a047", "#8e24aa", "#fb8c00"][i % 6],
      round: i % 3 === 0,
    })),
  );
  return (
    <Box
      aria-hidden
      data-testid="confetti"
      sx={{
        position: "fixed",
        inset: 0,
        overflow: "hidden",
        pointerEvents: "none",
        zIndex: "tooltip",
        [REDUCED_MOTION]: { display: "none" },
      }}
    >
      {pieces.map(({ left, delay, duration, drift, spin, color, round }, i) => (
        <Box
          key={i}
          sx={{
            position: "absolute",
            top: 0,
            width: 10,
            height: round ? 10 : 16,
            borderRadius: round ? "50%" : "2px",
            animation: `${fall} linear both`,
          }}
          style={
            {
              left: `${left}%`,
              backgroundColor: color,
              animationDelay: `${delay}ms`,
              animationDuration: `${duration}ms`,
              "--drift": drift,
              "--spin": spin,
            } as React.CSSProperties
          }
        />
      ))}
    </Box>
  );
}

const popIn = keyframes`
  0% { transform: scale(0); opacity: 0; }
  70% { transform: scale(1.25); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
`;

/**
 * The end of a match: every player's Pokémon battles, along with any from the
 * game. Confetti falls if someone on this device won.
 */
export function MatchEnd({
  playerKeys,
  teams = [],
  winners,
  player,
  message,
}: {
  playerKeys: string[];
  /** Pokémon from the game to fight alongside each player's own. */
  teams?: PokemonData[][];
  /** The player(s) who won: several on a tie, none if a lone player just lost. */
  winners: number[];
  /** The player on this device. */
  player: number;
  message: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { profiles } = useRoomContext();
  const nameOf = usePlayerNames(playerKeys);
  const ownIds = playerKeys.map((key) => profiles[key]?.pokemonId);
  const { pokemon } = usePokemonSet(ownIds.flatMap((id) => id ?? []));
  // The deciding move may have been made further down the page. In braces:
  // scrollIntoView can return a promise, which React would call as a cleanup.
  useEffect(() => {
    void ref.current?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }, []);
  const resultDelay = battleMs(playerKeys.length);

  const fightersFor = (i: number) => {
    const own = ownIds[i] === undefined ? undefined : pokemon.get(ownIds[i]);
    const team = new Map([...(own ? [own] : []), ...(teams[i] ?? [])].map((p) => [p.name, p]));
    return [...team.values()].map((p) => ({
      name: pokemonName(p.name),
      artworkSrc: getArtworkUrl(p) ?? "",
    }));
  };

  return (
    <Box
      ref={ref}
      data-testid="match-end"
      sx={{ pb: 3, borderRadius: 3, overflow: "hidden", color: "#fff", background: STAGE }}
    >
      {winners.includes(player) && <Confetti delayMs={resultDelay} />}
      <Battle
        teams={playerKeys.map((_, i) => ({
          label: playerKeys.length > 1 && i === player ? "You" : nameOf(i),
          color: PLAYER_COLORS[i],
          outcome: outcomeOf(winners, i),
          fighters: fightersFor(i),
        }))}
        sx={{ pt: 4, pb: 5, rowGap: 3 }}
      />
      <Typography
        role="status"
        sx={{
          px: 2,
          fontWeight: 900,
          fontSize: 28,
          lineHeight: 1.2,
          textAlign: "center",
          color: winners.includes(player) ? "#ffd600" : "#fff",
          animation: `${popIn} 500ms ease-out ${resultDelay}ms both`,
          [REDUCED_MOTION]: { animation: "none" },
        }}
      >
        {message}
      </Typography>
    </Box>
  );
}

const cheer = keyframes`
  0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(67, 160, 71, 0); }
  35% { transform: translateY(-14px) scale(1.07); box-shadow: 0 0 0 8px rgba(67, 160, 71, 0.45); }
  65% { transform: translateY(0) scale(0.98); }
  100% { transform: scale(1); box-shadow: 0 0 0 5px rgba(67, 160, 71, 0.6); }
`;
const shake = keyframes`
  0%, 100% { transform: none; }
  15%, 55% { transform: translateX(-9px) rotate(-2deg); }
  35%, 75% { transform: translateX(9px) rotate(2deg); }
`;
/** Reacts to one answer as it's revealed: a cheer, or a shake of the head. */
export function Reaction({ good, children }: { good: boolean; children: ReactNode }) {
  return (
    <Box
      data-reaction={good ? "good" : "bad"}
      sx={{
        borderRadius: 2,
        animation: `${good ? cheer : shake} 600ms ease-in-out ${good ? "both" : ""}`,
        [REDUCED_MOTION]: { animation: "none" },
      }}
    >
      {children}
    </Box>
  );
}

/** Something appearing with a bounce, such as a revealed value or points scored. */
export function PopIn({ delayMs = 0, children }: { delayMs?: number; children: ReactNode }) {
  return (
    <Box
      component="span"
      sx={{
        display: "inline-block",
        animation: `${popIn} 450ms ease-out ${delayMs}ms both`,
        [REDUCED_MOTION]: { animation: "none" },
      }}
    >
      {children}
    </Box>
  );
}
