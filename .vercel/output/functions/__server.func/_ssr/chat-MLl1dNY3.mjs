import { o as __toESM } from "../_runtime.mjs";
import { n as require_react } from "../_libs/@radix-ui/react-compose-refs+[...].mjs";
import { C as require_jsx_runtime, b as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { n as useTier } from "./router-ITAla10v.mjs";
import { n as Shell, t as Button } from "./button-BdQs-J2p.mjs";
import { t as createServerFn } from "./ssr.mjs";
import { t as createSsrRpc } from "./createSsrRpc-C1p7zOu_.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/chat-MLl1dNY3.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var askBot = createServerFn({ method: "POST" }).validator((input) => input).handler(createSsrRpc("b8ac24533281bc180c0879f4e825c32681a185516964d380b16750c3e1efef7a"));
var STARTERS = [
	"Why Core 1?",
	"What should I pass?",
	"Is the lottery worth $5?"
];
function Chat() {
	const { tier, ready } = useTier();
	const [messages, setMessages] = (0, import_react.useState)([]);
	const [input, setInput] = (0, import_react.useState)("");
	const [pending, setPending] = (0, import_react.useState)(false);
	const [error, setError] = (0, import_react.useState)(null);
	async function send(text) {
		const content = text.trim();
		if (!content || pending) return;
		const next = [...messages, {
			role: "user",
			content
		}];
		setMessages(next);
		setInput("");
		setPending(true);
		setError(null);
		try {
			const result = await askBot({ data: { messages: next } });
			if (!result.ok) setError(result.error);
			else setMessages([...next, {
				role: "assistant",
				content: result.text
			}]);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Chat failed.");
		} finally {
			setPending(false);
		}
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
			className: "font-serif text-4xl leading-none",
			children: "Chat"
		}),
		!ready && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "mt-6 h-40 animate-pulse rounded-xl bg-muted" }),
		ready && tier !== "pro" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mt-6 rounded-xl border border-border bg-card p-4",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-sm text-muted-foreground",
				children: "Chat is Pro. Lite still gets the full daily card."
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Button, {
				asChild: true,
				className: "mt-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
					to: "/access",
					children: "Continue as Pro"
				})
			})]
		}),
		ready && tier === "pro" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mt-6 flex flex-col gap-3",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex min-h-72 flex-col gap-3 rounded-xl border border-border bg-card p-4",
					children: [
						messages.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm text-muted-foreground",
							children: "Ask about today’s card. It will not invent a price that is not already on the sheet."
						}),
						messages.map((message, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: message.role === "user" ? "text-sm text-foreground" : "text-sm text-muted-foreground",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "mr-2 text-xs tracking-wide text-subtle uppercase",
								children: message.role === "user" ? "You" : "Bot"
							}), message.content]
						}, `${message.role}-${index}`)),
						pending && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm text-subtle",
							children: "Reading the card…"
						})
					]
				}),
				messages.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "flex flex-wrap gap-2",
					children: STARTERS.map((prompt) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "h-9 rounded-sm border border-border px-3 text-sm text-muted-foreground",
						onClick: () => void send(prompt),
						children: prompt
					}, prompt))
				}),
				error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm text-danger",
					children: error
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					className: "flex gap-2",
					onSubmit: (event) => {
						event.preventDefault();
						send(input);
					},
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						value: input,
						onChange: (event) => setInput(event.target.value),
						maxLength: 500,
						placeholder: "Ask about the card",
						className: "h-11 flex-1 rounded-md border border-border bg-card px-3 text-sm text-foreground outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Button, {
						type: "submit",
						disabled: pending || input.trim().length === 0,
						children: "Send"
					})]
				})
			]
		})
	] });
}
//#endregion
export { Chat as component };
