import type { EntryType } from "./types";

export interface PresetCategory {
  name: string;
  icon: string;
  kind: EntryType;
}

const EXPENSE_PRESETS: [string, string][] = [
  ["Custom", "lucide:shapes"],
  ["Project Management", "lucide:kanban"],
  ["Documentation", "lucide:file-text"],
  ["LLM Token Plan", "lucide:sparkles"],
  ["UI Library", "lucide:layout-template"],
  ["Icons", "lucide:shapes"],
  ["Stock Images", "lucide:image"],
  ["Image Compression", "lucide:minimize-2"],
  ["Source Version Control", "lucide:git-branch"],
  ["API Testing", "lucide:flask-conical"],
  ["Backend Service", "lucide:server"],
  ["Authentication", "lucide:shield-check"],
  ["User Management", "lucide:users"],
  ["Database", "lucide:database"],
  ["OSS Storage", "lucide:hard-drive"],
  ["Market Analysis", "lucide:search"],
  ["Key-Value Cache", "lucide:zap"],
  ["Mailing Service", "lucide:mail"],
  ["Password Management", "lucide:key-round"],
  ["Secret Management", "lucide:lock"],
  ["CI/CD", "lucide:workflow"],
  ["VPS", "lucide:server-cog"],
  ["Domain", "lucide:globe"],
  ["Log Analysis", "lucide:scroll-text"],
  ["Observability", "lucide:activity"],
  ["Error Tracking", "lucide:bug"],
  ["Performance Monitoring", "lucide:gauge"],
  ["Product Analytics", "lucide:chart-column"],
  ["User Behavior Analytics", "lucide:mouse-pointer-click"],
  ["Automation", "lucide:bot"],
];

const INCOME_PRESETS: [string, string][] = [
  ["Sales", "lucide:shopping-cart"],
  ["Subscriptions", "lucide:repeat"],
  ["Services", "lucide:heart-handshake"],
  ["Other Income", "lucide:coins"],
];

export const PRESET_CATEGORIES: PresetCategory[] = [
  ...EXPENSE_PRESETS.map(([name, icon]) => ({ name, icon, kind: "expense" as const })),
  ...INCOME_PRESETS.map(([name, icon]) => ({ name, icon, kind: "income" as const })),
];

/** Icons shown in the picker before a search is run. */
export const CURATED_ICONS: string[] = [
  ...new Set([
    "lucide:rocket",
    "lucide:folder",
    "lucide:receipt",
    "lucide:calendar-clock",
    "lucide:settings",
    "lucide:layout-dashboard",
    ...PRESET_CATEGORIES.map((c) => c.icon),
  ]),
];

/** Bucket key for entries with no project split. */
export const UNASSIGNED = "__unassigned__";
