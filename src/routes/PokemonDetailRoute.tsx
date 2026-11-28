import { useParams } from "@tanstack/react-router";
import { DetailView } from "../components/DetailView";
import { useCryShortcut } from "../hooks/useCryShortcut";
import { usePokemonDetail } from "../hooks/usePokemonDetail";

// Loading and error states are handled by the <Suspense>/ErrorBoundary pair
// around <Outlet> in AppLayout — usePokemonDetail suspends/throws instead
// of returning loading/error flags.
export function PokemonDetailRoute() {
  const { id } = useParams({ from: "/app/pokemon/$id" });
  const { pokeData, speciesData, evoChain } = usePokemonDetail(id);
  useCryShortcut(pokeData);

  return <DetailView key={id} pokeData={pokeData} speciesData={speciesData} evoChain={evoChain} />;
}
