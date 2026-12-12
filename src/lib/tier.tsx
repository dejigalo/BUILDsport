import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Tier = "lite" | "pro" | null;

type TierState = {
  tier: Tier;
  ready: boolean;
  setTier: (tier: Tier) => void;
};

const TierContext = createContext<TierState | null>(null);

export function TierProvider({ children }: { children: ReactNode }) {
  const [tier, setTierState] = useState<Tier>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("ssb-tier");
    setTierState(stored === "lite" || stored === "pro" ? stored : null);
    setReady(true);
  }, []);

  function setTier(next: Tier) {
    if (next) localStorage.setItem("ssb-tier", next);
    else localStorage.removeItem("ssb-tier");
    setTierState(next);
  }

  return <TierContext.Provider value={{ tier, ready, setTier }}>{children}</TierContext.Provider>;
}

export function useTier(): TierState {
  const value = useContext(TierContext);
  if (!value) throw new Error("useTier requires TierProvider");
  return value;
}
