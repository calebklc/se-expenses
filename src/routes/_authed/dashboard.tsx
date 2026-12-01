import { Link, createFileRoute } from "@tanstack/react-router";
import { Icon } from "@iconify/react";
import { AlertTriangle, FolderPlus } from "lucide-react";
import { Bar, BarChart, Cell, Pie, PieChart, XAxis, YAxis } from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectIcon, SignalIcon, SignalLabel, StatusBadge } from "@/components/signal-badge";
import { iconTone } from "@/lib/icon-color";
import { formatMoney } from "@/lib/money";
import { budgetState, computeDashboard } from "@/lib/pnl";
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

const kpiConfig: ChartConfig = {};

const barConfig: ChartConfig = {
  income: { label: "Income", color: "oklch(0.627 0.194 149.214)" },
  expense: { label: "Expense", color: "oklch(0.577 0.245 27.325)" },
};

const netColor = (v: number) =>
  v >= 0 ? "oklch(0.627 0.194 149.214)" : "oklch(0.577 0.245 27.325)";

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
  const dash = computeDashboard(
    ledger.entries.data ?? [],
    ledger.splits.data ?? [],
    projects,
    ledger.rates.data ?? {},
    ledger.primary,
  );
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

  const projectBars = projects
    .map((p) => ({ id: p.id, name: p.name, net: dash.byProject.get(p.id)?.net ?? 0 }))
    .sort((a, b) => b.net - a.net);

  const recent = (ledger.entries.data ?? []).slice(0, 10);
  const overBudget = projects.filter((p) => budgetState(p, dash.byProject.get(p.id)) === "over");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-2xl font-semibold">Dashboard</h1>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total income
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
            {formatMoney(dash.income, primary)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total expenses
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-semibold text-red-600 dark:text-red-400">
            {formatMoney(dash.expense, primary)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">Net</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center gap-2">
            <span className="font-mono text-2xl font-semibold">
              {formatMoney(dash.net, primary)}
            </span>
            <SignalIcon net={dash.net} className="size-5" />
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

      {overBudget.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {overBudget.map((p) => (
            <Link key={p.id} to="/projects/$projectId" params={{ projectId: p.id }}>
              <Badge variant="destructive" className="gap-1.5 py-1.5">
                <AlertTriangle className="size-3.5" />
                {p.name}: expenses {formatMoney(dash.byProject.get(p.id)?.expense ?? 0, primary)}{" "}
                over budget {formatMoney(p.budget_amount ?? 0, primary)}
              </Badge>
            </Link>
          ))}
        </div>
      )}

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
              <ChartContainer config={kpiConfig} className="h-60 w-full">
                <PieChart>
                  <ChartTooltip content={<ChartTooltipContent nameKey="name" hideLabel />} />
                  <Pie
                    data={catData.map((c, i) => ({
                      ...c,
                      fill: PIE_COLORS[i % PIE_COLORS.length],
                    }))}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={45}
                    strokeWidth={2}
                  />
                </PieChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Net P&L by project</CardTitle>
          </CardHeader>
          <CardContent>
            <ChartContainer config={barConfig} className="h-60 w-full">
              <BarChart data={projectBars} layout="vertical">
                <XAxis type="number" hide />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={90}
                  tickLine={false}
                  axisLine={false}
                  fontSize={12}
                />
                <ChartTooltip content={<ChartTooltipContent nameKey="name" hideLabel />} />
                <Bar dataKey="net" radius={2}>
                  {projectBars.map((p) => (
                    <Cell key={p.id} fill={netColor(p.net)} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Projects</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {projects.map((p) => {
              const pnl = dash.byProject.get(p.id);
              const over = budgetState(p, pnl) === "over";
              return (
                <Link
                  key={p.id}
                  to="/projects/$projectId"
                  params={{ projectId: p.id }}
                  className="flex items-center justify-between gap-2 rounded-md px-1 py-0.5 hover:bg-accent"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <ProjectIcon icon={p.icon} />
                    <span className="truncate text-sm">{p.name}</span>
                    {p.status !== "active" && (
                      <StatusBadge status={p.status} pulse={false} className="shrink-0" />
                    )}
                    {over && <AlertTriangle className="size-3.5 shrink-0 text-red-500" />}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="font-mono text-sm">{formatMoney(pnl?.net ?? 0, primary)}</span>
                    <SignalIcon net={pnl?.net ?? 0} className="size-3.5" />
                  </span>
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent entries</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {recent.map((e) => (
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
                <span className="truncate">{e.title}</span>
              </span>
              <span
                className={`shrink-0 font-mono ${e.type === "income" ? "text-emerald-600 dark:text-emerald-400" : ""}`}
              >
                {formatMoney(e.type === "income" ? e.amount : -e.amount, e.currency)}
              </span>
            </div>
          ))}
          {recent.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">No entries yet.</p>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-center gap-2 pb-4 text-sm text-muted-foreground">
        Overall: <SignalLabel net={dash.net} />
      </div>
    </div>
  );
}
