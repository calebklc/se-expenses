import { cn } from "@/lib/utils";

interface BrandMarkProps {
  className?: string;
  /**
   * `glass` — the 3D render, for large lockups (44px+).
   * `flat` — solid indigo tile with a thick glyph, stays crisp at sidebar size.
   */
  variant?: "glass" | "flat";
}

export function BrandMark({ className, variant = "glass" }: BrandMarkProps) {
  return (
    <img
      src={variant === "flat" ? "/brand-flat.png" : "/logo192.png"}
      alt=""
      width={variant === "flat" ? 256 : 192}
      height={variant === "flat" ? 256 : 192}
      className={cn("size-7 object-cover", className)}
    />
  );
}
