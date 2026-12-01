import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { client, userId } from "./trailbase";
import type {
  CategoryRow,
  CurrencyRateRow,
  EntryProjectRow,
  EntryRow,
  ProjectRow,
  RecurringRuleRow,
  UserSettingsRow,
} from "./types";

export const queryKeys = {
  all: ["records"] as const,
  projects: ["records", "projects"] as const,
  categories: ["records", "categories"] as const,
  entries: ["records", "entries"] as const,
  entryProjects: ["records", "entry_projects"] as const,
  recurring: ["records", "recurring_rules"] as const,
  rates: ["records", "currency_rates"] as const,
  settings: ["records", "user_settings"] as const,
};

const LIST_LIMIT = 500;

/**
 * Cursor-following list. Trailbase returns a cursor even on the final page, so terminate
 * on a short page — never on cursor presence alone.
 */
async function listAll<T>(api: string): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = await client.records<T>(api).list({
      pagination: { limit: LIST_LIMIT, ...(cursor ? { cursor } : {}) },
    });
    out.push(...page.records);
    if (page.records.length < LIST_LIMIT) break;
    if (!page.cursor || out.length >= 50_000) break;
    cursor = page.cursor;
  }
  return out;
}

export function useProjects() {
  return useQuery({ queryKey: queryKeys.projects, queryFn: () => listAll<ProjectRow>("projects") });
}

export function useCategories() {
  return useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => listAll<CategoryRow>("categories"),
  });
}

export function useEntries() {
  return useQuery({
    queryKey: queryKeys.entries,
    queryFn: async () => {
      const rows = await listAll<EntryRow>("entries");
      return rows.sort((a, b) =>
        a.occurred_on < b.occurred_on ? 1 : a.occurred_on > b.occurred_on ? -1 : 0,
      );
    },
  });
}

export function useEntryProjects() {
  return useQuery({
    queryKey: queryKeys.entryProjects,
    queryFn: () => listAll<EntryProjectRow>("entry_projects"),
  });
}

export function useRecurring() {
  return useQuery({
    queryKey: queryKeys.recurring,
    queryFn: async () => {
      const rows = await listAll<RecurringRuleRow>("recurring_rules");
      return rows.sort((a, b) => (a.next_date < b.next_date ? -1 : 1));
    },
  });
}

export function useRates() {
  return useQuery({
    queryKey: queryKeys.rates,
    queryFn: async () => {
      const rows = await listAll<CurrencyRateRow>("currency_rates");
      return Object.fromEntries(rows.map((r) => [r.currency, r.rate])) as Record<string, number>;
    },
  });
}

export function useRateRows() {
  return useQuery({
    queryKey: [...queryKeys.rates, "rows"],
    queryFn: () => listAll<CurrencyRateRow>("currency_rates"),
  });
}

export function useSettings() {
  return useQuery({
    queryKey: queryKeys.settings,
    queryFn: async () => {
      const rows = await listAll<UserSettingsRow>("user_settings");
      return rows[0] ?? null;
    },
  });
}

/** Everything the P&L pages need, in parallel. */
export function useLedger() {
  const projects = useProjects();
  const entries = useEntries();
  const splits = useEntryProjects();
  const rates = useRates();
  const settings = useSettings();
  const loading =
    projects.isPending ||
    entries.isPending ||
    splits.isPending ||
    rates.isPending ||
    settings.isPending;
  const primary = settings.data?.primary_currency ?? "USD";
  return { projects, entries, splits, rates, settings, primary, loading };
}

export function useInvalidateAll() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: queryKeys.all });
}

/** Every create must carry the owner (`_REQ_.user = _USER_.id` in the ACL). */
export async function createRecord<T extends Record<string, unknown>>(api: string, fields: T) {
  const uid = userId();
  if (!uid) throw new Error("not signed in");
  return client.records(api).create({ ...fields, user: uid });
}

export function useRecordMutation<T extends object>(
  api: string,
  kind: "create" | "update" | "delete",
) {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: async (arg: { id?: string; fields?: T }) => {
      const api_ = client.records(api);
      if (kind === "create") await createRecord(api, arg.fields as Record<string, unknown>);
      else if (kind === "update") await api_.update(arg.id!, arg.fields as Record<string, unknown>);
      else await api_.delete(arg.id!);
    },
    onSuccess: invalidate,
  });
}

export async function runOperations(ops: Parameters<typeof client.execute>[0]) {
  const results = await client.execute(ops, true);
  const failed = results.find((r) => r.error);
  if (failed) throw new Error(failed.error);
  return results;
}
