import { useEffect, useLayoutEffect, useRef } from "react";
import { isShortcut } from "../utils/keyboard";

/** Call `onShortcut` for every key press, anywhere on the page, that may act as a shortcut. */
export function useShortcuts(onShortcut: (event: KeyboardEvent) => void) {
  const latest = useRef(onShortcut);
  useLayoutEffect(() => {
    latest.current = onShortcut;
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (isShortcut(event)) latest.current(event);
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
