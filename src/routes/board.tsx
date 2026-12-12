import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Board } from "@/components/board";
import { Shell } from "@/components/shell";
import { getBoard } from "@/lib/sheet-api";
import type { Game } from "@/lib/sheet";

export const Route = createFileRoute("/board")({ component: BoardPage });

function BoardPage() {
  const [games, setGames] = useState<Game[] | null>(null);
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    let running = false;

    async function pull() {
      if (running || document.visibilityState === "hidden") return;
      running = true;
      try {
        const result = await getBoard();
        if (cancel) return;
        setGames(result.games);
        setDate(result.date);
        setError(null);
      } catch {
        if (!cancel) {
          setGames((current) => {
            if (current === null) setError("The board did not load.");
            return current;
          });
        }
      } finally {
        running = false;
      }
    }

    void pull();
    const timer = window.setInterval(() => void pull(), 20_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void pull();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancel = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return (
    <Shell>
      <p className="text-xs tracking-widest text-subtle uppercase">Live numbers{date ? ` · ${date}` : ""}</p>
      <h1 className="mt-2 font-serif text-3xl leading-none">Board</h1>
      <div className="mt-6">
        {error && <p className="text-sm text-danger">{error}</p>}
        {games === null && !error && <div className="h-48 animate-pulse rounded-xl bg-muted" />}
        {games && <Board games={games} />}
      </div>
    </Shell>
  );
}
