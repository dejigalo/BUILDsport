import { parseAmerican, profitUnits } from "@/lib/odds";
import type { PropGrade, PropPick, PropSheet } from "@/lib/sheet";

const SPORTS: Array<{
  test: RegExp;
  league: PropPick["league"];
  markets: string;
}> = [
  { test: /^basketball_nba$/, league: "NBA", markets: "player_points,player_rebounds,player_assists" },
  { test: /^hockey_nhl$/, league: "NHL", markets: "player_shots_on_goal,player_points,player_goals" },
  { test: /^football_nfl$/, league: "NFL", markets: "player_pass_yds,player_rush_yds,player_receptions" },
];

const LABELS: Record<string, string> = {
  player_points: "Points",
  player_rebounds: "Rebounds",
  player_assists: "Assists",
  player_shots_on_goal: "Shots",
  player_goals: "Goals",
  player_pass_yds: "Passing yards",
  player_rush_yds: "Rushing yards",
  player_receptions: "Receptions",
};

const ESPN: Record<PropPick["league"], string> = {
  NBA: "basketball/nba",
  NHL: "hockey/nhl",
  NFL: "football/nfl",
};

type Offer = {
  id: string;
  eventId: string;
  sportKey: string;
  espnId: string | null;
  league: PropPick["league"];
  player: string;
  market: string;
  label: string;
  line: number;
  over: string;
  under: string;
  matchup: string;
  start: string;
};

type Outcome = {
  name?: string;
  description?: string;
  price?: number | null;
  point?: number | null;
  player_team?: string | null;
};

type Market = { key?: string; outcomes?: Outcome[] };

type OddsEvent = {
  id?: string | number;
  home_team?: string;
  away_team?: string;
  commence_time?: string;
  bookmakers?: Array<{ key?: string; markets?: Market[] }>;
};

function american(price: number): string {
  return price > 0 ? `+${Math.round(price)}` : String(Math.round(price));
}

function torontoDay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trim()}…`;
}

function norm(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}

async function propline<T>(path: string, key: string): Promise<T | null> {
  const url = new URL(`https://api.prop-line.com${path}`);
  url.searchParams.set("apiKey", key);
  const res = await fetch(url, { signal: AbortSignal.timeout(12_000), headers: { Accept: "application/json" } });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

function mainOffers(event: OddsEvent, league: PropPick["league"], sportKey: string, espnId: string | null): Offer[] {
  const book = event.bookmakers?.find((item) => item.key === "draftkings") ?? event.bookmakers?.[0];
  if (!book || !event.id || !event.commence_time || !event.home_team || !event.away_team) return [];
  const offers: Offer[] = [];
  for (const market of book.markets ?? []) {
    const label = market.key ? LABELS[market.key] : undefined;
    if (!market.key || !label) continue;
    const grouped = new Map<string, { over?: Outcome; under?: Outcome; point: number }>();
    for (const outcome of market.outcomes ?? []) {
      if ((outcome.name !== "Over" && outcome.name !== "Under") || !outcome.description || outcome.point == null || outcome.price == null) {
        continue;
      }
      const id = `${norm(outcome.description)}:${outcome.point}`;
      const row = grouped.get(id) ?? { point: outcome.point };
      if (outcome.name === "Over") row.over = outcome;
      else row.under = outcome;
      grouped.set(id, row);
    }
    const byPlayer = new Map<string, { point: number; over: string; under: string; score: number }>();
    for (const row of grouped.values()) {
      if (row.over?.price == null || row.under?.price == null || !row.over.description) continue;
      const over = american(row.over.price);
      const under = american(row.under.price);
      const overN = parseAmerican(over);
      const underN = parseAmerican(under);
      if (overN === null || underN === null) continue;
      if (overN < -180 || overN > 180 || underN < -180 || underN > 180) continue;
      const score = Math.abs(overN + 110) + Math.abs(underN + 110);
      const player = row.over.description;
      const prev = byPlayer.get(norm(player));
      if (!prev || score < prev.score) byPlayer.set(norm(player), { point: row.point, over, under, score });
    }
    for (const [playerKey, row] of byPlayer) {
      const sample = [...grouped.values()].find((item) => item.over && norm(item.over.description ?? "") === playerKey);
      const player = sample?.over?.description;
      if (!player) continue;
      offers.push({
        id: `${event.id}:${market.key}:${playerKey}:${row.point}`,
        eventId: String(event.id),
        sportKey,
        espnId,
        league,
        player,
        market: market.key,
        label,
        line: row.point,
        over: row.over,
        under: row.under,
        matchup: `${event.away_team} at ${event.home_team}`,
        start: event.commence_time,
      });
    }
  }
  return offers;
}

