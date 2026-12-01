import { Link, createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, FolderPlus } from "lucide-react";
import { Icon } from "@iconify/react";
import { Bar, BarChart, Pie, PieChart, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectIcon, SignalIcon, StatusBadge } from "@/components/signal-badge";
import { iconTone } from "@/lib/icon-color";
import { formatMoney } from "@/lib/money";
import { budgetState, computeDashboard, signal } from "@/lib/pnl";
import { useCategories, useLedger } from "@/lib/queries";
import { UNASSIGNED } from "@/lib/presets";

export const Route = createFileRoute("/_authed/dashboard")({
  component: DashboardPage,
  head: () => ({ meta: [{ title: "Dashboard · SE Expenses" }] }),
});

const PIE_COLORS = [
  "oklch(0.646 0.222 41.116)",
  "oklch(0.6 0.118 184.704)",
  "oklch(0.556 0.24 302.321)",
  "oklch(0.769 0.188 70.08)",
  "oklch(0.627 0.194 149.214)",
  "oklch(0.398 0.135 25.536)",
];

const barConfig: ChartConfig = {
  income: { label: "Income", color: "oklch(0.72 0.15 155)" },
  expense: { label: "Expense", color: "oklch(0.62 0.21 27)" },
};

const NET_TONE = {
  profitable: "border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 to-transparent",
  unprofitable: "border-red-500/30 bg-gradient-to-br from-red-500/10 to-transparent",
  "break-even": "",
} as const;

const NET_TEXT = {
  profitable: "text-emerald-600 dark:text-emerald-400",
  unprofitable: "text-red-600 dark:text-red-400",
  "break-even": "text-foreground",
} as const;

