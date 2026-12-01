import { FetchError } from "trailbase";

const STATUS_MSG: Record<number, string> = {
  400: "That request wasn't accepted — please check the fields.",
  401: "Your session expired — please sign in again.",
  403: "You don't have permission to do that.",
  404: "Couldn't find that data — refresh and try again.",
  409: "That row conflicts with existing data.",
  429: "Too many requests — wait a moment and retry.",
};

/** Turn raw FetchError/TypeError into a short, human, actionable message. */
export function humanError(
  err: unknown,
  fallback = "Something went wrong — please try again.",
): string {
  if (err instanceof FetchError) {
    if (STATUS_MSG[err.status]) return STATUS_MSG[err.status]!;
    if (err.msg && err.msg.length < 120 && !err.msg.startsWith("{") && !err.msg.startsWith("Json"))
      return err.msg;
    return `The server rejected that (HTTP ${err.status}) — please try again.`;
  }
  if (err instanceof TypeError && /fetch|network|load/i.test(err.message)) {
    return "Can't reach the server — check your connection or try again in a moment.";
  }
  return fallback;
}

/** Login/register variant: 401 means bad credentials, not an expired session. */
export function humanAuthError(err: unknown): string {
  if (err instanceof FetchError && err.status === 401) return "Incorrect username or password.";
  if (err instanceof FetchError && err.msg && err.msg.length < 120 && !err.msg.startsWith("{"))
    return err.msg;
  return humanError(err, "Sign-in failed — please try again.");
}
