import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "trailbase";
import { client, subscribeAuth } from "@/lib/trailbase";

const UserContext = createContext<User | null>(null);

export function UserProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() =>
    typeof window === "undefined" ? null : (client.user() ?? null),
  );
  useEffect(() => {
    const sync = () => setUser(client.user() ?? null);
    sync();
    return subscribeAuth(sync);
  }, []);
  return <UserContext.Provider value={user}>{children}</UserContext.Provider>;
}

export function useUser(): User | null {
  return useContext(UserContext);
}
