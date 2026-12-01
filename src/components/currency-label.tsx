import { Icon } from "@iconify/react";
import { currencyIcon } from "@/lib/currency";

export function CurrencyLabel({ code }: { code: string }) {
  return (
    <span className="flex items-center gap-2">
      <Icon icon={currencyIcon(code)} className="size-4 rounded-[3px]" />
      {code}
    </span>
  );
}
