import { describe, expect, it } from "vite-plus/test";
import { drawRoomCode, ROOM_POKEMON } from "./roomCode";

describe("room codes", () => {
  it("offers 12 different Pokémon, Eevee and Mudkip among them", () => {
    expect(new Set(ROOM_POKEMON.map((p) => p.id)).size).toBe(12);
    const names = ROOM_POKEMON.map((p) => p.name);
    expect(names).toContain("eevee");
    expect(names).toContain("mudkip");
  });

  it("draws three different Pokémon from the group", () => {
    const ids: number[] = ROOM_POKEMON.map((p) => p.id);
    for (let i = 0; i < 50; i++) {
      const code = drawRoomCode();
      expect(new Set(code).size).toBe(3);
      expect(code.every((id) => ids.includes(id))).toBe(true);
    }
  });
});
