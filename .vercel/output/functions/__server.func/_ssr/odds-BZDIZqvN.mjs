//#region node_modules/.nitro/vite/services/ssr/assets/odds-BZDIZqvN.js
function parseAmerican(raw) {
	if (!raw) return null;
	const n = Number(String(raw).replace(/[^\d+-]/g, ""));
	if (!Number.isFinite(n) || n === 0) return null;
	return n;
}
function americanToDecimal(american) {
	if (american > 0) return 1 + american / 100;
	return 1 + 100 / Math.abs(american);
}
function decimalToAmerican(decimal) {
	if (!(decimal > 1)) return "—";
	if (decimal >= 2) return `+${Math.round((decimal - 1) * 100)}`;
	return `-${Math.round(100 / (decimal - 1))}`;
}
function parlayDecimal(americans) {
	return americans.reduce((product, price) => product * americanToDecimal(price), 1);
}
/** Total return including stake, at $25 per full unit. */
function cadReturn(unit, americans) {
	const stake = unit * 25;
	return Math.round(stake * parlayDecimal(americans) * 100) / 100;
}
function formatCad(amount) {
	return new Intl.NumberFormat("en-CA", {
		style: "currency",
		currency: "CAD"
	}).format(amount);
}
/** Profit in units if the parlay wins. Loss is -unit. Push is 0. */
function profitUnits(unit, american, result) {
	if (result === "push") return 0;
	if (result === "loss") return -unit;
	const price = parseAmerican(american);
	if (price === null) return 0;
	if (price > 0) return Math.round(unit * (price / 100) * 100) / 100;
	return Math.round(unit * (100 / Math.abs(price)) * 100) / 100;
}
function centsMoved(open, close) {
	const a = parseAmerican(open);
	const b = parseAmerican(close);
	if (a === null || b === null) return null;
	return Math.abs(b - a);
}
//#endregion
export { parlayDecimal as a, formatCad as i, centsMoved as n, parseAmerican as o, decimalToAmerican as r, profitUnits as s, cadReturn as t };
