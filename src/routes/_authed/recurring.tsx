import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/recurring")({
  component: () => <p className="text-muted-foreground">Recurring — coming in a later step.</p>,
});
