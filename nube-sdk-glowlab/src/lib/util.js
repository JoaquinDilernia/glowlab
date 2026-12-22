export const API = "https://glowlab-production.up.railway.app";

export const isHex = (h) => /^#[0-9a-f]{6}$/i.test(h || "");
export function hexA(h, a) {
	if (!isHex(h)) return h;
	const n = parseInt(h.slice(1), 16);
	return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
export function contrast(h) {
	if (!isHex(h)) return "#ffffff";
	const n = parseInt(h.slice(1), 16);
	return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150 ? "#111111" : "#ffffff";
}
export const pad = (n) => (n < 10 ? `0${n}` : String(n));

export function money(n) {
	const v = Math.round(Number(n));
	return Number.isFinite(v) ? `$${String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}` : "";
}

export function splitTime(ms) {
	const t = Math.max(0, Math.floor(ms / 1000));
	return { d: Math.floor(t / 86400), h: Math.floor((t % 86400) / 3600), m: Math.floor((t % 3600) / 60), s: t % 60 };
}
export function clock(ms) {
	const { d, h, m, s } = splitTime(ms);
	return `${pad(d * 24 + h)}:${pad(m)}:${pad(s)}`;
}

/** Precio final de una variante del SDK (el promocional, si es menor). */
export function variantPrice(v) {
	if (!v) return null;
	const price = Number.parseFloat(v.price);
	const promo = Number.parseFloat(v.promotional_price);
	if (promo > 0 && (!(price > 0) || promo < price)) return promo;
	return price > 0 ? price : null;
}

export const fontStack = (f) => (!f || f === "inherit" ? "inherit" : /[,']/.test(f) ? f : `"${f}", sans-serif`);
export const validEmail = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e || "");
export const localized = (v, lang = "es") => (v && typeof v === "object" ? v[lang] || v.es || Object.values(v)[0] || "" : v || "");

export async function getJson(path) {
	const r = await fetch(API + path);
	if (!r.ok) throw new Error(`${path}: ${r.status}`);
	return r.json();
}
export function post(path, body) {
	return fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}
