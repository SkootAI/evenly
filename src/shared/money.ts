/** Money is always an integer number of minor units (paise, cents). */

export const CURRENCIES = {
  INR: { symbol: "₹", digits: 2, locale: "en-IN", name: "Indian rupee" },
  USD: { symbol: "$", digits: 2, locale: "en-US", name: "US dollar" },
  EUR: { symbol: "€", digits: 2, locale: "en-IE", name: "Euro" },
  GBP: { symbol: "£", digits: 2, locale: "en-GB", name: "British pound" },
  AED: { symbol: "AED", digits: 2, locale: "en-AE", name: "UAE dirham" },
  SGD: { symbol: "S$", digits: 2, locale: "en-SG", name: "Singapore dollar" },
  THB: { symbol: "฿", digits: 2, locale: "en-US", name: "Thai baht" },
  JPY: { symbol: "¥", digits: 0, locale: "ja-JP", name: "Japanese yen" },
} as const;

export type CurrencyCode = keyof typeof CURRENCIES;
export const CURRENCY_CODES = Object.keys(CURRENCIES) as CurrencyCode[];

export function isCurrency(code: string): code is CurrencyCode {
  return code in CURRENCIES;
}

function meta(currency: string) {
  return isCurrency(currency) ? CURRENCIES[currency] : CURRENCIES.INR;
}

export function minorDigits(currency: string): number {
  return meta(currency).digits;
}

/** Parses user input like "1,240.5" into minor units. Returns null when it isn't a positive amount. */
export function parseAmount(input: string, currency: string): number | null {
  const cleaned = input.replace(/[,\s]/g, "");
  if (!/^\d*\.?\d*$/.test(cleaned) || cleaned === "" || cleaned === ".") return null;
  const digits = minorDigits(currency);
  const [whole, frac = ""] = cleaned.split(".");
  if (frac.length > digits) return null;
  const minor = Number(whole || "0") * 10 ** digits + Number(frac.padEnd(digits, "0") || "0");
  return Number.isSafeInteger(minor) ? minor : null;
}

/** Minor units to a plain input string, e.g. 124050 → "1240.5". */
export function toInputString(minor: number, currency: string): string {
  const digits = minorDigits(currency);
  if (digits === 0) return String(minor);
  const value = minor / 10 ** digits;
  return Number.isInteger(value) ? String(value) : value.toFixed(digits).replace(/0$/, "");
}

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(currency: string, fraction: boolean, compact: boolean) {
  const key = `${currency}:${fraction}:${compact}`;
  let f = formatters.get(key);
  if (!f) {
    const m = meta(currency);
    f = new Intl.NumberFormat(m.locale, {
      style: "currency",
      currency: isCurrency(currency) ? currency : "INR",
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: fraction ? m.digits : 0,
      maximumFractionDigits: compact ? 1 : fraction ? m.digits : 0,
      notation: compact ? "compact" : "standard",
    });
    formatters.set(key, f);
  }
  return f;
}

/**
 * Formats minor units for display. Whole amounts drop their decimals (₹1,200, not ₹1,200.00).
 * The sign is never shown: direction is always said in words or colour next to the amount.
 * `whole` rounds to the nearest whole unit, for summaries.
 */
export function formatMoney(minor: number, currency: string, opts: { compact?: boolean; whole?: boolean } = {}): string {
  const digits = minorDigits(currency);
  const abs = opts.whole ? Math.round(Math.abs(minor) / 10 ** digits) * 10 ** digits : Math.abs(minor);
  const whole = abs % 10 ** digits === 0;
  return formatter(currency, !whole, !!opts.compact && abs >= 100_000 * 10 ** digits).format(abs / 10 ** digits);
}

export function currencySymbol(currency: string): string {
  return meta(currency).symbol;
}
