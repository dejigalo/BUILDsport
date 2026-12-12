import { americanToDecimal, centsMoved, decimalToAmerican, parlayDecimal, parseAmerican, profitUnits } from "@/lib/odds";
import { priceKey, type Game, type Leg, type SheetSettlement, type Slip, type SlipGrade, type SlipResult } from "@/lib/sheet";

const RUNNER_BAND = { min: americanToDecimal(100), max: Number.POSITIVE_INFINITY };

const BANDS: Record<Slip["name"], { min: number; max: number }> = {
  "Core 1": { min: americanToDecimal(-250), max: americanToDecimal(175) },
  "Core 2": { min: americanToDecimal(150), max: americanToDecimal(800) },
  Lottery: { min: americanToDecimal(800), max: Number.POSITIVE_INFINITY },
  Moonshot: { min: americanToDecimal(15000), max: americanToDecimal(28000) },
  NHL: RUNNER_BAND,
  NBA: RUNNER_BAND,
  NFL: RUNNER_BAND,
  EPL: RUNNER_BAND,
  "Serie A": RUNNER_BAND,
  Multi: RUNNER_BAND,
};

export function fitsBand(name: Slip["name"], decimal: number): boolean {
  const band = BANDS[name];
  return decimal >= band.min - 1e-9 && decimal <= band.max + 1e-9;
}

export function bandNote(name: Slip["name"]): string {
  if (name === "Core 1") return "Outside the short band (-250 to +175).";
  if (name === "Core 2") return "Outside the medium band (+150 to +800).";
  if (name === "Lottery") return "Outside the long band (+800 or longer).";
  if (name === "Moonshot") return "Outside the moonshot band (+15000 to +28000).";
  return "Needs more priced games.";
}

export function legKey(leg: Pick<Leg, "gameId" | "market" | "selection">): string {
  return `${leg.gameId}:${leg.market}:${leg.selection}`;
}

export function parseLine(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const cleaned = String(raw).trim().replace(/^[ou]/i, "");
  const n = Number(cleaned.replace(/[^\d.+-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

export function lockedLine(leg: Pick<Leg, "market" | "description" | "line">): string | null {
  if (leg.line) return leg.line;
  if (leg.market === "total") {
    const match = leg.description.match(/\b(?:over|under)\s+([ou]?\d+(?:\.\d+)?)/i);
    return match?.[1] ?? null;
  }
  if (leg.market === "spread") {
    const signed = [...leg.description.matchAll(/[+-]\d+(?:\.\d+)?/g)].map((match) => match[0]);
    return signed.length >= 2 ? signed[0] : null;
  }
  return null;
}

function linesDiffer(locked: string | null, current: string | null): boolean {
  const a = parseLine(locked);
  const b = parseLine(current);
  if (a === null || b === null) return false;
  return a !== b;
}

function priceText(market: Leg["market"], line: string | null, american: string): string {
  if (market === "ml") return american;
  const number = parseLine(line);
  return number === null ? american : `${number} ${american}`;
}

export function watchLeg(leg: Leg, game: Game | undefined): { key: string; watch: "same" | "moved" | "live" | "final" | "off"; note: string } {
  const key = legKey(leg);
  if (!game) return { key, watch: "off", note: "Off the board" };
  if (game.final && game.homeScore !== null && game.awayScore !== null) {
    return {
      key,
      watch: "final",
      note: `Final ${game.awayAbbr} ${game.awayScore}, ${game.homeAbbr} ${game.homeScore}`,
    };
  }
  if (game.state === "in") {
    const score =
      game.homeScore !== null && game.awayScore !== null
        ? ` ${game.awayAbbr} ${game.awayScore}, ${game.homeAbbr} ${game.homeScore}`
        : "";
    return { key, watch: "live", note: `Live${score}` };
  }
  const price = game.prices[priceKey(leg.market, leg.selection)];
  if (!price || game.state !== "pre") return { key, watch: "off", note: "Off the board" };
  const cents = centsMoved(leg.price, price.american);
  const moved = linesDiffer(lockedLine(leg), price.line) || (cents !== null && cents >= 15);
  const shown = priceText(leg.market, price.line, price.american);
  if (moved) return { key, watch: "moved", note: `Moved to ${shown} · pass` };
  return { key, watch: "same", note: `Still ${shown}` };
}

function gradeLeg(leg: Leg, game: Game | undefined): SlipResult {
  if (!game?.final || game.homeScore === null || game.awayScore === null) return "pending";
  const home = game.homeScore;
  const away = game.awayScore;
  if (leg.market === "ml") {
    if (home === away) return leg.selection === "draw" ? "win" : "loss";
    const winner = home > away ? "home" : "away";
    return leg.selection === winner ? "win" : "loss";
  }
  const line = parseLine(lockedLine(leg));
  if (line === null) return "pending";
  if (leg.market === "spread") {
    const margin = (leg.selection === "home" ? home - away : away - home) + line;
    if (margin > 0) return "win";
    if (margin < 0) return "loss";
    return "push";
  }
  const total = home + away;
  if (total === line) return "push";
  if (leg.selection === "over") return total > line ? "win" : "loss";
  if (leg.selection === "under") return total < line ? "win" : "loss";
  return "pending";
}

export function settleSlip(slip: Slip, games: Map<string, Game>): SlipGrade {
  const legs = slip.legs.map((leg) => ({ key: legKey(leg), result: gradeLeg(leg, games.get(leg.gameId)) }));
  if (legs.some((leg) => leg.result === "loss")) {
    return { name: slip.name, result: "loss", units: -slip.unit, detail: "", legs };
  }
  if (legs.some((leg) => leg.result === "pending")) {
    return { name: slip.name, result: "pending", units: 0, detail: "", legs };
  }
  const alive = slip.legs.filter((_, index) => legs[index]?.result === "win");
  if (alive.length === 0) {
    return { name: slip.name, result: "push", units: 0, detail: "", legs };
  }
  const prices = alive
    .map((leg) => parseAmerican(leg.price))
    .filter((price): price is number => price !== null);
  if (prices.length !== alive.length) {
    return { name: slip.name, result: "pending", units: 0, detail: "", legs };
  }
  const odds = alive.length === slip.legs.length ? slip.odds : decimalToAmerican(parlayDecimal(prices));
  const pushed = legs.some((leg) => leg.result === "push");
  return {
    name: slip.name,
    result: "win",
    units: profitUnits(slip.unit, odds, "win"),
    detail: pushed ? "pushed leg off" : "",
    legs,
  };
}

export function settleCard(card: { cards: Slip[] }, games: Map<string, Game>): SheetSettlement {
  return { slips: card.cards.map((slip) => settleSlip(slip, games)) };
}

export function isSettlement(value: unknown): value is SheetSettlement {
  if (!value || typeof value !== "object") return false;
  const slips = (value as { slips?: unknown }).slips;
  return Array.isArray(slips);
}
