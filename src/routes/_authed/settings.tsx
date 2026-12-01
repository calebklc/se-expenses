import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, RefreshCw, RotateCcw, Trash2, Pencil, ArrowUp, ArrowDown } from "lucide-react";
import { Icon } from "@iconify/react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { IconPicker } from "@/components/icon-picker";
import { ProjectDialog } from "@/components/project-dialog";
import { ProjectIcon, STATUS_LABEL, StatusGlyph } from "@/components/signal-badge";
import { SearchableSelect } from "@/components/searchable-select";
import { TYPE_LABEL, TypeOption, TypeValue } from "@/components/type-icon";
import { ThemeButtons } from "@/components/theme-picker";
import { ChangePasswordForm } from "@/components/change-password";
import { CURRENCY_KEYWORDS, currencyIcon } from "@/lib/currency";
import { iconTone } from "@/lib/icon-color";
import { useUser } from "@/components/auth-provider";
import { DEFAULT_RATES, refreshRates } from "@/lib/fx";
import { navIcon } from "@/lib/nav";
import { sortProjects } from "@/lib/project-order";
import { client, userId } from "@/lib/trailbase";
import {
  useCategories,
  useInvalidateAll,
  useProjects,
  useRateRows,
  useRecordMutation,
  useSettings,
} from "@/lib/queries";
import type { CategoryRow, EntryType, ProjectRow, ProjectStatus } from "@/lib/types";
import { humanError } from "@/lib/errors";

/** Long lists scroll inside their own section instead of stretching the page. */
const SCROLL_TABLE =
  "[&_[data-slot=table-container]]:max-h-96 [&_[data-slot=table-container]]:overflow-y-auto [&_[data-slot=table-container]]:overscroll-contain";
/** Keeps the column headings visible while the body scrolls. */
const STICKY_TABLE_HEAD =
  "[&_[data-slot=table-header]]:sticky [&_[data-slot=table-header]]:top-0 [&_[data-slot=table-header]]:z-10 [&_[data-slot=table-header]]:bg-background";

export const Route = createFileRoute("/_authed/settings")({
  component: SettingsPage,
  head: () => ({ meta: [{ title: "Settings · SE Expenses" }] }),
});

function SettingsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader icon={navIcon("/settings")} title="Settings" />
      <Tabs defaultValue="currency">
        <TabsList>
          <TabsTrigger value="currency">Currency</TabsTrigger>
          <TabsTrigger value="rates">Exchange rates</TabsTrigger>
          <TabsTrigger value="categories">Categories</TabsTrigger>
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="appearance">Appearance</TabsTrigger>
          <TabsTrigger value="account">Account</TabsTrigger>
        </TabsList>
        <TabsContent value="currency" className="pt-4">
          <CurrencyTab />
        </TabsContent>
        <TabsContent value="rates" className="pt-4">
          <RatesTab />
        </TabsContent>
        <TabsContent value="categories" className="pt-4">
          <CategoriesTab />
        </TabsContent>
        <TabsContent value="projects" className="pt-4">
          <ProjectsTab />
        </TabsContent>
        <TabsContent value="appearance" className="pt-4">
          <AppearanceTab />
        </TabsContent>
        <TabsContent value="account" className="pt-4">
          <AccountTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function CurrencyTab() {
  const settings = useSettings();
  const invalidate = useInvalidateAll();

  async function setCurrency(currency: string) {
    const uid = userId();
    if (!uid) return;
    try {
      await client.records("user_settings").update(uid, { primary_currency: currency });
      invalidate();
      toast.success(`Primary currency set to ${currency}`);
    } catch (err) {
      toast.error(humanError(err));
    }
  }

  if (settings.isPending) return <Skeleton className="h-10 w-64" />;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Primary currency</CardTitle>
        <CardDescription>
          All totals, budgets and charts are shown in this currency.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SearchableSelect
          className="w-48"
          options={Object.keys(DEFAULT_RATES)
            .sort()
            .map((c) => ({
              value: c,
              label: c,
              icon: currencyIcon(c),
              keywords: CURRENCY_KEYWORDS[c],
            }))}
          value={settings.data?.primary_currency ?? "USD"}
          onChange={setCurrency}
          searchPlaceholder="Search currency…"
        />
      </CardContent>
    </Card>
  );
}

