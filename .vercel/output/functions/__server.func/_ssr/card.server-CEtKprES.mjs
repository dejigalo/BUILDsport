import { n as priceKey, r as torontoDate, t as getSql } from "./sheet-DTBf_Nw4.mjs";
import { a as parlayDecimal, i as formatCad, o as parseAmerican, r as decimalToAmerican, t as cadReturn } from "./odds-BZDIZqvN.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/card.server-CEtKprES.js
var LEAGUES = [
	{
		league: "NBA",
		sport: "basketball",
		slug: "nba"
	},
	{
		league: "NHL",
		sport: "hockey",
		slug: "nhl"
	},
	{
		league: "NFL",
		sport: "football",
		slug: "nfl"
	},
	{
		league: "EPL",
		sport: "soccer",
		slug: "eng.1"
	},
	{
		league: "Serie A",
		sport: "soccer",
		slug: "ita.1"
	}
];
function takePrice(side, line) {
	const american = side?.close?.odds;
	if (!american) return null;
	return {
		american,
		open: side?.open?.odds ?? null,
		line: line ?? side?.close?.line ?? null
	};
}
function put(prices, market, side, price) {
	if (!price) return;
	prices[priceKey(market, side)] = price;
}
function mapEvent(league, event, now) {
	const comp = event.competitions?.[0];
	const competitors = comp?.competitors ?? [];
	const home = competitors.find((c) => c.homeAway === "home");
	const away = competitors.find((c) => c.homeAway === "away");
	if (!home?.team?.abbreviation || !away?.team?.abbreviation || !event.id || !event.date) return null;
	const state = event.status?.type?.state;
	if (state !== "pre" && state !== "in" && state !== "post") return null;
	const bookOdds = comp?.odds?.[0];
	const prices = {};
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
	if (Object.keys(prices).length === 0) return null;
	const record = (rows) => rows?.find((r) => r.type === "total")?.summary ?? null;
	return {
		id: `${league}-${event.id}`,
		league,
		start: event.date,
		when: event.status?.type?.shortDetail ?? event.date,
		state,
		homeAbbr: home.team.abbreviation,
		awayAbbr: away.team.abbreviation,
		homeName: home.team.shortDisplayName || home.team.displayName || home.team.abbreviation,
		awayName: away.team.shortDisplayName || away.team.displayName || away.team.abbreviation,
		homeRecord: record(home.records),
		awayRecord: record(away.records),
		book: bookOdds?.provider?.displayName || bookOdds?.provider?.name || "Board",
		hours: Math.round((Date.parse(event.date) - now) / 36e5 * 10) / 10,
		prices
	};
}
var cache = null;
async function loadBoard() {
	if (cache && Date.now() - cache.at < 6e4) return cache.games;
	const now = Date.now();
	const games = (await Promise.all(LEAGUES.map(async (meta) => {
		try {
			const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${meta.sport}/${meta.slug}/scoreboard`, { signal: AbortSignal.timeout(12e3) });
			if (!res.ok) return [];
			return ((await res.json()).events ?? []).map((event) => mapEvent(meta.league, event, now)).filter((game) => game !== null);
		} catch {
			return [];
		}
	}))).flat().filter((game) => game.state === "pre" && game.hours > -.5).sort((a, b) => a.hours - b.hours);
	cache = {
		at: Date.now(),
		games
	};
	return games;
}
function boardBrief(games) {
	return games.map((game) => {
		const lines = Object.entries(game.prices).flatMap(([key, price]) => {
			if (!price) return [];
			const open = price.open && price.open !== price.american ? ` open ${price.open}` : "";
			return [`${key}${price.line ? ` ${price.line}` : ""} ${price.american}${open}`];
		});
		const records = [game.awayRecord ? `${game.awayAbbr} ${game.awayRecord}` : null, game.homeRecord ? `${game.homeAbbr} ${game.homeRecord}` : null].filter(Boolean).join(", ");
		return [
			`${game.id} | ${game.league} | ${game.awayName} (${game.awayAbbr}) @ ${game.homeName} (${game.homeAbbr}) | ${game.when} | in ${game.hours}h | ${game.book}`,
			records ? `records: ${records}` : null,
			lines.join(" · ")
		].filter(Boolean).join("\n");
	}).join("\n\n");
}
var SLIP_META = {
	"Core 1": { unit: 1 },
	"Core 2": { unit: 1 },
	Lottery: { unit: .2 }
};
var MARKETS = /* @__PURE__ */ new Set([
	"ml",
	"spread",
	"total"
]);
var SIDES = /* @__PURE__ */ new Set([
	"home",
	"away",
	"draw",
	"over",
	"under"
]);
function clip(value, max) {
	if (typeof value !== "string") return "";
	return value.replace(/\s+/g, " ").trim().slice(0, max);
}
function legLabel(game, market, side, american, line) {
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
function priceSlip(name, raw, games) {
	const meta = SLIP_META[name];
	if (!Array.isArray(raw.legs)) return null;
	const used = /* @__PURE__ */ new Set();
	const legs = [];
	for (const item of raw.legs) {
		if (legs.length >= (name === "Lottery" ? 6 : 3)) break;
		const gameId = typeof item.gameId === "string" ? item.gameId : "";
		const market = item.market;
		const selection = item.selection;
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
			opened: price.open && price.open !== price.american ? price.open : null,
			reasoning: clip(item.reasoning, 280) || "Priced off the number on the board.",
			risks: clip(item.risks, 180) || "Price can move."
		});
	}
	const minLegs = name === "Lottery" ? 4 : 2;
	if (legs.length < minLegs) return null;
	const americans = legs.map((leg) => parseAmerican(leg.price)).filter((n) => n !== null);
	const decimal = parlayDecimal(americans);
	const returned = cadReturn(meta.unit, americans);
	return {
		name,
		unit: meta.unit,
		odds: decimalToAmerican(decimal),
		payout: formatCad(returned),
		stake: formatCad(meta.unit * 25),
		legs,
		overall_reasoning: clip(raw.overall_reasoning, 360) || "Built from the posted numbers only.",
		risks: clip(raw.risks, 220) || "Parlays lose if any leg loses."
	};
}
function extractJson(text) {
	const raw = text.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1] ?? text;
	const start = raw.indexOf("{");
	const end = raw.lastIndexOf("}");
	if (start < 0 || end <= start) throw new Error("The model did not return a card.");
	return JSON.parse(raw.slice(start, end + 1));
}
async function generateCard(games) {
	const apiKey = process.env.XAI_API_KEY;
	if (!apiKey) throw new Error("Card generation is unavailable right now.");
	const soon = games.filter((game) => game.hours <= 36).slice(0, 16);
	const later = games.filter((game) => game.hours > 36).slice(0, 8);
	const board = [...soon, ...later];
	if (board.length === 0) throw new Error("No upcoming games with a price on the board.");
	const res = await fetch("https://api.x.ai/v1/chat/completions", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${apiKey}`
		},
		signal: AbortSignal.timeout(7e4),
		body: JSON.stringify({
			model: "grok-4.5",
			temperature: .3,
			reasoning_effort: "low",
			max_tokens: 1600,
			messages: [{
				role: "system",
				content: `You are Sports Super Bot, writing one Ontario daily card.
Use ONLY the board below. Never invent injuries, goalies, lineups, weather, or prices.
You do not output prices. Each leg is a pointer: gameId, market (ml|spread|total), selection (home|away|draw|over|under).
Core 1: 2 or 3 legs, the sturdier card, games starting within 36 hours when possible.
Core 2: 2 or 3 different legs, more upside, still within 36 hours when the board allows.
Lottery: 4 to 6 legs, longer prices, may use later games.
Do not reuse a game inside the same card. Do not repeat a leg across cards.
Reason only from records and open-to-close moves that are written in the board. If a fact is missing, leave it out.
Keep reasoning to two short sentences and risks to one.
Return JSON only:
{"notes":"one or two sentences on the slate","cards":[{"name":"Core 1"|"Core 2"|"Lottery","overall_reasoning":"","risks":"","legs":[{"gameId":"","market":"ml","selection":"away","reasoning":"","risks":""}]}]}`
			}, {
				role: "user",
				content: `Board:\n${boardBrief(board)}\n\nWrite today's card. Prefer the nearer games for Core 1 and Core 2.`
			}]
		})
	});
	if (!res.ok) throw new Error(`Card generation failed (${res.status}).`);
	const parsed = extractJson((await res.json()).choices?.[0]?.message?.content ?? "");
	const byId = new Map(board.map((game) => [game.id, game]));
	const wanted = [
		"Core 1",
		"Core 2",
		"Lottery"
	];
	const rawCards = Array.isArray(parsed.cards) ? parsed.cards : [];
	const cards = wanted.map((name) => {
		const raw = rawCards.find((card) => card?.name === name);
		return raw ? priceSlip(name, raw, byId) : null;
	}).filter((card) => card !== null);
	if (!cards.some((card) => card.name === "Core 1")) throw new Error("The card did not price a usable Core 1. Try again.");
	const books = [...new Set(board.map((game) => game.book))];
	return {
		date: torontoDate(),
		source: books.length === 1 ? books[0] : books.slice(0, 2).join(" / "),
		cards,
		notes: clip(parsed.notes, 320)
	};
}
function asCard(payload) {
	try {
		const value = typeof payload === "string" ? JSON.parse(payload) : payload;
		if (!value || typeof value !== "object") return null;
		const card = value;
		if (!Array.isArray(card.cards) || typeof card.date !== "string") return null;
		return card;
	} catch {
		return null;
	}
}
async function readToday() {
	const rows = await (await getSql())`
    select payload from daily_cards where card_date = ${torontoDate()}::date
  `;
	return rows[0] ? asCard(rows[0].payload) : null;
}
var inflight = null;
async function buildToday() {
	const existing = await readToday();
	if (existing) return existing;
	if (!inflight) inflight = (async () => {
		const card = await generateCard(await loadBoard());
		await (await getSql())`
        insert into daily_cards (card_date, source, payload)
        values (${card.date}::date, ${card.source}, ${JSON.stringify(card)}::jsonb)
        on conflict (card_date) do nothing
      `;
		return await readToday() ?? card;
	})().finally(() => {
		inflight = null;
	});
	return inflight;
}
async function loadSheet() {
	return {
		games: await loadBoard(),
		date: torontoDate()
	};
}
async function loadStoredCard() {
	return { card: await readToday() };
}
async function buildSharedCard() {
	try {
		return {
			ok: true,
			card: await buildToday()
		};
	} catch (error) {
		const message = error instanceof Error ? error.message : "Could not build the card.";
		return {
			ok: false,
			error: /abort|timeout/i.test(message) ? "The card took too long. Try again." : message
		};
	}
}
//#endregion
export { buildSharedCard, loadSheet, loadStoredCard };