function boardText(offers: Offer[]): string {
  return offers
    .map(
      (offer) =>
        `${offer.id} | ${offer.league} | ${offer.matchup} | ${offer.player} ${offer.label} ${offer.line} | Over ${offer.over} | Under ${offer.under}`,
    )
    .join("\n");
}

async function askPicks(offers: Offer[]): Promise<Array<{ id: string; side: "Over" | "Under"; reasoning: string }>> {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) return [];
  const system = `You are picking player props for one daily card. They are singles, not a parlay.
Use only the board. Copy the id exactly. side is Over or Under.
Do not invent injuries, minutes, news, or stats.
A reason is one sentence and must use the posted line or the two prices. If you cannot say why, leave it out.
Different players. Prefer different games, and more than one sport when the board has them.
Two or three picks. Never more than three.
Speak in units only. Never mention dollars, CAD, or cash.
Return JSON only:
{"note":"","picks":[{"id":"","side":"Over","reasoning":""}]}`;
  const res = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(25_000),
    body: JSON.stringify({
      model: "grok-4.5",
      temperature: 0.3,
      reasoning_effort: "low",
      max_tokens: 900,
      messages: [
        { role: "system", content: system },
        { role: "user", content: `Board:\n${boardText(offers)}` },
      ],
    }),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = data.choices?.[0]?.message?.content ?? "";
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return [];
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as {
      picks?: Array<{ id?: string; side?: string; reasoning?: string }>;
    };
  const known = new Map(offers.map((offer) => [offer.id, offer]));
  const used = new Set<string>();
  const picks: Array<{ id: string; side: "Over" | "Under"; reasoning: string }> = [];
  for (const pick of parsed.picks ?? []) {
    if (!pick.id || used.has(pick.id) || !known.has(pick.id)) continue;
    if (pick.side !== "Over" && pick.side !== "Under") continue;
    used.add(pick.id);
    picks.push({ id: pick.id, side: pick.side, reasoning: clip(pick.reasoning ?? "", 180) });
    if (picks.length === 3) break;
  }
  return picks;
  } catch {
    return [];
  }
}

