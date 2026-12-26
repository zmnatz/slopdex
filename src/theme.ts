import { createTheme } from "@mui/material/styles";

export const DRAWER_WIDTH = 380;

/** The menu bar's height on every screen, below any notch. */
export const MENU_BAR_HEIGHT = 56;
export const MENU_BAR_SX = {
  boxSizing: "border-box",
  minHeight: `calc(${MENU_BAR_HEIGHT}px + env(safe-area-inset-top))`,
  pt: "env(safe-area-inset-top)",
} as const;
/** Every icon button in the menu bar is the same size. */
export const MENU_ICON_SX = { width: 40, height: 40, p: 1, flexShrink: 0 } as const;

export const theme = createTheme({
  palette: {
    primary: {
      main: "#dc0a2d",
      dark: "#8b0000",
      contrastText: "#ffffff",
    },
    secondary: {
      main: "#2ca0dc",
      contrastText: "#ffffff",
    },
    background: {
      default: "#eef2f3",
      paper: "#ffffff",
    },
    text: {
      primary: "#333333",
      secondary: "#666666",
    },
  },
  shape: {
    borderRadius: 12,
  },
  typography: {
    fontFamily:
      "'Nunito', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  },
});