function RatesTab() {
  const rows = useRateRows();
  const invalidate = useInvalidateAll();
  const [busy, setBusy] = useState(false);

  async function updateRate(id: string, fields: Record<string, unknown>) {
    try {
      await client.records("currency_rates").update(id, fields);
      invalidate();
    } catch (err) {
      toast.error(humanError(err));
    }
  }

  async function refresh() {
    setBusy(true);
    try {
      const n = await refreshRates();
      invalidate();
      toast.success(`Updated ${n} rates from Frankfurter`);
    } catch (err) {
      toast.error(`Refresh failed (offline?): ${err}`);
    } finally {
      setBusy(false);
    }
  }

  if (rows.isPending) return <Skeleton className="h-64 w-full" />;

  const sorted = [...(rows.data ?? [])].sort((a, b) => a.currency.localeCompare(b.currency));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Units of each currency per 1 USD. Editing pins a rate as custom.
        </p>
        <Button onClick={refresh} disabled={busy} size="sm">
          <RefreshCw className={`size-4 ${busy ? "animate-spin" : ""}`} /> Refresh rates
        </Button>
      </div>
      <div className={`${SCROLL_TABLE} ${STICKY_TABLE_HEAD}`}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Currency</TableHead>
              <TableHead>Rate / USD</TableHead>
              <TableHead>Source</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-medium">
                  <span className="flex items-center gap-2">
                    <Icon
                      icon={currencyIcon(r.currency)}
                      className="size-4 shrink-0 rounded-[2px]"
                    />
                    {r.currency}
                  </span>
                </TableCell>
                <TableCell>
                  <RateInput
                    value={r.rate}
                    onCommit={(v) => updateRate(r.id, { rate: v, is_custom: 1 })}
                  />
                </TableCell>
                <TableCell>
                  {r.is_custom ? (
                    <Badge variant="secondary">custom</Badge>
                  ) : (
                    <Badge variant="outline">default</Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={DEFAULT_RATES[r.currency] == null}
                    onClick={() =>
                      updateRate(r.id, { rate: DEFAULT_RATES[r.currency] ?? 1, is_custom: 0 })
                    }
                  >
                    <RotateCcw className="size-4" /> Reset
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function RateInput({ value, onCommit }: { value: number; onCommit: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  return (
    <Input
      className="w-32"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const n = Number(text);
        if (Number.isFinite(n) && n > 0) {
          if (n !== value) onCommit(n);
        } else {
          setText(String(value));
        }
      }}
      type="number"
      min="0"
      step="any"
    />
  );
}

function CategoriesTab() {
  const categories = useCategories();
  const remove = useRecordMutation<CategoryRow>("categories", "delete");

  if (categories.isPending) return <Skeleton className="h-64 w-full" />;

  const list = categories.data ?? [];
  const expense = list.filter((c) => c.kind === "expense");
  const income = list.filter((c) => c.kind === "income");

  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <CategorySection title="Expense categories" rows={expense} canDelete />
      <CategorySection title="Income categories" rows={income} canDelete />
    </div>
  );

  function CategorySection({
    title,
    rows,
    canDelete,
  }: {
    title: string;
    rows: CategoryRow[];
    canDelete: boolean;
  }) {
    const [editing, setEditing] = useState<CategoryRow | "new" | null>(null);
    return (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardAction className="self-center">
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus className="size-4" /> Add
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className={SCROLL_TABLE}>
          <Table>
            <TableBody>
              {rows.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="w-10">
                    <Icon
                      icon={c.icon ?? "lucide:tag"}
                      className="size-5"
                      style={{ color: iconTone(c.id) }}
                    />
                  </TableCell>
                  <TableCell>{c.name}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => setEditing(c)}>
                      <Pencil className="size-4" />
                    </Button>
                    {canDelete && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          remove.mutate(
                            { id: c.id },
                            { onSuccess: () => toast.success(`Deleted "${c.name}"`) },
                          )
                        }
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="text-muted-foreground">
                    None yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          {editing && (
            <CategoryDialog
              category={editing === "new" ? null : editing}
              onOpenChange={(o) => !o && setEditing(null)}
            />
          )}
        </CardContent>
      </Card>
    );
  }
}

function CategoryDialog({
  category,
  onOpenChange,
}: {
  category: CategoryRow | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [name, setName] = useState(category?.name ?? "");
  const [kind, setKind] = useState<EntryType>(category?.kind ?? "expense");
  const [icon, setIcon] = useState<string | null>(category?.icon ?? null);
  const [busy, setBusy] = useState(false);
  const invalidate = useInvalidateAll();

  async function save() {
    if (!name.trim()) return;
    setBusy(true);
    try {
      if (category) {
        await client.records("categories").update(category.id, { name, kind, icon });
      } else {
        await createRecord();
      }
      invalidate();
      toast.success(category ? "Category updated" : "Category created");
      onOpenChange(false);
    } catch (err) {
      toast.error(humanError(err));
      setBusy(false);
    }
  }

  async function createRecord() {
    const uid = userId();
    if (!uid) throw new Error("not signed in");
    await client.records("categories").create({ user: uid, name: name.trim(), kind, icon });
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{category ? "Edit category" : "New category"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          <div className="grid gap-2">
            <Label htmlFor="cat-name">Name</Label>
            <Input id="cat-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>
          <div className="grid gap-2">
            <Label>Kind</Label>
            <Select items={TYPE_LABEL} value={kind} onValueChange={(v) => setKind(v as EntryType)}>
              <SelectTrigger className="w-40">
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
            <Label>Icon</Label>
            <IconPicker value={icon} onChange={setIcon} label="category" />
          </div>
        </div>
        <DialogFooter>
          <Button
            onClick={save}
            disabled={busy || !name.trim()}
            title={busy || !name.trim() ? "A category name is required" : undefined}
          >
            {busy ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Status picker shared by the default setting and every project row. */
function StatusSelect({
  value,
  onChange,
  triggerClassName = "w-44",
}: {
  value: ProjectStatus;
  onChange: (status: ProjectStatus) => void;
  triggerClassName?: string;
}) {
  return (
    <Select
      items={STATUS_LABEL}
      value={value}
      onValueChange={(v) => v && onChange(v as ProjectStatus)}
    >
      <SelectTrigger className={triggerClassName}>
        <SelectValue>
          {(v) => <StatusGlyph status={(v as ProjectStatus) ?? "active"} />}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {(Object.keys(STATUS_LABEL) as ProjectStatus[]).map((s) => (
          <SelectItem key={s} value={s}>
            <StatusGlyph status={s} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ProjectsTab() {
  const projects = useProjects();
  const settings = useSettings();
  const invalidate = useInvalidateAll();
  const [editing, setEditing] = useState<{ open: boolean; project: ProjectRow | null }>({
    open: false,
    project: null,
  });

  async function setDefaultStatus(status: ProjectStatus) {
    const uid = userId();
    if (!uid) return;
    try {
      await client.records("user_settings").update(uid, { default_project_status: status });
      invalidate();
      toast.success(`New projects start as ${STATUS_LABEL[status].toLowerCase()}`);
    } catch (err) {
      toast.error(humanError(err));
    }
  }

  async function setStatus(project: ProjectRow, status: ProjectStatus) {
    if (status === project.status) return;
    try {
      await client.records("projects").update(project.id, { status });
      invalidate();
    } catch (err) {
      toast.error(humanError(err));
    }
  }

  /** Rewrites `sort_order` from the given id sequence, touching only rows that changed. */
  async function commitOrder(rows: ProjectRow[]) {
    try {
      await Promise.all(
        rows.flatMap((p, i) =>
          p.sort_order === i ? [] : [client.records("projects").update(p.id, { sort_order: i })],
        ),
      );
      invalidate();
    } catch (err) {
      toast.error(humanError(err));
    }
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= list.length) return;
    const rows = [...list];
    const [moved] = rows.splice(from, 1);
    rows.splice(to, 0, moved);
    return commitOrder(rows);
  }

  if (projects.isPending) return <Skeleton className="h-64 w-full" />;

  const list = sortProjects(projects.data ?? []);

  /** Back to 0 everywhere restores the API order (newest first). */
  async function resetOrder() {
    const moved = list.filter((p) => p.sort_order !== 0);
    if (moved.length === 0) return;
    try {
      await Promise.all(
        moved.map((p) => client.records("projects").update(p.id, { sort_order: 0 })),
      );
      invalidate();
      toast.success("Order reset — newest first");
    } catch (err) {
      toast.error(humanError(err));
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Default status</CardTitle>
          <CardDescription>
            Status new projects start with. Existing projects keep theirs — change those below.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <StatusSelect
            value={settings.data?.default_project_status ?? "active"}
            onChange={setDefaultStatus}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Projects</CardTitle>
          <CardDescription>
            Order decides how projects appear on the Projects page and in the pickers; Reset puts
            them back newest-first. Archived projects drop out of the entry split picker and the
            Entries filter, so they stop competing for attention.
          </CardDescription>
          <CardAction>
            <Button
              variant="ghost"
              size="sm"
              className="text-xs"
              onClick={resetOrder}
              disabled={list.length < 2}
            >
              <RotateCcw className="size-3.5" /> Reset order
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {list.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No projects yet — create one from the Projects page.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">Order</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead className="w-48">Status</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((p, i) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          aria-label={`Move ${p.name} up`}
                          disabled={i === 0}
                          onClick={() => move(i, i - 1)}
                        >
                          <ArrowUp className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          aria-label={`Move ${p.name} down`}
                          disabled={i === list.length - 1}
                          onClick={() => move(i, i + 1)}
                        >
                          <ArrowDown className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        <span
                          className="flex size-7 shrink-0 items-center justify-center rounded-md"
                          style={{
                            backgroundColor: `${p.color ?? "#6366f1"}22`,
                            color: p.color ?? "#6366f1",
                          }}
                        >
                          <ProjectIcon icon={p.icon} />
                        </span>
                        <span className="max-w-52 truncate font-medium">{p.name}</span>
                      </span>
                    </TableCell>
                    <TableCell>
                      <StatusSelect
                        value={p.status}
                        onChange={(s) => setStatus(p, s)}
                        triggerClassName="w-40"
                      />
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${p.name}`}
                        onClick={() => setEditing({ open: true, project: p })}
                      >
                        <Pencil className="size-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ProjectDialog
        open={editing.open}
        project={editing.project}
        onOpenChange={(o) => setEditing((d) => ({ ...d, open: o }))}
      />
    </div>
  );
}

function AppearanceTab() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Theme</CardTitle>
        <CardDescription>
          System follows your OS setting; Light and Dark pin it. Charts, badges and the sidebar all
          re-tint from the same tokens.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ThemeButtons />
      </CardContent>
    </Card>
  );
}

function AccountTab() {
  const user = useUser();
  const [pwOpen, setPwOpen] = useState(false);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Account</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-4">
          <div className="text-sm">
            <span className="text-muted-foreground">Username:</span>{" "}
            <span className="font-medium">{user?.username ?? user?.id}</span>
          </div>
        </div>
        <Separator />
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setPwOpen(true)}>
            Change password
          </Button>
        </div>
        <Dialog open={pwOpen} onOpenChange={setPwOpen}>
          <DialogContent>
            <ChangePasswordForm onDone={() => setPwOpen(false)} />
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
