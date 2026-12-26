import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { getArtworkUrl, pokemonName } from "../utils/pokemon";
import type { PokemonData } from "../utils/types";
import { TypeBadge } from "./TypeBadge";

/**
 * A small Pokémon with its name: a button when `onClick` is given. Its types are
 * spelled out where the game turns on them; elsewhere the name is bigger instead.
 */
export function PokemonTile({
  pokeData,
  onClick,
  disabled = false,
  ruledOut = false,
  highlight,
  artSize = 96,
  showTypes = false,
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
  showTypes?: boolean;
}) {
  const name = pokemonName(pokeData.name);
  const types = pokeData.types.map((t) => t.type.name);
  const label = `${name}${showTypes ? `, ${types.join(" and ")}` : ""}${ruledOut ? ", ruled out" : ""}`;
  const sx = {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    width: "100%",
    minWidth: 0,
    // The name and types are sized by the width of the tile.
    containerType: "inline-size",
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
      <Typography
        noWrap
        sx={{
          maxWidth: "100%",
          fontWeight: 800,
          fontSize: showTypes ? "clamp(11px, 13cqw, 16px)" : "clamp(13px, 13cqw, 24px)",
        }}
      >
        {name}
      </Typography>
      {showTypes && (
        <Box aria-hidden sx={{ display: "grid", gap: "3px", width: "100%", mt: 0.25 }}>
          {types.map((type) => (
            <TypeBadge key={type} type={type} />
          ))}
        </Box>
      )}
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
