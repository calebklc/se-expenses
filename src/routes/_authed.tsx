import { Outlet, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Icon } from "@iconify/react";
import {
  CalendarClock,
  Folder,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Settings,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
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
import { ChangePasswordForm } from "@/components/change-password";
import { useBootstrap } from "@/lib/bootstrap";
import { currencyIcon } from "@/lib/currency";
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
          <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-sm shadow-primary/30">
            <Wallet className="size-4" />
          </span>
          SE Expenses
        </div>
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="flex items-center gap-3 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            activeProps={{
              className:
                "flex items-center gap-3 rounded-md px-2 py-1.5 text-sm bg-primary/10 text-primary font-medium",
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
    <header className="flex h-12 items-center gap-3 border-b px-4">
      <MobileNav />
      <span className="ml-auto flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs font-medium">
        <Icon
          icon={currencyIcon(settings.data?.primary_currency ?? "USD")}
          className="size-3.5 rounded-[2px]"
        />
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

function MobileNav() {
  return (
    <div className="md:hidden">
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-8" />}>
          <Menu className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-44">
          {NAV_ITEMS.map(({ to, label, icon: Ic }) => (
            <DropdownMenuItem key={to} render={<Link to={to} />}>
              <Ic className="size-4" /> {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
