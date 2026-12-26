import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";

/** The page around a game that needs more than one device. */
export function MultiDeviceGame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box sx={{ width: "100%", maxWidth: 900, display: "flex", flexDirection: "column", gap: 2 }}>
      <Typography
        variant="h5"
        component="h2"
        sx={{ fontWeight: 900, textTransform: "uppercase", color: "primary.dark" }}
      >
        {title}
      </Typography>
      {children}
    </Box>
  );
}

export function GamePanel({ children }: { children: React.ReactNode }) {
  return (
    <Paper
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 2,
        p: 3,
        borderRadius: 3,
        textAlign: "center",
      }}
    >
      {children}
    </Paper>
  );
}

/** Shown until every Pokémon in play has loaded. */
export function LoadingPokemon({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  return (
    <GamePanel>
      {failed ? (
        <>
          <Typography>Couldn&apos;t load the Pokémon</Typography>
          <Button variant="outlined" color="secondary" onClick={onRetry}>
            Try again
          </Button>
        </>
      ) : (
        <>
          <CircularProgress />
          <Typography>Dealing Pokémon...</Typography>
        </>
      )}
    </GamePanel>
  );
}
