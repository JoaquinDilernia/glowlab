import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const types = readFileSync(new URL("../node_modules/@tiendanube/nube-sdk-types/src/slots.ts", import.meta.url), "utf8");
const KNOWN = new Set([...types.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]));

globalThis.self = globalThis;
globalThis.__APP_DATA__ = { id: "23137", script: "1" };
const { App } = await import("../dist/glowlab-storefront.js");

// Las configs salen de los mismos normalize/payload que usa el backend.
const F = "../../functions/";
const cd = require(`${F}countdown.js`), ta = require(`${F}top-announcement.js`), th = require(`${F}style-top-header.js`), wa = require(`${F}style-whatsapp.js`);
const stl = require(`${F}style-shop-the-look.js`), cc = require(`${F}category-carousel.js`), cs = require(`${F}coming-soon.js`), pf = require(`${F}price-financing.js`), se = require(`${F}search.js`), sdk = require(`${F}nube-sdk.js`);
const future = (h) => new Date(Date.now() + h * 36e5).toISOString();
const product = (id, price, extra = {}) => ({ id, name: { es: `Producto ${id}` }, images: [{ src: "https://x/1.jpg", position: 1 }, { src: "https://x/2.jpg", position: 2 }], categories: [{ id: 9, name: "Sillas" }], canonical_url: `https://demo.com/productos/${id}/`, variants: [{ id: id * 10, price: String(price), promotional_price: null, sku: "MSI044-1" }], ...extra });

async function modules() {
	return {
		topHeader: th.payload({ version: 2, enabled: true, items: [{ text: "Minorista", link: "https://demo.com" }, { text: "Mayorista", link: "https://otra.com" }] }),
		topBar: ta.widgetPayload({ version: 2, enabled: true, placement: "above-logo", messages: [{ text: "Envío gratis" }, { text: "12 cuotas" }], desktopMode: "marquee" }),
		secondBar: ta.widgetPayload({ version: 2, enabled: true, placement: "below-header", messages: [{ text: "Hola" }] }),
		whatsapp: wa.widgetPayload({ version: 2, enabled: true, phone: "5491100000000", label: "Escribinos" }),
		backToTop: { enabled: true, icon: "↑" },
		countdowns: [cd.widgetPayload("c1", cd.normalize({ message: "Termina", endDate: future(5), buttonText: "Ver", buttonUrl: "/ofertas", placement: "header" }))],
		popups: [{ id: "p1", type: "modal", content: { title: "Hola", ctaText: "Ir", ctaUrl: "/x" }, design: {}, trigger: { event: "onLoad" }, targeting: {} }],
		spinWheel: sdk.publicWheel("w1", { prizes: [{ label: "10%", probability: 99, value: 10 }, { label: "Nada", probability: 1 }], exitIntent: true }),
		badges: [{ ruleType: "manual", ruleConfig: { productIds: ["2"] }, badgeText: "Hot", design: { position: "top-left" } }, sdk.newBadgeAsBadge({ enabled: true, daysToShowAsNew: 10 })],
		promoTags: [{ text: "SALE", bg: "#111111", color: "#ffffff", font: "Poppins", bold: true, radius: 4, fontPx: 13, padX: 10, height: 23, listing: true, pdp: true, ids: ["1", "2"] }],
		banner: { banner: { imageUrl: "https://x/b.jpg", elements: [{ type: "text", text: "Hola" }] }, bar: { text: "ML", buttonText: "Ir", buttonUrl: "https://ml.com" } },
		priceFinancing: pf.toWidgetConfig({ enabled: true, transferDiscountPercent: 10, installmentPlans: [{ months: 3, minAmount: 0, interestFree: true }, { months: 6, minAmount: 50000, interestFree: true }], cartProgressBar: { enabled: true } }),
		search: se.toWidgetConfig({ enabled: true, featuredSearches: [{ label: "sillas" }] }),
		comingSoon: { style: cs.DEFAULT_STYLE, products: [{ productId: "3", launchDate: future(48).slice(0, 16), message: "" }] },
		categoryCarousel: cc.buildWidgetConfig(cc.mergeConfig({ enabled: true, carousels: [{ heading: "Sillas", categoryIds: [9], tiles: [{ imageUrl: "https://x/t.jpg", title: "A", url: "/a" }] }] })),
		shopTheLook: await stl.livePayload({ version: 2, enabled: true, placement: { sectionId: "s1", position: "after" }, looks: [{ imageUrl: "https://x/l.jpg", hotspots: [{ x: 10, y: 20, productId: "1" }] }] }, async () => ({ id: 1, name: { es: "Silla" }, handle: { es: "silla" }, variants: [{ price: "100", stock: 3 }], images: [], published: true })),
		blocks: [{ id: "b1", type: "quiz", slot: "before_footer", title: "Quiz", config: { questions: [{ text: "¿?", options: [{ label: "A", tag: "a" }] }], results: [{ title: "R", tags: ["a"], products: [] }] } }],
		flashSale: sdk.publicFlashSale({ enabled: true, endDate: future(3), productIds: [1], categoryId: 9, featuredProducts: [{ name: "X", url: "/x", price: "$1" }] }),
		localStock: sdk.publicLocalStock({}),
		variantGroups: { showOnListing: true, showOnPDP: true, swatchSize: "md", swatchMode: "color" },
		techSheet: { skuPrefixes: ["MSI"], title: "Ficha técnica" },
	};
}

