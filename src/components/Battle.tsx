import { keyframes } from "@emotion/react";
import Box from "@mui/material/Box";
import type { SxProps } from "@mui/material/styles";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { battleMs, FIGHT_MS, type Outcome } from "../utils/battle";

const REDUCED_MOTION = "@media (prefers-reduced-motion: reduce)";
const RESULT_MS = 600;
/** More than this many per team would crowd the stage; the rest are counted. */
const SHOWN_PER_TEAM = 6;

export interface Fighter {
  name: string;
  artworkSrc: string;
}

export interface BattleTeam {
  label: string;
  color: string;
  outcome: Outcome;
  /** The team's Pokémon, or anything else to send into battle. */
  fighters: Fighter[] | ReactNode;
}

/** The way from a team's cell of the stage towards its centre, per axis. */
type Heading = { x: -1 | 0 | 1; y: -1 | 0 | 1 };

/** Where each team stands, by team count: sides for two, corners for more. */
const HEADINGS: Record<number, Heading[]> = {
  1: [{ x: 0, y: 0 }], // Nobody to fight, so it just wins or loses.
  2: [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
  ],
  3: [
    { x: 1, y: 1 },
    { x: -1, y: 1 },
    { x: 0, y: -1 }, // Spans the bottom.
  ],
  4: [
    { x: 1, y: 1 },
    { x: -1, y: 1 },
    { x: 1, y: -1 },
    { x: -1, y: -1 },
  ],
};

/**
 * Charge from off-stage, then lunge at the centre three times. Distances are in
 * % of the team's cell of the stage, so 50% would carry its centre to the
 * stage's centre: the teams meet a bit short.
 */
const charge = ({ x, y }: Heading) => {
  const at = (percent: number) => `transform: translate(${x * percent}%, ${y * percent}%);`;
  return keyframes`
    0% { ${at(-100)} opacity: 0; }
    22% { ${at(0)} opacity: 1; }
    34% { ${at(30)} }
    42% { ${at(-4)} }
    56% { ${at(30)} }
    64% { ${at(-4)} }
    80% { ${at(36)} }
    100% { ${at(0)} }
  `;
};

/** A burst at the centre each time the teams collide. */
const impact = keyframes`
  0%, 30% { opacity: 0; transform: scale(0.3); }
  34% { opacity: 1; transform: scale(1); }
  42%, 52% { opacity: 0; transform: scale(1.4); }
  56% { opacity: 1; transform: scale(1); }
  64%, 76% { opacity: 0; transform: scale(1.4); }
  80% { opacity: 1; transform: scale(1.3); }
  100% { opacity: 0; transform: scale(1.8); }
`;

const win = keyframes`
  0% { transform: none; }
  40% { transform: translateY(-28px) scale(1.15); }
  70% { transform: translateY(0) scale(1.08); }
  100% { transform: translateY(-10px) scale(1.12); }
`;
const lose = (dir: 1 | -1) => keyframes`
  0% { transform: none; opacity: 1; filter: none; }
  100% { transform: translateY(40px) rotate(${dir * -25}deg); opacity: 0.35; filter: grayscale(1); }
`;
const LOSE = { 1: lose(1), [-1]: lose(-1) };
const tie = keyframes`
  0%, 100% { transform: none; }
  50% { transform: translateY(-16px); }
`;

/** Art is sized by the largest team, so every team's Pokémon match. */
function artSizeFor(columns: number, crowded: boolean): string {
  if (columns === 1) return crowded ? "clamp(64px, 20vmin, 120px)" : "clamp(96px, 28vmin, 170px)";
  if (columns === 2) return crowded ? "clamp(48px, 15vmin, 120px)" : "clamp(60px, 18vmin, 160px)";
  return crowded ? "clamp(40px, min(11vw, 11vh), 120px)" : "clamp(48px, 14vmin, 160px)";
}

