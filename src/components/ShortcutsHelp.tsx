import CloseIcon from "@mui/icons-material/Close";
import KeyboardIcon from "@mui/icons-material/Keyboard";
import Box from "@mui/material/Box";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { useShortcuts } from "../hooks/useShortcuts";
import { MENU_ICON_SX } from "../theme";
import { GENERAL_SHORTCUTS, type ShortcutSection } from "../utils/shortcuts";

function Key({ label }: { label: string }) {
  return (
    <Box
      component="kbd"
      sx={{
        minWidth: 32,
        px: 1,
        py: 0.5,
        textAlign: "center",
        font: "inherit",
        fontWeight: 800,
        bgcolor: "#f5f5f5",
        border: "2px solid #bbb",
        borderBottomWidth: 4,
        borderRadius: 1,
      }}
    >
      {label}
    </Box>
  );
}

/**
 * The keyboard button and the dialog it opens (as does `?`), listing the keys
 * for the current screen followed by the ones that work anywhere.
 */
export function ShortcutsHelp({ sections }: { sections: ShortcutSection[] }) {
  const [open, setOpen] = useState(false);
  useShortcuts((event) => {
    if (event.key !== "?") return;
    event.preventDefault();
    setOpen(true);
  });

  return (
    <>
      <IconButton
        aria-label="Keyboard shortcuts"
        title="Keyboard shortcuts (?)"
        color="inherit"
        sx={MENU_ICON_SX}
        onClick={() => setOpen(true)}
      >
        <KeyboardIcon />
      </IconButton>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle
          sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}
        >
          Keyboard shortcuts
          <IconButton aria-label="Close" onClick={() => setOpen(false)} size="small">
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {[...sections, GENERAL_SHORTCUTS].map((section) => (
            <Box key={section.title} component="section" sx={{ "& + &": { mt: 3 } }}>
              <Typography component="h3" sx={{ fontWeight: 900, mb: 1 }}>
                {section.title}
              </Typography>
              <Box
                component="dl"
                sx={{
                  display: "grid",
                  gridTemplateColumns: "auto 1fr",
                  alignItems: "center",
                  columnGap: 2,
                  rowGap: 1,
                  m: 0,
                }}
              >
                {section.shortcuts.map(({ keys, action }) => (
                  <Box key={action} sx={{ display: "contents" }}>
                    <Box component="dt" sx={{ display: "flex", gap: 0.5 }}>
                      {keys.map((key) => (
                        <Key key={key} label={key} />
                      ))}
                    </Box>
                    <Box component="dd" sx={{ m: 0 }}>
                      {action}
                    </Box>
                  </Box>
                ))}
              </Box>
            </Box>
          ))}
        </DialogContent>
      </Dialog>
    </>
  );
}
