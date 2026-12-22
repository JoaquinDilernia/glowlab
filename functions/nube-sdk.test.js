"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const sdk = require("./nube-sdk");

test("inRollout: sin variable solo la demo; lista y *", () => {
  assert.equal(sdk.inRollout("6854698", undefined), true);
  assert.equal(sdk.inRollout("2547699", undefined), false);
  assert.equal(sdk.inRollout("2547699", "1, 2547699"), true);
  assert.equal(sdk.inRollout("99", "*"), true);
  assert.equal(sdk.inRollout("6854698", ""), false);
  assert.equal(sdk.inRollout("", "*"), false);
});

test("stripMigratedStyle: solo saca lo migrado y solo en tiendas con SDK", () => {
  const cfg = { whatsapp: { enabled: true }, flashSale: { enabled: true }, menu: { enabled: true } };
  assert.deepEqual(sdk.stripMigratedStyle("6854698", cfg, undefined), { menu: { enabled: true } });
  assert.equal(sdk.stripMigratedStyle("2547699", cfg, undefined), cfg);
});

test("toProductInfo: stock infinito es null, tags en minuscula", () => {
  const p = sdk.toProductInfo({ variants: [{ price: "10", stock: 2 }, { price: "11", stock: 3 }], tags: "A, b", categories: [{ id: 7 }] });
  assert.equal(p.stock, 5);
  assert.deepEqual(p.tags, ["a", "b"]);
  assert.deepEqual(p.categories, ["7"]);
  assert.equal(sdk.toProductInfo({ variants: [{ stock: null }] }).stock, null);
});

test("publicFlashSale: vencida o apagada = null", () => {
  assert.equal(sdk.publicFlashSale({ enabled: true, endDate: "2020-01-01" }), null);
  assert.equal(sdk.publicFlashSale({ enabled: false }), null);
});

// Firestore de juguete: docs por ruta y consultas con un solo resultado posible.
function fakeDb(docs, fail) {
  return { collection: (c) => ({
    doc: (id) => ({ get: async () => { if (c === fail) throw new Error("caido"); const d = docs[`${c}/${id}`]; return { exists: !!d, data: () => d }; } }),
    where() { return this; }, limit() { return this; },
    get: async () => { const list = docs[c] || []; return { empty: !list.length, docs: list.map((d) => ({ id: d.id, data: () => d })) }; },
  }) };
}
async function serve(db, active, fn) {
  const app = express();
  sdk.registerNubeSdkRoutes(app, { db, checkStoreActive: async () => active, getCachedDoc: (c, id) => db.collection(c).doc(id).get(), getStoreById: async () => null, fetchStoreProduct: async () => null });
  for (const p of ["/api/popup-widget.js", "/api/variant-groups-widget.js"]) app.get(p, (q, r) => r.send("viejo"));
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  try { return await fn((path) => fetch(`http://127.0.0.1:${server.address().port}${path}`)); } finally { server.close(); }
}

test("storefront: arma los modulos prendidos y aisla el que falla", async () => {
  const db = fakeDb({
    "promonube_style_config/6854698": { whatsapp: { version: 2, enabled: true, phone: "5491100000000" }, backToTop: { enabled: false } },
    promonube_popups: [{ id: "p1", storeId: "6854698", content: { title: "Hola" }, views: 99 }],
  }, "promonube_price_financing");
  const err = console.error; console.error = () => {};
  const m = await sdk.buildStorefrontPayload("6854698", { db, getCachedDoc: (c, id) => db.collection(c).doc(id).get(), fetchStoreProduct: async () => null });
  console.error = err;
  assert.equal(m.whatsapp.phone, "5491100000000");
  assert.equal(m.popups[0].id, "p1");
  assert.equal(m.popups[0].views, undefined);
  assert.equal("backToTop" in m || "priceFinancing" in m || "localStock" in m, false);
});

test("rutas: apaga los scripts viejos solo donde corre el SDK", async () => {
  delete process.env.NUBE_SDK_STORES;
  await serve(fakeDb({}), true, async (get) => {
    assert.match(await (await get("/api/popup-widget.js?store=6854698")).text(), /NubeSDK/);
    assert.equal(await (await get("/api/popup-widget.js?store=2547699")).text(), "viejo");
    assert.equal(await (await get("/api/variant-groups-widget.js?store=6854698")).text(), "viejo");
    assert.deepEqual(await (await get("/api/sdk/storefront?store=2547699")).json(), { success: true, rollout: false, modules: {} });
    assert.equal((await get("/api/sdk/storefront?store=abc")).status, 400);
    delete process.env.NUBE_SDK_CHECKOUT_STORES;
    assert.deepEqual(await (await get("/api/sdk/checkout?store=2547699")).json(), { enabled: false });
    process.env.NUBE_SDK_CHECKOUT_STORES = "2547699";
    assert.deepEqual(await (await get("/api/sdk/checkout?store=2547699")).json(), { enabled: true });
    assert.deepEqual(await (await get("/api/sdk/checkout?store=6854698")).json(), { enabled: false });
    delete process.env.NUBE_SDK_CHECKOUT_STORES;
  });
  await serve(fakeDb({}), false, async (get) => assert.equal((await (await get("/api/sdk/storefront?store=6854698")).json()).active, false));
});
