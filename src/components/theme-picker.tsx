import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const OPTIONS = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
] as const;

/** Top-bar switch: the trigger shows the active choice, the menu offers all three. */
export function ThemeMenuButton() {
  const { theme = "system", setTheme } = useTheme();
  const active = OPTIONS.find((o) => o.value === theme) ?? OPTIONS[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" className="size-8" aria-label="Theme" />}
      >
        <active.icon className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {OPTIONS.map((o) => (
          <DropdownMenuItem key={o.value} onClick={() => setTheme(o.value)}>
            <o.icon className="size-4" /> {o.label}
            {theme === o.value && <Check className="ml-auto size-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Settings control: three explicit buttons, no click-to-open step. */
export function ThemeButtons() {
  const { theme = "system", setTheme } = useTheme();
  return (
    <div className="flex flex-wrap gap-2">
      {OPTIONS.map((o) => (
        <Button
          key={o.value}
          variant={theme === o.value ? "default" : "outline"}
          size="sm"
          onClick={() => setTheme(o.value)}
        >
          <o.icon className="size-4" /> {o.label}
        </Button>
      ))}
    </div>
  );
}
