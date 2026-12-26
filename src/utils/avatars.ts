import { drawPokemonIds } from "./drawPokemon";

/** How many Pokémon a player can choose between. */
export const AVATAR_CHOICES = 6;
/** The most players one device can have. */
const LOCAL_PLAYERS = 4;
const STORAGE_KEY = "slopdex.avatars";

/** The Pokémon a player goes by, and the ones they can switch to. */
export interface Avatar {
  chosen: number;
  choices: number[];
}

export function drawAvatars(): Avatar[] {
  const drawn = drawPokemonIds(LOCAL_PLAYERS * AVATAR_CHOICES);
  return Array.from({ length: LOCAL_PLAYERS }, (_, player) => {
    const choices = drawn.slice(player * AVATAR_CHOICES, (player + 1) * AVATAR_CHOICES);
    return { chosen: choices[0], choices };
  });
}

/** This tab's avatars, so reloading doesn't turn a player into someone else. */
export function readAvatars(): Avatar[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null") as Avatar[] | null;
    if (saved?.length === LOCAL_PLAYERS && saved.every((a) => a.chosen && a.choices?.length)) {
      return saved;
    }
  } catch {
    // Unreadable or unavailable storage: draw afresh.
  }
  return drawAvatars();
}

export function saveAvatars(avatars: Avatar[]) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(avatars));
  } catch {
    // Without storage they just aren't remembered.
  }
}

/** Identifies one of the host's own players; a guest goes by its id. */
export const hostPlayerKey = (player: number) => `host-${player}`;

export const MAX_NAME_LENGTH = 16;
const NAMES_KEY = "slopdex.playerNames";

/** How a player appears to everyone. `name` is empty until they set one. */
export interface Profile {
  pokemonId: number;
  name: string;
}

/** The names of the players on this device, kept between visits. */
export function readNames(): string[] {
  let saved: unknown = null;
  try {
    saved = JSON.parse(localStorage.getItem(NAMES_KEY) ?? "null");
  } catch {
    // Unreadable or unavailable storage: nobody is named yet.
  }
  return Array.from({ length: LOCAL_PLAYERS }, (_, player) =>
    cleanName(Array.isArray(saved) ? saved[player] : ""),
  );
}

export function saveNames(names: string[]) {
  try {
    localStorage.setItem(NAMES_KEY, JSON.stringify(names));
  } catch {
    // Without storage they just aren't remembered.
  }
}

/** Names come from other devices too, so nothing about them is assumed. */
export function cleanName(name: unknown): string {
  return typeof name === "string" ? name.slice(0, MAX_NAME_LENGTH) : "";
}
