import { t as createServerFn } from "./ssr.mjs";
import { t as createServerRpc } from "./createServerRpc-A6pJPYTF.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/sheet-api-C2ktTd84.js
var getBoard_createServerFn_handler = createServerRpc({
	id: "fac6083f75d071b234b232a8295bd3aa43f7f0b8881f128e5c49420c4e682800",
	name: "getBoard",
	filename: "src/lib/sheet-api.ts"
}, (opts) => getBoard.__executeServer(opts));
var getBoard = createServerFn({ method: "GET" }).handler(getBoard_createServerFn_handler, async () => {
	const { loadSheet } = await import("./card.server-CEtKprES.mjs");
	return loadSheet();
});
var getDailyCard_createServerFn_handler = createServerRpc({
	id: "674833beeff761b58e955942db1a1b6f4e4079aa79d7442ef1f0ad3302d1c755",
	name: "getDailyCard",
	filename: "src/lib/sheet-api.ts"
}, (opts) => getDailyCard.__executeServer(opts));
var getDailyCard = createServerFn({ method: "GET" }).handler(getDailyCard_createServerFn_handler, async () => {
	const { loadStoredCard } = await import("./card.server-CEtKprES.mjs");
	return loadStoredCard();
});
var buildDailyCard_createServerFn_handler = createServerRpc({
	id: "d6cd7b31e7913ccc8ce45a50d4544ad0a642dbefa4a345bc9c398bd6540b5912",
	name: "buildDailyCard",
	filename: "src/lib/sheet-api.ts"
}, (opts) => buildDailyCard.__executeServer(opts));
var buildDailyCard = createServerFn({ method: "POST" }).handler(buildDailyCard_createServerFn_handler, async () => {
	const { buildSharedCard } = await import("./card.server-CEtKprES.mjs");
	return buildSharedCard();
});
//#endregion
export { buildDailyCard_createServerFn_handler, getBoard_createServerFn_handler, getDailyCard_createServerFn_handler };