function store(page) {
	const handlers = {}, slots = {}, errors = [], custom = {}, calls = [];
	const state = { store: { id: 6854698, domain: "demo.com" }, location: { page, url: "/" }, device: { type: "desktop", screen: { width: 1400 } }, cart: { items: [{ price: "20000.00", quantity: 2 }] } };
	const mem = () => { const m = new Map(); return { getItem: async (k) => m.get(k) ?? null, setItem: async (k, v) => void m.set(k, v), removeItem: async (k) => void m.delete(k) }; };
	const browser = { asyncLocalStorage: mem(), asyncSessionStorage: mem(), navigate: (r) => calls.push(["navigate", r]), scrollTo: (o) => calls.push(["scroll", o]) };
	return {
		handlers, slots, errors, custom, calls, state,
		fire: (e, eventPayload) => (handlers[e] || []).forEach((f) => f({ ...state, eventPayload }, e)),
		nube: {
			getState: () => state, on: (e, f) => { (handlers[e] ||= []).push(f); }, off() {}, send: (e) => calls.push(["send", e]),
			render: (s, c) => { assert.ok(KNOWN.has(s) || s === "dyn_s1_after", `slot desconocido: ${s}`); slots[s] = c; }, clearSlot: (s) => { delete slots[s]; },
			getBrowserAPIs: () => browser,
			api: { getCustomization: () => ({ set: async (t, r) => { custom[t] = r; } }), getAvailableSlots: () => ({ getDynamic: async () => [{ type: "after", sectionId: "s1", slotId: "dyn_s1_after" }] }) },
		},
	};
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const text = (n) => (n == null || typeof n !== "object" ? String(n ?? "") : Array.isArray(n) ? n.map(text).join(" ") : text(n.children));
const find = (n, id) => (n && typeof n === "object" ? (n.id === id ? n : (Array.isArray(n) ? n : [].concat(n.children ?? [])).map((c) => find(c, id)).find(Boolean)) : undefined);

async function open(page, only) {
	const s = store(page);
	const all = await modules();
	const payload = only ? Object.fromEntries(only.map((k) => [k, all[k]])) : all;
	console.error = console.warn = (...a) => s.errors.push(a.map(String).join(" "));
	globalThis.fetch = async (url, opts) => {
		const u = String(url);
		s.calls.push(["fetch", u.replace(/^https:\/\/[^/]+/, ""), opts?.body]);
		const json = u.includes("/api/sdk/storefront") ? { success: true, modules: payload }
			: u.includes("/api/sdk/products") ? { products: Object.fromEntries(new URL(u).searchParams.get("ids").split(",").map((id) => [id, { price: "1000", created_at: new Date(Date.now() - (id === "1" ? 1 : 90) * 864e5).toISOString(), categories: [], tags: [], stock: 1 }])) }
			: u.includes("variant-groups-data") ? { 1: { siblings: [{ active: true, colors: ["#ffffff"] }, { url: "/p/2", colors: ["#000000", "#ff0000"], colorName: "Negro" }] } }
			: u.includes("search-query") ? { products: [{ name: "Silla", price: 1000, url: "/silla" }], hasMore: true }
			: u.includes("/spin") ? { success: true, prize: { label: "10%" }, prizeIndex: 0, couponCode: "GANASTE", expirationMinutes: 15 }
			: u.includes("odoo-stock") ? { success: true, stock: [{ warehouse: "Belgrano", byLocation: true, stockQty: 9, exhibitedQty: 1, status: "in" }, { warehouse: "Las Lomas", byLocation: true, status: "not_shown" }, { warehouse: "Alcorta", byLocation: true, status: "ask" }] } : { success: true };
		return { ok: true, json: async () => json };
	};
	await App(s.nube);
	await wait(150);
	return s;
}
const done = (s) => assert.deepEqual(s.errors, []);
const home = { type: "home", data: { sections: [{ products: [product(1, 60000), product(2, 1000), product(3, 500)] }] } };

test("home con todos los modulos: sin errores, comparten slots y respetan el orden", async () => {
	const s = await open(home);
	done(s);
	const top = text(s.slots.bar_top_sticky);
	assert.ok(top.indexOf("Minorista") < top.indexOf("Termina") && top.indexOf("Termina") < top.indexOf("Envío gratis"), top);
	assert.match(text(s.slots.after_header), /Hola/);
	assert.match(text(s.slots.before_footer), /Hola[\s\S]*Quiz/);
	assert.match(text(s.slots.dyn_s1_after), /Silla/);
	const badge = s.slots.product_grid_item_image_top_left;
	assert.deepEqual(badge.map((x) => x.key).sort(), ["1", "2", "3"]);
	assert.match(text(badge.find((x) => x.key === "1")), /FLASH NUEVO/);
	const price = s.slots.after_product_grid_item_price;
	assert.match(text(price.find((x) => x.key === "1")), /\$54\.000 .*10% OFF.*Hasta 6 .*\$10\.000/);
	assert.doesNotMatch(text(price.find((x) => x.key === "3")), /\$/); // proximamente no muestra precio
	assert.match(text(s.slots.after_line_items), /Te faltan \$10\.000/);
	assert.match(text(s.slots.modal_content), /Hola/);
	assert.match(find(s.slots.bar_top_sticky, "gl-topBar-q").styled, /@keyframes kf-[\s\S]*animation:kf-/);
});

test("productos sin precio en el estado se piden al backend", async () => {
	const s = await open({ type: "category", data: { id: 9, products: [{ id: 5, name: { es: "x" }, variants: [] }] } }, ["priceFinancing", "categoryCarousel"]);
	done(s);
	assert.match(text(s.slots.after_product_grid_item_price), /\$900/);
	assert.match(text(s.slots.before_main_content), /Sillas\s+A/);
});

test("ficha: variantes, stock en locales, ficha tecnica y precio de la variante elegida", async () => {
	const s = await open({ type: "product", data: { product: product(1, 1000, { variants: [{ id: 10, price: "1000", sku: "MSI044-1" }, { id: 11, price: "2000", sku: "MSI044-2" }] }) } }, ["priceFinancing", "variantGroups", "localStock", "techSheet", "badges", "whatsapp"]);
	done(s);
	assert.match(text(s.slots.after_product_detail_price), /\$900/);
	s.fire("product:variant_selected", { id: 11 });
	await wait(20);
	assert.match(text(s.slots.after_product_detail_price), /\$1\.800/);
	assert.ok(find(s.slots.after_product_detail_price, "gl-vg-pdp-1").href === "/p/2");
	assert.match(decodeURIComponent(find(s.slots.corner_bottom_right, "gl-wa-b").href), /Producto 1/);
	await find(s.slots.after_product_detail_price, "gl-ls-t").onClick();
	await wait(20);
	assert.match(text(s.slots.modal_content), /Belgrano Sucursal Altorancho Disponible Las Lomas Sucursal Altorancho No exhibido Alcorta Última unidad: confirmá con el local antes de ir Consultar/);
	assert.ok(s.calls.some((c) => /sku=MSI044-2/.test(c[1])));
	find(s.slots.before_product_description, "gl-ts-b").onClick();
	await wait(20);
	assert.equal(find(s.slots.before_product_description, "gl-ts-i").src, "https://x/2.jpg");
	done(s);
});

test("proximamente: reemplaza el precio, frena la compra y solo en ese producto", async () => {
	const s = await open({ type: "product", data: { product: product(3, 500) } }, ["comingSoon", "priceFinancing"]);
	done(s);
	assert.equal(s.custom["add-to-cart-button"]({ id: 3 }).disabled, true);
	assert.equal(s.custom["add-to-cart-button"]({ id: 1 }), undefined);
	assert.match(s.custom["product-detail-price"]({ id: 3 }).text, /Disponible pronto · \d\d\/\d\d/);
	assert.doesNotMatch(text(s.slots.after_product_detail_price), /\$/);
	const form = s.slots.before_product_detail_add_to_cart;
	find(form, "gl-cs-mail").onChange({ value: "a@b.com" });
	await find(form, "gl-cs-send").onClick();
	await wait(20);
	assert.match(text(s.slots.before_product_detail_add_to_cart), /Listo/);
});

test("ruleta: sale al irse, gira, muestra el cupon y no se filtran probabilidades", async () => {
	const s = await open(home, ["spinWheel"]);
	assert.equal(s.slots.modal_content, undefined);
	s.fire("page:exit_intent");
	await wait(20);
	assert.doesNotMatch(JSON.stringify(await modules().then((m) => m.spinWheel)), /probability|"value"/);
	find(s.slots.modal_content, "gl-sw-e").onChange({ value: "a@b.com" });
	await find(s.slots.modal_content, "gl-sw-b").onClick();
	await wait(4300);
	assert.match(text(s.slots.modal_content), /GANASTE/);
	done(s);
});

test("un modal por vez: el segundo aparece al cerrar el primero", async () => {
	const s = await open(home, ["popups", "spinWheel"]);
	assert.match(text(s.slots.modal_content), /Hola/);
	s.fire("page:exit_intent");
	await wait(20);
	assert.match(text(s.slots.modal_content), /Hola/);
	s.fire("custom:modal:close");
	await wait(450);
	assert.match(text(s.slots.modal_content), /Girá/);
	assert.ok(s.calls.some((c) => c[1]?.includes?.("/popups/p1/track") && c[2].includes("close")));
	done(s);
});

test("buscador y volver arriba responden a los eventos de la tienda", async () => {
	const s = await open(home, ["search", "backToTop"]);
	s.fire("storefront:search_focus", { term: "" });
	await wait(20);
	assert.match(text(s.slots.after_header), /sillas/);
	s.fire("storefront:search", { term: "silla", source: "autocomplete" });
	await wait(20);
	assert.match(text(s.slots.after_header), /Silla[\s\S]*Ver más/);
	s.fire("storefront:search", { term: "silla", source: "submit" });
	s.fire("page:scroll", { scrollY: 900, scrollPercentage: 20 });
	await wait(20);
	assert.equal(s.slots.after_header, undefined);
	find(s.slots.corner_bottom_right, "gl-btt").onClick();
	assert.deepEqual(s.calls.at(-1), ["scroll", { top: 0, behavior: "smooth" }]);
	s.fire("page:scroll", { scrollY: 0, scrollPercentage: 0 });
	await wait(20);
	assert.equal(s.slots.corner_bottom_right, undefined);
	done(s);
});

test("un modulo con la config rota no tira a los demas", async () => {
	const s = store(home);
	console.error = (...a) => s.errors.push(a.map(String).join(" "));
	const m = await modules();
	globalThis.fetch = async () => ({ ok: true, json: async () => ({ modules: { topHeader: {}, topBar: m.topBar } }) });
	await App(s.nube);
	await wait(20);
	assert.equal(s.errors.length, 1);
	assert.match(text(s.slots.bar_top_sticky), /Envío gratis/);
});

test("fuera de la prueba (sin modulos) no hace nada", async () => {
	const s = store(home);
	globalThis.fetch = async () => ({ ok: true, json: async () => ({ success: true, rollout: false, modules: {} }) });
	await App(s.nube);
	assert.deepEqual([s.slots, s.handlers], [{}, {}]);
});
test.after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));