function DashboardPage() {
  const ledger = useLedger();
  const categories = useCategories();

  if (ledger.loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="grid gap-4 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  const projects = ledger.projects.data ?? [];
  const entries = ledger.entries.data ?? [];
  const splits = ledger.splits.data ?? [];
  const dash = computeDashboard(entries, splits, projects, ledger.rates.data ?? {}, ledger.primary);
  const primary = ledger.primary;

  if (projects.length === 0) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-24 text-center">
        <FolderPlus className="size-12 text-muted-foreground" />
        <h1 className="text-2xl font-semibold">Welcome to SE Expenses</h1>
        <p className="text-muted-foreground">
          Track expenses and income per project, and see which side projects actually pay off.
        </p>
        <Button render={<Link to="/projects" />}>
          <FolderPlus className="size-4" /> Create your first project
        </Button>
      </div>
    );
  }

  const netSig = signal(dash.net);

  const catName = new Map((categories.data ?? []).map((c) => [c.id, c.name]));
  const catIcon = new Map((categories.data ?? []).map((c) => [c.id, c.icon]));
  const catData = Object.entries(dash.byCategory)
    .map(([id, v]) => ({
      id,
      name: id === UNASSIGNED ? "Uncategorized" : (catName.get(id) ?? "—"),
      value: Math.abs(v),
    }))
    .filter((c) => c.value > 0.005)
    .sort((a, b) => b.value - a.value);

  const months = Object.entries(dash.byMonth)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([month, v]) => ({ month, income: v.income, expense: v.expense }));

  // Projects with inline net bars (replaces the old duplicate chart + list pair).
  const projectRows = projects
    .map((p) => ({
      p,
      net: dash.byProject.get(p.id)?.net ?? 0,
      over: budgetState(p, dash.byProject.get(p.id)) === "over",
    }))
    .sort((a, b) => b.net - a.net);
  const maxAbs = Math.max(1, ...projectRows.map((r) => Math.abs(r.net)));

  // entry id → project names by share, for the recent-entries subline
  const prjName = new Map(projects.map((p) => [p.id, p.name]));
  const entryProjects = new Map<string, { name: string; weight: number }[]>();
  for (const s of splits) {
    const list = entryProjects.get(s.entry) ?? [];
    const name = prjName.get(s.project);
    if (name) entryProjects.set(s.entry, [...list, { name, weight: s.weight }]);
  }

  const recent = entries.slice(0, 8);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="text-sm text-muted-foreground">All time · amounts in {primary}</p>
      </div>

      {/* Net first — it is the answer this app exists to give. */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className={NET_TONE[netSig]}>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">Net</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className={`font-mono text-2xl font-semibold ${NET_TEXT[netSig]}`}>
              {formatMoney(dash.net, primary)}
            </div>
            <div className={`flex items-center gap-1.5 text-xs font-medium ${NET_TEXT[netSig]}`}>
              <SignalIcon net={dash.net} className="size-3.5" />
              {netSig === "profitable"
                ? "Profitable — keep going"
                : netSig === "unprofitable"
                  ? "Unprofitable — reconsider"
                  : "Break-even so far"}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total income
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-semibold">
            {formatMoney(dash.income, primary)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total expenses
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-semibold">
            {formatMoney(dash.expense, primary)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Active projects
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-semibold">
            {dash.activeProjects}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Monthly income vs expense</CardTitle>
          </CardHeader>
          <CardContent>
            {months.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">No entries yet.</p>
            ) : (
              <ChartContainer config={barConfig} className="h-60 w-full">
                <BarChart data={months}>
                  <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={60}
                    tickFormatter={(v) => String(v)}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar dataKey="income" fill="var(--color-income)" radius={2} />
                  <Bar dataKey="expense" fill="var(--color-expense)" radius={2} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Spend by category</CardTitle>
          </CardHeader>
          <CardContent>
            {catData.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Nothing categorized yet.
              </p>
            ) : (
              <>
                <div className="relative">
                  <ChartContainer config={{}} className="h-44 w-full">
                    <PieChart>
                      <ChartTooltip content={<ChartTooltipContent nameKey="name" hideLabel />} />
                      <Pie
                        data={catData.map((c, i) => ({
                          ...c,
                          fill: PIE_COLORS[i % PIE_COLORS.length],
                        }))}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        paddingAngle={2}
                        strokeWidth={0}
                      />
                    </PieChart>
                  </ChartContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                      Expenses
                    </span>
                    <span className="font-mono text-sm font-semibold">
                      {formatMoney(dash.expense, primary)}
                    </span>
                  </div>
                </div>
                <div className="mt-3 grid gap-1.5">
                  {catData.slice(0, 3).map((c, i) => (
                    <div key={c.id} className="flex items-center gap-2 text-xs">
                      <span
                        className="size-2.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                      />
                      <span className="flex-1 truncate">{c.name}</span>
                      <span className="font-mono">{formatMoney(c.value, primary)}</span>
                    </div>
                  ))}
                  {catData.length > 3 && (
                    <p className="text-xs text-muted-foreground">
                      +{catData.length - 3} more categories
                    </p>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Projects</CardTitle>
          <Button render={<Link to="/projects" />} variant="ghost" size="sm" className="text-xs">
            All projects <ArrowRight className="size-3.5" />
          </Button>
        </CardHeader>
        <CardContent className="space-y-1">
          {projectRows.map(({ p, net, over }) => (
            <Link
              key={p.id}
              to="/projects/$projectId"
              params={{ projectId: p.id }}
              className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-accent"
            >
              <ProjectIcon icon={p.icon} />
              <span className="w-32 shrink-0 truncate text-sm font-medium">{p.name}</span>
              {p.status !== "active" && (
                <StatusBadge status={p.status} pulse={false} className="shrink-0" />
              )}
              <span className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                <span
                  className={`absolute inset-y-0 left-0 rounded-full transition-all ${
                    net >= 0 ? "bg-emerald-500/70" : "bg-red-500/70"
                  }`}
                  style={{ width: `${Math.min(100, (Math.abs(net) / maxAbs) * 100)}%` }}
                />
              </span>
              {over && <AlertTriangle className="size-3.5 shrink-0 text-red-500" />}
              <span
                className={`w-24 shrink-0 text-right font-mono text-sm ${
                  net >= 0 ? "text-emerald-600 dark:text-emerald-400" : ""
                }`}
              >
                {formatMoney(net, primary)}
              </span>
              <SignalIcon net={net} className="size-3.5 shrink-0" />
            </Link>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Recent entries</CardTitle>
          <Button render={<Link to="/entries" />} variant="ghost" size="sm" className="text-xs">
            View all <ArrowRight className="size-3.5" />
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {recent.map((e) => {
            const eps = (entryProjects.get(e.id) ?? []).sort((a, b) => b.weight - a.weight);
            const sub = eps.length === 0 ? "Unassigned" : eps.map((x) => x.name).join(" · ");
            return (
              <div key={e.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="w-24 font-mono text-xs text-muted-foreground">
                    {e.occurred_on}
                  </span>
                  <Icon
                    icon={
                      e.icon ??
                      catIcon.get(e.category ?? "") ??
                      (e.type === "income" ? "lucide:trending-up" : "lucide:receipt")
                    }
                    className="size-4 shrink-0"
                    style={
                      e.icon ? undefined : e.category ? { color: iconTone(e.category) } : undefined
                    }
                  />
                  <span className="min-w-0 truncate">
                    {e.title}
                    <span className="block truncate text-xs text-muted-foreground">{sub}</span>
                  </span>
                </span>
                <span
                  className={`shrink-0 font-mono ${e.type === "income" ? "text-emerald-600 dark:text-emerald-400" : ""}`}
                >
                  {formatMoney(e.type === "income" ? e.amount : -e.amount, e.currency)}
                </span>
              </div>
            );
          })}
          {recent.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No entries yet —{" "}
              <Link to="/entries" className="underline">
                add your first one
              </Link>
              .
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
