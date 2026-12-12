import type { Game, League, Market, Price, Side } from "@/lib/sheet";
import { priceKey, torontoDate } from "@/lib/sheet";

type EspnOddsSide = {
  close?: { odds?: string; line?: string };
  open?: { odds?: string; line?: string };
};

type EspnEvent = {
  id?: string;
  date?: string;
  competitions?: Array<{
    competitors?: Array<{
      homeAway?: string;
      score?: string;
      team?: { abbreviation?: string; shortDisplayName?: string; displayName?: string };
      records?: Array<{ type?: string; summary?: string }>;
    }>;
    odds?: Array<{
      provider?: { displayName?: string; name?: string };
      moneyline?: { home?: EspnOddsSide; away?: EspnOddsSide; draw?: EspnOddsSide };
      pointSpread?: { home?: EspnOddsSide; away?: EspnOddsSide };
      total?: { over?: EspnOddsSide; under?: EspnOddsSide };
    }>;
  }>;
  status?: { type?: { state?: string; completed?: boolean; shortDetail?: string } };
};

const LEAGUES: Array<{ league: League; sport: string; slug: string }> = [
  { league: "NBA", sport: "basketball", slug: "nba" },
  { league: "NHL", sport: "hockey", slug: "nhl" },
  { league: "NFL", sport: "football", slug: "nfl" },
  { league: "EPL", sport: "soccer", slug: "eng.1" },
  { league: "Serie A", sport: "soccer", slug: "ita.1" },
];

function takePrice(side: EspnOddsSide | undefined, line?: string | null): Price | null {
  const american = side?.close?.odds;
  if (!american) return null;
  return {
    american,
    open: side?.open?.odds ?? null,
    line: line ?? side?.close?.line ?? null,
  };
}

function put(
  prices: Game["prices"],
  market: Market,
  side: Side,
  price: Price | null,
) {
  if (!price) return;
  prices[priceKey(market, side)] = price;
}

