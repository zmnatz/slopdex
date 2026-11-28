export interface Shortcut {
  keys: string[];
  action: string;
}

export interface ShortcutSection {
  title: string;
  shortcuts: Shortcut[];
}

export const GENERAL_SHORTCUTS: ShortcutSection = {
  title: "Anywhere",
  shortcuts: [{ keys: ["?"], action: "Show keyboard shortcuts" }],
};

export const SIDEBAR_SHORTCUTS: ShortcutSection = {
  title: "Pokémon list",
  shortcuts: [
    { keys: ["/"], action: "Search" },
    { keys: ["S"], action: "Show or hide the list" },
    { keys: ["↑", "↓"], action: "Move through the results" },
    { keys: ["Enter"], action: "Open a Pokémon, or fold a generation" },
    { keys: ["Esc"], action: "Clear the search, then leave the list" },
  ],
};

export const POKEMON_SHORTCUTS: ShortcutSection = {
  title: "This Pokémon",
  shortcuts: [
    { keys: ["C"], action: "Play the cry" },
    { keys: ["↑", "↓"], action: "Scroll the page (press Esc to leave the list)" },
  ],
};

export const GAME_SHORTCUTS: ShortcutSection = {
  title: "Who's That Pokémon?",
  shortcuts: [
    { keys: ["Space", "Enter"], action: "Reveal, then next Pokémon" },
    { keys: ["F"], action: "Flip to hide or reveal" },
    { keys: ["C"], action: "Replay the cry" },
  ],
};

export const MEMORY_SHORTCUTS: ShortcutSection = {
  title: "Memory Match",
  shortcuts: [
    { keys: ["↑", "↓", "←", "→"], action: "Choose a card" },
    { keys: ["Space", "Enter"], action: "Flip the card" },
  ],
};
