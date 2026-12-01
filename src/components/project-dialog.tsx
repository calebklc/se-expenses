import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { IconPicker } from "@/components/icon-picker";
import { STATUS_LABEL, StatusGlyph } from "@/components/signal-badge";
import { createRecord, useInvalidateAll, useProjects, useSettings } from "@/lib/queries";
import { nextSortOrder } from "@/lib/project-order";
import { client } from "@/lib/trailbase";
import type { ProjectRow, ProjectStatus } from "@/lib/types";
import { humanError } from "@/lib/errors";

interface ProjectDialogProps {
  project: ProjectRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProjectDialog({ project, open, onOpenChange }: ProjectDialogProps) {
  const invalidate = useInvalidateAll();
  const settings = useSettings();
  // New projects append after whatever the user has already ordered.
  const allProjects = useProjects().data ?? [];
  const primary = settings.data?.primary_currency ?? "USD";
  // Creating a project inherits the preferred starting status (Settings → Projects).
  const defaultStatus = settings.data?.default_project_status ?? "active";
  // Read through a ref so a late-resolving settings query cannot re-run the seeding
  // effect and wipe a half-typed form.
  const defaultStatusRef = useRef(defaultStatus);
  defaultStatusRef.current = defaultStatus;

  const [name, setName] = useState(project?.name ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const [icon, setIcon] = useState<string | null>(project?.icon ?? null);
  const [color, setColor] = useState(project?.color ?? "#6366f1");
  const [status, setStatus] = useState<ProjectStatus>(project?.status ?? defaultStatus);
  const [budget, setBudget] = useState(
    project?.budget_amount != null ? String(project.budget_amount) : "",
  );
  const [busy, setBusy] = useState(false);

  // The dialog stays mounted across opens, so re-seed the fields each time it opens.
  useEffect(() => {
    if (!open) return;
    setName(project?.name ?? "");
    setDescription(project?.description ?? "");
    setIcon(project?.icon ?? null);
    setColor(project?.color ?? "#6366f1");
    setStatus(project?.status ?? defaultStatusRef.current);
    setBudget(project?.budget_amount != null ? String(project.budget_amount) : "");
  }, [open, project]);

  async function save() {
    if (!name.trim()) return;
    setBusy(true);
    const fields = {
      name: name.trim(),
      description: description.trim() || null,
      icon,
      color,
      status,
      budget_amount: budget.trim() === "" ? null : Number(budget),
    };
    try {
      if (project) await client.records("projects").update(project.id, fields);
      else await createRecord("projects", { ...fields, sort_order: nextSortOrder(allProjects) });
      invalidate();
      toast.success(project ? "Project updated" : "Project created");
      onOpenChange(false);
    } catch (err) {
      toast.error(humanError(err));
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{project ? `Edit ${project.name}` : "New project"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          <div className="grid gap-2">
            <Label htmlFor="p-name">Name</Label>
            <Input id="p-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="p-desc">Description</Label>
            <Textarea
              id="p-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label>Icon</Label>
              <IconPicker value={icon} onChange={setIcon} label="project" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="p-color">Color</Label>
              <div className="flex gap-2">
                <input
                  id="p-color"
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="size-9 cursor-pointer rounded-md border bg-background p-1"
                />
                <Input
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label>Status</Label>
              <Select
                items={STATUS_LABEL}
                value={status}
                onValueChange={(v) => v && setStatus(v as ProjectStatus)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {(v) => <StatusGlyph status={(v as ProjectStatus) ?? "active"} />}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">
                    <StatusGlyph status="active" />
                  </SelectItem>
                  <SelectItem value="paused">
                    <StatusGlyph status="paused" />
                  </SelectItem>
                  <SelectItem value="archived">
                    <StatusGlyph status="archived" />
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="p-budget">Budget ({primary})</Label>
              <Input
                id="p-budget"
                type="number"
                min="0"
                step="any"
                placeholder="none"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button
            onClick={save}
            disabled={busy || !name.trim()}
            title={busy || !name.trim() ? "A project name is required" : undefined}
          >
            {busy ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
