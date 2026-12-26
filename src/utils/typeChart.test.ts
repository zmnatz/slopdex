import { describe, expect, it } from "vite-plus/test";
import { beats, effectiveness } from "./typeChart";

describe("effectiveness", () => {
  it("multiplies over both of the defender's types", () => {
    expect(effectiveness(["electric"], ["water", "flying"])).toBe(4);
    expect(effectiveness(["electric"], ["water", "ground"])).toBe(0);
    expect(effectiveness(["grass"], ["fire", "flying"])).toBe(0.25);
  });

  it("uses the attacker's better type", () => {
    expect(effectiveness(["normal", "fighting"], ["steel"])).toBe(2);
  });

  it("decides a matchup only when one side hits harder", () => {
    expect(beats(["water"], ["fire"])).toBe(true);
    expect(beats(["fire"], ["water"])).toBe(false);
    expect(beats(["dragon"], ["dragon"])).toBe(false);
  });
});
