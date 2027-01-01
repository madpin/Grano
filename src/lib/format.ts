const nf = (digits: number) =>
  new Intl.NumberFormat("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Grams with thousands separator, e.g. "5.600 g". */
export function fmtG(grams: number): string {
  return `${nf(0).format(Math.round(grams))} g`;
}

/** Grams with up to 1 decimal (for per-plate fractional values). */
export function fmtGFine(grams: number): string {
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(grams)} g`;
}

/** Kilograms, e.g. "12,35 kg". */
export function fmtKg(grams: number, digits = 2): string {
  return `${nf(digits).format(grams / 1000)} kg`;
}

/** Auto: g below 10 kg, kg above. */
export function fmtMass(grams: number): string {
  return Math.abs(grams) < 10000 ? fmtG(grams) : fmtKg(grams);
}

export function fmtPct(bp: number): string {
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(bp / 100)}%`;
}

export function fmtInt(n: number): string {
  return nf(0).format(n);
}

export function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d.length === 10 ? `${d}T12:00:00` : d) : d;
  return date.toLocaleDateString("pt-BR", { timeZone: APP_TIMEZONE });
}

export function fmtDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Date(d).toLocaleString("pt-BR", { timeZone: APP_TIMEZONE, dateStyle: "short", timeStyle: "short" });
}

/** Parses "12,5" / "12.5" as a decimal number. Returns NaN if invalid. */
export function parseDecimal(input: unknown): number {
  if (typeof input === "number") return input;
  if (typeof input !== "string") return NaN;
  const s = input.trim().replace(/\s/g, "");
  if (!s) return NaN;
  // Accept "1.234,5" (pt-BR) and "1234.5".
  const normalized = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  return /^-?\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : NaN;
}

export function kgToG(input: unknown): number {
  const v = parseDecimal(input);
  return Number.isFinite(v) ? Math.round(v * 1000) : NaN;
}

export function pctToBp(input: unknown): number {
  const v = parseDecimal(input);
  return Number.isFinite(v) ? Math.round(v * 100) : NaN;
}

export function bpToPctInput(bp: number): string {
  return String(bp / 100).replace(".", ",");
}

/** Timezone used for "today" defaults and date display (factory local time). */
export const APP_TIMEZONE = process.env.NEXT_PUBLIC_APP_TIMEZONE || "America/Sao_Paulo";

/** Today's date (YYYY-MM-DD) in the factory's timezone — same result on server and client. */
export function todayLocal(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
