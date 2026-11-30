import { Icon } from "@iconify/react";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { signal } from "@/lib/pnl";

const META = {
  profitable: {
    icon: TrendingUp,
    className: "text-emerald-600 dark:text-emerald-400",
    label: "Profitable",
  },
  unprofitable: {
    icon: TrendingDown,
    className: "text-red-600 dark:text-red-400",
    label: "Unprofitable",
  },
  "break-even": { icon: Minus, className: "text-muted-foreground", label: "Break-even" },
} as const;

export function SignalIcon({ net, className = "size-4" }: { net: number; className?: string }) {
  const { icon: Ic, className: tone } = META[signal(net)];
  return <Ic className={`${tone} ${className}`} />;
}

export function SignalLabel({ net }: { net: number }) {
  const s = signal(net);
  const { className, label } = META[s];
  return (
    <span className={`inline-flex items-center gap-1 text-sm font-medium ${className}`}>
      <SignalIcon net={net} />
      {label}
    </span>
  );
}

export function ProjectIcon({ icon, fallback }: { icon: string | null; fallback?: string }) {
  return <Icon icon={icon ?? fallback ?? "lucide:folder"} className="size-5" />;
}