export async function buildPropSheet(day: string): Promise<PropSheet | null> {
  const key = process.env.PROPLINE_API_KEY?.trim();
  if (!key) return null;
  const sports = await propline<Array<{ key?: string; active?: boolean }>>("/v1/sports", key);
  if (!sports) throw new Error("Props feed did not answer.");
  const active = SPORTS.flatMap((sport) => {
    const hit = sports.find((row) => row.active !== false && row.key && sport.test.test(row.key));
    const sportKey = hit?.key;
    if (!sportKey) return [];
    return [{ ...sport, key: sportKey }];
  });
  const events = (
    await Promise.all(
      active.map(async (sport) => {
        const rows = await propline<
          Array<{ id?: string | number; commence_time?: string; home_team?: string; away_team?: string; espn_event_id?: string | number | null; is_outright?: boolean }>
        >(`/v1/sports/${sport.key}/events`, key);
        return (rows ?? [])
          .filter((row) => row.id && row.commence_time && !row.is_outright && torontoDay(row.commence_time) === day)
          .filter((row) => Date.parse(row.commence_time ?? "") > Date.now() - 15 * 60_000)
          .sort((a, b) => Date.parse(a.commence_time ?? "") - Date.parse(b.commence_time ?? ""))
          .slice(0, 4)
          .map((row) => ({ sport, row }));
      }),
    )
  ).flat();
  if (events.length === 0) {
    return { unit: 1, picks: [], note: "No DraftKings props are posted for today's games." };
  }

  const offers: Offer[] = [];
  let cursor = 0;
  async function worker() {
    while (cursor < events.length) {
      const index = cursor;
      cursor += 1;
      const { sport, row } = events[index];
      const odds = await propline<OddsEvent>(
        `/v1/sports/${sport.key}/events/${row.id}/odds?markets=${encodeURIComponent(sport.markets)}&bookmakers=draftkings&oddsFormat=american`,
        key as string,
      );
      if (!odds) continue;
      offers.push(
        ...mainOffers(
          { ...odds, id: odds.id ?? row.id, commence_time: odds.commence_time ?? row.commence_time, home_team: odds.home_team ?? row.home_team, away_team: odds.away_team ?? row.away_team },
          sport.league,
          sport.key,
          row.espn_event_id == null ? null : String(row.espn_event_id),
        ),
      );
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, events.length) }, () => worker()));
  const perGame = new Map<string, number>();
  const board = offers
    .sort((a, b) => Math.abs((parseAmerican(a.over) ?? 0) + 110) - Math.abs((parseAmerican(b.over) ?? 0) + 110))
    .filter((offer) => {
      const count = perGame.get(offer.eventId) ?? 0;
      if (count >= 2) return false;
      perGame.set(offer.eventId, count + 1);
      return true;
    })
    .slice(0, 24);
  if (board.length < 2) {
    return { unit: 1, picks: [], note: "DraftKings did not post a usable prop board today." };
  }
  const chosen = await askPicks(board);
  if (chosen.length < 2) {
    return { unit: 1, picks: [], note: "The prop card did not come back clean, so it stayed off." };
  }
  const byId = new Map(board.map((offer) => [offer.id, offer]));
  const picks: PropPick[] = chosen.flatMap((pick) => {
    const offer = byId.get(pick.id);
    if (!offer) return [];
    return [
      {
        id: offer.id,
        eventId: offer.eventId,
        sportKey: offer.sportKey,
        espnId: offer.espnId,
        league: offer.league,
        player: offer.player,
        market: offer.market,
        label: offer.label,
        side: pick.side,
        line: offer.line,
        price: pick.side === "Over" ? offer.over : offer.under,
        matchup: offer.matchup,
        start: offer.start,
        reasoning: pick.reasoning || "The posted number is the bet.",
      },
    ];
  });
  return {
    unit: 1,
    picks,
    note: "Three singles. 1u each. DraftKings. Not a parlay.",
  };
}

type Box = {
  state: "pre" | "in" | "post";
  final: boolean;
  players: Array<{ name: string; stats: Map<string, number> }>;
};

const boxCache = new Map<string, { at: number; box: Box | null }>();

