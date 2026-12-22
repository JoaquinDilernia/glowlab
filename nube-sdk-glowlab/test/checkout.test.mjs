import assert from "node:assert/strict";
import { test } from "node:test";

globalThis.self = globalThis;
globalThis.__APP_DATA__ = { id: "23137", script: "2" };
const { App } = await import("../dist/glowlab-checkout.js");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function run(storeId, facturaOn, gate = { enabled: true }) {
	const slots = {}, urls = [], errors = [];
	console.error = (...a) => errors.push(a.join(" "));
	const state = { store: { id: storeId }, payment: { selected: { type: "wire_transfer", name: "Transferencia" } }, cart: { id: 1, items: [] },
		shipping: { options: [{ id: "a", code: "table_1", name: "Envío", type: "ship", method: "table", price: 100 }, { id: "b", code: "pickup-point_1", name: "Belgrano", type: "pickup", method: "pickup-point", price: 0 }] } };
	globalThis.fetch = async (u) => {
		urls.push(String(u));
		if (u.includes("/api/sdk/checkout") && gate === "caido") throw new Error("red");
		const json = u.includes("/api/sdk/checkout") ? gate : u.includes("alto-envios/config") ? { enabled: true } : u.includes("aviso-transferencia") ? { success: true, config: { enabled: true, titulo1: "Inmediata", titulo2: "Retenciones", palabras: ["transfer"] } }
			: u.includes("checkout-notice") ? { success: true, config: { enabled: facturaOn, title: "Factura A", message: "Escribinos" } } : {};
		return { ok: true, json: async () => json };
	};
	App({ getState: () => state, on() {}, send() {}, render: (s, c) => { slots[s] = c; }, clearSlot: (s) => { delete slots[s]; } });
	await wait(50);
	return { slots, urls, errors };
}

test("Alto Rancho: envios, transferencia y Factura A en slots distintos", async () => {
	const r = await run(2547699, true);
	assert.deepEqual(r.errors, []);
	assert.deepEqual(Object.keys(r.slots).sort(), ["after_contact_form", "after_payment_options", "before_payment_options", "before_shipping_form"]);
});
test("Factura A apagada en el panel: no se ve", async () => {
	assert.deepEqual(Object.keys((await run(2547699, false)).slots).sort(), ["after_payment_options", "before_shipping_form"]);
});
test("sin habilitar o con el servidor caido: no dibuja nada, siguen los scripts viejos", async () => {
	for (const gate of [{ enabled: false }, {}, "caido"]) {
		const r = await run(2547699, true, gate);
		assert.deepEqual(r.slots, {});
		assert.equal(r.urls.length, 1);
	}
});
test("otras tiendas: ni un pedido", async () => {
	assert.deepEqual(await run(123, true), { slots: {}, urls: [], errors: [] });
});
