import { useEffect, useState } from "react";
import { Icon } from "@iconify/react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CURATED_ICONS } from "@/lib/presets";

interface IconPickerProps {
  value: string | null;
  onChange: (name: string | null) => void;
  label?: string;
}

interface SearchResponse {
  icons: string[];
  limit: number;
  start: number;
  total: number;
}

async function searchIcons(query: string): Promise<string[]> {
  const resp = await fetch(
    `https://api.iconify.design/search?query=${encodeURIComponent(query)}&limit=64`,
  );
  if (!resp.ok) throw new Error(`icon search failed: ${resp.status}`);
  const data = (await resp.json()) as SearchResponse;
  return data.icons;
}

export function IconPicker({ value, onChange, label }: IconPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (query.trim() === "") {
      setResults(CURATED_ICONS);
      return;
    }
    const t = setTimeout(() => {
      searchIcons(query.trim())
        .then(setResults)
        .catch((e) => setError(String(e)));
    }, 300);
    return () => clearTimeout(t);
  }, [query, open]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            type="button"
            className="w-full justify-start gap-2 font-normal"
          />
        }
      >
        <Icon icon={value ?? "lucide:image"} className="size-5 shrink-0" />
        {/* Just the icon's own name; the collection prefix is noise. Full id stays in grid tooltips. */}
        <span className="truncate text-muted-foreground">
          {value ? value.split(":").pop() : label ? `Pick ${label} icon` : "Pick an icon"}
        </span>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Choose an icon</DialogTitle>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <Search className="size-4 text-muted-foreground" />
          <Input
            placeholder="Search Iconify (e.g. rocket, database)…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          {value && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
            >
              Clear
            </Button>
          )}
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="grid max-h-80 grid-cols-8 gap-1 overflow-y-auto">
          {results.map((name) => (
            <button
              key={name}
              type="button"
              title={name}
              className={`flex size-9 items-center justify-center rounded-md hover:bg-accent ${
                name === value ? "bg-accent ring-1 ring-ring" : ""
              }`}
              onClick={() => {
                onChange(name);
                setOpen(false);
              }}
            >
              <Icon icon={name} className="size-5" />
            </button>
          ))}
          {!error && results.length === 0 && (
            <p className="col-span-8 py-4 text-center text-sm text-muted-foreground">No matches.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
