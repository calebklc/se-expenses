import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/entries")({
  component: () => <p className="text-muted-foreground">Entries — coming in a later step.</p>,
});