function scoreOf(raw: string | undefined): number | null {
  if (raw == null || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function mapEvent(league: League, event: EspnEvent, now: number): Game | null {
  const comp = event.competitions?.[0];
  const competitors = comp?.competitors ?? [];
  const home = competitors.find((c) => c.homeAway === "home");
  const away = competitors.find((c) => c.homeAway === "away");
  if (!home?.team?.abbreviation || !away?.team?.abbreviation || !event.id || !event.date) {
    return null;
  }
  const state = event.status?.type?.state;
  if (state !== "pre" && state !== "in" && state !== "post") return null;
  const bookOdds = comp?.odds?.[0];
  const prices: Game["prices"] = {};
  const ml = bookOdds?.moneyline;
  put(prices, "ml", "home", takePrice(ml?.home));
  put(prices, "ml", "away", takePrice(ml?.away));
  put(prices, "ml", "draw", takePrice(ml?.draw));
  const ps = bookOdds?.pointSpread;
  put(prices, "spread", "home", takePrice(ps?.home, ps?.home?.close?.line));
  put(prices, "spread", "away", takePrice(ps?.away, ps?.away?.close?.line));
  const total = bookOdds?.total;
  put(prices, "total", "over", takePrice(total?.over, total?.over?.close?.line));
  put(prices, "total", "under", takePrice(total?.under, total?.under?.close?.line));
  const priced = Object.keys(prices).length > 0;
  if (state === "pre" && !priced) return null;

  const record = (rows: Array<{ type?: string; summary?: string }> | undefined) =>
    rows?.find((r) => r.type === "total")?.summary ?? null;

  return {
    id: `${league}-${event.id}`,
    league,
    start: event.date,
    when: event.status?.type?.shortDetail ?? event.date,
    state,
    final: state === "post" && event.status?.type?.completed === true,
    homeAbbr: home.team.abbreviation,
    awayAbbr: away.team.abbreviation,
    homeName: home.team.shortDisplayName || home.team.displayName || home.team.abbreviation,
    awayName: away.team.shortDisplayName || away.team.displayName || away.team.abbreviation,
    homeScore: scoreOf(home.score),
    awayScore: scoreOf(away.score),
    homeRecord: record(home.records),
    awayRecord: record(away.records),
    book: bookOdds?.provider?.displayName || bookOdds?.provider?.name || "Board",
    hours: Math.round(((Date.parse(event.date) - now) / 36e5) * 10) / 10,
    prices,
  };
}

const caches = new Map<string, { at: number; games: Game[]; ok: boolean }>();

async function fetchSlate(date?: string): Promise<{ games: Game[]; ok: boolean }> {
  const key = date ?? "live";
  const hit = caches.get(key);
  const maxAge = date ? 60_000 : 15_000;
  if (hit && Date.now() - hit.at < maxAge) return { games: hit.games, ok: hit.ok };
  const now = Date.now();
  const query = date ? `?dates=${date.replaceAll("-", "")}` : "";
  let ok = false;
  const batches = await Promise.all(
    LEAGUES.map(async (meta) => {
      try {
        const res = await fetch(
          `https://site.api.espn.com/apis/site/v2/sports/${meta.sport}/${meta.slug}/scoreboard${query}`,
          { signal: AbortSignal.timeout(12_000) },
        );
        if (!res.ok) return [];
        ok = true;
        const body = (await res.json()) as { events?: EspnEvent[] };
        return (body.events ?? [])
          .map((event) => mapEvent(meta.league, event, now))
          .filter((game): game is Game => game !== null);
      } catch {
        return [];
      }
    }),
  );
  const games = batches.flat();
  caches.set(key, { at: Date.now(), games, ok });
  return { games, ok };
}

export async function loadBoard(): Promise<Game[]> {
  const { games } = await fetchSlate();
  return games.filter((game) => game.state === "pre" && game.hours > -0.5).sort((a, b) => a.hours - b.hours);
}

export async function loadSlate(date?: string): Promise<{ games: Game[]; ok: boolean }> {
  return fetchSlate(date);
}

function plusDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

export async function loadWeek(): Promise<Game[]> {
  const hit = caches.get("week");
  if (hit && Date.now() - hit.at < 300_000) return hit.games;
  const days = Array.from({ length: 8 }, (_, index) => plusDays(torontoDate(), index));
  const batches = await Promise.all(days.map((day) => fetchSlate(day)));
  const byId = new Map<string, Game>();
  days.forEach((day, index) => {
    const batch = batches[index];
    if (!batch?.ok) return;
    for (const game of batch.games) {
      if (game.state !== "pre" || game.hours <= -0.5) continue;
      if (!game.prices["ml:home"] && !game.prices["ml:away"] && !game.prices["ml:draw"]) continue;
      const prev = byId.get(game.id);
      if (!prev || game.hours < prev.hours) byId.set(game.id, { ...game, slate: day });
    }
  });
  const games = [...byId.values()].sort((a, b) => a.hours - b.hours);
  caches.set("week", { at: Date.now(), games, ok: true });
  return games;
}

export function boardBrief(games: Game[]): string {
  return games
    .map((game) => {
      const lines = Object.entries(game.prices).flatMap(([key, price]) => {
        if (!price) return [];
        const open = price.open && price.open !== price.american ? ` open ${price.open}` : "";
        const line = price.line ? ` ${price.line}` : "";
        return [`${key}${line} ${price.american}${open}`];
      });
      const records = [
        game.awayRecord ? `${game.awayAbbr} ${game.awayRecord}` : null,
        game.homeRecord ? `${game.homeAbbr} ${game.homeRecord}` : null,
      ]
        .filter(Boolean)
        .join(", ");
      return [
        `${game.id} | ${game.league} | ${game.awayName} (${game.awayAbbr}) @ ${game.homeName} (${game.homeAbbr}) | ${game.when} | in ${game.hours}h | ${game.book}`,
        records ? `records: ${records}` : null,
        lines.join(" · "),
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");
}
