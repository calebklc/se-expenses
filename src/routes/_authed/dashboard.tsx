import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/dashboard")({
  component: () => <p className="text-muted-foreground">Dashboard — coming in a later step.</p>,
});
