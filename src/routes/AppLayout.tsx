import MenuIcon from "@mui/icons-material/Menu";
import MenuOpenIcon from "@mui/icons-material/MenuOpen";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import { QueryErrorResetBoundary, useIsFetching } from "@tanstack/react-query";
import { Outlet, useMatchRoute, useParams } from "@tanstack/react-router";
import { Suspense, useCallback, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ErrorBoundary } from "react-error-boundary";
import { HomeLink } from "../components/HomeLink";
import { PlayerBadges } from "../components/PlayerAvatar";
import { RoomButton } from "../components/RoomButton";
import { ShortcutsHelp } from "../components/ShortcutsHelp";
import { Sidebar } from "../components/Sidebar";
import { usePokemonList } from "../hooks/usePokemonList";
import { useShortcuts } from "../hooks/useShortcuts";
import { MENU_BAR_SX, MENU_ICON_SX } from "../theme";
import { focusContent } from "../utils/keyboard";
import { GAME_SHORTCUTS, POKEMON_SHORTCUTS, SIDEBAR_SHORTCUTS } from "../utils/shortcuts";

const SIDEBAR_STORAGE_KEY = "slopdex.sidebar.open";

function readSidebarOpen(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

function saveSidebarOpen(open: boolean) {
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, String(open));
  } catch {
    // Without storage the choice just isn't remembered.
  }
}

