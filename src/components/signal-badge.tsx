import { Icon } from "@iconify/react";
import { Archive, Minus, Pause, Play, TrendingDown, TrendingUp } from "lucide-react";
import { signal } from "@/lib/pnl";
import type { ProjectStatus } from "@/lib/types";

const STATUS_META: Record<
  ProjectStatus,
  { label: string; icon: typeof Play; tone: string; dot: string }
> = {
  active: {
    label: "Active",
    icon: Play,
    tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 ring-emerald-500/20",
    dot: "bg-emerald-500",
  },
  paused: {
    label: "Paused",
    icon: Pause,
    tone: "bg-amber-500/10 text-amber-700 dark:text-amber-400 ring-amber-500/20",
    dot: "bg-amber-500",
  },
  archived: {
    label: "Archived",
    icon: Archive,
    tone: "bg-muted text-muted-foreground ring-border",
    dot: "bg-zinc-400",
  },
};

/** Dot + icon + label, no pill background — for embedding in triggers and menus. */
export function StatusGlyph({ status }: { status: ProjectStatus }) {
  const { label, icon: Ic, dot } = STATUS_META[status];
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-2 rounded-full ${dot}`} />
      <Ic className="size-3.5" />
      <span className="font-medium">{label}</span>
    </span>
  );
}

export function StatusBadge({
  status,
  pulse = true,
  className,
}: {
  status: ProjectStatus;
  pulse?: boolean;
  className?: string;
}) {
  const { label, icon: Ic, tone, dot } = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold tracking-wide uppercase ring-1 ${tone} ${className ?? ""}`}
    >
      <span className="relative flex size-2">
        {status === "active" && pulse && (
          <span
            className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 motion-reduce:animate-none ${dot}`}
          />
        )}
        <span className={`relative inline-flex size-2 rounded-full ${dot}`} />
      </span>
      <Ic className="size-3" />
      {label}
    </span>
  );
}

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
