import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import { memo } from "react";
import { PokeBall } from "./PokeBall";

const FACE_SX = {
  position: "absolute",
  inset: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  borderRadius: "inherit",
  backfaceVisibility: "hidden",
  WebkitBackfaceVisibility: "hidden",
} as const;

/** A square Memory Match card: a Poké Ball back and an artwork-only front. */
export const MemoryCard = memo(function MemoryCard({
  position,
  name,
  artworkSrc,
  side,
  faceUp,
  matched,
  matchColor,
  disabled,
  selected,
  selectColor,
  tabStop,
  index,
  onFlip,
  onHover,
  onFocusCard,
}: {
  position: number;
  name: string;
  artworkSrc: string;
  side: number;
  faceUp: boolean;
  matched: boolean;
  /** Outline color of a matched card; identifies who matched it in multiplayer. */
  matchColor: string;
  /** The Board isn't in play. A matched card stays focusable, so isn't disabled. */
  disabled: boolean;
  /** Marked as the card that would be flipped next. */
  selected: boolean;
  selectColor: string;
  /** Whether this card is the one that Tab reaches on the Board. */
  tabStop: boolean;
  index: number;
  onFlip: (index: number) => void;
  /** Called when the mouse moves over this card. */
  onHover: (index: number) => void;
  onFocusCard: (index: number) => void;
}) {
  const state = matched ? `${name}, matched` : faceUp ? name : "face down";
  return (
    <ButtonBase
      disableRipple
      disabled={disabled}
      aria-disabled={disabled || matched}
      tabIndex={tabStop ? 0 : -1}
      onClick={() => onFlip(index)}
      onFocus={() => onFocusCard(index)}
      onPointerMove={(event) => {
        if (event.pointerType !== "touch" && !disabled) onHover(index);
      }}
      // Space flips on key down; this stops it also clicking the card on key up.
      onKeyUp={(event) => event.key === " " && event.preventDefault()}
      data-card-index={index}
      data-selected={selected || undefined}
      aria-label={`Card ${position}, ${state}`}
      data-testid="memory-card"
      sx={{
        display: "block",
        width: side,
        height: side,
        borderRadius: `${Math.round(side * 0.12)}px`,
        perspective: `${side * 5}px`,
        cursor: matched ? "default" : "pointer",
        // The selected card shows where the keyboard is, so there's no other focus ring.
        outline: selected ? `5px solid ${selectColor}` : "none",
        outlineOffset: 2,
        transform: selected ? "translateY(-4px) scale(1.06)" : "none",
        boxShadow: selected ? "0 10px 20px rgba(0,0,0,0.35)" : "none",
        transition: "transform 0.12s, box-shadow 0.12s",
        "@media (prefers-reduced-motion: reduce)": { transition: "none" },
      }}
    >
      <Box
        sx={{
          position: "relative",
          width: "100%",
          height: "100%",
          borderRadius: "inherit",
          transformStyle: "preserve-3d",
          WebkitTransformStyle: "preserve-3d",
          transition: "transform 0.4s cubic-bezier(0.4, 0.2, 0.2, 1)",
          transform: faceUp ? "rotateY(180deg)" : "rotateY(0deg)",
        }}
      >
        <Box sx={{ ...FACE_SX, bgcolor: "#1c1c2e", boxShadow: 2 }}>
          <PokeBall size={side * 0.6} />
        </Box>
        <Box
          sx={{
            ...FACE_SX,
            transform: "rotateY(180deg)",
            bgcolor: matched ? `${matchColor}22` : "#fff",
            boxShadow: matched ? `0 0 0 4px ${matchColor}` : 2,
          }}
        >
          <Box
            component="img"
            src={artworkSrc}
            alt=""
            draggable={false}
            sx={{ width: "88%", height: "88%", objectFit: "contain", opacity: matched ? 0.85 : 1 }}
          />
        </Box>
      </Box>
    </ButtonBase>
  );
});
