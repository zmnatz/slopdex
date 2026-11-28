import { LinkedButtonBase } from "../utils/linkedComponents";

/** The "Pokédex" title as a link home. It takes its type styling from the heading around it. */
export function HomeLink({ onClick }: { onClick?: () => void }) {
  return (
    <LinkedButtonBase
      to="/"
      // Only the home screen itself is the current page, not every route under "/".
      activeOptions={{ exact: true }}
      onClick={onClick}
      sx={{
        font: "inherit",
        letterSpacing: "inherit",
        textTransform: "inherit",
        borderRadius: 1,
        "&:focus-visible": { outline: "2px solid currentColor", outlineOffset: 2 },
      }}
    >
      Pokédex
    </LinkedButtonBase>
  );
}
