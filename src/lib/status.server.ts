import { loadSlate, loadWeek } from "@/lib/board.server";
import { readCards, saveSettlement } from "@/lib/card.server";
import { settleCard, watchLeg } from "@/lib/grade";
import { gradePropPicks } from "@/lib/props.server";
import { torontoDate, type CardStatus, type Game, type Matchup, type PropGrade, type SlipGrade } from "@/lib/sheet";

function daySpan(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 99;
  return Math.round((end - start) / 86400000);
}

function sameSettlement(saved: { slips: SlipGrade[] } | null, next: { slips: SlipGrade[] }): boolean {
  const stamp = (slips: SlipGrade[]) =>
    slips
      .map((slip) => `${slip.name}:${slip.result}:${slip.units}:${slip.detail}:${slip.legs.map((leg) => `${leg.key}=${leg.result}`).join(",")}`)
      .join("|");
  return saved !== null && stamp(saved.slips) === stamp(next.slips);
}

function merge(live: Game[], dated: Game[]): Map<string, Game> {
  const map = new Map<string, Game>();
  for (const game of dated) map.set(game.id, game);
  for (const game of live) {
    const prev = map.get(game.id);
    if (!prev || !prev.final || game.final) map.set(game.id, game);
  }
  return map;
}

export async function loadCardStatus(): Promise<CardStatus> {
  const today = torontoDate();
  const stored = await readCards();
  const live = await loadSlate();
  const week = await loadWeek();
  const byId = merge(live.games, week);
  const record = { units: 0, settled: 0, pending: 0 };
  let grades: SlipGrade[] = [];
  let propGrades: PropGrade[] = [];

  for (const row of stored) {
    let settlement = row.settlement;
    const open = !settlement || settlement.slips.some((slip) => slip.result === "pending");
    const age = daySpan(row.card.date, today);
    if (open && live.ok && age >= 0 && age <= 8) {
      const weekGames = row.card.date === today ? await loadWeek() : [];
      const slates = [
        ...new Set(
          row.card.cards.flatMap((slip) => slip.legs.map((leg) => leg.slate).filter((day): day is string => Boolean(day))),
        ),
      ];
      const past = await Promise.all(slates.map((day) => loadSlate(day)));
      const dated = [...weekGames, ...past.flatMap((batch) => batch.games)];
      if (dated.length > 0 || live.ok) {
        const next = settleCard(row.card, merge(live.games, dated));
        if (!sameSettlement(settlement, next)) {
          await saveSettlement(row.card, next);
          settlement = next;
        }
      }
    }
    const slips =
      settlement?.slips ??
      row.card.cards.map((slip) => ({
        name: slip.name,
        result: "pending" as const,
        units: 0,
        detail: "",
        legs: slip.legs.map((leg) => ({
          key: `${leg.gameId}:${leg.market}:${leg.selection}`,
          result: "pending" as const,
        })),
      }));
    for (const slip of slips) {
      if (slip.result === "pending") record.pending += 1;
      else {
        record.settled += 1;
        record.units = Math.round((record.units + slip.units) * 100) / 100;
      }
    }
    if (row.card.date === today) {
      grades = slips;
      const props = row.card.props;
      propGrades = props?.picks.length ? await gradePropPicks(props.picks, props.unit) : [];
      for (const grade of propGrades) {
        if (grade.result === "pending") record.pending += 1;
        else {
          record.settled += 1;
          record.units = Math.round((record.units + grade.units) * 100) / 100;
        }
      }
    }
  }

  const todayCard = stored.find((row) => row.card.date === today)?.card;
  const watches =
    todayCard && live.ok
      ? todayCard.cards.flatMap((slip) => slip.legs.map((leg) => watchLeg(leg, byId.get(leg.gameId))))
      : [];
  const wanted = new Set(todayCard?.cards.flatMap((slip) => slip.legs.map((leg) => leg.gameId)) ?? []);
  const matchups: Matchup[] = [...byId.values()]
    .filter((game) => wanted.has(game.id))
    .map((game) => ({
      id: game.id,
      league: game.league,
      awayAbbr: game.awayAbbr,
      homeAbbr: game.homeAbbr,
      awayName: game.awayName,
      homeName: game.homeName,
      when: game.when,
    }));

  return { watches, grades, propGrades, record, matchups };
}
