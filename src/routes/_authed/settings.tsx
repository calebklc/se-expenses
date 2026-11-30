import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/settings")({
  component: () => <p className="text-muted-foreground">Settings — coming in a later step.</p>,
});
