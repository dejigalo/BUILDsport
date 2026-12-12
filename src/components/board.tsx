import { useState } from "react";
import { centsMoved } from "@/lib/odds";
import type { Game, League } from "@/lib/sheet";
import { cn } from "@/lib/cn";

const ORDER: League[] = ["NHL", "NBA", "EPL", "Serie A", "NFL"];

function moneyline(game: Game, side: "away" | "home"): string {
  return game.prices[`ml:${side}`]?.american ?? "—";
}

export function Board({ games }: { games: Game[] }) {
  const [league, setLeague] = useState<League | "All">("All");
  const [expanded, setExpanded] = useState<Partial<Record<League, boolean>>>({});
  const present = ORDER.filter((name) => games.some((game) => game.league === name));
  const grouped = present
    .filter((name) => league === "All" || name === league)
    .map((name) => ({
      league: name,
      games: games.filter((game) => game.league === name),
    }));

  if (present.length === 0) {
    return <p className="text-sm text-muted-foreground">No priced games on the board right now.</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex gap-2 overflow-x-auto">
        {(["All", ...present] as const).map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => setLeague(name)}
            className={cn(
              "h-9 shrink-0 rounded-full border px-3 text-sm",
              league === name
                ? "border-accent bg-accent font-medium text-accent-foreground"
                : "border-border text-muted-foreground",
            )}
          >
            {name}
          </button>
        ))}
      </div>
      {grouped.map((group) => {
        const open = group.games.length <= 4 || expanded[group.league];
        const visible = open ? group.games : group.games.slice(0, 3);
        return (
          <section key={group.league}>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="font-serif text-xl">{group.league}</h2>
              <span className="text-xs text-subtle">{group.games.length}</span>
            </div>
            <ul className="overflow-hidden rounded-lg border border-border">
              {visible.map((game, index) => {
                const awayMove = centsMoved(game.prices["ml:away"]?.open ?? null, moneyline(game, "away"));
                const homeMove = centsMoved(game.prices["ml:home"]?.open ?? null, moneyline(game, "home"));
                const moved = (awayMove ?? 0) >= 25 || (homeMove ?? 0) >= 25;
                return (
                  <li
                    key={game.id}
                    className={cn(
                      "grid grid-cols-[1fr_auto] gap-3 px-3 py-3",
                      index > 0 && "border-t border-border",
                    )}
                  >
                    <div>
                      <p className="text-sm">
                        {game.awayAbbr}
                        <span className="text-subtle"> @ </span>
                        {game.homeAbbr}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {game.when}
                        {game.awayRecord && game.homeRecord
                          ? ` · ${game.awayRecord} / ${game.homeRecord}`
                          : ""}
                      </p>
                    </div>
                    <div>
                      <div className="grid grid-cols-2 gap-3 text-right">
                        <div>
                          <p className="text-[10px] tracking-wide text-subtle uppercase">{game.awayAbbr}</p>
                          <p className="text-sm text-accent tabular-nums">{moneyline(game, "away")}</p>
                        </div>
                        <div>
                          <p className="text-[10px] tracking-wide text-subtle uppercase">{game.homeAbbr}</p>
                          <p className="text-sm text-accent tabular-nums">{moneyline(game, "home")}</p>
                        </div>
                      </div>
                      <p className="mt-1 text-right text-xs tabular-nums text-subtle">
                        {game.prices["total:over"]?.line?.replace(/^[ou]/i, "Total ") ?? game.book}
                        {moved ? <span className="text-live"> · moved</span> : ""}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
            {group.games.length > 4 && (
              <button
                type="button"
                className="mt-2 text-sm text-muted-foreground"
                onClick={() => setExpanded((current) => ({ ...current, [group.league]: !open }))}
              >
                {open ? "Show fewer" : `Show ${group.games.length - 3} more`}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}
