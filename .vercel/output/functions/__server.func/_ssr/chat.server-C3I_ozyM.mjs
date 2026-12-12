import { r as torontoDate, t as getSql } from "./sheet-DTBf_Nw4.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/chat.server-C3I_ozyM.js
function cleanMessages(input) {
	if (!input || typeof input !== "object") throw new Error("Bad request");
	const messages = input.messages;
	if (!Array.isArray(messages) || messages.length === 0 || messages.length > 8) throw new Error("Keep the thread to 8 messages.");
	const clean = [];
	for (const item of messages) {
		if (!item || typeof item !== "object") throw new Error("Bad message");
		const role = item.role;
		const content = item.content;
		if (role !== "user" && role !== "assistant") throw new Error("Bad message");
		if (typeof content !== "string") throw new Error("Bad message");
		const text = content.trim();
		if (text.length < 1 || text.length > 500) throw new Error("Keep questions under 500 characters.");
		clean.push({
			role,
			content: text
		});
	}
	if (clean[clean.length - 1]?.role !== "user") throw new Error("Ask a question.");
	return clean;
}
async function replyToCard(input) {
	const messages = cleanMessages(input);
	const apiKey = process.env.XAI_API_KEY;
	if (!apiKey) return {
		ok: false,
		error: "Chat is unavailable right now."
	};
	const payload = (await (await getSql())`
    select payload from daily_cards where card_date = ${torontoDate()}::date
  `)[0]?.payload;
	const card = typeof payload === "string" ? JSON.parse(payload) : payload;
	if (!card?.cards) return {
		ok: false,
		error: "Build today's card before asking the bot."
	};
	const brief = JSON.stringify({
		date: card.date,
		source: card.source,
		notes: card.notes,
		cards: card.cards.map((slip) => ({
			name: slip.name,
			unit: slip.unit,
			odds: slip.odds,
			stake: slip.stake,
			payout: slip.payout,
			legs: slip.legs.map((leg) => ({
				description: leg.description,
				price: leg.price,
				reasoning: leg.reasoning,
				risks: leg.risks
			})),
			risks: slip.risks
		}))
	});
	const res = await fetch("https://api.x.ai/v1/chat/completions", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${apiKey}`
		},
		signal: AbortSignal.timeout(45e3),
		body: JSON.stringify({
			model: "grok-4.5",
			temperature: .4,
			reasoning_effort: "low",
			max_tokens: 500,
			messages: [{
				role: "system",
				content: `You are Sports Super Bot in a short Pro chat. Today's priced card is below. Do not invent odds, injuries, or results. If they want a different bet, tell them to check the live number on FanDuel Ontario and pass if it has moved 15 cents or more. 1 unit is $25 CAD. Be direct, a few sentences, no hype.
Card: ${brief}`
			}, ...messages]
		})
	});
	if (!res.ok) return {
		ok: false,
		error: `Chat failed (${res.status}).`
	};
	const text = (await res.json()).choices?.[0]?.message?.content?.trim();
	if (!text) return {
		ok: false,
		error: "No reply."
	};
	return {
		ok: true,
		text
	};
}
//#endregion
export { replyToCard };
