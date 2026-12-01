import { useState, type ReactNode } from "react";
import { Icon } from "@iconify/react";
import { Plus, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { DatePicker } from "@/components/date-picker";
import { IconPicker } from "@/components/icon-picker";
import { SearchableSelect } from "@/components/searchable-select";
import { TYPE_LABEL, TypeOption, TypeValue } from "@/components/type-icon";
import { CURRENCY_KEYWORDS, currencyIcon } from "@/lib/currency";
import { iconTone } from "@/lib/icon-color";
import { DEFAULT_RATES } from "@/lib/fx";
import { convertAmount, formatMoney } from "@/lib/money";
import { evenPercents, normalizeToHundred, splitShares } from "@/lib/split";
import { createRecord, useCategories, useInvalidateAll, useProjects } from "@/lib/queries";
import { sortProjects } from "@/lib/project-order";
import type { EntryType, ProjectRow, SplitTarget } from "@/lib/types";

export interface EntryDraft {
  type: EntryType;
  title: string;
  icon: string | null;
  category: string | null;
  amount: string;
  currency: string;
  occurred_on: string;
  notes: string;
  tags: string[];
  splits: SplitTarget[];
  override: string;
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function emptyDraft(): EntryDraft {
  return {
    type: "expense",
    title: "",
    icon: null,
    category: null,
    amount: "",
    currency: "USD",
    occurred_on: todayISO(),
    notes: "",
    tags: [],
    splits: [],
    override: "",
  };
}

export function draftFromEntry(e: {
  type: EntryType;
  title: string;
  icon?: string | null;
  category: string | null;
  amount: number;
  currency: string;
  occurred_on: string;
  notes: string | null;
  tags: string;
  amount_primary_override: number | null;
}): EntryDraft {
  let tags: string[] = [];
  try {
    tags = JSON.parse(e.tags) as string[];
  } catch {
    tags = [];
  }
  return {
    type: e.type,
    title: e.title,
    icon: e.icon ?? null,
    category: e.category,
    amount: String(e.amount),
    currency: e.currency,
    occurred_on: e.occurred_on,
    notes: e.notes ?? "",
    tags,
    splits: [],
    override: e.amount_primary_override != null ? String(e.amount_primary_override) : "",
  };
}

interface EntryFormProps {
  draft: EntryDraft;
  onChange: (d: EntryDraft) => void;
  rates: Record<string, number>;
  primary: string;
  /** Extra content under the right column (rule dialog uses it for the schedule box). */
  rightExtra?: ReactNode;
}

/** Shared two-column field set for the entry dialog and the recurring-rule dialog. */
export function EntryForm({ draft, onChange, rates, primary, rightExtra }: EntryFormProps) {
  const set = <K extends keyof EntryDraft>(k: K, v: EntryDraft[K]) =>
    onChange({ ...draft, [k]: v });
  const currencies = Object.keys(DEFAULT_RATES).sort();

  return (
    <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      <div className="grid content-start gap-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="grid gap-2">
            <Label>Type</Label>
            <Select
              items={TYPE_LABEL}
              value={draft.type}
              onValueChange={(v) => {
                if (!v) return;
                onChange({ ...draft, type: v as EntryType, category: null });
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue>{(v) => <TypeValue value={v} />}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="expense">
                  <TypeOption type="expense" />
                </SelectItem>
                <SelectItem value="income">
                  <TypeOption type="income" />
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label>Date</Label>
            <DatePicker value={draft.occurred_on} onChange={(v) => set("occurred_on", v)} />
          </div>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="ef-title">Title</Label>
          <Input
            id="ef-title"
            value={draft.title}
            onChange={(e) => set("title", e.target.value)}
            autoFocus
            placeholder="VPS, domain, consulting gig…"
          />
        </div>

        <div className="grid gap-2">
          <Label>Icon</Label>
          <IconPicker value={draft.icon} onChange={setIcon} label="entry" />
        </div>

        <CategorySelect draft={draft} onChange={onChange} />

        <div className="grid grid-cols-2 gap-4">
          <div className="grid gap-2">
            <Label htmlFor="ef-amount">Amount</Label>
            <Input
              id="ef-amount"
              type="number"
              min="0"
              step="any"
              value={draft.amount}
              onChange={(e) => set("amount", e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label>Currency</Label>
            <SearchableSelect
              options={currencies.map((c) => ({
                value: c,
                label: c,
                icon: currencyIcon(c),
                keywords: CURRENCY_KEYWORDS[c],
              }))}
              value={draft.currency}
              onChange={(v) => set("currency", v)}
              searchPlaceholder="Search currency…"
            />
          </div>
        </div>

        <ConvertedAmount draft={draft} onChange={onChange} rates={rates} primary={primary} />
      </div>

      <div className="grid content-start gap-4">
        <ProjectSplitEditor draft={draft} onChange={onChange} rates={rates} primary={primary} />

        <div className="grid gap-2">
          <Label htmlFor="ef-tags">Tags (comma-separated)</Label>
          <Input
            id="ef-tags"
            value={draft.tags.join(", ")}
            onChange={(e) =>
              set(
                "tags",
                e.target.value
                  .split(",")
                  .map((t) => t.trim())
                  .filter(Boolean),
              )
            }
            placeholder="infra, monthly"
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="ef-notes">Notes</Label>
          <Textarea
            id="ef-notes"
            rows={2}
            value={draft.notes}
            onChange={(e) => set("notes", e.target.value)}
          />
        </div>
        {rightExtra}
      </div>
    </div>
  );

  function setIcon(icon: string | null) {
    onChange({ ...draft, icon });
  }
}

function CategorySelect({
  draft,
  onChange,
}: {
  draft: EntryDraft;
  onChange: (d: EntryDraft) => void;
}) {
  const categories = useCategories();
  const invalidate = useInvalidateAll();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const options = (categories.data ?? []).filter((c) => c.kind === draft.type);

  async function addCategory() {
    const name = newName.trim();
    if (!name) return;
    const id = await createRecord("categories", { name, kind: draft.type, icon: null });
    invalidate();
    onChange({ ...draft, category: typeof id === "string" ? id : draft.category });
    setAdding(false);
    setNewName("");
  }

  return (
    <div className="grid gap-2">
      <Label>Category</Label>
      {adding ? (
        <div className="flex gap-2">
          <Input
            placeholder={`New ${draft.type} category name`}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            autoFocus
          />
          <Button type="button" size="sm" onClick={addCategory}>
            Add
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>
            <X className="size-4" />
          </Button>
        </div>
      ) : (
        <SearchableSelect
          options={[
            { value: "none", label: "Uncategorized", icon: "lucide:ban" },
            ...options.map((c) => ({
              value: c.id,
              label: c.name,
              icon: c.icon ?? "lucide:tag",
              color: iconTone(c.id),
            })),
            { value: "__new__", label: "+ New category…", icon: "lucide:plus" },
          ]}
          value={draft.category ?? "none"}
          onChange={(v) => {
            if (v === "__new__") setAdding(true);
            else onChange({ ...draft, category: v === "none" ? null : v });
          }}
          searchPlaceholder="Search category…"
        />
      )}
    </div>
  );
}

function ConvertedAmount({
  draft,
  onChange,
  rates,
  primary,
}: {
  draft: EntryDraft;
  onChange: (d: EntryDraft) => void;
  rates: Record<string, number>;
  primary: string;
}) {
  const amount = Number(draft.amount) || 0;
  const computed = convertAmount(amount, draft.currency, primary, rates);
  const pinned = draft.override.trim() !== "";
  const rateMissing = rates[draft.currency] == null && draft.currency !== primary;
  return (
    <div className="grid gap-2 rounded-lg border bg-muted/40 p-3">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          In primary:{" "}
          <span className="font-mono font-medium">
            {formatMoney(pinned ? Number(draft.override) || 0 : computed, primary)}
          </span>
        </span>
        <label className="flex items-center gap-2 text-muted-foreground">
          <Switch
            checked={pinned}
            onCheckedChange={(c) => onChange({ ...draft, override: c ? String(computed) : "" })}
          />
          pin converted amount
        </label>
      </div>
      {pinned && (
        <Input
          type="number"
          step="any"
          min="0"
          value={draft.override}
          onChange={(e) => onChange({ ...draft, override: e.target.value })}
          className="w-40 font-mono"
        />
      )}
      {rateMissing && !pinned && (
        <p className="text-xs text-warn">
          No FX rate for {draft.currency} — showing raw amount. Add/edit rates in Settings.
        </p>
      )}
    </div>
  );
}

/** Legacy relative weights → percent view for editing. */
export function splitsToPercents(splits: SplitTarget[]): SplitTarget[] {
  const pcts = normalizeToHundred(splits.map((s) => s.weight));
  return splits.map((s, i) => ({ ...s, weight: pcts[i]! }));
}

const round2 = (v: number) => Math.round(v * 100) / 100;

export function ProjectSplitEditor({
  draft,
  onChange,
  rates,
  primary,
}: {
  draft: EntryDraft;
  onChange: (d: EntryDraft) => void;
  rates: Record<string, number>;
  primary: string;
}) {
  const projects = useProjects();
  // Archived projects drop out of the picker but stay visible when the entry already
  // splits into them, so editing an old entry never silently drops a split.
  const assigned = new Set(draft.splits.map((s) => s.project));
  const list: ProjectRow[] = sortProjects(projects.data ?? []).filter(
    (p) => p.status !== "archived" || assigned.has(p.id),
  );
  const effective = convertAmount(
    Number(draft.amount) || 0,
    draft.currency,
    primary,
    rates,
    draft.override.trim() === "" ? null : Number(draft.override) || 0,
  );
  const shares = splitShares(
    effective,
    draft.splits.map((s) => s.weight),
  );
  const sumPct = draft.splits.reduce((a, s) => a + s.weight, 0);
  const sumOk = Math.abs(sumPct - 100) < 0.005;

  function toggle(p: ProjectRow) {
    if (draft.splits.some((s) => s.project === p.id)) {
      onChange({ ...draft, splits: draft.splits.filter((s) => s.project !== p.id) });
    } else {
      // Adding a project redistributes to an equal split; tweak percentages afterwards.
      const next = [...draft.splits.map((s) => s.project), p.id];
      const pcts = evenPercents(next.length);
      onChange({ ...draft, splits: next.map((project, i) => ({ project, weight: pcts[i]! })) });
    }
  }

  function setPct(project: string, pct: number) {
    onChange({
      ...draft,
      splits: draft.splits.map((s) => (s.project === project ? { ...s, weight: pct } : s)),
    });
  }

  function splitEvenly() {
    const pcts = evenPercents(draft.splits.length);
    onChange({ ...draft, splits: draft.splits.map((s, i) => ({ ...s, weight: pcts[i]! })) });
  }

  const nameOf = (id: string) => list.find((p) => p.id === id)?.name ?? "?";

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between">
        <Label>Projects & split</Label>
        {draft.splits.length > 1 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-xs"
            onClick={splitEvenly}
          >
            Split evenly
          </Button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {list.map((p) => {
          const on = draft.splits.some((s) => s.project === p.id);
          return (
            <Badge
              key={p.id}
              variant={on ? "default" : "outline"}
              className={`cursor-pointer select-none gap-1 ${on ? "" : "text-muted-foreground"}`}
              onClick={() => toggle(p)}
            >
              <Icon icon={p.icon ?? "lucide:folder"} className="size-3.5" />
              {p.name}
            </Badge>
          );
        })}
        {list.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No projects yet — this entry will be unassigned.
          </p>
        )}
      </div>
      {draft.splits.length > 0 && (
        <div className="grid gap-1 text-sm">
          {draft.splits.map((s, i) => (
            <div key={s.project} className="flex items-center justify-between gap-2">
              <span className="truncate">{nameOf(s.project)}</span>
              <div className="flex items-center gap-1">
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={round2(s.weight)}
                  onChange={(e) =>
                    setPct(s.project, Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                  }
                  className="h-7 w-20 text-right font-mono"
                />
                <span className="w-4 text-muted-foreground">%</span>
                <span className="w-28 text-right font-mono">
                  {formatMoney(shares[i] ?? 0, primary)}
                </span>
              </div>
            </div>
          ))}
          <p className={`text-xs ${sumOk ? "text-muted-foreground" : "font-medium text-warn"}`}>
            Total {round2(sumPct)}%{!sumOk && " — shares are normalized to this total"} · shares in{" "}
            {primary}
          </p>
        </div>
      )}
      {draft.splits.length === 0 && list.length > 0 && (
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <Plus className="size-3" /> No projects selected — entry counts as unassigned.
        </p>
      )}
    </div>
  );
}
