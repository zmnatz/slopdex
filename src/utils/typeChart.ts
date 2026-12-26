/** What each attacking type does to the types it isn't neutral against. */
const CHART: Record<string, { strong?: string[]; weak?: string[]; none?: string[] }> = {
  normal: { weak: ["rock", "steel"], none: ["ghost"] },
  fire: { strong: ["grass", "ice", "bug", "steel"], weak: ["fire", "water", "rock", "dragon"] },
  water: { strong: ["fire", "ground", "rock"], weak: ["water", "grass", "dragon"] },
  electric: {
    strong: ["water", "flying"],
    weak: ["electric", "grass", "dragon"],
    none: ["ground"],
  },
  grass: {
    strong: ["water", "ground", "rock"],
    weak: ["fire", "grass", "poison", "flying", "bug", "dragon", "steel"],
  },
  ice: { strong: ["grass", "ground", "flying", "dragon"], weak: ["fire", "water", "ice", "steel"] },
  fighting: {
    strong: ["normal", "ice", "rock", "dark", "steel"],
    weak: ["poison", "flying", "psychic", "bug", "fairy"],
    none: ["ghost"],
  },
  poison: {
    strong: ["grass", "fairy"],
    weak: ["poison", "ground", "rock", "ghost"],
    none: ["steel"],
  },
  ground: {
    strong: ["fire", "electric", "poison", "rock", "steel"],
    weak: ["grass", "bug"],
    none: ["flying"],
  },
  flying: { strong: ["grass", "fighting", "bug"], weak: ["electric", "rock", "steel"] },
  psychic: { strong: ["fighting", "poison"], weak: ["psychic", "steel"], none: ["dark"] },
  bug: {
    strong: ["grass", "psychic", "dark"],
    weak: ["fire", "fighting", "poison", "flying", "ghost", "steel", "fairy"],
  },
  rock: { strong: ["fire", "ice", "flying", "bug"], weak: ["fighting", "ground", "steel"] },
  ghost: { strong: ["psychic", "ghost"], weak: ["dark"], none: ["normal"] },
  dragon: { strong: ["dragon"], weak: ["steel"], none: ["fairy"] },
  dark: { strong: ["psychic", "ghost"], weak: ["fighting", "dark", "fairy"] },
  steel: { strong: ["ice", "rock", "fairy"], weak: ["fire", "water", "electric", "steel"] },
  fairy: { strong: ["fighting", "dragon", "dark"], weak: ["fire", "poison", "steel"] },
};

function multiplier(attack: string, defense: string): number {
  const { strong, weak, none } = CHART[attack] ?? {};
  if (strong?.includes(defense)) return 2;
  if (weak?.includes(defense)) return 0.5;
  return none?.includes(defense) ? 0 : 1;
}

/** The best an attacker does with one of its own types: from 0 up to 4 times. */
export function effectiveness(attacker: readonly string[], defender: readonly string[]): number {
  return Math.max(
    0,
    ...attacker.map((attack) =>
      defender.reduce((total, defense) => total * multiplier(attack, defense), 1),
    ),
  );
}

/** Whether `a` hits `b` harder than `b` hits back. */
export function beats(a: readonly string[], b: readonly string[]): boolean {
  return effectiveness(a, b) > effectiveness(b, a);
}
