/** Input types that don't take typed characters, so shortcuts still work on them. */
const NON_TEXT_INPUTS = new Set(["button", "checkbox", "radio", "range", "reset", "submit"]);

const CONTROLS = [
  "a[href]",
  "button",
  "input",
  "select",
  "textarea",
  '[role="button"]',
  '[role="combobox"]',
  '[role="slider"]',
].join(",");

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.tagName === "TEXTAREA") return true;
  return target instanceof HTMLInputElement && !NON_TEXT_INPUTS.has(target.type);
}

/** Whether `target` is a control that handles Space and Enter (and maybe arrows) itself. */
export function isControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(CONTROLS) !== null;
}

/** Inside an open dialog or dropdown. The sidebar's drawer on narrow screens doesn't count. */
function isInPopup(target: EventTarget | null): boolean {
  return (
    target instanceof Element && target.closest(".MuiModal-root:not(.MuiDrawer-modal)") !== null
  );
}

/**
 * Whether a key press may act as an app shortcut: no Ctrl, Cmd or Alt (those
 * belong to the browser), not typing, and not in a dialog or dropdown.
 */
export function isShortcut(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return false;
  return !isTypingTarget(event.target) && !isInPopup(event.target);
}

/**
 * Focus the page content: whatever the page marks with `data-content-focus`,
 * else the scrolling main area, so the arrow keys scroll it.
 */
export function focusContent() {
  const element =
    document.querySelector<HTMLElement>("[data-content-focus]") ?? document.querySelector("main");
  element?.focus({ preventScroll: true });
}