function Fighters({
  fighters,
  color,
  artSize,
  faceRight,
}: {
  fighters: Fighter[];
  color: string;
  artSize: string;
  faceRight: boolean;
}) {
  const extra = fighters.length - SHOWN_PER_TEAM;
  return (
    <>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: `repeat(${Math.min(3, Math.max(1, fighters.length))}, auto)`,
          justifyItems: "center",
          gap: 1,
        }}
      >
        {fighters.slice(0, SHOWN_PER_TEAM).map((pokemon) => (
          <Box
            key={pokemon.name}
            component="img"
            src={pokemon.artworkSrc}
            alt={pokemon.name}
            draggable={false}
            sx={{
              width: artSize,
              height: artSize,
              objectFit: "contain",
              filter: `drop-shadow(0 0 10px ${color})`,
              // Official artwork mostly faces left, so the left side turns to face its opponent.
              transform: faceRight ? "scaleX(-1)" : undefined,
            }}
          />
        ))}
      </Box>
      {extra > 0 && <Typography sx={{ fontWeight: 700, color: "#fff" }}>+{extra} more</Typography>}
    </>
  );
}

/**
 * One to four teams charge each other and clash, then the winners leap and the
 * losers fall. Under reduced motion they just stand there, the losers faded.
 */
export function Battle({
  teams,
  leadInMs = 0,
  sx = {},
}: {
  teams: BattleTeam[];
  leadInMs?: number;
  sx?: SxProps;
}) {
  const crowded = teams.length > 2;
  const largest = Math.max(
    1,
    ...teams.map(({ fighters }) => (Array.isArray(fighters) ? fighters.length : 1)),
  );
  const artSize = artSizeFor(Math.min(3, largest), crowded);
  const outcomeDelay = battleMs(teams.length, leadInMs);

  return (
    <Box
      data-testid="battle"
      sx={[
        {
          position: "relative",
          display: "grid",
          gridTemplateColumns: teams.length > 1 ? "1fr 1fr" : "1fr",
          gridTemplateRows: crowded ? "1fr 1fr" : "1fr",
          overflow: "hidden",
        },
        sx as object,
      ]}
    >
      {teams.map(({ label, color, outcome, fighters }, i) => {
        const heading = HEADINGS[teams.length][i];
        const result = outcome === "win" ? win : outcome === "lose" ? LOSE[heading.x || 1] : tie;
        return (
          <Box
            key={i}
            sx={{
              // A third team has the bottom row to itself.
              gridColumn: heading.x === 0 ? "1 / -1" : undefined,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 0,
              minHeight: 0,
              animation:
                teams.length > 1
                  ? `${charge(heading)} ${FIGHT_MS}ms ease-in-out ${leadInMs}ms both`
                  : "none",
              [REDUCED_MOTION]: { animation: "none" },
            }}
          >
            <Box
              role="group"
              aria-label={`${label}'s team`}
              data-outcome={outcome}
              sx={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 1,
                animation: `${result} ${RESULT_MS}ms ease-out ${outcomeDelay}ms both`,
                [REDUCED_MOTION]: {
                  animation: "none",
                  ...(outcome === "lose" && { opacity: 0.35, filter: "grayscale(1)" }),
                },
              }}
            >
              <Typography
                sx={{ fontWeight: 900, fontSize: 22, color, textShadow: "0 2px 6px #000" }}
              >
                {label}
              </Typography>
              {Array.isArray(fighters) ? (
                <Fighters
                  fighters={fighters as Fighter[]}
                  color={color}
                  artSize={artSize}
                  faceRight={heading.x === 1}
                />
              ) : (
                fighters
              )}
            </Box>
          </Box>
        );
      })}
      {teams.length > 1 && (
        <Box
          aria-hidden
          sx={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: 160,
            height: 160,
            ml: "-80px",
            mt: "-80px",
            borderRadius: "50%",
            background: "radial-gradient(circle, #fff 0%, #ffeb3b 35%, rgba(255,152,0,0) 70%)",
            animation: `${impact} ${FIGHT_MS}ms ease-in-out ${leadInMs}ms both`,
            pointerEvents: "none",
            [REDUCED_MOTION]: { display: "none" },
          }}
        />
      )}
    </Box>
  );
}
