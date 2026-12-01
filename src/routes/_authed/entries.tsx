import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Icon } from "@iconify/react";
import { Copy, Download, Pencil, Plus, Search, Tag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CreateOperation, DeleteOperation, UpdateOperation } from "trailbase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EntryForm, draftFromEntry, emptyDraft, type EntryDraft } from "@/components/entry-form";
import { entriesToCsv, type ExportRow } from "@/lib/csv";
import { convertAmount, formatMoney } from "@/lib/money";
import { splitShares } from "@/lib/split";
import {
  createRecord,
  runOperations,
  useCategories,
  useEntryProjects,
  useEntries,
  useInvalidateAll,
  useLedger,
  useProjects,
} from "@/lib/queries";
import { client } from "@/lib/trailbase";
import type { EntryRow } from "@/lib/types";

export const Route = createFileRoute("/_authed/entries")({
  component: EntriesPage,
  head: () => ({ meta: [{ title: "Entries · SE Expenses" }] }),
});

interface Filters {
  type: string;
  project: string;
  category: string;
  tag: string;
  from: string;
  to: string;
  q: string;
}

const NO_FILTER = "all";

function EntriesPage() {
  const ledger = useLedger();
  const categories = useCategories();
  const entries = useEntries();
  const splits = useEntryProjects();
  const projects = useProjects();
  const invalidate = useInvalidateAll();

  const [filters, setFilters] = useState<Filters>({
    type: NO_FILTER,
    project: NO_FILTER,
    category: NO_FILTER,
    tag: NO_FILTER,
    from: "",
    to: "",
    q: "",
  });
  const [dialog, setDialog] = useState<{ open: boolean; entry: EntryRow | null; clone: boolean }>({
    open: false,
    entry: null,
    clone: false,
  });

  const rows = useMemo(() => {
    const es = entries.data ?? [];
    const sp = splits.data ?? [];
    const cats = categories.data ?? [];
    const prjs = projects.data ?? [];
    const rates = ledger.rates.data ?? {};
    const primary = ledger.primary;

    const splitsByEntry = new Map<string, { project: string; weight: number; id: string }[]>();
    for (const s of sp) {
      const l = splitsByEntry.get(s.entry);
      if (l) l.push({ project: s.project, weight: s.weight, id: s.id });
      else splitsByEntry.set(s.entry, [{ project: s.project, weight: s.weight, id: s.id }]);
    }
    const catName = new Map(cats.map((c) => [c.id, c.name]));
    const prjName = new Map(prjs.map((p) => [p.id, p.name]));
    const catIcon = new Map(cats.map((c) => [c.id, c.icon]));

    return es
      .map((e) => {
        const es_ = splitsByEntry.get(e.id) ?? [];
        const tags = safeTags(e.tags);
        const total = convertAmount(
          e.amount,
          e.currency,
          primary,
          rates,
          e.amount_primary_override,
        );
        const shares = splitShares(
          total,
          es_.map((s) => s.weight),
        );
        const sumW = es_.reduce((a, s) => a + s.weight, 0);
        return {
          e,
          splits: es_,
          tags,
          total,
          shares,
          sumW,
        };
      })
      .filter(({ e, splits: es_, tags }) => {
        if (filters.type !== NO_FILTER && e.type !== filters.type) return false;
        if (
          filters.category !== NO_FILTER &&
          e.category !== (filters.category === "none" ? null : filters.category)
        )
          return false;
        if (filters.tag !== NO_FILTER && !tags.includes(filters.tag)) return false;
        if (filters.project !== NO_FILTER && !es_.some((s) => s.project === filters.project))
          return false;
        if (filters.from && e.occurred_on < filters.from) return false;
        if (filters.to && e.occurred_on > filters.to) return false;
        if (filters.q) {
          const hay =
            `${e.title} ${e.notes ?? ""} ${tags.join(" ")} ${catName.get(e.category ?? "") ?? ""}`.toLowerCase();
          if (!hay.includes(filters.q.toLowerCase())) return false;
        }
        return true;
      })
      .map(({ e, splits: es_, tags, total, shares, sumW }) => ({
        ...e,
        tagList: tags,
        categoryName: e.category ? (catName.get(e.category) ?? "?") : null,
        categoryIcon: e.category ? (catIcon.get(e.category) ?? null) : null,
        primary: total,
        projectShares: es_.map((s, i) => ({
          id: s.id,
          project: s.project,
          name: prjName.get(s.project) ?? "?",
          shareAmount: shares[i] ?? 0,
          pct: sumW === 0 ? 1 : s.weight / sumW,
        })),
      }));
  }, [
    entries.data,
    splits.data,
    categories.data,
    projects.data,
    ledger.rates.data,
    ledger.primary,
    filters,
  ]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries.data ?? []) for (const t of safeTags(e.tags)) set.add(t);
    return [...set].sort();
  }, [entries.data]);

  function exportCsv() {
    const out: ExportRow[] = rows.map((r) => ({
      date: r.occurred_on,
      type: r.type,
      title: r.title,
      category: r.categoryName ?? "",
      projects: r.projectShares.map((p) => ({ name: p.name, share: p.pct })),
      amount: r.amount,
      currency: r.currency,
      amount_primary: Math.round(r.primary * 100) / 100,
      tags: r.tagList,
      notes: r.notes ?? "",
    }));
    const blob = new Blob([entriesToCsv(out)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "se-expenses-entries.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function removeEntry(id: string) {
    try {
      await client.records("entries").delete(id);
      invalidate();
    } catch (err) {
      toast.error(String(err));
    }
  }

  if (ledger.loading) return <Skeleton className="mx-auto h-96 max-w-5xl" />;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Entries</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportCsv}>
            <Download className="size-4" /> Export CSV
          </Button>
          <Button onClick={() => setDialog({ open: true, entry: null, clone: false })}>
            <Plus className="size-4" /> Add entry
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select
          items={{ [NO_FILTER]: "All types", expense: "Expense", income: "Income" }}
          value={filters.type}
          onValueChange={(v) => v && setFilters({ ...filters, type: v })}
        >
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_FILTER}>All types</SelectItem>
            <SelectItem value="expense">Expense</SelectItem>
            <SelectItem value="income">Income</SelectItem>
          </SelectContent>
        </Select>
        <Select
          items={{
            [NO_FILTER]: "All projects",
            ...Object.fromEntries((projects.data ?? []).map((p) => [p.id, p.name])),
          }}
          value={filters.project}
          onValueChange={(v) => v && setFilters({ ...filters, project: v })}
        >
          <SelectTrigger className="w-40">
            <SelectValue>
              {(v: string | null) => {
                const p = (projects.data ?? []).find((x) => x.id === v);
                return (
                  <span className="flex items-center gap-2">
                    {p && <Icon icon={p.icon ?? "lucide:folder"} className="size-4" />}
                    {v === NO_FILTER || !p ? "All projects" : p.name}
                  </span>
                );
              }}
            </SelectValue>
          </SelectTrigger>
          <SelectContent className="max-h-64">
            <SelectItem value={NO_FILTER}>All projects</SelectItem>
            {(projects.data ?? []).map((p) => (
              <SelectItem key={p.id} value={p.id}>
                <span className="flex items-center gap-2">
                  <Icon icon={p.icon ?? "lucide:folder"} className="size-4" />
                  {p.name}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          items={{
            [NO_FILTER]: "All categories",
            none: "Uncategorized",
            ...Object.fromEntries((categories.data ?? []).map((c) => [c.id, c.name])),
          }}
          value={filters.category}
          onValueChange={(v) => v && setFilters({ ...filters, category: v })}
        >
          <SelectTrigger className="w-40">
            <SelectValue>
              {(v: string | null) => {
                const c = (categories.data ?? []).find((x) => x.id === v);
                return (
                  <span className="flex items-center gap-2">
                    {c && <Icon icon={c.icon ?? "lucide:tag"} className="size-4" />}
                    {v === NO_FILTER || !c ? "All categories" : c.name}
                  </span>
                );
              }}
            </SelectValue>
          </SelectTrigger>
          <SelectContent className="max-h-64">
            <SelectItem value={NO_FILTER}>All categories</SelectItem>
            <SelectItem value="none">Uncategorized</SelectItem>
            {(categories.data ?? []).map((c) => (
              <SelectItem key={c.id} value={c.id}>
                <span className="flex items-center gap-2">
                  <Icon icon={c.icon ?? "lucide:tag"} className="size-4" />
                  {c.name}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          items={{
            [NO_FILTER]: "All tags",
            ...Object.fromEntries(allTags.map((t) => [t, `#${t}`])),
          }}
          value={filters.tag}
          onValueChange={(v) => v && setFilters({ ...filters, tag: v })}
        >
          <SelectTrigger className="w-32">
            <SelectValue>
              {(v: string | null) => (
                <span className="flex items-center gap-2">
                  {v && v !== NO_FILTER && <Tag className="size-4" />}
                  {v === NO_FILTER || !v ? "All tags" : `#${v}`}
                </span>
              )}
            </SelectValue>
          </SelectTrigger>
          <SelectContent className="max-h-64">
            <SelectItem value={NO_FILTER}>All tags</SelectItem>
            {allTags.map((t) => (
              <SelectItem key={t} value={t}>
                <span className="flex items-center gap-2">
                  <Tag className="size-4" />#{t}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          type="date"
          className="w-36"
          value={filters.from}
          onChange={(e) => setFilters({ ...filters, from: e.target.value })}
          aria-label="From date"
        />
        <Input
          type="date"
          className="w-36"
          value={filters.to}
          onChange={(e) => setFilters({ ...filters, to: e.target.value })}
          aria-label="To date"
        />
        <div className="relative">
          <Search className="absolute left-2 top-2.5 size-4 text-muted-foreground" />
          <Input
            placeholder="Search…"
            className="w-44 pl-8"
            value={filters.q}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
          />
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Title</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Type</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead className="text-right">Primary</TableHead>
            <TableHead>Projects</TableHead>
            <TableHead>Tags</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="font-mono text-sm">{r.occurred_on}</TableCell>
              <TableCell className="max-w-52" title={r.notes ?? undefined}>
                <span className="flex items-center gap-2">
                  <Icon
                    icon={
                      r.icon ??
                      r.categoryIcon ??
                      (r.type === "income" ? "lucide:trending-up" : "lucide:receipt")
                    }
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                  <span className="truncate">{r.title}</span>
                  {r.recurring && (
                    <Badge variant="outline" className="shrink-0 text-[10px]">
                      recurring
                    </Badge>
                  )}
                </span>
              </TableCell>
              <TableCell>
                {r.categoryName ? (
                  <span className="flex items-center gap-1.5 text-sm">
                    <Icon
                      icon={r.categoryIcon ?? "lucide:tag"}
                      className="size-4 text-muted-foreground"
                    />
                    {r.categoryName}
                  </span>
                ) : (
                  <span className="text-sm text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell>
                <Badge
                  variant={r.type === "income" ? "default" : "secondary"}
                  className="capitalize"
                >
                  {r.type}
                </Badge>
              </TableCell>
              <TableCell className="text-right font-mono text-sm">
                {formatMoney(r.amount, r.currency)}
              </TableCell>
              <TableCell
                className={`text-right font-mono text-sm ${r.type === "income" ? "text-emerald-600 dark:text-emerald-400" : ""}`}
              >
                {formatMoney(r.type === "income" ? r.primary : -r.primary, ledger.primary)}
                {r.amount_primary_override != null && (
                  <span title="pinned converted amount">*</span>
                )}
              </TableCell>
              <TableCell>
                <div className="flex max-w-56 flex-wrap gap-1">
                  {r.projectShares.map((p) => (
                    <Badge
                      key={p.project}
                      variant="outline"
                      className="text-[11px]"
                      title={formatMoney(p.shareAmount, ledger.primary)}
                    >
                      {p.name} {Math.round(p.pct * 100)}%
                    </Badge>
                  ))}
                  {r.projectShares.length === 0 && (
                    <span className="text-xs text-muted-foreground">unassigned</span>
                  )}
                </div>
              </TableCell>
              <TableCell>
                <div className="flex max-w-40 flex-wrap gap-1">
                  {r.tagList.map((t) => (
                    <Badge key={t} variant="secondary" className="text-[11px]">
                      #{t}
                    </Badge>
                  ))}
                </div>
              </TableCell>
              <TableCell className="text-right whitespace-nowrap">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setDialog({ open: true, entry: r, clone: false })}
                  aria-label="Edit"
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setDialog({ open: true, entry: r, clone: true })}
                  aria-label="Duplicate"
                >
                  <Copy className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => removeEntry(r.id)}
                  aria-label="Delete"
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={9} className="py-10 text-center text-muted-foreground">
                No entries match.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {dialog.open && (
        <EntryDialog
          entry={dialog.entry}
          clone={dialog.clone}
          onClose={() => setDialog({ open: false, entry: null, clone: false })}
        />
      )}
    </div>
  );
}

function safeTags(tags: string): string[] {
  try {
    const v = JSON.parse(tags);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

function EntryDialog({
  entry,
  clone,
  onClose,
}: {
  entry: EntryRow | null;
  clone: boolean;
  onClose: () => void;
}) {
  const ledger = useLedger();
  const splits = useEntryProjects();
  const invalidate = useInvalidateAll();
  const [draft, setDraft] = useState<EntryDraft>(() => {
    const d = entry ? draftFromEntry(entry) : emptyDraft();
    if (entry && !clone) {
      d.splits = (splits.data ?? [])
        .filter((s) => s.entry === entry.id)
        .map((s) => ({ project: s.project, weight: s.weight }));
    }
    return d;
  });
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!draft.title.trim() || !(Number(draft.amount) > 0)) return;
    setBusy(true);
    try {
      const fields = {
        type: draft.type,
        title: draft.title.trim(),
        icon: draft.icon,
        category: draft.category,
        amount: Number(draft.amount),
        currency: draft.currency,
        amount_primary_override: draft.override.trim() === "" ? null : Number(draft.override),
        occurred_on: draft.occurred_on,
        notes: draft.notes.trim() || null,
        tags: JSON.stringify(draft.tags),
      };
      const uid = client.user()?.id;
      if (!uid) throw new Error("not signed in");
      if (entry && !clone) {
        const ops: (CreateOperation | UpdateOperation | DeleteOperation)[] = [
          new UpdateOperation("entries", entry.id, fields),
        ];
        for (const s of (splits.data ?? []).filter((x) => x.entry === entry.id)) {
          ops.push(new DeleteOperation("entry_projects", s.id));
        }
        for (const s of draft.splits) {
          ops.push(
            new CreateOperation("entry_projects", {
              user: uid,
              entry: entry.id,
              project: s.project,
              weight: s.weight,
            }),
          );
        }
        await runOperations(ops);
        toast.success("Entry saved");
      } else {
        const id = await createRecord("entries", fields);
        if (draft.splits.length) {
          await runOperations(
            draft.splits.map(
              (s) =>
                new CreateOperation("entry_projects", {
                  user: uid,
                  entry: String(id),
                  project: s.project,
                  weight: s.weight,
                }),
            ),
          );
        }
        toast.success(clone ? "Entry duplicated" : "Entry created");
      }
      invalidate();
      onClose();
    } catch (err) {
      toast.error(String(err));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {entry && !clone ? "Edit entry" : clone ? "Duplicate entry" : "Add entry"}
          </DialogTitle>
          <DialogDescription>
            Log an expense or income and share it across projects.
          </DialogDescription>
        </DialogHeader>
        <EntryForm
          draft={draft}
          onChange={setDraft}
          rates={ledger.rates.data ?? {}}
          primary={ledger.primary}
        />
        <DialogFooter>
          <Button
            onClick={save}
            disabled={busy || !draft.title.trim() || !(Number(draft.amount) > 0)}
          >
            {busy ? "Saving…" : "Save entry"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
