import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Icon } from "@iconify/react";
import { History, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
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
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TYPE_ICON } from "@/components/type-icon";
import { DatePicker } from "@/components/date-picker";
import {
  EntryForm,
  draftFromEntry,
  emptyDraft,
  splitsToPercents,
  todayISO,
  type EntryDraft,
} from "@/components/entry-form";
import { advanceDate, forecast, missedOccurrences } from "@/lib/recurring";
import { formatMoney } from "@/lib/money";
import {
  createRecord,
  useEntries,
  useInvalidateAll,
  useLedger,
  useProjects,
  useRecordMutation,
  useRecurring,
} from "@/lib/queries";
import { navIcon } from "@/lib/nav";
import { client } from "@/lib/trailbase";
import type { Interval } from "@/lib/recurring";
import type { RecurringRuleRow, SplitTarget } from "@/lib/types";
import { humanError } from "@/lib/errors";

export const Route = createFileRoute("/_authed/recurring")({
  component: RecurringPage,
  head: () => ({ meta: [{ title: "Recurring · SE Expenses" }] }),
});

const INTERVAL_LABEL: Record<Interval, string> = {
  daily: "day(s)",
  weekly: "week(s)",
  monthly: "month(s)",
  yearly: "year(s)",
};

function ruleSplits(rule: RecurringRuleRow): SplitTarget[] {
  try {
    return JSON.parse(rule.projects) as SplitTarget[];
  } catch {
    return [];
  }
}

