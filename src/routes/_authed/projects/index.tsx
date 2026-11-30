import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/projects/")({
  component: () => <p className="text-muted-foreground">Projects — coming in a later step.</p>,
});
