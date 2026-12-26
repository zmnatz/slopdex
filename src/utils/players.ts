export const PLAYER_COLORS = ["#1e88e5", "#fb8c00", "#43a047", "#8e24aa"];
export const playerName = (player: number) => `Player ${player + 1}`;

/** How a finished match went, from the point of view of `player`. */
export function matchResult(
  scores: readonly number[],
  player: number,
  nameOf: (player: number) => string = playerName,
): string {
  const best = Math.max(...scores);
  const leaders = scores.flatMap((score, i) => (score === best ? [i] : []));
  if (leaders.length > 1) {
    return `${leaders.map((i) => (i === player ? "You" : nameOf(i))).join(" & ")} tie!`;
  }
  return leaders[0] === player ? "You win!" : `${nameOf(leaders[0])} wins!`;
}
