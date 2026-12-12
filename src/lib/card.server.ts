import { getSql } from "@/lib/db";
import { boardBrief, loadBoard, loadWeek } from "@/lib/board.server";
import { buildPropSheet } from "@/lib/props.server";
import { fitsBand, isSettlement } from "@/lib/grade";
import {
  americanToDecimal,
  decimalToAmerican,
  parseAmerican,
  parlayDecimal,
  profitUnits,
} from "@/lib/odds";
import {
  priceKey,
  torontoDate,
  isRunner,
  type DailyCard,
  type Game,
  type Leg,
  type Market,
  type Price,
  type SheetSettlement,
  type Side,
  type Slip,
} from "@/lib/sheet";

const SLIP_META: Record<Slip["name"], { unit: number }> = {
  "Core 1": { unit: 1 },
  "Core 2": { unit: 1 },
  Lottery: { unit: 0.2 },
  Moonshot: { unit: 0.1 },
  NHL: { unit: 0.1 },
  NBA: { unit: 0.1 },
  NFL: { unit: 0.1 },
  EPL: { unit: 0.1 },
  "Serie A": { unit: 0.1 },
  Multi: { unit: 0.1 },
};

const MARKETS = new Set<Market>(["ml", "spread", "total"]);
const SIDES = new Set<Side>(["home", "away", "draw", "over", "under"]);

type RawLeg = {
  gameId?: unknown;
  market?: unknown;
  selection?: unknown;
  reasoning?: unknown;
  risks?: unknown;
};

type RawSlip = {
  name?: unknown;
  legs?: unknown;
  overall_reasoning?: unknown;
  risks?: unknown;
};