function CenteredMessage({ children }: { children: React.ReactNode }) {
  return (
    <Box
      sx={{
        width: "100%",
        minHeight: "60vh",
        display: "flex",
        flexDirection: "column",
        gap: 2,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {children}
    </Box>
  );
}

function DetailPendingFallback() {
  return (
    <CenteredMessage>
      <CircularProgress color="primary" size={50} />
      <Typography sx={{ color: "#666", fontWeight: "bold" }}>Fetching Data...</Typography>
    </CenteredMessage>
  );
}

function DetailErrorFallback({ resetErrorBoundary }: { resetErrorBoundary: () => void }) {
  return (
    <CenteredMessage>
      <Typography sx={{ fontSize: 22, color: "#aaa", fontWeight: 300 }}>
        Failed to load Pokémon data.
      </Typography>
      <Button variant="outlined" color="secondary" onClick={resetErrorBoundary}>
        Try again
      </Button>
    </CenteredMessage>
  );
}

export function AppLayout() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopOpen, setDesktopOpen] = useState(readSidebarOpen);
  const sidebarOpen = isMobile ? mobileOpen : desktopOpen;
  const searchRef = useRef<HTMLInputElement>(null);
  const { filteredPokemon, error: listError } = usePokemonList();
  // Non-strict: resolves to { id: string } on /pokemon/$id, {} on /.
  // The URL is the sole source of truth for which Pokémon is selected.
  const { id: selectedId } = useParams({ strict: false });
  // Link navigations run inside React.startTransition (TanStack Router's
  // Transitioner), so React deliberately keeps the previously-resolved
  // route on screen and suppresses the Suspense fallback below while the
  // next Pokémon's data loads — that's intentional, not a bug (it avoids a
  // flash of "Fetching Data..." on fast transitions). router.state doesn't
  // reflect this either, since there's no route loader — the suspense is
  // purely component-level. useIsFetching reads directly from the query
  // cache instead, so it's accurate regardless: true exactly while a
  // pokemon/species/evolution/artwork request for the active Pokémon is in
  // flight.
  const isDetailFetching =
    useIsFetching({
      predicate: (query) => {
        const [scope, key] = query.queryKey;
        return (
          (scope === "pokemon" && key !== "list") ||
          scope === "species" ||
          scope === "evolution" ||
          scope === "artwork"
        );
      },
    }) > 0;

  const closeMobileDrawer = useCallback(() => setMobileOpen(false), []);

  const setSidebarOpen = (open: boolean) => {
    if (isMobile) {
      setMobileOpen(open);
    } else {
      setDesktopOpen(open);
      saveSidebarOpen(open);
    }
  };

  const leaveSidebar = useCallback(() => {
    // Flushed so a closing drawer hands focus back before the content takes it.
    flushSync(() => setMobileOpen(false));
    focusContent();
  }, []);

  useShortcuts((event) => {
    if (event.key === "/") {
      event.preventDefault();
      // Flushed so the sidebar is showing by the time the search is focused.
      flushSync(() => setSidebarOpen(true));
      searchRef.current?.focus();
      searchRef.current?.select();
    } else if (event.key.toLowerCase() === "s" && !event.repeat) {
      const focusWasInside = document.activeElement?.closest(".MuiDrawer-root") != null;
      flushSync(() => setSidebarOpen(!sidebarOpen));
      if (sidebarOpen && focusWasInside) focusContent();
    }
  });

  const onGame = Boolean(useMatchRoute()({ to: "/game" }));
  const help = (
    <ShortcutsHelp
      sections={[
        ...(onGame ? [GAME_SHORTCUTS] : []),
        ...(selectedId ? [POKEMON_SHORTCUTS] : []),
        SIDEBAR_SHORTCUTS,
      ]}
    />
  );

  return (
    <Box sx={{ display: "flex", height: "100dvh", width: "100vw", overflow: "hidden" }}>
      {isDetailFetching && (
        <LinearProgress
          color="secondary"
          aria-label="Loading Pokémon"
          sx={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: (t) => t.zIndex.drawer + 2 }}
        />
      )}
      {isMobile && (
        <AppBar position="fixed" sx={{ zIndex: (t) => t.zIndex.drawer + 1 }}>
          <Toolbar
            disableGutters
            sx={{ ...MENU_BAR_SX, minHeight: { xs: MENU_BAR_SX.minHeight }, px: 1, gap: 0.5 }}
          >
            <IconButton
              color="inherit"
              aria-label="Open menu"
              onClick={() => setMobileOpen(true)}
              sx={MENU_ICON_SX}
            >
              <MenuIcon />
            </IconButton>
            <Typography
              variant="h6"
              component="h1"
              sx={{ fontWeight: 900, textTransform: "uppercase", letterSpacing: 2 }}
            >
              <HomeLink />
            </Typography>
            <Box sx={{ ml: "auto", minWidth: 0 }}>
              <PlayerBadges />
            </Box>
            <RoomButton />
            {help}
          </Toolbar>
        </AppBar>
      )}
      <Sidebar
        filteredPokemon={filteredPokemon}
        selectedId={selectedId ?? null}
        variant={isMobile ? "temporary" : "permanent"}
        open={sidebarOpen}
        onClose={closeMobileDrawer}
        searchRef={searchRef}
        onLeave={leaveSidebar}
        onNavigate={isMobile ? closeMobileDrawer : undefined}
      />
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          minWidth: 0,
          position: "relative",
        }}
      >
        {isMobile ? (
          // Holds the fixed bar's place.
          <Box sx={{ ...MENU_BAR_SX, flexShrink: 0 }} />
        ) : (
          <Box
            component="header"
            sx={{
              ...MENU_BAR_SX,
              display: "flex",
              alignItems: "center",
              gap: 1,
              flexShrink: 0,
              px: 1,
              bgcolor: "primary.main",
              color: "primary.contrastText",
            }}
          >
            <IconButton
              aria-label={desktopOpen ? "Hide sidebar" : "Show sidebar"}
              aria-expanded={desktopOpen}
              title={`${desktopOpen ? "Hide" : "Show"} sidebar (S)`}
              color="inherit"
              sx={MENU_ICON_SX}
              onClick={() => setSidebarOpen(!desktopOpen)}
            >
              {desktopOpen ? <MenuOpenIcon /> : <MenuIcon />}
            </IconButton>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <PlayerBadges />
            </Box>
            <RoomButton labelled />
            {help}
          </Box>
        )}
        <Box
          component="main"
          // Focusable so the arrow keys can scroll it.
          tabIndex={-1}
          sx={{
            flex: 1,
            overflowY: "auto",
            display: "flex",
            justifyContent: "center",
            alignItems: "flex-start",
            p: { xs: 2, sm: 5 },
            background: "radial-gradient(circle, #ffffff 0%, #dcdcdc 100%)",
            outline: "none",
            "&:focus-visible": { boxShadow: "inset 0 0 0 3px rgba(44, 160, 220, 0.6)" },
          }}
        >
          {listError ? (
            <CenteredMessage>
              <Typography sx={{ fontSize: 22, color: "#aaa", fontWeight: 300 }}>
                {listError}
              </Typography>
            </CenteredMessage>
          ) : (
            <QueryErrorResetBoundary>
              {({ reset }) => (
                <ErrorBoundary
                  onReset={reset}
                  fallbackRender={({ resetErrorBoundary }) => (
                    <DetailErrorFallback resetErrorBoundary={resetErrorBoundary} />
                  )}
                >
                  <Suspense fallback={<DetailPendingFallback />}>
                    <Outlet />
                  </Suspense>
                </ErrorBoundary>
              )}
            </QueryErrorResetBoundary>
          )}
        </Box>
      </Box>
    </Box>
  );
}