function statNumber(raw: string | undefined): number | null {
  if (!raw || raw === "--") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function readBox(league: PropPick["league"], body: Record<string, unknown>): Box | null {
  const header = body.header as { competitions?: Array<{ status?: { type?: { state?: string; completed?: boolean } } }> } | undefined;
  const state = header?.competitions?.[0]?.status?.type?.state;
  if (state !== "pre" && state !== "in" && state !== "post") return null;
  const teams = (body.boxscore as { players?: Array<{ statistics?: Array<{ name?: string; labels?: string[]; athletes?: Array<{ athlete?: { displayName?: string }; stats?: string[] }> }> }> } | undefined)?.players ?? [];
  const players: Box["players"] = [];
  for (const team of teams) {
    for (const block of team.statistics ?? []) {
      const labels = block.labels ?? [];
      for (const athlete of block.athletes ?? []) {
        const name = athlete.athlete?.displayName;
        if (!name) continue;
        const blockName = block.name || "line";
        const stats = new Map<string, number>();
        labels.forEach((label, index) => {
          const value = statNumber(athlete.stats?.[index]);
          if (value !== null) stats.set(`${blockName}:${label}`, value);
        });
        const key = norm(name);
        const prev = players.find((item) => norm(item.name) === key);
        if (!prev) players.push({ name, stats });
        else for (const [label, value] of stats) prev.stats.set(label, value);
      }
    }
  }
  return { state, final: state === "post" && header?.competitions?.[0]?.status?.type?.completed === true, players };
}

async function loadBox(pick: PropPick): Promise<Box | null> {
  if (!pick.espnId) return null;
  const cached = boxCache.get(pick.espnId);
  if (cached && Date.now() - cached.at < (cached.box?.final ? 120_000 : 20_000)) return cached.box;
  const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${ESPN[pick.league]}/summary?event=${pick.espnId}`, {
    signal: AbortSignal.timeout(10_000),
  });
  const box = res.ok ? readBox(pick.league, (await res.json()) as Record<string, unknown>) : null;
  boxCache.set(pick.espnId, { at: Date.now(), box });
  return box;
}

function cell(stats: Map<string, number>, block: string, label: string): number | null {
  if (stats.has(`${block}:${label}`)) return stats.get(`${block}:${label}`) ?? null;
  const hits = [...stats.entries()].filter(([key]) => key.endsWith(`:${label}`));
  return hits.length === 1 ? hits[0][1] : null;
}

function playerStat(box: Box, pick: PropPick): number | null {
  const want = norm(pick.player);
  const matches = box.players.filter((item) => {
    const name = norm(item.name);
    return name === want || name.endsWith(want) || want.endsWith(name);
  });
  if (matches.length !== 1) return null;
  const stats = matches[0].stats;
  if (pick.league === "NBA") {
    if (pick.market === "player_points") return cell(stats, "line", "PTS");
    if (pick.market === "player_rebounds") return cell(stats, "line", "REB");
    if (pick.market === "player_assists") return cell(stats, "line", "AST");
  }
  if (pick.league === "NHL") {
    const goals = ["forwards", "defenses", "skaters"].map((block) => cell(stats, block, "G")).find((value) => value != null) ?? null;
    const assists = ["forwards", "defenses", "skaters"].map((block) => cell(stats, block, "A")).find((value) => value != null) ?? null;
    const shots = ["forwards", "defenses", "skaters"].map((block) => cell(stats, block, "SOG")).find((value) => value != null) ?? null;
    if (pick.market === "player_goals") return goals;
    if (pick.market === "player_points") return goals != null && assists != null ? goals + assists : null;
    if (pick.market === "player_shots_on_goal") return shots;
  }
  if (pick.league === "NFL") {
    if (pick.market === "player_pass_yds") return cell(stats, "passing", "YDS");
    if (pick.market === "player_rush_yds") return cell(stats, "rushing", "YDS");
    if (pick.market === "player_receptions") return cell(stats, "receiving", "REC");
  }
  return null;
}

function settle(pick: PropPick, actual: number): "win" | "loss" | "push" {
  if (actual === pick.line) return "push";
  const over = actual > pick.line;
  if (pick.side === "Over") return over ? "win" : "loss";
  return over ? "loss" : "win";
}

export async function gradePropPicks(picks: PropPick[], unit: number): Promise<PropGrade[]> {
  const grades: PropGrade[] = [];
  for (const pick of picks) {
    if (Date.parse(pick.start) > Date.now()) {
      grades.push({ id: pick.id, result: "pending", units: 0, detail: "" });
      continue;
    }
    const box = await loadBox(pick).catch(() => null);
    const actual = box ? playerStat(box, pick) : null;
    if (!box || actual === null) {
      grades.push({ id: pick.id, result: "pending", units: 0, detail: box?.state === "in" ? "Live" : "" });
      continue;
    }
    if (!box.final) {
      grades.push({ id: pick.id, result: "pending", units: 0, detail: `${actual} of ${pick.line}` });
      continue;
    }
    const result = settle(pick, actual);
    grades.push({
      id: pick.id,
      result,
      units: profitUnits(unit, pick.price, result),
      detail: `${actual}`,
    });
  }
  return grades;
}
