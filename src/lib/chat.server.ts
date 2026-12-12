import { getSql } from "@/lib/db";
import { torontoDate, type DailyCard } from "@/lib/sheet";

type Msg = { role: "user" | "assistant"; content: string };

function cleanMessages(input: unknown): Msg[] {
  if (!input || typeof input !== "object") throw new Error("Bad request");
  const messages = (input as { messages?: unknown }).messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 8) {
    throw new Error("Keep the thread to 8 messages.");
  }
  const clean: Msg[] = [];
  for (const item of messages) {
    if (!item || typeof item !== "object") throw new Error("Bad message");
    const role = (item as Msg).role;
    const content = (item as Msg).content;
    if (role !== "user" && role !== "assistant") throw new Error("Bad message");
    if (typeof content !== "string") throw new Error("Bad message");
    const text = content.trim();
    if (text.length < 1 || text.length > 500) throw new Error("Keep questions under 500 characters.");
    clean.push({ role, content: text });
  }
  if (clean[clean.length - 1]?.role !== "user") throw new Error("Ask a question.");
  return clean;
}

export async function replyToCard(input: unknown) {
  const messages = cleanMessages(input);
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) return { ok: false as const, error: "Chat is unavailable right now." };
  const sql = await getSql();
  const rows = await sql<{ payload: unknown }>`
    select payload from daily_cards where card_date = ${torontoDate()}::date
  `;
  const payload = rows[0]?.payload;
  const card = (typeof payload === "string" ? JSON.parse(payload) : payload) as DailyCard | undefined;
  if (!card?.cards) {
    return { ok: false as const, error: "Build today's card before asking the bot." };
  }
  const brief = JSON.stringify({
    date: card.date,
    source: card.source,
    notes: card.notes,
    cards: card.cards.map((slip) => ({
      name: slip.name,
      unit: slip.unit,
      odds: slip.odds,
      legs: slip.legs.map((leg) => ({
        description: leg.description,
        price: leg.price,
        reasoning: leg.reasoning,
        risks: leg.risks,
      })),
      risks: slip.risks,
    })),
  });
  const res = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({
      model: "grok-4.5",
      temperature: 0.4,
      reasoning_effort: "low",
      max_tokens: 500,
      messages: [
        {
          role: "system",
          content: `You are Sports Super Bot in a short Pro chat. Today's priced card is below. Do not invent odds, injuries, or results. If they want a different bet, tell them to check the live number on FanDuel Ontario and pass if it has moved 15 cents or more. Speak in units only. Never mention dollars, CAD, cash, or a money stake. The long slips are 0.1u lottery tickets. The Moonshot is the 0.1u ticket priced near +20000. Call it a payout ticket, not a core play. Do not push a ticket because the payout is big. One miss loses it. Be direct, a few sentences, no hype.
Card: ${brief}`,
        },
        ...messages,
      ],
    }),
  });
  if (!res.ok) return { ok: false as const, error: `Chat failed (${res.status}).` };
  const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = body.choices?.[0]?.message?.content?.trim();
  if (!text) return { ok: false as const, error: "No reply." };
  return { ok: true as const, text };
}
