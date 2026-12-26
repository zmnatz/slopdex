export const FIGHT_MS = 1800;

export type Outcome = "win" | "lose" | "tie";

/** How long after a battle appears its outcome is seen. A lone team has nobody to fight. */
export const battleMs = (teams: number, leadInMs = 0) => leadInMs + (teams > 1 ? FIGHT_MS : 0);

/** How `player` did, given everyone who came first. */
export const outcomeOf = (winners: readonly number[], player: number): Outcome =>
  !winners.includes(player) ? "lose" : winners.length > 1 ? "tie" : "win";
