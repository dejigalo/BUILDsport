export type League = "NBA" | "NHL" | "NFL" | "EPL" | "Serie A";
export type Market = "ml" | "spread" | "total";
export type Side = "home" | "away" | "draw" | "over" | "under";

export type Price = {
  american: string;
  open: string | null;
  line: string | null;
};

export type Game = {
  id: string;
  league: League;
  start: string;
  when: string;
  state: "pre" | "in" | "post";
  final: boolean;
  homeAbbr: string;
  awayAbbr: string;
  homeName: string;
  awayName: string;
  homeScore: number | null;
  awayScore: number | null;
  homeRecord: string | null;
  awayRecord: string | null;
  book: string;
  hours: number;
  slate?: string;
  prices: Partial<Record<string, Price>>;
};

export type Leg = {
  gameId: string;
  market: Market;
  selection: Side;
  description: string;
  price: string;
  line?: string | null;
  opened: string | null;
  slate?: string | null;
  reasoning: string;
  risks: string;
};

export const RUNNER_NAMES = ["NHL", "NBA", "NFL", "EPL", "Serie A", "Multi"] as const;
export type RunnerName = (typeof RUNNER_NAMES)[number];

export type Slip = {
  name: "Core 1" | "Core 2" | "Lottery" | "Moonshot" | RunnerName;
  unit: number;
  odds: string;
  payout: string;
  stake: string;
  legs: Leg[];
  overall_reasoning: string;
  risks: string;
};

export type PropPick = {
  id: string;
  eventId: string;
  sportKey: string;
  espnId: string | null;
  league: "NBA" | "NHL" | "NFL";
  player: string;
  market: string;
  label: string;
  side: "Over" | "Under";
  line: number;
  price: string;
  matchup: string;
  start: string;
  reasoning: string;
};

export type PropSheet = {
  unit: number;
  picks: PropPick[];
  note: string;
};

export type DailyCard = {
  date: string;
  source: string;
  cards: Slip[];
  notes: string;
  props?: PropSheet | null;
};

export function priceKey(market: Market, side: Side): string {
  return `${market}:${side}`;
}

export function isRunner(name: string): name is RunnerName {
  return (RUNNER_NAMES as readonly string[]).includes(name);
}

export function torontoDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export type SlipResult = "win" | "loss" | "push" | "pending";

export type SlipGrade = {
  name: Slip["name"];
  result: SlipResult;
  units: number;
  detail: string;
  legs: Array<{ key: string; result: SlipResult }>;
};

export type SheetSettlement = { slips: SlipGrade[] };

export type PropGrade = {
  id: string;
  result: SlipResult;
  units: number;
  detail: string;
};

export type LegWatch = {
  key: string;
  watch: "same" | "moved" | "live" | "final" | "off";
  note: string;
};

export type Matchup = {
  id: string;
  league: string;
  awayAbbr: string;
  homeAbbr: string;
  awayName: string;
  homeName: string;
  when: string;
};

export type CardStatus = {
  watches: LegWatch[];
  grades: SlipGrade[];
  propGrades: PropGrade[];
  record: { units: number; settled: number; pending: number };
  matchups: Matchup[];
};
