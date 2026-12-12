import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useTier } from "@/lib/tier";
import { cn } from "@/lib/cn";

const TABS = [
  { to: "/", label: "Card" },
  { to: "/board", label: "Board" },
  { to: "/chat", label: "Chat" },
] as const;

type Theme = "light" | "dark";

function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    const current = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    setTheme(current);
  }, []);

  useEffect(() => {
    if (!theme) return;
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute("content", theme === "dark" ? "#0b1220" : "#f4f7fb");
  }, [theme]);

  function flip() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("ssb-theme", next);
    setTheme(next);
  }

  return (
    <button
      type="button"
      onClick={flip}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className="rounded-sm border border-border px-2 py-1 text-xs tracking-wide text-muted-foreground uppercase"
    >
      {theme === null ? "…" : theme === "dark" ? "Light" : "Dark"}
    </button>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { tier, ready } = useTier();
  const path = useRouterState({ select: (state) => state.location.pathname });

  return (
    <div className="min-h-dvh">
      <div className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="h-1 bg-accent" />
        <header className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4">
          <Link to="/" className="font-serif text-lg leading-none tracking-tight text-foreground">
            Sports Super Bot
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              to="/access"
              aria-label={!ready ? "Access" : `Access, ${tier === "pro" ? "Pro" : tier === "lite" ? "Lite" : "Guest"}`}
              aria-current={path === "/access" ? "page" : undefined}
              className={cn(
                "rounded-sm border px-2 py-1 text-xs tracking-wide uppercase",
                path === "/access"
                  ? "border-accent bg-accent text-accent-foreground"
                  : "border-border text-muted-foreground",
              )}
            >
              {!ready ? "…" : tier === "pro" ? "Pro" : tier === "lite" ? "Lite" : "Guest"}
            </Link>
          </div>
        </header>
        <nav aria-label="Sections" className="mx-auto max-w-3xl px-4 pb-3">
          <div className="grid grid-cols-3 rounded-lg bg-muted p-1">
            {TABS.map((tab) => {
              const selected = path === tab.to;
              return (
                <Link
                  key={tab.to}
                  to={tab.to}
                  aria-current={selected ? "page" : undefined}
                  className={cn(
                    "flex h-10 items-center justify-center rounded-md text-sm",
                    selected ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground",
                  )}
                >
                  {tab.label}
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
      <main className="mx-auto w-full max-w-3xl px-4 pt-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {children}
      </main>
    </div>
  );
}