import { Icon } from "@iconify/react";
import type { EntryType } from "@/lib/types";

/** Single source of truth for how the two ledger types are drawn. */
export const TYPE_ICON: Record<EntryType, string> = {
  expense: "lucide:receipt",
  income: "lucide:trending-up",
};

export const TYPE_LABEL: Record<EntryType, string> = {
  expense: "Expense",
  income: "Income",
};

/** Option row content for a type `SelectItem`. */
export function TypeOption({ type }: { type: EntryType }) {
  return (
    <>
      <Icon icon={TYPE_ICON[type]} className="size-4" />
      {TYPE_LABEL[type]}
    </>
  );
}

/**
 * Trigger content for a type `Select`, used as `<SelectValue>{(v) => <TypeValue …/>}</SelectValue>`.
 * Values outside the two types (e.g. the "no filter" option) render `allLabel` without an icon.
 */
export function TypeValue({ value, allLabel }: { value: unknown; allLabel?: string }) {
  const type = value === "expense" || value === "income" ? value : null;
  if (!type) return <>{allLabel ?? String(value ?? "")}</>;
  return (
    <>
      <Icon icon={TYPE_ICON[type]} className="size-4" />
      {TYPE_LABEL[type]}
    </>
  );
}
