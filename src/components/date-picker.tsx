import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { advanceDate } from "@/lib/recurring";
import { CalendarDays, ChevronDown } from "lucide-react";

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function fmtLong(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}

interface Preset {
  label: string;
  iso: () => string;
}

const PRESETS: Preset[] = [
  { label: "Today", iso: () => todayISO() },
  { label: "Yesterday", iso: () => advanceDate(todayISO(), "daily", -1) },
  { label: "Last week", iso: () => advanceDate(todayISO(), "weekly", -1) },
  { label: "Last month", iso: () => advanceDate(todayISO(), "monthly", -1) },
  { label: "Next week", iso: () => advanceDate(todayISO(), "weekly", 1) },
  { label: "Next month", iso: () => advanceDate(todayISO(), "monthly", 1) },
  { label: "Next quarter", iso: () => advanceDate(todayISO(), "monthly", 3) },
  { label: "Next year", iso: () => advanceDate(todayISO(), "yearly", 1) },
];

interface DatePickerProps {
  value: string;
  onChange: (iso: string) => void;
  placeholder?: string;
  /** Show a "No end date" button that calls onChange("") — for optional dates. */
  allowClear?: boolean;
  clearLabel?: string;
}

export function DatePicker({
  value,
  onChange,
  placeholder = "Pick a date",
  allowClear = false,
  clearLabel = "No end date",
}: DatePickerProps) {
  const [open, setOpen] = useState(false);

  function pick(iso: string) {
    onChange(iso);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between font-normal"
          />
        }
      >
        <span className={`flex items-center gap-2 ${value ? "" : "text-muted-foreground"}`}>
          <CalendarDays className="size-4" />
          {value ? fmtLong(value) : placeholder}
        </span>
        <ChevronDown className="size-4 shrink-0 opacity-50" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 gap-0 p-0">
        <div className="grid grid-cols-2 gap-1.5 p-2.5">
          {PRESETS.map((p) => {
            const iso = p.iso();
            return (
              <Button
                key={p.label}
                type="button"
                variant={value === iso ? "secondary" : "outline"}
                size="sm"
                className="justify-start text-xs"
                onClick={() => pick(iso)}
              >
                {p.label}
              </Button>
            );
          })}
        </div>
        <Separator />
        <div className="grid gap-2 p-2.5">
          <input
            type="date"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="h-9 w-full rounded-md border bg-background px-2 font-mono text-sm"
          />
          {allowClear && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-xs"
              onClick={() => pick("")}
            >
              {clearLabel}
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
