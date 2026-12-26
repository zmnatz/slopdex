import { createRootRoute, createRoute, createRouter, Outlet } from "@tanstack/react-router";
import { RoomProvider } from "./hooks/RoomContext";
import { AppLayout } from "./routes/AppLayout";
import { GameRoute } from "./routes/GameRoute";
import { GuessWhoRoute } from "./routes/GuessWhoRoute";
import { HigherLowerRoute } from "./routes/HigherLowerRoute";
import { IndexRoute } from "./routes/IndexRoute";
import { MemoryRoute } from "./routes/MemoryRoute";
import { PokemonDetailRoute } from "./routes/PokemonDetailRoute";
import { TypeShowdownRoute } from "./routes/TypeShowdownRoute";

// The room outlives any one game, so devices stay together as the host moves around.
const rootRoute = createRootRoute({
  component: () => (
    <RoomProvider>
      <Outlet />
    </RoomProvider>
  ),
});

// Pathless: everything with the sidebar hangs off this. Memory Match is full
// screen, so it sits beside this layout rather than inside it.
const appLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "app",
  component: AppLayout,
});

const indexRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/",
  component: IndexRoute,
});

const pokemonRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/pokemon/$id",
  component: PokemonDetailRoute,
});

const gameRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/game",
  component: GameRoute,
});

const guessWhoRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/guess-who",
  component: GuessWhoRoute,
});

const typeShowdownRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/type-showdown",
  component: TypeShowdownRoute,
});

const higherLowerRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: "/higher-lower",
  component: HigherLowerRoute,
});

const memoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/memory",
  component: MemoryRoute,
});

const routeTree = rootRoute.addChildren([
  appLayoutRoute.addChildren([
    indexRoute,
    pokemonRoute,
    gameRoute,
    guessWhoRoute,
    typeShowdownRoute,
    higherLowerRoute,
  ]),
  memoryRoute,
]);

export const router = createRouter({
  routeTree,
  basepath: "/slopdex",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
