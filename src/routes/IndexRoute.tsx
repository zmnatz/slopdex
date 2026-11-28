import GridViewRoundedIcon from "@mui/icons-material/GridViewRounded";
import QuizIcon from "@mui/icons-material/Quiz";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import { LinkedCardActionArea } from "../utils/linkedComponents";

const ACTIVITIES = [
  {
    to: "/memory",
    title: "Memory Match",
    description: "Flip cards two at a time and find every pair as fast as you can.",
    Icon: GridViewRoundedIcon,
    color: "secondary",
  },
  {
    to: "/game",
    title: "Who's That Pokémon?",
    description: "Guess the silhouette from its clues, then flip the card to reveal it.",
    Icon: QuizIcon,
    color: "primary",
  },
] as const;

export function IndexRoute() {
  return (
    <Box
      sx={{
        width: "100%",
        minHeight: "60vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        gap: 4,
      }}
    >
      <Box
        component="nav"
        aria-label="Activities"
        sx={{
          width: "100%",
          maxWidth: 800,
          display: "grid",
          // Side by side when both fit, stacked when they don't.
          gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))",
          gap: 3,
        }}
      >
        {ACTIVITIES.map(({ to, title, description, Icon, color }) => (
          <Card key={to} elevation={4}>
            <LinkedCardActionArea
              to={to}
              sx={{
                height: "100%",
                display: "flex",
                flexDirection: "column",
                alignItems: "stretch",
              }}
            >
              <Box
                sx={{
                  height: 200,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#fff",
                  background: ({ palette }) =>
                    `linear-gradient(135deg, ${palette[color].main}, ${palette[color].dark})`,
                }}
              >
                <Icon sx={{ fontSize: 110 }} />
              </Box>
              <CardContent sx={{ flex: 1, textAlign: "center" }}>
                <Typography variant="h5" component="h2" sx={{ fontWeight: 900, mb: 1 }}>
                  {title}
                </Typography>
                <Typography color="text.secondary">{description}</Typography>
              </CardContent>
            </LinkedCardActionArea>
          </Card>
        ))}
      </Box>
      <Typography sx={{ fontSize: 14, color: "#888" }}>Select a Pokémon to examine</Typography>
    </Box>
  );
}
