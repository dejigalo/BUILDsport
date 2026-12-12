export function parseAmerican(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const n = Number(String(raw).replace(/[^\d+-]/g, ""));
  if (!Number.isFinite(n) || n === 0) return null;
  return n;
}

export function americanToDecimal(american: number): number {
  if (american > 0) return 1 + american / 100;
  return 1 + 100 / Math.abs(american);
}

export function decimalToAmerican(decimal: number): string {
  if (!(decimal > 1)) return "—";
  if (decimal >= 2) return `+${Math.round((decimal - 1) * 100)}`;
  return `-${Math.round(100 / (decimal - 1))}`;
}

export function parlayDecimal(americans: number[]): number {
  return americans.reduce((product, price) => product * americanToDecimal(price), 1);
}

/** Profit in units if the parlay wins. Loss is -unit. Push is 0. */
export function profitUnits(unit: number, american: string, result: "win" | "loss" | "push"): number {
  if (result === "push") return 0;
  if (result === "loss") return -unit;
  const price = parseAmerican(american);
  if (price === null) return 0;
  if (price > 0) return Math.round(unit * (price / 100) * 100) / 100;
  return Math.round(unit * (100 / Math.abs(price)) * 100) / 100;
}

export function centsMoved(open: string | null, close: string): number | null {
  const a = parseAmerican(open);
  const b = parseAmerican(close);
  if (a === null || b === null) return null;
  return Math.abs(b - a);
}
