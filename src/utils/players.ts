export const PLAYER_COLORS = ["#1e88e5", "#fb8c00", "#43a047", "#8e24aa"];
export const playerName = (player: number) => `Player ${player + 1}`;

/** The player(s) with the highest score: several on a tie. */
export function leadersOf(scores: readonly number[]): number[] {
  const best = Math.max(...scores);
  return scores.flatMap((score, i) => (score === best ? [i] : []));
}

/** How a finished match went, from the point of view of `player`. */
export function matchResult(
  scores: readonly number[],
  player: number,
  nameOf: (player: number) => string = playerName,
): string {
  const leaders = leadersOf(scores);
  if (leaders.length > 1) {
    return `${leaders.map((i) => (i === player ? "You" : nameOf(i))).join(" & ")} tie!`;
  }
  return leaders[0] === player ? "You win!" : `${nameOf(leaders[0])} wins!`;
}
