import { useQueries } from "@tanstack/react-query";
import { pokeApi } from "../utils/api";
import type { PokemonData } from "../utils/types";

/** Load several Pokémon at once, sharing the cache with the rest of the app. */
export function usePokemonSet(ids: readonly number[]) {
  const unique = [...new Set(ids)];
  const results = useQueries({
    queries: unique.map((id) => ({
      queryKey: ["pokemon", String(id)],
      queryFn: () => pokeApi.getPokemon(String(id)),
      staleTime: Number.POSITIVE_INFINITY,
    })),
  });
  const pokemon = new Map<number, PokemonData>();
  results.forEach(({ data }, i) => data && pokemon.set(unique[i], data));
  return {
    pokemon,
    typesOf: (id: number) => pokemon.get(id)?.types.map((t) => t.type.name) ?? [],
    status: results.some((r) => r.isError)
      ? ("error" as const)
      : pokemon.size < unique.length
        ? ("loading" as const)
        : ("ready" as const),
    retry: () => results.forEach((r) => r.isError && void r.refetch()),
  };
}
