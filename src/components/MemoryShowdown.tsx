import { keyframes } from "@emotion/react";
import { useEffect, useState } from "react";
import { SHOWDOWN_MS, type MemoryPokemon } from "../utils/memoryGame";
import { outcomeOf } from "../utils/battle";
import { Battle } from "./Battle";

/** Waits for the final card to finish flipping before the teams come out. */
const LEAD_IN_MS = 400;

const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/**
 * The end of multiplayer Memory Match: the players' teams charge each other and
 * clash, then the winners leap and the losers fall. `children` (the result)
 * appears once it's over, SHOWDOWN_MS after the final match.
 */
export function MemoryShowdown({
  teams,
  labels,
  colors,
  winners,
  children,
}: {
  teams: MemoryPokemon[][];
  labels: string[];
  colors: string[];
  /** The player(s) with the highest score: several on a tie. */
  winners: number[];
  children: React.ReactNode;
}) {
  const [reducedMotion] = useState(prefersReducedMotion);
  const [over, setOver] = useState(reducedMotion);

  useEffect(() => {
    if (over) return;
    const timer = setTimeout(() => setOver(true), SHOWDOWN_MS);
    return () => clearTimeout(timer);
  }, [over]);

  return (
    <>
      {!reducedMotion && (
        <Battle
          leadInMs={LEAD_IN_MS}
          teams={teams.map((fighters, player) => ({
            label: labels[player],
            color: colors[player],
            outcome: outcomeOf(winners, player),
            fighters,
          }))}
          sx={{
            position: "absolute",
            inset: 0,
            bgcolor: "rgba(10, 10, 24, 0.78)",
            animation: `${fadeIn} ${LEAD_IN_MS}ms ease-out both`,
          }}
        />
      )}
      {over && children}
    </>
  );
}
