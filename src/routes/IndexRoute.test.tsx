import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { renderWithRouter } from "../test-utils/renderWithRouter";
import { IndexRoute } from "./IndexRoute";

describe("IndexRoute", () => {
  it.each([
    { title: "Memory Match", href: "/memory" },
    { title: "Who's That Pokémon?", href: "/game" },
  ])("shows a $title card that links to $href", async ({ title, href }) => {
    await renderWithRouter(<IndexRoute />);
    const heading = screen.getByRole("heading", { name: title });
    const card = screen.getByRole("link", { name: (name) => name.startsWith(title) });
    expect(card.getAttribute("href")).toBe(href);
    expect(within(card).getByRole("heading")).toBe(heading);
  });
});
