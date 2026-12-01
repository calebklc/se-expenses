export type EntryType = "expense" | "income";
export type ProjectStatus = "active" | "paused" | "archived";

export interface ProjectRow {
  id: string;
  user: string;
  name: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  status: ProjectStatus;
  budget_amount: number | null;
  sort_order: number;
  created: number;
  updated: number;
}

export interface CategoryRow {
  id: string;
  user: string;
  name: string;
  icon: string | null;
  kind: EntryType;
  created: number;
}

export interface EntryRow {
  id: string;
  user: string;
  type: EntryType;
  title: string;
  /** Iconify name, e.g. "lucide:server-cog"; falls back to the category icon. */
  icon: string | null;
  category: string | null;
  amount: number;
  currency: string;
  amount_primary_override: number | null;
  occurred_on: string;
  notes: string | null;
  /** JSON string[] */
  tags: string;
  recurring: string | null;
  created: number;
  updated: number;
}

export interface EntryProjectRow {
  id: string;
  user: string;
  entry: string;
  project: string;
  weight: number;
}

export interface RecurringRuleRow {
  id: string;
  user: string;
  type: EntryType;
  title: string;
  icon: string | null;
  category: string | null;
  amount: number;
  currency: string;
  amount_primary_override: number | null;
  interval: "daily" | "weekly" | "monthly" | "yearly";
  interval_count: number;
  start_date: string;
  next_date: string;
  end_date: string | null;
  auto_post: number;
  notes: string | null;
  /** JSON string[] */
  tags: string;
  /** JSON {project:string, weight:number}[] */
  projects: string;
  created: number;
  updated: number;
}

export interface CurrencyRateRow {
  id: string;
  user: string;
  currency: string;
  rate: number;
  is_custom: number;
  updated: number;
}

export interface UserSettingsRow {
  user: string;
  primary_currency: string;
  default_project_status: ProjectStatus;
  created: number;
  updated: number;
}

/** Split target used by entry dialogs and recurring rules. */
export interface SplitTarget {
  project: string;
  weight: number;
}
