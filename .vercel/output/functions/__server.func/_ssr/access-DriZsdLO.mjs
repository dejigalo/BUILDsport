import { C as require_jsx_runtime, b as Link, x as useNavigate } from "../_libs/@tanstack/react-router+[...].mjs";
import { n as useTier } from "./router-ITAla10v.mjs";
import { n as Shell, t as Button } from "./button-BdQs-J2p.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/access-DriZsdLO.js
var import_jsx_runtime = require_jsx_runtime();
function Access() {
	const { tier, ready, setTier } = useTier();
	const navigate = useNavigate();
	function choose(next) {
		setTier(next);
		if (next) navigate({ to: "/" });
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Shell, { children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
			className: "font-serif text-4xl leading-none",
			children: "Access"
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-3 max-w-md text-sm text-muted-foreground",
			children: "Demo login, same as the deployed site. Pro is invite-style and still not a paid account. Pick a side for this browser."
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mt-8 flex max-w-sm flex-col gap-3",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Button, {
					onClick: () => choose("lite"),
					disabled: !ready,
					children: "Continue as Lite"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Button, {
					variant: "outline",
					onClick: () => choose("pro"),
					disabled: !ready,
					children: "Continue as Pro"
				}),
				tier && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Button, {
					variant: "ghost",
					onClick: () => choose(null),
					children: "Sign out"
				})
			]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
			className: "mt-6 text-sm text-muted-foreground",
			children: [
				ready && tier ? `This browser is ${tier}.` : "Guests can read the board. The card needs a tier.",
				" ",
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link, {
					to: "/",
					className: "text-foreground underline",
					children: "Back to the sheet"
				})
			]
		})
	] });
}
//#endregion
export { Access as component };
