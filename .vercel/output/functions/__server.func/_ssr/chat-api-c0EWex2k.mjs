import { t as createServerFn } from "./ssr.mjs";
import { t as createServerRpc } from "./createServerRpc-A6pJPYTF.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/chat-api-c0EWex2k.js
var askBot_createServerFn_handler = createServerRpc({
	id: "b8ac24533281bc180c0879f4e825c32681a185516964d380b16750c3e1efef7a",
	name: "askBot",
	filename: "src/lib/chat-api.ts"
}, (opts) => askBot.__executeServer(opts));
var askBot = createServerFn({ method: "POST" }).validator((input) => input).handler(askBot_createServerFn_handler, async ({ data }) => {
	const { replyToCard } = await import("./chat.server-C3I_ozyM.mjs");
	return replyToCard(data);
});
//#endregion
export { askBot_createServerFn_handler };
