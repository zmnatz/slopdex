import { useLayoutEffect, useRef, useState } from "react";
import { isControl } from "../utils/keyboard";
import { type Arrangement, type GameState, stepInGrid } from "../utils/memoryGame";
import { useShortcuts } from "./useShortcuts";

const ARROW_STEPS: Record<string, { dx: number; dy: number }> = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
};

/**
 * The Selected card of a Board in play: arrow keys move it, Space or Enter flips
 * it, and the mouse or focus moves it too. It's only marked once a key or the
 * mouse has been used on the cards.
 */
export function useSelectedCard(
  game: GameState | null,
  arrangement: Arrangement | null,
  flip: (index: number) => void,
  /** Whether this device may pick a card now: false during another device's turn. */
  enabled = true,
) {
  const boardRef = useRef<HTMLDivElement>(null);
  /** Index into the Board's cards, so it stays on its card when the Board rotates. */
  const [selected, setSelected] = useState(0);
  const [shown, setShown] = useState(false);
  const playing = game?.phase === "playing";
  const active = playing && enabled;
  const boardId = game?.board.id;

  const focusCard = (index: number) =>
    boardRef.current
      ?.querySelector<HTMLElement>(`[data-card-index="${index}"]`)
      ?.focus({ preventScroll: true });

  const select = (index: number) => {
    setSelected(index);
    setShown(true);
    focusCard(index);
  };

  // Each Board's play begins on its top-left card. A layout effect, so it can't
  // land after, and undo, a selection the player makes as soon as play begins.
  useLayoutEffect(() => {
    if (!playing || !arrangement) return;
    const first = arrangement.order[0];
    setSelected(first);
    // Without taking focus from a control, such as the card size slider.
    if (enabled && document.activeElement === document.body) focusCard(first);
    // Rotating the Board mid-play must not move the selection.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [boardId, playing]);

  useShortcuts((event) => {
    if (!active || !arrangement) return;
    const step = ARROW_STEPS[event.key];
    const flipping = event.key === " " || event.key === "Enter";
    if (!step && !flipping) return;

    const target = event.target as Element;
    const card = target.closest<HTMLElement>("[data-card-index]");
    // Other controls keep Space and Enter; the slider also keeps the arrows.
    if (flipping && !card && isControl(target)) return;
    if (step && target.closest(".MuiSlider-root")) return;
    event.preventDefault();

    const current = card ? Number(card.dataset.cardIndex) : selected;
    // The first press only shows where the selection is.
    if (!shown) return select(current);
    if (step) {
      const position = stepInGrid(arrangement, arrangement.order.indexOf(current), step);
      return select(arrangement.order[position]);
    }
    select(current);
    if (!event.repeat) flip(current);
  });

  return {
    boardRef,
    selected,
    /** The card to mark on screen, if any. */
    marked: active && shown ? selected : null,
    /** The mouse moved onto a card: select and mark it. */
    hover: select,
    /** A card took focus, which moves the selection without marking it. */
    follow: setSelected,
    /** Mark the selection, once the keyboard is in use. */
    show: () => setShown(true),
  };
}
