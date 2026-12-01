import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { MoreHorizontal, Plus, Trash2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
import { ProjectIcon, SignalLabel } from "@/components/signal-badge";
import { formatMoney } from "@/lib/money";
import { budgetState, computeProjectPnL } from "@/lib/pnl";
import { useInvalidateAll, useLedger } from "@/lib/queries";
import { client } from "@/lib/trailbase";
import type { ProjectRow, ProjectStatus } from "@/lib/types";

export const Route = createFileRoute("/_authed/projects/")({
  component: ProjectsPage,
  head: () => ({ meta: [{ title: "Projects · SE Expenses" }] }),
});

const STATUS_STYLE: Record<ProjectStatus, string> = {
  active: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-transparent",
  paused: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-transparent",
  archived: "bg-muted text-muted-foreground border-transparent",
};

function ProjectsPage() {
  const ledger = useLedger();
  const navigate = useNavigate();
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

  const projects = ledger.projects.data ?? [];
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
      toast.error(String(err));
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Projects</h1>
        <Button onClick={() => setDialog({ open: true, project: null })}>
          <Plus className="size-4" /> New project
        </Button>
      </div>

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
            <Card
              key={p.id}
              className="relative cursor-pointer transition-colors hover:border-primary/40"
              onClick={() => navigate({ to: "/projects/$projectId", params: { projectId: p.id } })}
            >
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="flex items-center gap-2 font-medium">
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
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          onClick={(e: React.MouseEvent) => e.stopPropagation()}
                        />
                      }
                    >
                      <MoreHorizontal className="size-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setDialog({ open: true, project: p })}>
                        <Pencil className="size-4" /> Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setDeleting(p)}>
                        <Trash2 className="size-4 text-destructive" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <Badge variant="outline" className={`mt-2 w-fit ${STATUS_STYLE[p.status]}`}>
                  {p.status}
                </Badge>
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
                      className={over ? "[&>div]:bg-red-500" : ""}
                    />
                    <p
                      className={`text-xs ${over ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground"}`}
                    >
                      {formatMoney(expense, ledger.primary)} of{" "}
                      {formatMoney(p.budget_amount, ledger.primary)} budget
                      {over && " — over budget!"}
                    </p>
                  </div>
                )}
              </CardFooter>
            </Card>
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
