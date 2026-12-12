import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { buildDailyCard, buildLottery, getCardStatus, getDailyCard } from "@/lib/sheet-api";
import { bandNote, fitsBand, lockedLine } from "@/lib/grade";
import { americanToDecimal, parseAmerican, profitUnits } from "@/lib/odds";
import type { CardStatus, DailyCard, Leg, Matchup, Slip } from "@/lib/sheet";
import { isRunner } from "@/lib/sheet";
import { useTier } from "@/lib/tier";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

type Grade = "win" | "loss" | "push";
type LogEntry = { date: string; name: Slip["name"]; result: Grade; units: number };

function readLog(): LogEntry[] {
  try {
    const parsed = JSON.parse(localStorage.getItem("ssb-log") ?? "[]") as LogEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function applyOfficial(card: DailyCard, status: CardStatus): LogEntry[] {
  const current = readLog();
  const official = status.grades.filter(
    (grade) => grade.result === "win" || grade.result === "loss" || grade.result === "push",
  );
  const names = new Set(official.map((grade) => grade.name));
  const next = [
    ...current.filter((entry) => !(entry.date === card.date && names.has(entry.name))),
    ...official.map((grade) => ({
      date: card.date,
      name: grade.name,
      result: grade.result as Grade,
      units: grade.units,
    })),
  ];
  if (JSON.stringify(next) !== JSON.stringify(current)) {
    localStorage.setItem("ssb-log", JSON.stringify(next));
  }
  return next;
}

function prettyOdds(odds: string): string {
  const n = Number(odds.replace(/[^\d+-]/g, ""));
  if (!Number.isFinite(n) || n === 0) return odds;
  const sign = n > 0 ? "+" : "−";
  return `${sign}${Math.abs(n).toLocaleString("en-CA")}`;
}

function prettyUnits(units: number): string {
  const sign = units > 0 ? "+" : units < 0 ? "−" : "";
  return `${sign}${Math.abs(units).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}u`;
}

function marketName(market: Leg["market"]): string {
  if (market === "ml") return "Moneyline";
  if (market === "spread") return "Spread";
  return "Total";
}

function selectionCopy(leg: Leg, game?: Matchup): { pick: string; meta: string } {
  const line = lockedLine(leg)?.replace(/^[ou]/i, "") ?? "";
  const meta = [game ? `${game.awayAbbr} @ ${game.homeAbbr}` : "", marketName(leg.market), game?.league ?? ""]
    .filter(Boolean)
    .join(" · ");
  if (!game) {
    const pick = leg.description.replace(/\s+[+-]\d+(?:\.\d+)?$/, "").trim();
    return { pick: pick || leg.description, meta: marketName(leg.market) };
  }
  if (leg.market === "total") {
    const word = leg.selection === "over" ? "Over" : "Under";
    return { pick: line ? `${word} ${line}` : word, meta };
  }
  if (leg.selection === "draw") return { pick: "Draw", meta };
  const team = leg.selection === "home" ? game.homeName : game.awayName;
  if (leg.market === "spread") return { pick: `${team} ${line}`.trim(), meta };
  return { pick: team, meta };
}

function PropsBlock({ card, grades }: { card: DailyCard; grades: CardStatus["propGrades"] }) {
  if (!card.props) {
    return (
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-serif text-2xl">Props</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Props stay off until this deploy has the PropLine key. They are singles, 1u each.
        </p>
      </section>
    );
  }
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-serif text-2xl">Props</h2>
        <p className="text-xs text-subtle">1u each · not a parlay</p>
      </div>
      {card.props.picks.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{card.props.note}</p>
      ) : (
        <ul className="mt-2 flex flex-col">
          {card.props.picks.map((pick) => {
            const grade = grades.find((item) => item.id === pick.id);
            const settled = grade && grade.result !== "pending";
            return (
              <li key={pick.id} className="border-t border-border py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-base leading-tight font-medium">
                      {pick.player} {pick.side.toLowerCase()} {pick.line} {pick.label.toLowerCase()}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {pick.matchup} · {pick.league} · DraftKings
                    </p>
                  </div>
                  <p className="text-lg leading-none font-medium text-accent tabular-nums">{pick.price}</p>
                </div>
                {pick.reasoning && <p className="mt-1 text-sm">{pick.reasoning}</p>}
                {grade?.detail && (
                  <p className={cn("mt-1 text-xs tabular-nums", settled && grade.result === "loss" ? "text-danger" : settled && grade.result === "win" ? "text-ok" : "text-live")}>
                    {settled ? `${grade.result} ${grade.units > 0 ? "+" : ""}${grade.units.toFixed(2)}u · ${grade.detail}` : grade.detail}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function DailyCardPanel() {
  const { tier, ready } = useTier();
  const [card, setCard] = useState<DailyCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [status, setStatus] = useState<CardStatus | null>(null);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [buildingLottery, setBuildingLottery] = useState(false);
  const [lotteryError, setLotteryError] = useState<string | null>(null);
  const [lotteryAttempt, setLotteryAttempt] = useState(0);

  useEffect(() => {
    let cancel = false;
    getDailyCard()
      .then((result) => {
        if (!cancel) setCard(result.card);
      })
      .catch(() => {
        if (!cancel) setError("Could not load today’s card.");
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    setLog(readLog());
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (!card) return;
    const sheet = card;
    let cancel = false;
    let running = false;

    async function pull() {
      if (running || document.visibilityState === "hidden") return;
      running = true;
      try {
        const result = await getCardStatus();
        if (cancel) return;
        setStatus(result);
        setCheckedAt(new Date());
        setLog(applyOfficial(sheet, result));
      } catch {
        // Keep the last card and log on a missed check.
      } finally {
        running = false;
      }
    }

    void pull();
    const timer = window.setInterval(() => void pull(), 15_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void pull();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancel = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [card]);

  const lotteryReady = card?.cards.some((slip) => isRunner(slip.name)) ?? false;

  useEffect(() => {
    if (!card || lotteryReady) return;
    let cancel = false;
    setBuildingLottery(true);
    setLotteryError(null);
    buildLottery()
      .then((result) => {
        if (cancel) return;
        if (!result.ok) {
          setLotteryError(result.error);
          return;
        }
        setCard(result.card);
      })
      .catch(() => {
        if (!cancel) setLotteryError("The lottery did not come back. Try again.");
      })
      .finally(() => {
        if (!cancel) setBuildingLottery(false);
      });
    return () => {
      cancel = true;
    };
  }, [card, lotteryReady, lotteryAttempt]);

  async function build() {
    setBuilding(true);
    setError(null);
    const result = await buildDailyCard();
    setBuilding(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setCard(result.card);
  }

  function grade(slip: Slip, result: Grade) {
    if (!card) return;
    const next = readLog().filter((entry) => !(entry.date === card.date && entry.name === slip.name));
    next.push({
      date: card.date,
      name: slip.name,
      result,
      units: profitUnits(slip.unit, slip.odds, result),
    });
    localStorage.setItem("ssb-log", JSON.stringify(next));
    setLog(next);
  }

  function signed(units: number): string {
    return `${units > 0 ? "+" : ""}${units.toFixed(2)}u`;
  }

  if (!ready || loading) {
    return <div className="h-36 animate-pulse rounded-xl bg-muted" />;
  }

  if (!tier) {
    return (
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-serif text-2xl">The card is behind access</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Lite gets the shared daily sheet. Pro adds chat and a private result log. No payment — Pro is
          still the demo invite.
        </p>
        <Button asChild className="mt-4">
          <Link to="/access">Choose access</Link>
        </Button>
      </section>
    );
  }

  const total = log.reduce((sum, entry) => sum + entry.units, 0);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl">Today’s card</h2>
          <p className="text-sm text-muted-foreground">
            {card
              ? `${card.date} · ${card.source} · built once and shared`
              : "Not built yet. One pass for everyone today."}
          </p>
        </div>
        {!card && (
          <Button onClick={build} disabled={building}>
            {building ? "Pricing the card…" : "Build today’s card"}
          </Button>
        )}
      </div>
      {card && <PropsBlock card={card} grades={status?.propGrades ?? []} />}
      {error && <p className="text-sm text-danger">{error}</p>}
      {card && !lotteryReady && (
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="font-serif text-2xl">Long cards</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {buildingLottery
              ? "Pricing each sport, then the mixed ticket. Each leg has to earn its spot."
              : (lotteryError ?? "The long tickets are not up yet.")}
          </p>
          {lotteryError && (
            <Button className="mt-4" onClick={() => setLotteryAttempt((attempt) => attempt + 1)}>
              Try the lottery again
            </Button>
          )}
        </section>
      )}
      {card?.cards.map((slip, index) => {
        const marked = log.find((entry) => entry.date === card.date && entry.name === slip.name);
        const official = status?.grades.find((grade) => grade.name === slip.name);
        const settled = official && official.result !== "pending" ? official : null;
        const price = parseAmerican(slip.odds);
        const outside = price !== null && !fitsBand(slip.name, americanToDecimal(price));
        if (slip.name === "Moonshot") {
          return (
            <div key={slip.name} className="flex flex-col gap-4">
              <div className="pt-2">
                <h2 className="font-serif text-2xl">Moonshot</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  0.1u, built to land near +20000. The price on the ticket is the real parlay, not a rounded one.
                </p>
              </div>
              <article className="rounded-xl border border-ok bg-card p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-xl">{slip.name}</h3>
                    {settled && (
                      <p className={cn("text-xs uppercase tracking-wide tabular-nums", settled.result === "loss" ? "text-danger" : settled.result === "win" ? "text-ok" : "text-foreground")}>
                        {settled.result} {signed(settled.units)}
                        {settled.detail ? ` · ${settled.detail}` : ""}
                      </p>
                    )}
                  </div>
                  <p className="text-right text-sm tabular-nums">
                    {slip.unit}u · <span className="text-accent">{slip.odds}</span>
                    <span className="block text-xs text-muted-foreground">
                      to win {profitUnits(slip.unit, slip.odds, "win").toFixed(2)}u
                    </span>
                  </p>
                </div>
                <ul className="mt-3 flex flex-col">
                  {slip.legs.map((leg, legIndex) => {
                    const key = `${leg.gameId}:${leg.market}:${leg.selection}`;
                    const watch = status?.watches.find((item) => item.key === key);
                    const game = status?.matchups.find((item) => item.id === leg.gameId);
                    const copy = selectionCopy(leg, game);
                    return (
                      <li key={key} className="border-t border-border py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[10px] tracking-widest text-subtle uppercase">Leg {legIndex + 1}</p>
                            <p className="text-base leading-tight font-medium">{copy.pick}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">{copy.meta}</p>
                          </div>
                          <p className="text-lg leading-none font-medium text-accent tabular-nums">{leg.price}</p>
                        </div>
                        {watch && (
                          <p className={cn("mt-1 text-xs tabular-nums", watch.watch === "moved" || watch.watch === "off" ? "text-danger" : watch.watch === "live" ? "text-live" : "text-subtle")}>
                            {watch.note}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <p className="text-sm">{slip.overall_reasoning}</p>
                <p className="mt-1 text-xs text-danger">Risks: {slip.risks}</p>
              </article>
            </div>
          );
        }
        if (isRunner(slip.name)) {
          const first = card.cards.findIndex((item) => isRunner(item.name)) === index;
          return (
            <div key={slip.name} className="flex flex-col gap-4">
              {first && (
                <div className="pt-2">
                  <h2 className="font-serif text-2xl">Long cards</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Long tickets, 0.1u. Each leg is a side worth betting on its own. Moneyline, spread, or total.
                    Not a list of favorites. One miss loses the ticket.
                  </p>
                </div>
              )}
              <article className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-xl">{slip.name === "Multi" ? "Mixed" : slip.name}</h3>
                    <p className="text-xs text-subtle">
                      {slip.legs.length} legs
                      {settled ? ` · ${settled.result} ${signed(settled.units)}` : ""}
                    </p>
                  </div>
                  <p className="text-right text-sm tabular-nums">
                    {slip.unit}u · <span className="text-accent">{prettyOdds(slip.odds)}</span>
                    <span className="block text-xs text-muted-foreground">
                      to win {prettyUnits(profitUnits(slip.unit, slip.odds, "win")).replace(/^[+−]/, "")}
                    </span>
                  </p>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{slip.overall_reasoning}</p>
                <ul className="mt-3">
                  {slip.legs.map((leg, legIndex) => {
                    const game = status?.matchups.find((item) => item.id === leg.gameId);
                    const copy = selectionCopy(leg, game);
                    const watch = status?.watches.find(
                      (item) => item.key === `${leg.gameId}:${leg.market}:${leg.selection}`,
                    );
                    return (
                      <li key={`${leg.gameId}:${leg.market}:${leg.selection}`} className="border-t border-border py-2">
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="min-w-0">
                            <span className="text-subtle tabular-nums">{legIndex + 1}. </span>
                            {copy.pick}
                            <span className="text-subtle"> · {marketName(leg.market)}</span>
                          </span>
                          <span className="shrink-0 text-accent tabular-nums">{leg.price}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {game ? `${game.awayAbbr} @ ${game.homeAbbr} · ` : ""}
                          {leg.reasoning}
                        </p>
                        {watch && watch.watch !== "same" && (
                          <p className={cn("text-xs tabular-nums", watch.watch === "moved" || watch.watch === "off" ? "text-danger" : watch.watch === "live" || watch.watch === "final" ? "text-live" : "text-subtle")}>
                            {watch.note}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </article>
            </div>
          );
        }
        return (
          <article key={slip.name} className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <h3 className="font-serif text-xl">{slip.name}</h3>
                {settled && (
                  <p className={cn("text-xs uppercase tracking-wide tabular-nums", settled.result === "loss" ? "text-danger" : settled.result === "win" ? "text-ok" : "text-foreground")}>
                    {settled.result} {signed(settled.units)}
                    {settled.detail ? ` · ${settled.detail}` : ""}
                  </p>
                )}
                {outside && <p className="text-xs text-subtle">{bandNote(slip.name)}</p>}
              </div>
              <p className="text-right text-sm tabular-nums">
                {slip.unit}u · <span className="text-accent">{slip.odds}</span>
                <span className="block text-xs text-muted-foreground">
                  to win {profitUnits(slip.unit, slip.odds, "win").toFixed(2)}u
                </span>
              </p>
            </div>
            <ul className="mt-3 flex flex-col">
              {slip.legs.map((leg, index) => {
                const key = `${leg.gameId}:${leg.market}:${leg.selection}`;
                const watch = status?.watches.find((item) => item.key === key);
                const legResult = official?.legs.find((item) => item.key === key);
                const game = status?.matchups.find((item) => item.id === leg.gameId);
                const copy = selectionCopy(leg, game);
                return (
                  <li key={key} className="border-t border-border py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[10px] tracking-widest text-subtle uppercase">Leg {index + 1}</p>
                        <p className="text-base leading-tight font-medium">{copy.pick}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{copy.meta}</p>
                      </div>
                      <p className="text-lg leading-none font-medium text-accent tabular-nums">
                        {leg.price}
                        {legResult && legResult.result !== "pending" && (
                          <span className="mt-1 block text-right text-[10px] tracking-wide text-muted-foreground uppercase">
                            {legResult.result}
                          </span>
                        )}
                      </p>
                    </div>
                    {watch && (
                      <p
                        className={cn(
                          "mt-1 text-xs tabular-nums",
                          watch.watch === "moved" || watch.watch === "off"
                            ? "text-danger"
                            : watch.watch === "live" || watch.watch === "final"
                              ? "text-live"
                              : "text-subtle",
                        )}
                      >
                        {watch.note}
                      </p>
                    )}
                    {leg.opened && <p className="text-xs text-subtle tabular-nums">Opened {leg.opened}</p>}
                    <details className="mt-2">
                      <summary className="text-xs text-subtle">Why this side</summary>
                      <p className="mt-1 text-sm text-muted-foreground">{leg.reasoning}</p>
                      <p className="mt-1 text-xs text-subtle">Risk: {leg.risks}</p>
                    </details>
                  </li>
                );
              })}
            </ul>
            <p className="text-sm">{slip.overall_reasoning}</p>
            <p className="mt-1 text-xs text-danger">Risks: {slip.risks}</p>
            {tier === "pro" && !settled && (
              <div className="mt-3 flex flex-wrap gap-2">
                {(["win", "loss", "push"] as const).map((result) => (
                  <button
                    key={result}
                    type="button"
                    onClick={() => grade(slip, result)}
                    className={cn(
                      "h-9 rounded-sm border px-3 text-xs tracking-wide uppercase",
                      marked?.result === result
                        ? "border-accent bg-accent text-accent-foreground"
                        : "border-border text-muted-foreground",
                    )}
                  >
                    {result}
                  </button>
                ))}
              </div>
            )}
          </article>
        );
      })}
      {card?.notes && <p className="text-sm text-muted-foreground">{card.notes}</p>}
      {status && card && (
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-serif text-xl">Log</h2>
            <p className="text-xs text-subtle tabular-nums">
              {status.watches.some((item) => item.watch === "live") ? "Live · " : ""}
              {checkedAt
                ? checkedAt.toLocaleTimeString("en-CA", {
                    hour: "numeric",
                    minute: "2-digit",
                    timeZone: "America/Toronto",
                  })
                : "Checking"}
            </p>
          </div>
          <ul className="mt-3 flex flex-col">
            {card.props?.picks.map((pick) => {
              const grade = status.propGrades.find((item) => item.id === pick.id);
              const settled = grade && grade.result !== "pending";
              return (
                <li key={pick.id} className="flex items-baseline justify-between gap-3 border-t border-border py-2 text-sm">
                  <span className="min-w-0 truncate">
                    {pick.player} {pick.side.toLowerCase()} {pick.line}
                  </span>
                  <span className={cn("tabular-nums", grade?.result === "loss" ? "text-danger" : grade?.result === "win" ? "text-ok" : "text-muted-foreground")}>
                    {settled ? `${grade.result} ${signed(grade.units)}` : grade?.detail || "Open"}
                  </span>
                </li>
              );
            })}
            {card.cards.map((slip) => {
              const grade = status.grades.find((item) => item.name === slip.name);
              const live = slip.legs.some((leg) =>
                status.watches.some(
                  (item) => item.key === `${leg.gameId}:${leg.market}:${leg.selection}` && item.watch === "live",
                ),
              );
              const settled = grade && grade.result !== "pending";
              return (
                <li key={slip.name} className="flex items-baseline justify-between gap-3 border-t border-border py-2 text-sm">
                  <span>{slip.name}</span>
                  <span className={cn("tabular-nums", grade?.result === "loss" ? "text-danger" : grade?.result === "win" ? "text-ok" : "text-muted-foreground")}>
                    {settled
                      ? `${grade.result} ${signed(grade.units)}`
                      : live
                        ? "Live"
                        : "Open"}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-sm tabular-nums">
            Sheet {signed(status.record.units)}
            {status.record.settled > 0 ? ` · ${status.record.settled} logged` : ""}
            {status.record.pending > 0 ? ` · ${status.record.pending} still open` : ""}
          </p>
          <p className="mt-1 text-xs text-subtle">
            A finished game logs itself. This page keeps checking, including the score while a game is on.
          </p>
        </section>
      )}
      <p className="text-xs text-subtle">
        Lines are the public board, not a FanDuel Ontario bet slip. Stakes are in units only. A leg marked
        moved has shifted 15 cents or changed number — pass. 19+ in Ontario. ConnexOntario 1-866-531-2600.
      </p>
      {tier === "lite" && (
        <p className="text-sm text-muted-foreground">
          Chat is Pro. The log fills itself for everyone.{" "}
          <Link to="/access" className="text-foreground underline">
            Switch access
          </Link>
        </p>
      )}
      {tier === "pro" && log.length > 0 && (
        <p className="text-sm tabular-nums text-muted-foreground">
          Your log {total > 0 ? "+" : ""}
          {total.toFixed(2)}u over {log.length} marked {log.length === 1 ? "slip" : "slips"}. Stays on this
          device.
        </p>
      )}
    </section>
  );
}
