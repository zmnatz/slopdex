import { shuffle } from "./shuffle";

/**
 * The Pokémon a room code is picked from. Every device must show the same group
 * in the same order, since a joining device can't ask the host before connecting.
 */
export const ROOM_POKEMON = [
  { id: 1, name: "bulbasaur" },
  { id: 4, name: "charmander" },
  { id: 7, name: "squirtle" },
  { id: 25, name: "pikachu" },
  { id: 39, name: "jigglypuff" },
  { id: 54, name: "psyduck" },
  { id: 94, name: "gengar" },
  { id: 129, name: "magikarp" },
  { id: 133, name: "eevee" },
  { id: 143, name: "snorlax" },
  { id: 175, name: "togepi" },
  { id: 258, name: "mudkip" },
] as const;

export const CODE_LENGTH = 3;

/** Ids of CODE_LENGTH different ROOM_POKEMON; their order matters. */
export type RoomCode = readonly number[];

export function drawRoomCode(): RoomCode {
  return shuffle(ROOM_POKEMON.map((p) => p.id)).slice(0, CODE_LENGTH);
}

export function roomPokemonName(id: number): string {
  return ROOM_POKEMON.find((p) => p.id === id)?.name ?? "";
}
