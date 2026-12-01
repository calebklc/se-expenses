import { useState, type ReactNode } from "react";
import { Icon } from "@iconify/react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export interface SelectOption {
  value: string;
  label: string;
  /** Iconify icon name shown in the option row and (by default) the trigger. */
  icon?: string | null;
  /** Extra search terms beyond value+label. */
  keywords?: string[];
  /** CSS color for the option icon (e.g. category tone). */
  color?: string;
}

interface SearchableSelectProps {
  options: SelectOption[];
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  className?: string;
  /** Custom trigger content; defaults to option icon + label. */
  renderValue?: (selected: SelectOption | undefined) => ReactNode;
}

/** Select replacement with a built-in search box (Popover + Command). */
export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  emptyText = "No results.",
  className,
  renderValue,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);

  return (
    <Popover open={open} onOpenChange={setOpen} modal={false}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            title={selected?.label}
            className={cn("w-full justify-between font-normal", className)}
          />
        }
      >
        {renderValue ? (
          renderValue(selected)
        ) : selected ? (
          <span className="flex min-w-0 items-center gap-2 truncate">
            {selected.icon && (
              <Icon
                icon={selected.icon}
                className="size-4 shrink-0"
                style={selected.color ? { color: selected.color } : undefined}
              />
            )}
            {selected.label}
          </span>
        ) : (
          <span className="text-muted-foreground">{placeholder}</span>
        )}
        <ChevronsUpDown className="ml-1 size-4 shrink-0 opacity-50" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-auto max-w-[min(28rem,90vw)] min-w-(--anchor-width) gap-0 p-0"
      >
        <Command>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup>
              {options.map((o) => (
                <CommandItem
                  key={o.value}
                  value={o.value}
                  keywords={[o.label, ...(o.keywords ?? [])]}
                  onSelect={(v) => {
                    onChange(v as string);
                    setOpen(false);
                  }}
                >
                  {o.icon && (
                    <Icon
                      icon={o.icon}
                      className="size-4"
                      style={o.color ? { color: o.color } : undefined}
                    />
                  )}
                  <span className="flex-1 truncate whitespace-nowrap">{o.label}</span>
                  <Check
                    className={o.value === value ? "size-4 opacity-100" : "size-4 opacity-0"}
                  />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
