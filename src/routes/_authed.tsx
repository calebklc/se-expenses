import { Outlet, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  CalendarClock,
  Folder,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Receipt,
  Settings,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { FetchError } from "trailbase";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Link } from "@tanstack/react-router";
import { UserProvider, useUser } from "@/components/auth-provider";
import { useBootstrap } from "@/lib/bootstrap";
import { useSettings } from "@/lib/queries";
import { client } from "@/lib/trailbase";

export const Route = createFileRoute("/_authed")({
  beforeLoad: () => {
    if (typeof document !== "undefined" && !client.user()) {
      throw redirect({ to: "/login" });
    }
  },
  component: AuthedLayout,
});

type NavPath = "/dashboard" | "/projects" | "/entries" | "/recurring" | "/settings";

const NAV_ITEMS: { to: NavPath; label: string; icon: LucideIcon }[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/projects", label: "Projects", icon: Folder },
  { to: "/entries", label: "Entries", icon: Receipt },
  { to: "/recurring", label: "Recurring", icon: CalendarClock },
  { to: "/settings", label: "Settings", icon: Settings },
];

function AuthedLayout() {
  return (
    <UserProvider>
      <TooltipProvider>
        <Shell />
      </TooltipProvider>
    </UserProvider>
  );
}

function Shell() {
  useBootstrap();
  return (
    <div className="flex min-h-svh">
      <aside className="hidden w-52 flex-col gap-1 border-r bg-sidebar p-3 md:flex">
        <div className="mb-2 flex items-center gap-2 px-2 py-1 font-medium">
          <Wallet className="size-5 text-primary" />
          SE Expenses
        </div>
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="flex items-center gap-3 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            activeProps={{
              className:
                "flex items-center gap-3 rounded-md px-2 py-1.5 text-sm bg-accent text-accent-foreground font-medium",
            }}
            activeOptions={{ exact: false }}
          >
            <Icon className="size-4" />
            {label}
          </Link>
        ))}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="min-w-0 flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function TopBar() {
  const user = useUser();
  const settings = useSettings();
  const navigate = useNavigate();
  const [pwOpen, setPwOpen] = useState(false);

  async function logout() {
    await client.logout();
    navigate({ to: "/login", replace: true });
  }

  return (
    <header className="flex h-12 items-center justify-end gap-3 border-b px-4">
      <span className="rounded-md bg-muted px-2 py-1 text-xs font-medium">
        {settings.data?.primary_currency ?? "USD"}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="gap-2" />}>
          <span className="max-w-32 truncate">{user?.username ?? user?.id ?? "?"}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setPwOpen(true)}>
            <KeyRound className="size-4" /> Change password
          </DropdownMenuItem>
          <Separator />
          <DropdownMenuItem onSelect={logout}>
            <LogOut className="size-4" /> Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={pwOpen} onOpenChange={setPwOpen}>
        <DialogContent>
          <ChangePasswordForm onDone={() => setPwOpen(false)} />
        </DialogContent>
      </Dialog>
    </header>
  );
}

function ChangePasswordForm({ onDone }: { onDone: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await client.fetch("/api/auth/v1/change_password", {
        method: "POST",
        body: JSON.stringify({ current_password: current, new_password: next }),
      });
      onDone();
    } catch (err) {
      setError(err instanceof FetchError ? err.msg : String(err));
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>Change password</DialogTitle>
      </DialogHeader>
      <div className="grid gap-4 py-4">
        <div className="grid gap-2">
          <Label htmlFor="cur">Current password</Label>
          <Input
            id="cur"
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            required
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="new">New password</Label>
          <Input
            id="new"
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            required
          />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
      <DialogFooter>
        <Button type="submit" disabled={busy}>
          {busy ? "Changing…" : "Change password"}
        </Button>
      </DialogFooter>
    </form>
  );
}