function clip(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function legLabel(game: Game, market: Market, side: Side, american: string, line: string | null): string {
  if (market === "total") {
    const number = (line ?? "").replace(/^[ou]/i, "");
    const word = side === "over" ? "Over" : "Under";
    return `${game.awayAbbr} @ ${game.homeAbbr} ${word} ${number} ${american}`.replace(/\s+/g, " ");
  }
  if (side === "draw") return `${game.awayAbbr} @ ${game.homeAbbr} Draw ${american}`;
  const team = side === "home" ? game.homeName : game.awayName;
  if (market === "ml") return `${team} ML ${american}`;
  return `${team} ${line ?? ""} ${american}`.replace(/\s+/g, " ");
}

function priceSlip(name: Slip["name"], raw: RawSlip, games: Map<string, Game>): Slip | null {
  const meta = SLIP_META[name];
  if (!Array.isArray(raw.legs)) return null;
  const used = new Set<string>();
  const legs: Leg[] = [];
  for (const item of raw.legs as RawLeg[]) {
    if (legs.length >= (name === "Lottery" ? 6 : 3)) break;
    const gameId = typeof item.gameId === "string" ? item.gameId : "";
    const market = item.market as Market;
    const selection = item.selection as Side;
    if (!MARKETS.has(market) || !SIDES.has(selection) || used.has(gameId)) continue;
    const game = games.get(gameId);
    const price = game?.prices[priceKey(market, selection)];
    const american = parseAmerican(price?.american);
    if (!game || !price || american === null) continue;
    used.add(gameId);
    legs.push({
      gameId,
      market,
      selection,
      description: legLabel(game, market, selection, price.american, price.line),
      price: price.american,
      line: price.line,
      opened: price.open && price.open !== price.american ? price.open : null,
      reasoning: clip(item.reasoning, 280) || "Priced off the number on the board.",
      risks: clip(item.risks, 180) || "Price can move.",
    });
  }
  const minLegs = name === "Lottery" ? 4 : 2;
  if (legs.length < minLegs) return null;
  const americans = legs.map((leg) => parseAmerican(leg.price)).filter((n): n is number => n !== null);
  const decimal = parlayDecimal(americans);
  if (!fitsBand(name, decimal)) return null;
  const toWin = profitUnits(meta.unit, decimalToAmerican(decimal), "win");
  return {
    name,
    unit: meta.unit,
    odds: decimalToAmerican(decimal),
    payout: `${toWin.toFixed(2)}u`,
    stake: `${meta.unit}u`,
    legs,
    overall_reasoning: clip(raw.overall_reasoning, 360) || "Built from the posted numbers only.",
    risks: clip(raw.risks, 220) || "Parlays lose if any leg loses.",
  };
}

function droppedName(name: string): boolean {
  return name === "Longshot";
}

function chalkSlip(slip: Slip): boolean {
  return (
    isRunner(slip.name) &&
    slip.legs.length > 0 &&
    slip.legs.every((leg) => leg.reasoning === "Favorite moneyline.")
  );
}

function chalkRunners(card: DailyCard): boolean {
  const runners = card.cards.filter((slip) => isRunner(slip.name));
  return runners.length > 0 && runners.every(chalkSlip);
}

const MOON_TARGET = americanToDecimal(20000);
const MOON_LOW = americanToDecimal(15000);
const MOON_HIGH = americanToDecimal(28000);

type Dog = {
  game: Game;
  selection: Side;
  american: number;
  decimal: number;
  price: Price;
};

function underdog(game: Game, maxAmerican: number): Dog | null {
  let best: Dog | null = null;
  for (const selection of ["away", "home", "draw"] as const) {
    const price = game.prices[priceKey("ml", selection)];
    const american = parseAmerican(price?.american);
    if (!price || american === null || american < 100 || american > maxAmerican) continue;
    if (!best || american > best.american) {
      best = { game, selection, american, decimal: americanToDecimal(american), price };
    }
  }
  return best;
}

function productOf(dogs: Dog[]): number {
  return dogs.reduce((total, dog) => total * dog.decimal, 1);
}

function tune(pool: Dog[], count: number): Dog[] | null {
  const mean = MOON_TARGET ** (1 / count);
  const ranked = [...pool].sort(
    (a, b) =>
      Math.abs(Math.log(a.decimal) - Math.log(mean)) - (Math.abs(Math.log(b.decimal) - Math.log(mean))),
  );
  if (ranked.length < count) return null;
  const picks = ranked.slice(0, count);
  const rest = ranked.slice(count);
  let decimal = productOf(picks);
  for (let guard = 0; guard < 16 && (decimal < MOON_LOW || decimal > MOON_HIGH); guard += 1) {
    if (decimal < MOON_LOW) {
      const smallest = picks.reduce((left, right) => (left.decimal < right.decimal ? left : right));
      const bigger = rest
        .filter((dog) => dog.decimal > smallest.decimal)
        .sort((left, right) => left.decimal - right.decimal)[0];
      if (!bigger) return null;
      picks[picks.indexOf(smallest)] = bigger;
      rest.splice(rest.indexOf(bigger), 1);
      rest.push(smallest);
    } else {
      const largest = picks.reduce((left, right) => (left.decimal > right.decimal ? left : right));
      const smaller = rest
        .filter((dog) => dog.decimal < largest.decimal)
        .sort((left, right) => right.decimal - left.decimal)[0];
      if (!smaller) return null;
      picks[picks.indexOf(largest)] = smaller;
      rest.splice(rest.indexOf(smaller), 1);
      rest.push(largest);
    }
    decimal = productOf(picks);
  }
  if (decimal < MOON_LOW || decimal > MOON_HIGH) return null;
  return picks;
}

function closestTicket(pool: Dog[]): Dog[] | null {
  let best: Dog[] | null = null;
  let bestDist = Infinity;
  for (const count of [5, 6, 4, 7]) {
    const picks = tune(pool, count);
    if (!picks) continue;
    const dist = Math.abs(productOf(picks) - MOON_TARGET);
    if (dist < bestDist) {
      best = picks;
      bestDist = dist;
    }
  }
  return best;
}

export function buildMoonshot(games: Game[]): Slip | null {
  const upcoming = games.filter((game) => game.state === "pre" && game.hours > -0.5);
  for (const cap of [450, 800]) {
    const pool = upcoming.flatMap((game) => {
      const dog = underdog(game, cap);
      return dog ? [dog] : [];
    });
    const picks = closestTicket(pool);
    if (!picks) continue;
    const decimal = parlayDecimal(picks.map((pick) => pick.american));
    if (!fitsBand("Moonshot", decimal)) continue;
    const odds = decimalToAmerican(decimal);
    const toWin = profitUnits(0.1, odds, "win");
    return {
      name: "Moonshot",
      unit: 0.1,
      odds,
      payout: `${toWin.toFixed(2)}u`,
      stake: "0.1u",
      legs: picks.map((pick) => {
        const team = pick.selection === "home" ? pick.game.homeName : pick.selection === "away" ? pick.game.awayName : "Draw";
        return {
          gameId: pick.game.id,
          market: "ml" as const,
          selection: pick.selection,
          description: `${pick.game.slate ?? pick.game.when} ${pick.game.awayAbbr} @ ${pick.game.homeAbbr} ${team} ML ${pick.price.american}`.replace(/\s+/g, " "),
          price: pick.price.american,
          line: pick.price.line,
          opened: pick.price.open && pick.price.open !== pick.price.american ? pick.price.open : null,
          slate: pick.game.slate ?? null,
          reasoning: "Plus-money moneyline, on the ticket so the price lands near +20000.",
          risks: "Plus-money side.",
        };
      }),
      overall_reasoning: `Stacked plus-money moneylines until the ticket sat near +20000. The printed price is the real number. 0.1u to win ${toWin.toFixed(2)}u.`,
      risks: "One miss and the 0.1u is gone. This is the payout ticket, not a core play.",
    };
  }
  return null;
}

function orderCards(cards: Slip[]): Slip[] {
  const moonshot = cards.find((slip) => slip.name === "Moonshot");
  const rest = cards.filter((slip) => slip.name !== "Moonshot" && !droppedName(slip.name));
  const runners = rest.filter((slip) => isRunner(slip.name));
  const cores = rest.filter((slip) => !isRunner(slip.name));
  return [...cores, ...runners, ...(moonshot ? [moonshot] : [])];
}

type BuiltTicket = { thesis?: unknown; risks?: unknown; legs?: unknown };

function parseTicket(text: string): BuiltTicket {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced?.[1] ?? text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("The model did not return a ticket.");
  return JSON.parse(raw.slice(start, end + 1)) as BuiltTicket;
}

function priceBuilt(name: Slip["name"], raw: BuiltTicket, games: Map<string, Game>, minLegs: number): Slip | null {
  if (!Array.isArray(raw.legs)) return null;
  const used = new Set<string>();
  const legs: Leg[] = [];
  for (const item of raw.legs as RawLeg[]) {
    if (legs.length >= 20) break;
    const gameId = typeof item.gameId === "string" ? item.gameId : "";
    const market = item.market as Market;
    const selection = item.selection as Side;
    const reasoning = clip(item.reasoning, 220);
    if (!MARKETS.has(market) || !SIDES.has(selection) || used.has(gameId) || reasoning.length < 24) continue;
    const game = games.get(gameId);
    const price = game?.prices[priceKey(market, selection)];
    const american = parseAmerican(price?.american);
    if (!game || !price || american === null) continue;
    used.add(gameId);
    legs.push({
      gameId,
      market,
      selection,
      description: legLabel(game, market, selection, price.american, price.line),
      price: price.american,
      line: price.line,
      opened: price.open && price.open !== price.american ? price.open : null,
      slate: game.slate ?? null,
      reasoning,
      risks: "Has to hit with the rest of the ticket.",
    });
  }
  if (legs.length < minLegs) return null;
  if (name === "Multi") {
    const sports = new Set(legs.map((leg) => games.get(leg.gameId)?.league).filter(Boolean));
    if (sports.size < 2) return null;
  }
  const americans = legs.map((leg) => parseAmerican(leg.price)).filter((n): n is number => n !== null);
  const decimal = parlayDecimal(americans);
  const odds = decimalToAmerican(decimal);
  const toWin = profitUnits(0.1, odds, "win");
  return {
    name,
    unit: 0.1,
    odds,
    payout: `${toWin.toFixed(2)}u`,
    stake: "0.1u",
    legs,
    overall_reasoning: clip(raw.thesis, 360) || "Each leg is a side worth betting on its own.",
    risks: clip(raw.risks, 220) || "One miss and the 0.1u is gone.",
  };
}

const LOTTERY_RULES = `You are building one long parlay. It is a lottery ticket, not a favorites list.

Every leg must be a side you would bet on its own. If you would pass the game, leave it out.
Do not default to the moneyline favorite. Pick the market that is the bet: moneyline, spread, or total.
A favorite is allowed only when the record or the open-to-close move on this board says the price is still right. "They are favored" is not a reason.
A plus-money side is allowed only when the number is the edge, not to make the payout bigger.
Use records and line moves written on the board. Do not invent injuries, news, weather, or public betting.
One game per leg. Aim for 10 to 16 legs. Eight is the minimum. Twenty is the maximum. Never add a leg to hit a count.
Each reason is one sentence and must say why that side, from this board.
Speak in units only. Never mention dollars, CAD, cash, or a stake.
Return JSON only:
{"thesis":"","risks":"","legs":[{"gameId":"","market":"ml","selection":"away","reasoning":""}]}
market is ml, spread, or total. selection is home, away, draw, over, or under.`;

async function askTicket(label: string, board: Game[], name: Slip["name"], minLegs: number): Promise<Slip | null> {
  if (board.length < minLegs) return null;
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) throw new Error("Card generation is unavailable right now.");
  const games = new Map(board.map((game) => [game.id, game]));
  const task =
    label === "mixed"
      ? "Build one parlay across these sports. Use at least three sports. Do not take a side from every game, and do not glue single-sport lists together."
      : `Build one ${label} parlay. These are the only games.`;

  for (const effort of ["medium", "low"] as const) {
    const res = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(90_000),
      body: JSON.stringify({
        model: "grok-4.5",
        temperature: 0.4,
        reasoning_effort: effort,
        max_tokens: effort === "medium" ? 5000 : 3500,
        messages: [
          { role: "system", content: LOTTERY_RULES },
          { role: "user", content: `${task}\n\nBoard:\n${boardBrief(board)}` },
        ],
      }),
    });
    if (!res.ok) {
      if (effort === "low") return null;
      continue;
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = data.choices?.[0]?.message?.content;
    if (!text) continue;
    try {
      const ticket = priceBuilt(name, parseTicket(text), games, minLegs);
      if (ticket) return ticket;
    } catch {
      // Truncated JSON. The low-effort pass is the retry.
    }
  }
  return null;
}