function RecurringPage() {
  const rules = useRecurring();
  const projects = useProjects();
  const invalidate = useInvalidateAll();
  const setAutoPost = useRecordMutation("recurring_rules", "update");
  const remove = useRecordMutation("recurring_rules", "delete");
  const [dialog, setDialog] = useState<{ open: boolean; rule: RecurringRuleRow | null }>({
    open: false,
    rule: null,
  });
  const [backfilling, setBackfilling] = useState<RecurringRuleRow | null>(null);
  const [posting, setPosting] = useState(false);

  const today = todayISO();
  const horizon = advanceDate(today, "monthly", 12);
  const dueCount = (rules.data ?? []).filter(
    (r) => r.next_date <= today && (r.end_date == null || r.next_date <= r.end_date),
  ).length;

  async function postNow() {
    setPosting(true);
    try {
      const resp = await client.fetch("/recurring/post", { method: "POST" });
      const { posted } = (await resp.json()) as { posted: number };
      invalidate();
      toast.success(
        posted > 0 ? `Posted ${posted} entr${posted === 1 ? "y" : "ies"}` : "Nothing was due",
      );
    } catch (err) {
      toast.error(`Post failed: ${err}`);
    } finally {
      setPosting(false);
    }
  }

  if (rules.isPending) return <Skeleton className="mx-auto h-64 max-w-5xl" />;

  const projectName = new Map((projects.data ?? []).map((p) => [p.id, p.name]));

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        icon={navIcon("/recurring")}
        title="Recurring"
        actions={
          <>
            {dueCount > 0 && (
              <Button onClick={postNow} disabled={posting}>
                <Play className="size-4" /> Post due now ({dueCount})
              </Button>
            )}
            <Button
              variant={dueCount > 0 ? "outline" : "default"}
              onClick={() => setDialog({ open: true, rule: null })}
            >
              <Plus className="size-4" /> Add rule
            </Button>
          </>
        }
      />
      <p className="text-sm text-muted-foreground">
        Rules with auto-post enabled also post themselves nightly. Editing a rule does not touch
        already posted entries.
      </p>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Title</TableHead>
            <TableHead>Type</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>Interval</TableHead>
            <TableHead>Next due</TableHead>
            <TableHead>Upcoming</TableHead>
            <TableHead>Projects</TableHead>
            <TableHead>Auto</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {(rules.data ?? []).map((r) => {
            const upcoming = forecast(r, today, horizon).slice(0, 6);
            const ended = r.end_date != null && r.next_date > r.end_date;
            const overdue = !ended && r.next_date <= today;
            const sp = ruleSplits(r);
            const spSum = sp.reduce((a, x) => a + x.weight, 0);
            return (
              <TableRow key={r.id}>
                <TableCell className="max-w-48">
                  <span className="flex items-center gap-2">
                    <Icon
                      icon={r.icon ?? TYPE_ICON[r.type]}
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                    <span className="truncate">{r.title}</span>
                  </span>
                </TableCell>
                <TableCell>
                  <Badge
                    variant={r.type === "income" ? "outline" : "secondary"}
                    className={
                      r.type === "income"
                        ? "capitalize bg-profit/15 text-profit border-transparent"
                        : "capitalize"
                    }
                  >
                    {r.type}
                  </Badge>
                </TableCell>
                <TableCell className="text-right font-mono text-sm">
                  {formatMoney(r.amount, r.currency)}
                </TableCell>
                <TableCell className="text-sm">
                  {r.interval_count > 1 ? `${r.interval_count} ` : ""}
                  {INTERVAL_LABEL[r.interval]}
                  {r.end_date && <span className="text-muted-foreground"> → {r.end_date}</span>}
                </TableCell>
                <TableCell
                  className={`font-mono text-sm ${overdue ? "font-semibold text-warn" : ended ? "text-muted-foreground line-through" : ""}`}
                >
                  {ended ? "ended" : r.next_date}
                </TableCell>
                <TableCell>
                  {upcoming.length === 0 ? (
                    <span className="text-xs text-muted-foreground">—</span>
                  ) : (
                    <Tooltip>
                      <TooltipTrigger
                        render={<span className="cursor-default text-xs text-muted-foreground" />}
                      >
                        {upcoming[0]} … +{upcoming.length - 1}
                      </TooltipTrigger>
                      <TooltipContent>
                        {upcoming.map((d) => (
                          <div key={d} className="font-mono text-xs">
                            {d} — {formatMoney(r.amount, r.currency)}
                          </div>
                        ))}
                      </TooltipContent>
                    </Tooltip>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex max-w-44 flex-wrap gap-1">
                    {sp.map((s) => (
                      <Badge key={s.project} variant="outline" className="text-xs">
                        {projectName.get(s.project) ?? "?"}{" "}
                        {spSum > 0 ? Math.round((s.weight / spSum) * 100) : 0}%
                      </Badge>
                    ))}
                    {sp.length === 0 && (
                      <span className="text-xs text-muted-foreground">unassigned</span>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <Switch
                    checked={!!r.auto_post}
                    onCheckedChange={(c) =>
                      setAutoPost.mutate(
                        { id: r.id, fields: { auto_post: c ? 1 : 0 } },
                        {
                          onSuccess: () =>
                            toast.success(`${r.title}: auto-post ${c ? "on" : "off"}`),
                        },
                      )
                    }
                  />
                </TableCell>
                <TableCell className="text-right whitespace-nowrap">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setBackfilling(r)}
                    aria-label="Re-add previous entries"
                  >
                    <History className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setDialog({ open: true, rule: r })}
                    aria-label="Edit rule"
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Delete rule"
                    onClick={() =>
                      remove.mutate(
                        { id: r.id },
                        {
                          onSuccess: () => {
                            toast.success(`Deleted "${r.title}" — posted entries kept`);
                            invalidate();
                          },
                        },
                      )
                    }
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
          {(rules.data ?? []).length === 0 && (
            <TableRow>
              <TableCell colSpan={9} className="py-10 text-center text-muted-foreground">
                No recurring rules. Add one for your VPS, domains, subscriptions…
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {dialog.open && (
        <RuleDialog rule={dialog.rule} onClose={() => setDialog({ open: false, rule: null })} />
      )}

      {backfilling && <BackfillDialog rule={backfilling} onClose={() => setBackfilling(null)} />}
    </div>
  );
}

function BackfillDialog({ rule, onClose }: { rule: RecurringRuleRow; onClose: () => void }) {
  const entries = useEntries();
  const invalidate = useInvalidateAll();
  const [from, setFrom] = useState(rule.start_date);
  const [busy, setBusy] = useState(false);
  const today = todayISO();

  const posted = new Set(
    (entries.data ?? []).filter((e) => e.recurring === rule.id).map((e) => e.occurred_on),
  );
  const missing = missedOccurrences(rule, from, today, posted);

  async function confirm() {
    setBusy(true);
    try {
      const resp = await client.fetch("/recurring/backfill", {
        method: "POST",
        body: JSON.stringify({ rule: rule.id, from }),
      });
      const { added } = (await resp.json()) as { added: number };
      invalidate();
      toast.success(
        added > 0
          ? `Re-added ${added} past entr${added === 1 ? "y" : "ies"}`
          : "Nothing was missing",
      );
      onClose();
    } catch (err) {
      toast.error(`Backfill failed: ${err}`);
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Re-add previous entries</DialogTitle>
          <DialogDescription>
            Posts schedule dates for "{rule.title}" that were never recorded, from the chosen date
            up to the current due date ({rule.next_date}). Already-posted dates are skipped and the
            schedule is not changed.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label>From date</Label>
            <DatePicker value={from} onChange={setFrom} />
          </div>
          <div className="grid gap-2">
            <div className="text-sm text-muted-foreground">
              {missing.length === 0
                ? "Nothing missing in this range."
                : `${missing.length} missed date${missing.length === 1 ? "" : "s"}:`}
            </div>
            {missing.length > 0 && (
              <div className="flex max-h-40 flex-wrap gap-1 overflow-y-auto">
                {missing.slice(0, 48).map((d) => (
                  <Badge key={d} variant="secondary" className="font-mono text-xs">
                    {d}
                  </Badge>
                ))}
                {missing.length > 48 && (
                  <Badge variant="outline" className="text-xs">
                    +{missing.length - 48} more
                  </Badge>
                )}
              </div>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={confirm} disabled={busy || missing.length === 0}>
            {busy
              ? "Posting…"
              : `Re-add ${missing.length} entr${missing.length === 1 ? "y" : "ies"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RuleDialog({ rule, onClose }: { rule: RecurringRuleRow | null; onClose: () => void }) {
  const ledger = useLedger();
  const invalidate = useInvalidateAll();
  const [draft, setDraft] = useState<EntryDraft>(() => {
    if (!rule) return emptyDraft();
    const d = draftFromEntry({ ...rule, occurred_on: rule.next_date });
    d.splits = splitsToPercents(ruleSplits(rule));
    return d;
  });
  const [interval, setInterval_] = useState<Interval>(rule?.interval ?? "monthly");
  const [count, setCount] = useState(String(rule?.interval_count ?? 1));
  const [start, setStart] = useState(rule?.start_date ?? todayISO());
  const [end, setEnd] = useState(rule?.end_date ?? "");
  const [autoPost, setAutoPost] = useState(!!(rule?.auto_post ?? 0));
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!draft.title.trim() || !(Number(draft.amount) > 0)) return;
    setBusy(true);
    const fields = {
      type: draft.type,
      title: draft.title.trim(),
      icon: draft.icon,
      category: draft.category,
      amount: Number(draft.amount),
      currency: draft.currency,
      amount_primary_override: draft.override.trim() === "" ? null : Number(draft.override),
      interval,
      interval_count: Math.max(1, Number(count) || 1),
      start_date: start,
      end_date: end || null,
      auto_post: autoPost ? 1 : 0,
      notes: draft.notes.trim() || null,
      tags: JSON.stringify(draft.tags),
      projects: JSON.stringify(draft.splits),
    };
    try {
      if (rule) {
        await client.records("recurring_rules").update(rule.id, fields);
      } else {
        await createRecord("recurring_rules", { ...fields, next_date: start });
      }
      invalidate();
      toast.success(rule ? "Rule updated" : "Rule created");
      onClose();
    } catch (err) {
      toast.error(humanError(err));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{rule ? "Edit rule" : "New recurring rule"}</DialogTitle>
          <DialogDescription>
            Posts an entry on a schedule. Splits and pinning work like entries.
          </DialogDescription>
        </DialogHeader>
        <EntryForm
          draft={draft}
          onChange={setDraft}
          rates={ledger.rates.data ?? {}}
          primary={ledger.primary}
          rightExtra={
            <div className="grid grid-cols-2 gap-4 rounded-lg border bg-muted/40 p-3">
              <label className="grid gap-2 text-sm">
                <span className="font-medium">Repeats every</span>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={count}
                    onChange={(e) => setCount(e.target.value)}
                    className="h-9 w-16 rounded-md border bg-background px-2 font-mono"
                  />
                  <select
                    value={interval}
                    onChange={(e) => setInterval_(e.target.value as Interval)}
                    className="h-9 flex-1 rounded-md border bg-background px-2 text-sm"
                  >
                    <option value="daily">day(s)</option>
                    <option value="weekly">week(s)</option>
                    <option value="monthly">month(s)</option>
                    <option value="yearly">year(s)</option>
                  </select>
                </div>
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium">Starts (next due)</span>
                <DatePicker value={start} onChange={setStart} />
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium">Ends (optional)</span>
                <DatePicker
                  value={end}
                  onChange={setEnd}
                  allowClear
                  clearLabel="Never ends"
                  placeholder="No end date"
                />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={autoPost} onCheckedChange={setAutoPost} />
                Auto-post nightly
              </label>
            </div>
          }
        />
        <DialogFooter>
          <Button
            onClick={save}
            disabled={busy || !draft.title.trim() || !(Number(draft.amount) > 0)}
            title={
              busy || !draft.title.trim() || !(Number(draft.amount) > 0)
                ? "Add a title and a positive amount to save"
                : undefined
            }
          >
            {busy ? "Saving…" : "Save rule"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
