import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { TYPE_COLORS, TYPE_ICONS } from "../utils/constants";
import { getArtworkUrl, pokemonName } from "../utils/pokemon";
import type { PokemonData } from "../utils/types";

/** A small Pokémon with its name and types: a button when `onClick` is given. */
export function PokemonTile({
  pokeData,
  onClick,
  disabled = false,
  ruledOut = false,
  highlight,
  artSize = 96,
}: {
  pokeData: PokemonData;
  onClick?: () => void;
  disabled?: boolean;
  /** Greyed out, but still there to bring back. */
  ruledOut?: boolean;
  /** Outline color, to pick this one out. */
  highlight?: string;
  /** The most the artwork may grow to, in pixels. */
  artSize?: number;
}) {
  const name = pokemonName(pokeData.name);
  const types = pokeData.types.map((t) => t.type.name);
  const label = `${name}, ${types.join(" and ")}${ruledOut ? ", ruled out" : ""}`;
  const sx = {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    width: "100%",
    minWidth: 0,
    p: 0.5,
    borderRadius: 2,
    bgcolor: "#fff",
    boxShadow: 1,
    border: "3px solid",
    borderColor: highlight ?? "transparent",
    opacity: ruledOut ? 0.25 : 1,
    filter: ruledOut ? "grayscale(1)" : "none",
    transition: "opacity 0.2s",
    "&:focus-visible": { outline: "3px solid #1c1c2e", outlineOffset: 2 },
  } as const;
  const face = (
    <>
      <Box
        component="img"
        src={getArtworkUrl(pokeData)}
        alt=""
        draggable={false}
        sx={{ width: "100%", maxWidth: artSize, aspectRatio: "1", objectFit: "contain" }}
      />
      <Typography noWrap sx={{ maxWidth: "100%", fontWeight: 800, fontSize: { xs: 11, sm: 13 } }}>
        {name}
      </Typography>
      <Box aria-hidden sx={{ display: "flex", gap: 0.5, fontSize: 12 }}>
        {types.map((type) => (
          <Box
            key={type}
            component="span"
            title={type}
            sx={{ bgcolor: TYPE_COLORS[type], borderRadius: 1, px: 0.5 }}
          >
            {TYPE_ICONS[type]}
          </Box>
        ))}
      </Box>
    </>
  );
  return onClick ? (
    <ButtonBase
      aria-label={label}
      aria-pressed={ruledOut || highlight !== undefined}
      disabled={disabled}
      onClick={onClick}
      sx={sx}
    >
      {face}
    </ButtonBase>
  ) : (
    <Box role="img" aria-label={label} sx={sx}>
      {face}
    </Box>
  );
}
