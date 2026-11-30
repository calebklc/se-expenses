import { CreateOperation, UpdateOperation } from "trailbase";
import { client, userId } from "./trailbase";

/**
 * Units of `currency` per 1 USD (USD pivot). Bundled snapshot so the app works offline;
 * "Refresh rates" fetches live values and updates non-custom rows.
 */
export const DEFAULT_RATES: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.77,
  CHF: 0.88,
  JPY: 159,
  CNY: 6.65,
  HKD: 7.83,
  TWD: 32,
  SGD: 1.29,
  AUD: 1.51,
  CAD: 1.43,
  KRW: 1365,
  INR: 83.5,
  THB: 34.5,
  MYR: 4.45,
  VND: 25400,
  PHP: 56.5,
  IDR: 15600,
  NZD: 1.64,
  SEK: 10.6,
  NOK: 10.7,
  DKK: 6.87,
  PLN: 3.98,
  CZK: 22.9,
  HUF: 355,
  RON: 4.58,
  BRL: 5.4,
  MXN: 18.1,
  ZAR: 18.6,
  AED: 3.67,
  TRY: 32.5,
};

interface RateRow {
  id: string;
  currency: string;
  is_custom: number;
}

/**
 * Fetch latest USD-based rates from Frankfurter and upsert every stored row that is not
 * custom. Returns the number of operations applied. Requires internet.
 */
export async function refreshRates(): Promise<number> {
  const uid = userId();
  if (!uid) throw new Error("not signed in");
  const resp = await fetch("https://api.frankfurter.dev/v1/latest?base=USD");
  if (!resp.ok) throw new Error(`rates fetch failed: ${resp.status}`);
  const data = (await resp.json()) as { rates: Record<string, number> };
  const rows = await client
    .records<RateRow>("currency_rates")
    .list({ pagination: { limit: 1000 } });
  const ops = [];
  for (const [currency, rate] of Object.entries(data.rates)) {
    const existing = rows.records.find((r) => r.currency === currency);
    if (existing) {
      if (existing.is_custom) continue;
      ops.push(new UpdateOperation("currency_rates", existing.id, { rate }));
    } else {
      ops.push(new CreateOperation("currency_rates", { user: uid, currency, rate, is_custom: 0 }));
    }
  }
  const results = await client.execute(ops, true);
  return results.filter((r) => !r.error).length;
}
