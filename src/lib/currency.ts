/** ISO-4217 code → ISO-3166 alpha-2 region; Iconify's flag collection uses `flag:<region>-1x1`. */
export const CURRENCY_REGIONS: Record<string, string> = {
  USD: "us",
  EUR: "eu",
  GBP: "gb",
  CHF: "ch",
  JPY: "jp",
  CNY: "cn",
  HKD: "hk",
  TWD: "tw",
  SGD: "sg",
  AUD: "au",
  CAD: "ca",
  KRW: "kr",
  INR: "in",
  THB: "th",
  MYR: "my",
  VND: "vn",
  PHP: "ph",
  IDR: "id",
  NZD: "nz",
  SEK: "se",
  NOK: "no",
  DKK: "dk",
  PLN: "pl",
  CZK: "cz",
  HUF: "hu",
  RON: "ro",
  BRL: "br",
  MXN: "mx",
  ZAR: "za",
  AED: "ae",
  TRY: "tr",
};

export function currencyIcon(code: string): string {
  const region = CURRENCY_REGIONS[code];
  return region ? `flag:${region}-1x1` : "lucide:banknote";
}
