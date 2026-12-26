import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import GridViewRoundedIcon from "@mui/icons-material/GridViewRounded";
import PersonSearchIcon from "@mui/icons-material/PersonSearch";
import QuizIcon from "@mui/icons-material/Quiz";
import SwapVertIcon from "@mui/icons-material/SwapVert";
import SearchIcon from "@mui/icons-material/Search";
import SportsKabaddiIcon from "@mui/icons-material/SportsKabaddi";
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Drawer from "@mui/material/Drawer";
import FormControl from "@mui/material/FormControl";
import InputAdornment from "@mui/material/InputAdornment";
import List from "@mui/material/List";
import ListItemAvatar from "@mui/material/ListItemAvatar";
import ListItemText from "@mui/material/ListItemText";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useNavigate } from "@tanstack/react-router";
import { memo, type Ref, useCallback, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useFilters } from "../hooks/FiltersContext";
import { DRAWER_WIDTH, MENU_BAR_SX } from "../theme";
import { GEN_RANGES } from "../utils/constants";
import { LinkedButtonBase, LinkedListItemButton } from "../utils/linkedComponents";
import { pokemonIdFromUrl, pokemonName } from "../utils/pokemon";
import { HomeLink } from "./HomeLink";

interface SidebarProps {
  filteredPokemon: { name: string; url: string }[];
  selectedId: string | null;
  variant: "permanent" | "temporary";
  open: boolean;
  onClose: () => void;
  searchRef?: Ref<HTMLInputElement>;
  /** Called when Escape is pressed with no search to clear, to move on to the page content. */
  onLeave?: () => void;
  /** Called after navigating to a Pokémon or home — used to close the drawer on mobile. */
  onNavigate?: () => void;
}

interface PokemonRowProps {
  id: string;
  name: string;
  active: boolean;
  /** Whether this row is the one that Tab reaches in the list. */
  tabStop: boolean;
  onFocusItem: (key: string) => void;
  onNavigate?: () => void;
}

/** A ring that stands out against the red list. */
const FOCUS_RING_SX = { outline: "3px solid #ffd600", outlineOffset: -3 } as const;

const pokemonKey = (id: string) => `pokemon:${id}`;
const generationKey = (name: string) => `generation:${name}`;

/**
 * Memoized so that selecting a Pokémon only re-renders the previously- and
 * newly-active rows, not all ~1000 rows across every expanded generation.
 */
