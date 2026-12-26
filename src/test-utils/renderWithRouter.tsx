import { ThemeProvider } from "@mui/material/styles";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { RoomProvider } from "../hooks/RoomContext";
import { theme } from "../theme";

/**
 * Renders `ui` as the root route of a throwaway router with in-memory
 * history, matching the real app's route shape (index + /pokemon/$id) so
 * components using <Link>/useParams resolve without needing the real router.
 *
 * Async: the router resolves its first match asynchronously, so a plain
 * synchronous `render()` would observe an empty tree. Awaiting `router.load()`
 * before rendering means the match is already resolved by the time this
 * returns, so callers can use ordinary `getBy*` queries afterward.
 */
export async function renderWithRouter(
  ui: ReactNode,
  initialPath = "/",
  /** What to show at each path, for tests that move between them. */
  pages: Record<string, ReactNode> = {},
) {
  const rootRoute = createRootRoute({
    component: () => (
      <RoomProvider>
        {ui}
        <Outlet />
      </RoomProvider>
    ),
  });
  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: () => pages["/"],
  });
  const pokemonRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/pokemon/$id",
    component: () => null,
  });
  const gameRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/game",
    component: () => null,
  });
  const memoryRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/memory",
    component: () => pages["/memory"],
  });
  const otherGameRoutes = ["/guess-who", "/type-showdown", "/higher-lower"].map((path) =>
    createRoute({ getParentRoute: () => rootRoute, path, component: () => pages[path] }),
  );
  const routeTree = rootRoute.addChildren([
    indexRoute,
    pokemonRoute,
    gameRoute,
    memoryRoute,
    ...otherGameRoutes,
  ]);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  });
  await router.load();
  const queryClient = new QueryClient();

  const result = render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>,
  );

  return { ...result, router };
}
