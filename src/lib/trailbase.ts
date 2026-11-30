import { initClient, type Client, type Tokens, type User } from "trailbase";

const TOKENS_KEY = "se-expenses-tokens";

function readTokens(): Tokens | undefined {
  if (typeof localStorage === "undefined") return undefined;
  const raw = localStorage.getItem(TOKENS_KEY);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export function baseUrl(): string {
  // Prod: SPA is served by Trailbase itself → same origin. Dev: point at the Trailbase
  // dev server (`trail run --dev`, permissive CORS); override with VITE_API_URL.
  return (
    (import.meta.env.VITE_API_URL as string | undefined) ??
    (import.meta.env.DEV ? "http://localhost:4000" : "")
  );
}

type AuthListener = (user: User | undefined) => void;
const authListeners = new Set<AuthListener>();

export function subscribeAuth(fn: AuthListener): () => void {
  authListeners.add(fn);
  return () => authListeners.delete(fn);
}

export const client: Client = initClient(baseUrl(), {
  tokens: readTokens(),
  onAuthChange: (c) => {
    if (typeof localStorage !== "undefined") {
      const t = c.tokens();
      if (t) localStorage.setItem(TOKENS_KEY, JSON.stringify(t));
      else localStorage.removeItem(TOKENS_KEY);
    }
    for (const fn of authListeners) fn(c.user());
  },
});

/** Current user's id as used by the Record API (base64url uuid); null when signed out. */
export function userId(): string | null {
  return client.user()?.id ?? null;
}