const PokemonRow = memo(function PokemonRow({
  id,
  name,
  active,
  tabStop,
  onFocusItem,
  onNavigate,
}: PokemonRowProps) {
  return (
    <LinkedListItemButton
      to="/pokemon/$id"
      params={{ id }}
      onClick={onNavigate}
      selected={active}
      data-nav={pokemonKey(id)}
      tabIndex={tabStop ? 0 : -1}
      onFocus={() => onFocusItem(pokemonKey(id))}
      sx={{
        color: "#fff",
        borderLeft: "10px solid transparent",
        borderBottom: "1px solid rgba(255,255,255,0.1)",
        "&.Mui-selected": {
          bgcolor: "rgba(0,0,0,0.2)",
          borderLeftColor: "#fff",
        },
        "&.Mui-selected:hover": { bgcolor: "rgba(0,0,0,0.2)" },
        "&:hover": { bgcolor: "rgba(0,0,0,0.2)", borderLeftColor: "#fff" },
        "&:focus-visible": { ...FOCUS_RING_SX, borderLeftColor: "#fff" },
      }}
    >
      <ListItemAvatar>
        <Avatar
          src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`}
          alt={name}
          slotProps={{ img: { loading: "lazy" } }}
          sx={{ bgcolor: "transparent", width: 50, height: 50 }}
        />
      </ListItemAvatar>
      <ListItemText
        primary={name}
        slotProps={{ primary: { sx: { fontWeight: 600, textTransform: "capitalize" } } }}
      />
      <Typography sx={{ fontSize: 12, opacity: 0.7, fontFamily: "monospace", ml: 1 }}>
        #{id.padStart(4, "0")}
      </Typography>
    </LinkedListItemButton>
  );
});

const ACTIVITY_LINK_SX = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 1,
  bgcolor: "secondary.main",
  color: "secondary.contrastText",
  borderRadius: 1.5,
  py: 1,
  px: 1.5,
  fontWeight: "bold",
  textTransform: "uppercase",
  fontSize: 12,
  lineHeight: 1.2,
  "&:hover": { bgcolor: "secondary.dark" },
} as const;

/**
 * Memoized because App re-renders on every fetch-status change while a
 * Pokémon's detail data loads; without this, each of those transitions
 * would re-reconcile the entire ~1000-row list even though Sidebar's own
 * props didn't change.
 */
export const Sidebar = memo(function Sidebar({
  filteredPokemon,
  selectedId,
  variant,
  open,
  onClose,
  searchRef,
  onLeave,
  onNavigate,
}: SidebarProps) {
  const { searchTerm, setSearchTerm, genFilter, setGenFilter, typeFilter, setTypeFilter, types } =
    useFilters();

  const pokemonByGen = useMemo(
    () =>
      GEN_RANGES.map((gen) => ({
        gen,
        pokemon: filteredPokemon.filter((p) => {
          const id = Number.parseInt(pokemonIdFromUrl(p.url));
          return id >= gen.start && id <= gen.end;
        }),
      })).filter((g) => g.pokemon.length > 0),
    [filteredPokemon],
  );

  const navigate = useNavigate();
  const listRef = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const onFocusItem = useCallback((key: string) => setFocusedKey(key), []);

  const setExpanded = (name: string, expanded: boolean) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (expanded) next.delete(name);
      else next.add(name);
      return next;
    });

  /** The headings and rows the arrow keys move through: everything not folded away. */
  const navKeys = useMemo(
    () =>
      new Set(
        pokemonByGen.flatMap(({ gen, pokemon }) => [
          generationKey(gen.name),
          ...(collapsed.has(gen.name)
            ? []
            : pokemon.map((p) => pokemonKey(pokemonIdFromUrl(p.url)))),
        ]),
      ),
    [pokemonByGen, collapsed],
  );
  // The whole list is a single Tab stop: the item last focused, else the
  // selected Pokémon, else the first heading.
  const tabStopKey =
    [focusedKey, selectedId && pokemonKey(selectedId)].find((key) => key && navKeys.has(key)) ??
    navKeys.values().next().value;

  const navItems = () =>
    Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-nav]") ?? []).filter((el) =>
      navKeys.has(el.dataset.nav ?? ""),
    );

  /** Open the first Pokémon the search found, leaving focus on its row. */
  const openFirstMatch = () => {
    const first = pokemonByGen[0];
    if (!searchTerm || !first) return;
    const id = pokemonIdFromUrl(first.pokemon[0].url);
    flushSync(() => setExpanded(first.gen.name, true));
    listRef.current?.querySelector<HTMLElement>(`[data-nav="${pokemonKey(id)}"]`)?.focus();
    void navigate({ to: "/pokemon/$id", params: { id } });
    onNavigate?.();
  };

  const onSearchKeyDown = (event: React.KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      openFirstMatch();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      const items = navItems();
      const firstResult = items.find((el) => el.dataset.nav?.startsWith("pokemon:"));
      (firstResult ?? items[0])?.focus();
    }
  };

  const onListKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    const items = navItems();
    const current = items.indexOf(event.target as HTMLElement);
    items[current + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
  };

  const onSidebarKeyDown = (event: React.KeyboardEvent) => {
    // The filter dropdowns are portals, whose Escape only closes them.
    if (event.key !== "Escape" || !event.currentTarget.contains(event.target as Node)) return;
    event.preventDefault();
    // Keeps the drawer on narrow screens open while there's a search to clear.
    event.stopPropagation();
    if (searchTerm) setSearchTerm("");
    else onLeave?.();
  };

  const content = (
    <Box
      component="aside"
      aria-label="Pokédex sidebar"
      onKeyDown={onSidebarKeyDown}
      sx={{ display: "flex", flexDirection: "column", height: "100%", bgcolor: "primary.main" }}
    >
      <Box
        sx={{
          // Level with the menu bar beside it.
          ...MENU_BAR_SX,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          bgcolor: "primary.dark",
          color: "#fff",
        }}
      >
        <Typography
          variant="h5"
          component="h1"
          sx={{
            fontWeight: 900,
            textTransform: "uppercase",
            letterSpacing: 2,
            textShadow: "2px 2px 0px #000",
          }}
        >
          <HomeLink onClick={onNavigate} />
        </Typography>
      </Box>
      <Box sx={{ p: 2.5, display: "flex", flexDirection: "column", gap: 1.5 }}>
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1 }}>
          <LinkedButtonBase
            to="/game"
            onClick={onNavigate}
            sx={{ ...ACTIVITY_LINK_SX, gridColumn: "1 / -1" }}
          >
            <QuizIcon fontSize="small" />
            Who&apos;s That Pokémon?
          </LinkedButtonBase>
          <LinkedButtonBase to="/memory" sx={ACTIVITY_LINK_SX}>
            <GridViewRoundedIcon fontSize="small" />
            Memory Match
          </LinkedButtonBase>
          <LinkedButtonBase to="/guess-who" onClick={onNavigate} sx={ACTIVITY_LINK_SX}>
            <PersonSearchIcon fontSize="small" />
            Guess Who?
          </LinkedButtonBase>
          <LinkedButtonBase to="/higher-lower" onClick={onNavigate} sx={ACTIVITY_LINK_SX}>
            <SwapVertIcon fontSize="small" />
            Higher or Lower
          </LinkedButtonBase>
          <LinkedButtonBase to="/type-showdown" onClick={onNavigate} sx={ACTIVITY_LINK_SX}>
            <SportsKabaddiIcon fontSize="small" />
            Type Showdown
          </LinkedButtonBase>
        </Box>
        <TextField
          placeholder="Search all generations..."
          aria-label="Search Pokémon"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          onKeyDown={onSearchKeyDown}
          inputRef={searchRef}
          size="small"
          fullWidth
          sx={{ bgcolor: "#fff", borderRadius: 1.5 }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
        <Stack direction="row" spacing={1.25}>
          <FormControl size="small" fullWidth sx={{ bgcolor: "#fff", borderRadius: 1 }}>
            <Select
              value={genFilter}
              onChange={(e) => setGenFilter(e.target.value)}
              inputProps={{ "aria-label": "Filter by generation" }}
            >
              <MenuItem value="all">All Generations</MenuItem>
              {GEN_RANGES.map((g) => (
                <MenuItem key={g.name} value={g.name}>
                  {g.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl size="small" fullWidth sx={{ bgcolor: "#fff", borderRadius: 1 }}>
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              inputProps={{ "aria-label": "Filter by type" }}
            >
              <MenuItem value="all">All Types</MenuItem>
              {types.map((t) => (
                <MenuItem key={t.name} value={t.name}>
                  {pokemonName(t.name)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>
      </Box>
      <Box ref={listRef} onKeyDown={onListKeyDown} sx={{ flex: 1, overflowY: "auto" }}>
        {pokemonByGen.map(({ gen, pokemon }) => (
          <Accordion
            key={gen.name}
            expanded={!collapsed.has(gen.name)}
            onChange={(_, expanded) => setExpanded(gen.name, expanded)}
            disableGutters
            square
            sx={{
              bgcolor: "transparent",
              color: "#fff",
              borderBottom: "1px solid rgba(255,255,255,0.1)",
              "&:before": { display: "none" },
            }}
          >
            <AccordionSummary
              expandIcon={<ExpandMoreIcon sx={{ color: "#fff" }} />}
              data-nav={generationKey(gen.name)}
              tabIndex={tabStopKey === generationKey(gen.name) ? 0 : -1}
              onFocus={() => onFocusItem(generationKey(gen.name))}
              sx={{ bgcolor: "rgba(0,0,0,0.1)", "&:focus-visible": FOCUS_RING_SX }}
            >
              <Box sx={{ display: "flex", justifyContent: "space-between", width: "100%", pr: 1 }}>
                <Typography sx={{ fontWeight: "bold", fontSize: 16, textTransform: "uppercase" }}>
                  {gen.name}
                </Typography>
                <Typography sx={{ fontSize: 12, opacity: 0.8 }}>{pokemon.length}</Typography>
              </Box>
            </AccordionSummary>
            <AccordionDetails sx={{ p: 0 }}>
              <List disablePadding>
                {pokemon.map((p) => {
                  const id = pokemonIdFromUrl(p.url);
                  return (
                    <PokemonRow
                      key={id}
                      id={id}
                      name={p.name}
                      active={selectedId === id}
                      tabStop={tabStopKey === pokemonKey(id)}
                      onFocusItem={onFocusItem}
                      onNavigate={onNavigate}
                    />
                  );
                })}
              </List>
            </AccordionDetails>
          </Accordion>
        ))}
      </Box>
    </Box>
  );

  return (
    <Drawer
      // "persistent" is a docked drawer that can slide away.
      variant={variant === "permanent" ? "persistent" : variant}
      open={open}
      onClose={onClose}
      ModalProps={variant === "temporary" ? { keepMounted: true } : undefined}
      sx={{
        width: variant === "permanent" ? (open ? DRAWER_WIDTH : 0) : undefined,
        transition: "width 0.2s",
        flexShrink: 0,
        "& .MuiDrawer-paper": {
          width: { xs: "85vw", sm: DRAWER_WIDTH },
          maxWidth: DRAWER_WIDTH,
          boxSizing: "border-box",
          borderRight: variant === "permanent" ? "8px solid" : "none",
          borderColor: "primary.dark",
          boxShadow: "5px 0 15px rgba(0,0,0,0.2)",
        },
      }}
    >
      {content}
    </Drawer>
  );
});
