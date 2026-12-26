import ReplayRoundedIcon from "@mui/icons-material/ReplayRounded";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import { useEffect, useRef, useState } from "react";
import { useCryShortcut } from "../hooks/useCryShortcut";
import { useShortcuts } from "../hooks/useShortcuts";
import { isControl, isTypingTarget } from "../utils/keyboard";
import type { PokemonData, SpeciesData } from "../utils/types";
import { PokeBall } from "./PokeBall";
import { PokemonCard } from "./PokemonCard";

/**
 * Keep the keyboard on the card: it takes focus when it appears, and takes it
 * back after a mouse click, so a clicked button doesn't capture Space and Enter.
 * Controls reached with Tab keep focus.
 */
function useCardFocus(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const takeFocus = () => {
      const active = document.activeElement;
      // Typing, dialogs, dropdowns and the narrow-screen drawer keep focus.
      if (isTypingTarget(active) || active?.closest(".MuiModal-root")) return;
      ref.current?.focus({ preventScroll: true });
    };
    takeFocus();

    let pending: ReturnType<typeof setTimeout>;
    const onClick = (event: MouseEvent) => {
      // A click made with the keyboard has no click count.
      if (event.detail === 0) return;
      // Deferred until anything the click opens or closes has moved focus.
      pending = setTimeout(takeFocus);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      clearTimeout(pending);
      document.removeEventListener("click", onClick, true);
    };
  }, [ref]);
}

/**
 * The Who's That Pokémon? card. Wraps `PokemonCard` in a full-card flip shell
 * for round transitions. `masked` controls the identity flip (silhouette vs real).
 */
export function GameIdentityCard({
  pokemonId,
  pokeData,
  speciesData,
  flipping = false,
  artworkSrc,
  revealed: controlledRevealed,
  onRevealedChange,
  onNext,
}: {
  pokemonId: number;
  pokeData: PokemonData;
  speciesData: SpeciesData;
  flipping?: boolean;
  artworkSrc?: string;
  /** Set, with `onRevealedChange`, when several devices share the card. */
  revealed?: boolean;
  onRevealedChange?: (revealed: boolean) => void;
  onNext: () => void;
}) {
  const [ownRevealed, setOwnRevealed] = useState(false);
  const revealed = controlledRevealed ?? ownRevealed;
  const setRevealed = onRevealedChange ?? setOwnRevealed;
  const masked = !revealed;
  const prevId = useRef(pokemonId);
  useEffect(() => {
    if (prevId.current !== pokemonId) {
      prevId.current = pokemonId;
      setOwnRevealed(false);
    }
  }, [pokemonId]);

  const cardRef = useRef<HTMLDivElement>(null);
  useCardFocus(cardRef);
  useCryShortcut(pokeData);

  /** Reveal the Pokémon, or move on once it's revealed. */
  const advance = () => {
    if (flipping) return;
    if (masked) setRevealed(true);
    else onNext();
  };

  useShortcuts((event) => {
    if (event.key === " " || event.key === "Enter") {
      const { target } = event;
      if (isControl(target)) return;
      if (target instanceof Element && target.closest(".MuiDrawer-modal")) return;
      event.preventDefault();
      if (event.repeat) return;
      cardRef.current?.focus();
      cardRef.current?.scrollIntoView?.({ block: "nearest" });
      advance();
    } else if (event.key.toLowerCase() === "f" && !event.repeat && !flipping) {
      setRevealed(!revealed);
    }
  });

  const flipAction = (
    <IconButton
      aria-label="Flip"
      color="primary"
      onClick={(event) => {
        event.stopPropagation();
        setRevealed(!revealed);
      }}
      size="small"
    >
      <ReplayRoundedIcon fontSize="small" />
    </IconButton>
  );

  return (
    <Box
      ref={cardRef}
      data-testid="flip-card"
      data-content-focus
      data-masked={masked}
      tabIndex={0}
      role="group"
      aria-label="Mystery card: press Space or Enter to continue"
      sx={{
        width: "100%",
        mb: 3,
        perspective: "1000px",
        WebkitPerspective: "1000px",
        cursor: flipping ? "default" : "pointer",
        borderRadius: "30px",
        outline: "none",
        "&:focus-visible": { outline: "4px solid", outlineColor: "secondary.main" },
      }}
      onClick={advance}
    >
      <Box
        sx={{
          position: "relative",
          transformStyle: "preserve-3d",
          WebkitTransformStyle: "preserve-3d",
          transition: "transform 0.6s cubic-bezier(0.4, 0.2, 0.2, 1)",
          WebkitTransition: "transform 0.6s cubic-bezier(0.4, 0.2, 0.2, 1)",
          transform: flipping ? "rotateY(180deg)" : "rotateY(0deg)",
          WebkitTransform: flipping ? "rotateY(180deg)" : "rotateY(0deg)",
          pointerEvents: flipping ? "none" : "auto",
        }}
      >
        <Box
          sx={{
            backfaceVisibility: "hidden",
            WebkitBackfaceVisibility: "hidden",
            WebkitTransform: "translateZ(0)",
            transform: "translateZ(0)",
            visibility: flipping ? "hidden" : "visible",
            WebkitVisibility: flipping ? "hidden" : "visible",
            transition: "visibility 0s linear 0.3s, -webkit-visibility 0s linear 0.3s",
          }}
        >
          <PokemonCard
            pokeData={pokeData}
            speciesData={speciesData}
            action={flipAction}
            masked={masked}
            artworkSrc={artworkSrc}
          />
        </Box>

        <Box
          aria-hidden={!flipping}
          sx={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 2,
            bgcolor: "#1c1c2e",
            borderRadius: "30px",
            backfaceVisibility: "hidden",
            WebkitBackfaceVisibility: "hidden",
            WebkitTransform: "rotateY(180deg) translateZ(0)",
            transform: "rotateY(180deg) translateZ(0)",
            zIndex: flipping ? 2 : 0,
            visibility: flipping ? "visible" : "hidden",
            WebkitVisibility: flipping ? "visible" : "hidden",
            transition: "visibility 0s linear 0.3s, -webkit-visibility 0s linear 0.3s",
          }}
        >
          <PokeBall />
          <Box
            component="span"
            sx={{ color: "#fff", fontWeight: 800, letterSpacing: 1, textTransform: "uppercase" }}
          >
            Who&apos;s That Pokémon?
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
