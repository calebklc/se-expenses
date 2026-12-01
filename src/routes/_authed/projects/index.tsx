import { useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { MoreHorizontal, Plus, Trash2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectDialog } from "@/components/project-dialog";
import { ProjectIcon, SignalLabel, StatusBadge } from "@/components/signal-badge";
import { formatMoney } from "@/lib/money";
import { budgetState, computeProjectPnL } from "@/lib/pnl";
import { navIcon } from "@/lib/nav";
import { useInvalidateAll, useLedger } from "@/lib/queries";
import { sortProjects } from "@/lib/project-order";
import { client } from "@/lib/trailbase";
import type { ProjectRow } from "@/lib/types";
import { humanError } from "@/lib/errors";

export const Route = createFileRoute("/_authed/projects/")({
  component: ProjectsPage,
  head: () => ({ meta: [{ title: "Projects · SE Expenses" }] }),
});

function ProjectsPage() {
  const ledger = useLedger();
  const [dialog, setDialog] = useState<{ open: boolean; project: ProjectRow | null }>({
    open: false,
    project: null,
  });
  const [deleting, setDeleting] = useState<ProjectRow | null>(null);
  const invalidate = useInvalidateAll();

  if (ledger.loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-44" />
        ))}
      </div>
    );
  }

  const projects = sortProjects(ledger.projects.data ?? []);
  const pnl = computeProjectPnL(
    ledger.entries.data ?? [],
    ledger.splits.data ?? [],
    ledger.rates.data ?? {},
    ledger.primary,
  );

  async function removeProject(p: ProjectRow) {
    try {
      await client.records("projects").delete(p.id);
      invalidate();
      toast.success(`Deleted "${p.name}" and its project links`);
      setDeleting(null);
    } catch (err) {
      toast.error(humanError(err));
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        icon={navIcon("/projects")}
        title="Projects"
        actions={
          <Button onClick={() => setDialog({ open: true, project: null })}>
            <Plus className="size-4" /> New project
          </Button>
        }
      />

      {projects.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <ProjectIcon icon="lucide:folder-plus" />
            <p className="text-muted-foreground">
              No projects yet — create your first one to start tracking P&L.
            </p>
            <Button onClick={() => setDialog({ open: true, project: null })}>
              <Plus className="size-4" /> Create your first project
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => {
          const net = pnl.get(p.id)?.net ?? 0;
          const expense = pnl.get(p.id)?.expense ?? 0;
          const over = budgetState(p, pnl.get(p.id)) === "over";
          return (
            <div key={p.id} className="relative">
              <Link
                to="/projects/$projectId"
                params={{ projectId: p.id }}
                className="block rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <Card className="h-full transition-colors hover:border-primary/40">
                  <CardHeader className="pb-2">
                    <div className="flex items-start gap-2 pr-9">
                      <span className="flex min-w-0 items-center gap-2 font-medium">
                        <span
                          className="flex size-8 items-center justify-center rounded-md"
                          style={{
                            backgroundColor: `${p.color ?? "#6366f1"}22`,
                            color: p.color ?? "#6366f1",
                          }}
                        >
                          <ProjectIcon icon={p.icon} />
                        </span>
                        <span className="max-w-40 truncate">{p.name}</span>
                      </span>
                    </div>
                    <div className="mt-2 w-fit">
                      <StatusBadge status={p.status} />
                    </div>
                  </CardHeader>
                  <CardFooter className="flex-col items-start gap-1">
                    <div className="text-sm text-muted-foreground">Net P&L</div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-lg font-semibold">
                        {formatMoney(net, ledger.primary)}
                      </span>
                      <SignalLabel net={net} />
                    </div>
                    {p.budget_amount != null && (
                      <div className="mt-1 w-full space-y-1">
                        <Progress
                          value={Math.min(100, (expense / p.budget_amount) * 100)}
                          className={over ? "[&>div]:bg-loss" : ""}
                        />
                        <p
                          className={`text-xs ${over ? "font-medium text-loss" : "text-muted-foreground"}`}
                        >
                          {formatMoney(expense, ledger.primary)} of{" "}
                          {formatMoney(p.budget_amount, ledger.primary)} budget
                          {over && " — over budget!"}
                        </p>
                      </div>
                    )}
                  </CardFooter>
                </Card>
              </Link>
              <div className="absolute top-2.5 right-2.5">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label="Project actions"
                      />
                    }
                  >
                    <MoreHorizontal className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setDialog({ open: true, project: p })}>
                      <Pencil className="size-4" /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setDeleting(p)}>
                      <Trash2 className="size-4 text-destructive" /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          );
        })}
      </div>

      <ProjectDialog
        open={dialog.open}
        project={dialog.project}
        onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))}
      />

      <Dialog open={deleting != null} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete "{deleting?.name}"?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            The project and its split links are removed. Ledger entries stay (without this project's
            share).
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => deleting && removeProject(deleting)}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
