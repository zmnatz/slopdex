import { GEN_RANGES } from "./constants";
import { shuffle } from "./shuffle";

const TOTAL = GEN_RANGES[GEN_RANGES.length - 1].end;

/** Draw `count` different Pokémon at random, from all of them. */
export function drawPokemonIds(count: number): number[] {
  return shuffle(Array.from({ length: TOTAL }, (_, i) => i + 1)).slice(0, count);
}
