import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Icon } from "@iconify/react";
import { AlertTriangle, ArrowLeft, Check, ChevronDown, Pencil, Lightbulb } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Area, AreaChart, Pie, PieChart, XAxis, YAxis } from "recharts";

import { ProjectDialog } from "@/components/project-dialog";
import { ProjectIcon, SignalLabel, StatusGlyph } from "@/components/signal-badge";
import { formatMoney } from "@/lib/money";
import { budgetState, computeProjectPnL, signal, type Signal } from "@/lib/pnl";
import { useCategories, useInvalidateAll, useLedger } from "@/lib/queries";
import { client } from "@/lib/trailbase";
import type { ProjectStatus } from "@/lib/types";
import { humanError } from "@/lib/errors";

export const Route = createFileRoute("/_authed/projects/$projectId")({
  component: ProjectDetailPage,
  head: () => ({ meta: [{ title: "Project · SE Expenses" }] }),
});

const trendConfig: ChartConfig = {
  income: { label: "Income", color: "oklch(0.627 0.194 149.214)" },
  expense: { label: "Expense", color: "oklch(0.577 0.245 27.325)" },
};

const VERDICT: Record<Signal, { grad: string; text: string; advice: string }> = {
  profitable: {
    grad: "from-emerald-500/20 via-emerald-500/8 to-transparent ring-emerald-500/30",
    text: "text-emerald-600 dark:text-emerald-400",
    advice: "This project made money — consider doubling down.",
  },
  unprofitable: {
    grad: "from-red-500/20 via-orange-500/8 to-transparent ring-red-500/30",
    text: "text-red-600 dark:text-red-400",
    advice: "This project lost money so far — ask whether to keep investing or stop.",
  },
  "break-even": {
    grad: "from-zinc-500/15 via-zinc-400/5 to-transparent ring-border",
    text: "text-muted-foreground",
    advice: "Break-even so far — watch the monthly trend.",
  },
};

const PIE_COLORS = [
  "oklch(0.646 0.222 41.116)",
  "oklch(0.6 0.118 184.704)",
  "oklch(0.556 0.24 302.321)",
  "oklch(0.769 0.188 70.08)",
  "oklch(0.398 0.135 25.536)",
];

