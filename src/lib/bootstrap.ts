import { useEffect, useRef } from "react";
import { CreateOperation } from "trailbase";
import { useUser } from "@/components/auth-provider";
import { DEFAULT_RATES } from "./fx";
import { useSettings, runOperations } from "./queries";
import { PRESET_CATEGORIES } from "./presets";

/**
 * Idempotent first-load seed: when the signed-in user has no `user_settings` row yet,
 * create it plus default FX rates and preset categories in one transaction.
 */
export function useBootstrap() {
  const user = useUser();
  const settings = useSettings();
  const seeded = useRef(false);

  useEffect(() => {
    if (!user || settings.isPending || settings.isError || seeded.current) return;
    if (settings.data) return;
    seeded.current = true;
    const uid = user.id;
    runOperations([
      new CreateOperation("user_settings", { user: uid, primary_currency: "USD" }),
      ...Object.entries(DEFAULT_RATES).map(
        ([currency, rate]) =>
          new CreateOperation("currency_rates", { user: uid, currency, rate, is_custom: 0 }),
      ),
      ...PRESET_CATEGORIES.map(
        (c) =>
          new CreateOperation("categories", {
            user: uid,
            name: c.name,
            icon: c.icon,
            kind: c.kind,
          }),
      ),
    ]).catch((err) => console.error("bootstrap failed", err));
  }, [user, settings.isPending, settings.isError, settings.data]);
}
