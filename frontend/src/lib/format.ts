// Presentation helpers shared across the UI (money, category labels).

/** Human-readable Spanish labels for backend category slugs. */
const CATEGORY_LABELS: Record<string, string> = {
  alimentacion: "Alimentación",
  transporte: "Transporte",
  vivienda: "Vivienda",
  servicios: "Servicios",
  salud: "Salud",
  entretenimiento: "Entretenimiento",
  educacion: "Educación",
  ropa: "Ropa",
  tecnologia: "Tecnología",
  viajes: "Viajes",
  restaurantes: "Restaurantes",
  combustible: "Combustible",
  estacionamiento: "Estacionamiento",
  suscripciones: "Suscripciones",
  gimnasio: "Gimnasio",
  mascotas: "Mascotas",
  regalos: "Regalos",
  imprevistos: "Imprevistos",
  otros: "Otros",
};

export function categoryLabel(slug: string): string {
  return CATEGORY_LABELS[slug] ?? slug.charAt(0).toUpperCase() + slug.slice(1);
}

// Currencies with no minor unit in everyday use: amounts are shown as whole
// numbers (e.g. COP $1000, not $1000,00). Everything else keeps Intl's
// per-currency default (USD/MXN/EUR/PEN → 2 decimals).
const ZERO_DECIMAL_CURRENCIES = new Set([
  "COP",
  "CLP",
  "PYG",
  "JPY",
  "KRW",
  "VND",
  "ISK",
  "HUF",
  "XAF",
  "XOF",
]);

// One Intl.NumberFormat per currency, built lazily and reused (formatters are
// relatively expensive to construct, and formatMoney runs on every row).
const formatterCache = new Map<string, Intl.NumberFormat>();

function formatterFor(currency: string, withCents = false): Intl.NumberFormat {
  const key = withCents ? `${currency}|cents` : currency;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat("es", {
      style: "currency",
      currency,
      // Each user has a single currency, so the narrow symbol reads cleanly as
      // "$" instead of "MX$"/"COP".
      currencyDisplay: "narrowSymbol",
      ...(withCents
        ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
        : ZERO_DECIMAL_CURRENCIES.has(currency)
          ? { maximumFractionDigits: 0 }
          : {}),
    });
    formatterCache.set(key, formatter);
  }
  return formatter;
}

export type MoneyOptions = {
  /** Show cents when the amount really has them, even for zero-decimal currencies.
   *  For single-movement rows, where "26,52" must not read as "27". */
  exact?: boolean;
};

/** True when the amount has a non-zero cents part (float noise like
 *  0.30000000000000004 is absorbed by rounding to cents first). */
export function hasCents(amount: number): boolean {
  return Math.round(Math.abs(amount) * 100) % 100 !== 0;
}

/**
 * Format a decimal string (from the API) as currency in the user's currency.
 * Defaults to COP so existing call sites keep working until a currency is
 * threaded in. Zero-decimal currencies (COP, CLP, JPY, …) drop the cents unless
 * `exact` is set AND the amount has cents; others keep Intl's default minor units.
 */
export function formatMoney(
  value: string | number,
  currency: string = "COP",
  { exact = false }: MoneyOptions = {},
): string {
  const amount = typeof value === "number" ? value : Number(value);
  if (Number.isNaN(amount)) return "—";
  const withCents = exact && ZERO_DECIMAL_CURRENCIES.has(currency) && hasCents(amount);
  return formatterFor(currency, withCents).format(amount);
}

const percentFormatter = new Intl.NumberFormat("es", { maximumFractionDigits: 1 });

/** A percentage (already ×100, e.g. 88.5) in Spanish format: "88,5%". */
export function formatPercent(pct: number): string {
  return `${percentFormatter.format(pct)}%`;
}

/** Spanish month names, lowercase, January first. */
export const MONTHS_ES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

/** Format an ISO date (YYYY-MM-DD) as a short "3 jul" label. */
export function formatDayMonth(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("es-ES", { day: "numeric", month: "short" });
}

/** The calendar month of `now` (local time) as "YYYY-MM". */
export function currentMonthKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}