function ProjectDetailPage() {
  const { projectId } = Route.useParams();
  const ledger = useLedger();
  const categories = useCategories();
  const invalidate = useInvalidateAll();
  const [editOpen, setEditOpen] = useState(false);

  if (ledger.loading) return <Skeleton className="mx-auto h-64 max-w-4xl" />;

  const project = (ledger.projects.data ?? []).find((p) => p.id === projectId);
  if (!project) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 py-8 text-center">
        <p className="text-muted-foreground">Project not found.</p>
        <Link to="/projects" className="text-sm underline">
          Back to projects
        </Link>
      </div>
    );
  }

  const entries = ledger.entries.data ?? [];
  const splits = ledger.splits.data ?? [];
  const rates = ledger.rates.data ?? {};
  const primary = ledger.primary;
  const pnl = computeProjectPnL(entries, splits, rates, primary).get(projectId) ?? {
    income: 0,
    expense: 0,
    net: 0,
    byCategory: {},
    byMonth: {},
  };

  const mySplits = splits.filter((s) => s.project === projectId);
  const myEntryIds = new Set(mySplits.map((s) => s.entry));
  const projectEntries = entries
    .filter((e) => myEntryIds.has(e.id))
    .map((e) => {
      const es = splits.filter((s) => s.entry === e.id);
      const sum = es.reduce((a, s) => a + s.weight, 0);
      const mine = es.find((s) => s.project === projectId)!;
      const effective =
        e.amount_primary_override ?? (e.amount * (rates[primary] ?? 1)) / (rates[e.currency] ?? 1);
      return { entry: e, share: (effective * mine.weight) / sum };
    });

  const monthData = Object.entries(pnl.byMonth)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, income: v.income, expense: v.expense }));

  const catName = new Map((categories.data ?? []).map((c) => [c.id, c.name]));
  const catData = Object.entries(pnl.byCategory)
    .map(([id, v]) => ({ id, name: catName.get(id) ?? "—", value: Math.abs(v) }))
    .filter((c) => c.value > 0.005)
    .sort((a, b) => b.value - a.value);

  const over = budgetState(project, pnl) === "over";
  const sig = signal(pnl.net);

  async function setStatus(status: ProjectStatus) {
    try {
      await client.records("projects").update(project!.id, { status });
      invalidate();
    } catch (err) {
      toast.error(humanError(err));
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/projects" className="text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-5" />
        </Link>
        <span
          className="flex size-9 items-center justify-center rounded-md"
          style={{
            backgroundColor: `${project.color ?? "#6366f1"}22`,
            color: project.color ?? "#6366f1",
          }}
        >
          <ProjectIcon icon={project.icon} />
        </span>
        <h1 className="text-2xl font-semibold">{project.name}</h1>
        <div className="ml-auto flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="outline" className="gap-2 rounded-full pl-3 pr-3" />}
            >
              <StatusGlyph status={project.status} />
              <ChevronDown className="size-3.5 text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {(["active", "paused", "archived"] as ProjectStatus[]).map((s) => (
                <DropdownMenuItem key={s} onSelect={() => setStatus(s)}>
                  <StatusGlyph status={s} />
                  {s === project.status && <Check className="ml-auto size-4" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-foreground"
            onClick={() => setEditOpen(true)}
          >
            <Pencil className="size-4" /> Edit
          </Button>
        </div>
      </div>

      {project.description && (
        <p className="text-sm text-muted-foreground">{project.description}</p>
      )}

      <div
        className={`flex items-center gap-4 rounded-xl bg-gradient-to-r p-4 ring-1 ${VERDICT[sig].grad}`}
      >
        <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-background/80 shadow-sm">
          <Lightbulb className={`size-5 ${VERDICT[sig].text}`} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 font-semibold">
            Verdict: <SignalLabel net={pnl.net} />
          </div>
          <div className="text-sm text-muted-foreground">{VERDICT[sig].advice}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className={`font-mono text-xl font-bold ${VERDICT[sig].text}`}>
            {formatMoney(pnl.net, primary)}
          </div>
          <div className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            net so far
          </div>
        </div>
      </div>

      {over && (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>Over budget</AlertTitle>
          <AlertDescription>
            Expenses {formatMoney(pnl.expense, primary)} exceed the budget of{" "}
            {formatMoney(project.budget_amount!, primary)}.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">Income</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-mono text-xl font-semibold text-emerald-600 dark:text-emerald-400">
              {formatMoney(pnl.income, primary)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">Expenses</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-mono text-xl font-semibold text-red-600 dark:text-red-400">
              {formatMoney(pnl.expense, primary)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">Net</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-mono text-xl font-semibold">{formatMoney(pnl.net, primary)}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Monthly trend</CardTitle>
          </CardHeader>
          <CardContent>
            {monthData.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No entries yet.</p>
            ) : (
              <ChartContainer config={trendConfig} className="h-56 w-full">
                <AreaChart data={monthData}>
                  <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis tickLine={false} axisLine={false} width={60} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Area
                    dataKey="income"
                    type="monotone"
                    stroke="var(--color-income)"
                    fill="var(--color-income)"
                    fillOpacity={0.25}
                  />
                  <Area
                    dataKey="expense"
                    type="monotone"
                    stroke="var(--color-expense)"
                    fill="var(--color-expense)"
                    fillOpacity={0.25}
                  />
                </AreaChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>By category</CardTitle>
          </CardHeader>
          <CardContent>
            {catData.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No categorized entries yet.
              </p>
            ) : (
              <ChartContainer config={{}} className="h-56 w-full">
                <PieChart>
                  <ChartTooltip content={<ChartTooltipContent nameKey="name" hideLabel />} />
                  <Pie
                    data={catData.map((c, i) => ({
                      ...c,
                      fill: PIE_COLORS[i % PIE_COLORS.length],
                    }))}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={40}
                    strokeWidth={2}
                  />
                </PieChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Entries</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Original</TableHead>
                <TableHead className="text-right">This project's share</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projectEntries.map(({ entry, share }) => (
                <TableRow key={entry.id}>
                  <TableCell className="font-mono text-sm">{entry.occurred_on}</TableCell>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <Icon
                        icon={
                          entry.icon ??
                          (entry.type === "income" ? "lucide:trending-up" : "lucide:receipt")
                        }
                        className="size-4 text-muted-foreground"
                      />
                      {entry.title}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{entry.type}</TableCell>
                  <TableCell className="text-right font-mono text-sm">
                    {formatMoney(entry.amount, entry.currency)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-sm">
                    {formatMoney(share, primary)}
                  </TableCell>
                </TableRow>
              ))}
              {projectEntries.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                    No entries linked to this project yet.{" "}
                    <Link to="/entries" className="underline">
                      Add one
                    </Link>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <ProjectDialog open={editOpen} project={project} onOpenChange={setEditOpen} />
    </div>
  );
}
