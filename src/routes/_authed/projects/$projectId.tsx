import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/projects/$projectId")({
  component: () => <p className="text-muted-foreground">Project — coming in a later step.</p>,
});
