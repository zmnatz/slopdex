import Box from "@mui/material/Box";
import { TYPE_COLORS, TYPE_ICONS } from "../utils/constants";

/**
 * A type's name on its color. Sized by the nearest container, so it stays
 * readable on a small tile; the icon joins it where there's room.
 */
export function TypeBadge({ type }: { type: string }) {
  const color = TYPE_COLORS[type] ?? "#999999";
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 0.5,
        px: 0.5,
        borderRadius: 1,
        bgcolor: color,
        color: (theme) => theme.palette.getContrastText(color),
        fontWeight: 900,
        fontSize: "clamp(10.5px, 13cqw, 16px)",
        lineHeight: 1.8,
        textTransform: "capitalize",
        whiteSpace: "nowrap",
      }}
    >
      <Box
        component="span"
        aria-hidden
        sx={{ display: "none", "@container (min-width: 96px)": { display: "inline" } }}
      >
        {TYPE_ICONS[type]}
      </Box>
      {type}
    </Box>
  );
}
