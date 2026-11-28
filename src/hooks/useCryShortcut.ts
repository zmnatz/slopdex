import { useEffect, useRef } from "react";
import { playCry } from "../utils/cry";
import type { PokemonData } from "../utils/types";
import { useShortcuts } from "./useShortcuts";

/** Press C to replay the cry of the Pokémon on screen. */
export function useCryShortcut(pokeData: PokemonData) {
  const cry = useRef<HTMLAudioElement | null>(null);
  useShortcuts((event) => {
    if (event.key.toLowerCase() !== "c" || event.repeat) return;
    cry.current?.pause();
    cry.current = playCry(pokeData);
  });
  useEffect(() => () => cry.current?.pause(), []);
}