async function generateLottery(games: Game[]): Promise<Slip[]> {
  const sports = ["NHL", "NBA", "NFL", "EPL", "Serie A"] as const;
  const sportTickets = await Promise.all(
    sports.map((league) =>
      askTicket(
        league,
        games.filter((game) => game.league === league),
        league,
        8,
      ).catch(() => null),
    ),
  );
  const mixed = await askTicket("mixed", games.slice(0, 40), "Multi", 10).catch(() => null);
  return [...sportTickets, mixed].filter((slip): slip is Slip => slip !== null);
}

function extractJson(text: string): { cards?: RawSlip[]; notes?: unknown } {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced?.[1] ?? text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("The model did not return a card.");
  return JSON.parse(raw.slice(start, end + 1)) as { cards?: RawSlip[]; notes?: unknown };
}

async function requestCard(board: Game[], extra: string): Promise<DailyCard> {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) throw new Error("Card generation is unavailable right now.");
  const res = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    signal: AbortSignal.timeout(70_000),
    body: JSON.stringify({
      model: "grok-4.5",
      temperature: 0.3,
      reasoning_effort: "low",
      max_tokens: 1600,
      messages: [
        { role: "system", content: systemPrompt() },
        {
          role: "user",
          content: `Board:\n${boardBrief(board)}\n\nWrite today's card. Prefer the nearer games for Core 1 and Core 2.${extra}`,
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Card generation failed (${res.status}).`);
  const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = body.choices?.[0]?.message?.content ?? "";
  const parsed = extractJson(text);
  const byId = new Map(board.map((game) => [game.id, game]));
  const wanted: Slip["name"][] = ["Core 1", "Core 2", "Lottery"];
  const rawCards = Array.isArray(parsed.cards) ? parsed.cards : [];
  const cards = wanted
    .map((name) => {
      const raw = rawCards.find((card) => card?.name === name);
      return raw ? priceSlip(name, raw, byId) : null;
    })
    .filter((card): card is Slip => card !== null);
  if (!cards.some((card) => card.name === "Core 1")) {
    throw new Error("Core 1 missed the short band (-250 to +175). Try again.");
  }
  const missed = wanted.filter((name) => !cards.some((card) => card.name === name));
  const note = [clip(parsed.notes, 280), missed.length ? `${missed.join(" and ")} missed its price band and stayed off.` : ""]
    .filter(Boolean)
    .join(" ");
  const books = [...new Set(board.map((game) => game.book))];
  return {
    date: torontoDate(),
    source: books.length === 1 ? books[0] : books.slice(0, 2).join(" / "),
    cards,
    notes: clip(note, 320),
  };
}

function systemPrompt(): string {
  return `You are Sports Super Bot, writing one Ontario daily card.
Use ONLY the board below. Never invent injuries, goalies, lineups, weather, or prices.
You do not output prices. Each leg is a pointer: gameId, market (ml|spread|total), selection (home|away|draw|over|under).
Core 1: 2 or 3 legs, the short card. Combined price must land between -250 and +175. Games within 36 hours.
Core 2: 2 or 3 different legs, a medium price between +150 and +800, within 36 hours when the board allows.
Lottery: 4 to 6 legs, combined price +800 or longer. Later games are allowed.
Do not reuse a game inside the same card. Do not repeat a leg across cards.
Reason only from records and open-to-close moves that are written in the board. If a fact is missing, leave it out.
Keep reasoning to two short sentences and risks to one.
Speak in units only. Never mention dollars, CAD, cash, or a money stake.
Return JSON only:
{"notes":"one or two sentences on the slate","cards":[{"name":"Core 1"|"Core 2"|"Lottery","overall_reasoning":"","risks":"","legs":[{"gameId":"","market":"ml","selection":"away","reasoning":"","risks":""}]}]}`;
}

async function generateCard(games: Game[]): Promise<DailyCard> {
  const soon = games.filter((game) => game.hours <= 36).slice(0, 16);
  const later = games.filter((game) => game.hours > 36).slice(0, 8);
  const board = [...soon, ...later];
  if (board.length === 0) throw new Error("No upcoming games with a price on the board.");

  let extra = "";
  let last = "Core 1 missed the short band (-250 to +175). Try again.";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await requestCard(board, extra);
    } catch (error) {
      last = error instanceof Error ? error.message : last;
      if (!/band|Core 1/i.test(last)) throw error;
      extra = " Previous pass missed a band. Core 1 must price -250 to +175, Core 2 +150 to +800, Lottery +800 or longer.";
    }
  }
  throw new Error(last);
}

function isPropSheet(value: unknown): value is NonNullable<DailyCard["props"]> {
  if (!value || typeof value !== "object") return false;
  const sheet = value as { unit?: unknown; picks?: unknown; note?: unknown };
  return typeof sheet.unit === "number" && typeof sheet.note === "string" && Array.isArray(sheet.picks);
}

function unpack(payload: unknown): { card: DailyCard; settlement: SheetSettlement | null } | null {
  try {
    const value = typeof payload === "string" ? (JSON.parse(payload) as unknown) : payload;
    if (!value || typeof value !== "object") return null;
    const raw = value as DailyCard & { settlement?: unknown };
    if (!Array.isArray(raw.cards) || typeof raw.date !== "string") return null;
    return {
      card: {
        date: raw.date,
        source: raw.source ?? "",
        cards: raw.cards,
        notes: raw.notes ?? "",
        ...(isPropSheet(raw.props) ? { props: raw.props } : raw.props === null ? { props: null } : {}),
      },
      settlement: isSettlement(raw.settlement) ? raw.settlement : null,
    };
  } catch {
    return null;
  }
}

async function readToday(): Promise<DailyCard | null> {
  const sql = await getSql();
  const rows = await sql<{ payload: unknown }>`
    select payload from daily_cards where card_date = ${torontoDate()}::date
  `;
  return rows[0] ? (unpack(rows[0].payload)?.card ?? null) : null;
}

export async function readCards(): Promise<Array<{ card: DailyCard; settlement: SheetSettlement | null }>> {
  const sql = await getSql();
  const rows = await sql<{ payload: unknown }>`
    select payload from daily_cards order by card_date
  `;
  return rows.flatMap((row) => {
    const stored = unpack(row.payload);
    return stored ? [stored] : [];
  });
}

export async function saveSettlement(card: DailyCard, settlement: SheetSettlement): Promise<void> {
  const sql = await getSql();
  const rows = await sql<{ payload: unknown }>`
    select payload from daily_cards where card_date = ${card.date}::date
  `;
  const stored = rows[0] ? unpack(rows[0].payload) : null;
  const storedRunners = (stored?.card.cards ?? []).filter((slip) => isRunner(slip.name));
  const incomingRunners = card.cards.filter((slip) => isRunner(slip.name));
  const preferStored = storedRunners.some((slip) => !chalkSlip(slip)) && incomingRunners.every(chalkSlip);
  const runners = preferStored ? storedRunners : incomingRunners.length > 0 ? incomingRunners : storedRunners;
  const moonshot =
    card.cards.find((slip) => slip.name === "Moonshot") ??
    stored?.card.cards.find((slip) => slip.name === "Moonshot");
  const cores = card.cards.filter((slip) => !isRunner(slip.name) && !droppedName(slip.name) && slip.name !== "Moonshot");
  const cards = orderCards([...cores, ...runners, ...(moonshot ? [moonshot] : [])]);
  const props = card.props !== undefined ? card.props : stored?.card.props;
  await sql`
    update daily_cards
    set payload = ${JSON.stringify({ ...card, cards, props, settlement })}::jsonb
    where card_date = ${card.date}::date
  `;
}

let lotteryInflight: Promise<{ ok: true; card: DailyCard } | { ok: false; error: string }> | null = null;

export async function buildLotteryCard() {
  if (!lotteryInflight) {
    lotteryInflight = runLottery().finally(() => {
      lotteryInflight = null;
    });
  }
  return lotteryInflight;
}

async function runLottery(): Promise<{ ok: true; card: DailyCard } | { ok: false; error: string }> {
  const existing = await readToday();
  if (!existing) return { ok: false, error: "Build today's card first." };
  if (existing.cards.some((slip) => isRunner(slip.name)) && !chalkRunners(existing)) {
    return { ok: true, card: existing };
  }
  try {
    const runners = await generateLottery(await loadWeek());
    if (runners.length === 0) {
      return { ok: false, error: "The lottery did not come back with a ticket. Try again." };
    }
    const sql = await getSql();
    const rows = await sql<{ payload: unknown }>`
      select payload from daily_cards where card_date = ${existing.date}::date
    `;
    const stored = rows[0] ? unpack(rows[0].payload) : null;
    const cores = (stored?.card ?? existing).cards.filter((slip) => !isRunner(slip.name) && !droppedName(slip.name));
    const next = { ...(stored?.card ?? existing), cards: orderCards([...cores, ...runners]) };
    await sql`
      update daily_cards
      set payload = ${JSON.stringify(stored?.settlement ? { ...next, settlement: stored.settlement } : next)}::jsonb
      where card_date = ${existing.date}::date
    `;
    return { ok: true, card: next };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not build the lottery.";
    const friendly = /abort|timeout/i.test(message) ? "The lottery took too long. Try again." : message;
    return { ok: false, error: friendly };
  }
}

let moonshotInflight: Promise<DailyCard> | null = null;

async function writeMoonshot(card: DailyCard): Promise<DailyCard> {
  const sql = await getSql();
  const rows = await sql<{ payload: unknown }>`
    select payload from daily_cards where card_date = ${card.date}::date
  `;
  const stored = rows[0] ? unpack(rows[0].payload) : null;
  const base = stored?.card ?? card;
  if (base.cards.some((slip) => slip.name === "Moonshot")) return base;
  const ticket = buildMoonshot(await loadWeek());
  if (!ticket) return base;
  const next = { ...base, cards: orderCards([...base.cards, ticket]) };
  await sql`
    update daily_cards
    set payload = ${JSON.stringify(stored?.settlement ? { ...next, settlement: stored.settlement } : next)}::jsonb
    where card_date = ${base.date}::date
  `;
  return next;
}

export async function ensureMoonshot(card: DailyCard): Promise<DailyCard> {
  if (card.cards.some((slip) => slip.name === "Moonshot")) return card;
  if (!moonshotInflight) {
    moonshotInflight = writeMoonshot(card).finally(() => {
      moonshotInflight = null;
    });
  }
  return moonshotInflight;
}

let propsInflight: Promise<DailyCard> | null = null;

async function writeProps(card: DailyCard): Promise<DailyCard> {
  const sql = await getSql();
  const rows = await sql<{ payload: unknown }>`
    select payload from daily_cards where card_date = ${card.date}::date
  `;
  const stored = rows[0] ? unpack(rows[0].payload) : null;
  const base = stored?.card ?? card;
  if (base.props !== undefined) return base;
  let sheet: DailyCard["props"];
  try {
    sheet = await buildPropSheet(base.date);
  } catch {
    return base;
  }
  if (sheet === null) return base;
  const next = { ...base, props: sheet };
  await sql`
    update daily_cards
    set payload = ${JSON.stringify(stored?.settlement ? { ...next, settlement: stored.settlement } : next)}::jsonb
    where card_date = ${base.date}::date
  `;
  return next;
}

export async function ensureProps(card: DailyCard): Promise<DailyCard> {
  if (card.props !== undefined) return card;
  if (!process.env.PROPLINE_API_KEY?.trim()) return card;
  if (!propsInflight) {
    propsInflight = writeProps(card).finally(() => {
      propsInflight = null;
    });
  }
  return propsInflight;
}

let inflight: Promise<DailyCard> | null = null;

async function buildToday(): Promise<DailyCard> {
  const existing = await readToday();
  if (existing) return existing;
  if (!inflight) {
    inflight = (async () => {
      const games = await loadBoard();
      const card = await generateCard(games);
      try {
        const ticket = buildMoonshot(await loadWeek());
        if (ticket) card.cards = orderCards([...card.cards, ticket]);
      } catch {
        // The core card still saves if the week board misses.
      }
      const sql = await getSql();
      await sql`
        insert into daily_cards (card_date, source, payload)
        values (${card.date}::date, ${card.source}, ${JSON.stringify(card)}::jsonb)
        on conflict (card_date) do nothing
      `;
      return (await readToday()) ?? card;
    })().finally(() => {
      inflight = null;
    });
  }
  return inflight;
}

export async function loadSheet() {
  const games = await loadBoard();
  return { games, date: torontoDate() };
}

export async function loadStoredCard() {
  const card = await readToday();
  if (!card) return { card };
  const full = await ensureProps(await ensureMoonshot(card));
  if (!chalkRunners(full)) return { card: full };
  return { card: { ...full, cards: full.cards.filter((slip) => !isRunner(slip.name)) } };
}

export async function buildSharedCard() {
  try {
    const card = await ensureProps(await buildToday());
    return { ok: true as const, card };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not build the card.";
    const friendly = /abort|timeout/i.test(message) ? "The card took too long. Try again." : message;
    return { ok: false as const, error: friendly };
  }
}
