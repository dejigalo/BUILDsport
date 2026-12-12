import { o as __toESM } from "../_runtime.mjs";
import { n as require_react } from "../_libs/@radix-ui/react-compose-refs+[...].mjs";
import { C as require_jsx_runtime, b as Link } from "../_libs/@tanstack/react-router+[...].mjs";
import { n as useTier } from "./router-ITAla10v.mjs";
import { n as Shell, r as cn, t as Button } from "./button-BdQs-J2p.mjs";
import { n as centsMoved, s as profitUnits } from "./odds-BZDIZqvN.mjs";
import { t as createServerFn } from "./ssr.mjs";
import { t as createSsrRpc } from "./createSsrRpc-C1p7zOu_.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-33f_qr5j.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var ORDER = [
	"NHL",
	"NBA",
	"EPL",
	"Serie A",
	"NFL"
];
function moneyline(game, side) {
	return game.prices[`ml:${side}`]?.american ?? "—";
}
function Board({ games }) {
	const [expanded, setExpanded] = (0, import_react.useState)({});
	const grouped = ORDER.map((league) => ({
		league,
		games: games.filter((game) => game.league === league)
	})).filter((group) => group.games.length > 0);
	if (grouped.length === 0) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
		className: "text-sm text-muted-foreground",
		children: "No priced games on the board right now."
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "flex flex-col gap-6",
		children: grouped.map((group) => {
			const open = group.games.length <= 4 || expanded[group.league];
			const visible = open ? group.games : group.games.slice(0, 3);
			return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mb-2 flex items-baseline justify-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "font-serif text-xl",
						children: group.league
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-xs text-subtle",
						children: group.games.length
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
					className: "overflow-hidden rounded-lg border border-border",
					children: visible.map((game, index) => {
						const awayMove = centsMoved(game.prices["ml:away"]?.open ?? null, moneyline(game, "away"));
						const homeMove = centsMoved(game.prices["ml:home"]?.open ?? null, moneyline(game, "home"));
						const moved = (awayMove ?? 0) >= 25 || (homeMove ?? 0) >= 25;
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
							className: cn("grid grid-cols-[1fr_auto] gap-3 px-3 py-3", index > 0 && "border-t border-border"),
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "text-sm",
								children: [
									game.awayAbbr,
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-subtle",
										children: " @ "
									}),
									game.homeAbbr
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "text-xs text-muted-foreground",
								children: [game.when, game.awayRecord && game.homeRecord ? ` · ${game.awayRecord} / ${game.homeRecord}` : ""]
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-right",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "text-sm tabular-nums",
									children: [
										moneyline(game, "away"),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-subtle",
											children: " / "
										}),
										moneyline(game, "home")
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "text-xs tabular-nums text-subtle",
									children: [game.prices["total:over"]?.line?.replace(/^o/i, "O/U ") ?? game.book, moved ? " · moved" : ""]
								})]
							})]
						}, game.id);
					})
				}),
				group.games.length > 4 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "mt-2 text-sm text-muted-foreground",
					onClick: () => setExpanded((current) => ({
						...current,
						[group.league]: !open
					})),
					children: open ? "Show fewer" : `Show ${group.games.length - 3} more`
				})
			] }, group.league);
		})
	});
}
var getBoard = createServerFn({ method: "GET" }).handler(createSsrRpc("fac6083f75d071b234b232a8295bd3aa43f7f0b8881f128e5c49420c4e682800"));
var getDailyCard = createServerFn({ method: "GET" }).handler(createSsrRpc("674833beeff761b58e955942db1a1b6f4e4079aa79d7442ef1f0ad3302d1c755"));
var buildDailyCard = createServerFn({ method: "POST" }).handler(createSsrRpc("d6cd7b31e7913ccc8ce45a50d4544ad0a642dbefa4a345bc9c398bd6540b5912"));
function readLog() {
	try {
		const parsed = JSON.parse(localStorage.getItem("ssb-log") ?? "[]");
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
}
function DailyCardPanel() {
	const { tier, ready } = useTier();
	const [card, setCard] = (0, import_react.useState)(null);
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [building, setBuilding] = (0, import_react.useState)(false);
	const [error, setError] = (0, import_react.useState)(null);
	const [log, setLog] = (0, import_react.useState)([]);
	(0, import_react.useEffect)(() => {
		let cancel = false;
		getDailyCard().then((result) => {
			if (!cancel) setCard(result.card);
		}).catch(() => {
			if (!cancel) setError("Could not load today’s card.");
		}).finally(() => {
			if (!cancel) setLoading(false);
		});
		setLog(readLog());
		return () => {
			cancel = true;
		};
	}, []);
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
	function grade(slip, result) {
		if (!card) return;
		const next = readLog().filter((entry) => !(entry.date === card.date && entry.name === slip.name));
		next.push({
			date: card.date,
			name: slip.name,
			result,
			units: profitUnits(slip.unit, slip.odds, result)
		});
		localStorage.setItem("ssb-log", JSON.stringify(next));
		setLog(next);
	}
	if (!ready || loading) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-36 animate-pulse rounded-xl bg-muted" });
	if (!tier) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "rounded-xl border border-border bg-card p-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
				className: "font-serif text-2xl",
				children: "The card is behind access"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-2 text-sm text-muted-foreground",
				children: "Lite gets the shared daily sheet. Pro adds chat and a private result log. No payment — Pro is still the demo invite."
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Button, {
				asChild: true,
				className: "mt-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
					to: "/access",
					children: "Choose access"
				})
			})
		]
	});
	const total = log.reduce((sum, entry) => sum + entry.units, 0);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "flex flex-col gap-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-end justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "font-serif text-2xl",
					children: "Today’s card"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm text-muted-foreground",
					children: card ? `${card.date} · ${card.source} · built once and shared` : "Not built yet. One pass for everyone today."
				})] }), !card && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Button, {
					onClick: build,
					disabled: building,
					children: building ? "Pricing the card…" : "Build today’s card"
				})]
			}),
			error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-sm text-danger",
				children: error
			}),
			card?.cards.map((slip) => {
				const marked = log.find((entry) => entry.date === card.date && entry.name === slip.name);
				return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: "rounded-xl border border-border bg-card p-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-baseline justify-between gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "font-serif text-xl",
								children: slip.name
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "text-right text-sm tabular-nums",
								children: [
									slip.unit,
									"u · ",
									slip.odds,
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "block text-xs text-muted-foreground",
										children: [
											slip.stake,
											" to return ",
											slip.payout
										]
									})
								]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
							className: "mt-3 flex flex-col",
							children: slip.legs.map((leg) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
								className: "border-t border-border py-3",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-sm",
										children: leg.description
									}),
									leg.opened && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
										className: "text-xs text-danger tabular-nums",
										children: ["Opened ", leg.opened]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "mt-1 text-sm text-muted-foreground",
										children: leg.reasoning
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
										className: "mt-1 text-xs text-subtle",
										children: ["Risk: ", leg.risks]
									})
								]
							}, `${leg.gameId}-${leg.market}-${leg.selection}`))
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm",
							children: slip.overall_reasoning
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "mt-1 text-xs text-danger",
							children: ["Risks: ", slip.risks]
						}),
						tier === "pro" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-3 flex flex-wrap gap-2",
							children: [
								"win",
								"loss",
								"push"
							].map((result) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => grade(slip, result),
								className: cn("h-9 rounded-sm border px-3 text-xs tracking-wide uppercase", marked?.result === result ? "border-accent bg-accent text-accent-foreground" : "border-border text-muted-foreground"),
								children: result
							}, result))
						})
					]
				}, slip.name);
			}),
			card?.notes && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-sm text-muted-foreground",
				children: card.notes
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-xs text-subtle",
				children: "1 unit is $25. Lines are the public board, not a FanDuel Ontario bet slip. If a number moves 15 cents or more, pass. 19+ in Ontario. ConnexOntario 1-866-531-2600."
			}),
			tier === "lite" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "text-sm text-muted-foreground",
				children: [
					"Chat and the result log are Pro.",
					" ",
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
						to: "/access",
						className: "text-foreground underline",
						children: "Switch access"
					})
				]
			}),
			tier === "pro" && log.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "text-sm tabular-nums text-muted-foreground",
				children: [
					"Your log ",
					total > 0 ? "+" : "",
					total.toFixed(2),
					"u over ",
					log.length,
					" marked ",
					log.length === 1 ? "slip" : "slips",
					". Stays on this device."
				]
			})
		]
	});
}
function Home() {
	const [games, setGames] = (0, import_react.useState)(null);
	const [date, setDate] = (0, import_react.useState)("");
	const [error, setError] = (0, import_react.useState)(null);
	(0, import_react.useEffect)(() => {
		let cancel = false;
		getBoard().then((result) => {
			if (cancel) return;
			setGames(result.games);
			setDate(result.date);
		}).catch(() => {
			if (!cancel) setError("The board did not load.");
		});
		return () => {
			cancel = true;
		};
	}, []);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
			className: "text-xs tracking-widest text-subtle uppercase",
			children: ["Ontario sheet", date ? ` · ${date}` : ""]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
			className: "mt-2 font-serif text-4xl leading-none",
			children: "Tonight, priced once."
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-3 max-w-xl text-sm text-muted-foreground",
			children: "Core 1, Core 2, and a small lottery. Numbers come off the live board and get priced into the slip. Nothing here is a wager — check FanDuel Ontario before you bet."
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-8",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(DailyCardPanel, {})
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mt-10",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "mb-4 font-serif text-2xl",
					children: "Board"
				}),
				error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm text-danger",
					children: error
				}),
				games === null && !error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-48 animate-pulse rounded-xl bg-muted" }),
				games && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Board, { games })
			]
		})
	] });
}
//#endregion
export { Home as component };
