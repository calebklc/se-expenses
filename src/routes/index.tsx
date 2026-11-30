import { createFileRoute, redirect } from "@tanstack/react-router";
import { client } from "@/lib/trailbase";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    if (typeof window !== "undefined") {
      throw redirect({ to: client.user() ? "/dashboard" : "/login" });
    }
  },
});
