"use strict";

// Stock en locales (Alto Rancho) leyendo Odoo directo, por UBICACION.
//
// En Odoo cada local es un deposito con (entre otras) dos ubicaciones:
//   XX/Stock       -> lo que se puede llevar en el momento
//   XX/Exhibicion  -> lo que esta exhibido en el local (se ve, no se lleva)
// Entrada/Salida y depositos externos (ej "AL/RL/Stock", Alcorta en Rolon) no cuentan.
//
// La API vieja (lett.exemax.ar/odoo-api/get-product) solo da el total por
// deposito, sin separar exhibicion: por eso un producto solo exhibido salia
// como "Disponible". Si Odoo no esta configurado (variables ODOO_*), index.js
// sigue usando esa API vieja.

// code = prefijo de las ubicaciones del local en Odoo.
const LOCALES = [
  { name: "Belgrano", code: "BL" },
  { name: "Las Lomas", code: "LL" },
  { name: "Alcorta", code: "AL" },
];

const stripAccents = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "");

// "BL/Exhibicion" | "LL/Exhibición" -> { code: "BL", kind: "exhibition" }; otras -> null
function classifyLocation(completeName) {
  const parts = stripAccents(completeName).trim().split("/");
  if (parts.length !== 2) return null; // "AL/RL/Stock" es otro deposito
  const [code, loc] = parts.map((p) => p.trim().toLowerCase());
  if (loc === "stock") return { code: code.toUpperCase(), kind: "stock" };
  if (loc === "exhibicion") return { code: code.toUpperCase(), kind: "exhibition" };
  return null;
}

// Muebles (sillas, mesas, sillones...): en el local solo importa si estan exhibidos.
// En Odoo son la categoria "All / Biblia/ MUEBLES / ..." y todos sus SKU empiezan con M.
function isFurniture(product) {
  const categ = product && Array.isArray(product.categ_id) ? String(product.categ_id[1]) : "";
  return categ.split("/").some((p) => p.trim().toUpperCase() === "MUEBLES");
}

// Que se le dice al cliente:
//   muebles -> display (exhibido) | not_shown (no exhibido); el stock guardado no cuenta.
//   resto   -> in | low | ask | display | out
// "ask" = queda 1 sola: en los conteos de nov-2026 (LL y BL), de los articulos con 1
// unidad en Odoo cerca de la mitad no estaba en el local, asi que no se promete.
function rowStatus(row, lowThreshold = 5) {
  if (row.furniture) return row.exhibitedQty > 0 ? "display" : "not_shown";
  if (row.stockQty === 1) return "ask";
  if (row.stockQty > 1) return row.stockQty < lowThreshold ? "low" : "in";
  return row.exhibitedQty > 0 ? "display" : "out";
}

// quants de stock.quant (location_id = [id, "BL/Stock"]) -> por local
function summarizeQuants(quants, locales = LOCALES) {
  const out = locales.map((l) => ({ warehouse: l.name, code: l.code, stockQty: 0, exhibitedQty: 0 }));
  const byCode = new Map(out.map((o) => [o.code, o]));
  for (const q of quants || []) {
    const loc = classifyLocation(Array.isArray(q.location_id) ? q.location_id[1] : q.location_id);
    if (!loc) continue;
    const row = byCode.get(loc.code);
    if (!row) continue;
    const qty = Number(q.quantity) || 0;
    // Lo reservado ya esta vendido o por salir (ej. a Fallados), tambien en exhibicion.
    const free = Math.max(0, qty - (Number(q.reserved_quantity) || 0));
    if (loc.kind === "stock") row.stockQty += free;
    else row.exhibitedQty += free;
  }
  return out.map((r) => ({
    ...r,
    stockQty: Math.floor(r.stockQty),
    exhibitedQty: Math.floor(r.exhibitedQty),
    qty: Math.floor(r.stockQty), // compat con el widget viejo: qty = lo que se lleva
  }));
}

// Cliente JSON-RPC minimo (mismo esquema que odoo-sync-server).
function createOdooClient({ url, db, login, password, fetchImpl = fetch }) {
  let cookie = "";
  let authing = null;

  async function rpc(endpoint, params) {
    const headers = { "Content-Type": "application/json" };
    if (cookie) headers.Cookie = cookie;
    const res = await fetchImpl(url.replace(/\/+$/, "") + endpoint, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ jsonrpc: "2.0", method: "call", id: 1, params }),
    });
    const sc = res.headers.get("set-cookie");
    const m = sc && /session_id=([^;]+)/.exec(sc);
    if (m) cookie = "session_id=" + m[1];
    const json = await res.json();
    if (json.error) {
      const err = new Error((json.error.data && json.error.data.message) || json.error.message || "Odoo error");
      err.sessionExpired = /session|expired|login/i.test(JSON.stringify(json.error).slice(0, 500));
      throw err;
    }
    return json.result;
  }

  async function authenticate() {
    if (!authing) {
      authing = (async () => {
        cookie = "";
        const r = await rpc("/web/session/authenticate", { db, login, password });
        if (!r || !r.uid) throw new Error("Odoo: no se pudo autenticar");
      })().finally(() => { authing = null; });
    }
    return authing;
  }

  async function searchRead(model, domain, fields, limit = 200) {
    const call = () => rpc("/web/dataset/call_kw", {
      model, method: "search_read", args: [domain], kwargs: { fields, limit, context: { lang: "es_AR" } },
    });
    if (!cookie) await authenticate();
    try {
      return await call();
    } catch (e) {
      if (!e.sessionExpired) throw e;
      await authenticate();
      return call();
    }
  }

  return { searchRead, authenticate };
}

async function getLocalStock(client, sku, locales = LOCALES) {
  const prods = await client.searchRead("product.product", [["default_code", "=", sku]], ["id", "categ_id"], 20);
  if (!prods.length) return summarizeQuants([], locales);
  const codes = locales.map((l) => l.code + "/");
  const quants = await client.searchRead(
    "stock.quant",
    [["product_id", "in", prods.map((p) => p.id)], ["location_id.usage", "=", "internal"]],
    ["location_id", "quantity", "reserved_quantity"],
    500
  );
  const furniture = prods.some(isFurniture);
  return summarizeQuants(quants.filter((q) => codes.some((c) => String(q.location_id && q.location_id[1]).startsWith(c))), locales)
    .map((r) => ({ ...r, furniture }));
}

function odooConfigFromEnv(env = process.env) {
  const { ODOO_URL, ODOO_DB, ODOO_LOGIN, ODOO_PASSWORD } = env;
  if (!ODOO_URL || !ODOO_DB || !ODOO_LOGIN || !ODOO_PASSWORD) return null;
  return { url: ODOO_URL, db: ODOO_DB, login: ODOO_LOGIN, password: ODOO_PASSWORD };
}

module.exports = {
  LOCALES,
  classifyLocation,
  isFurniture,
  rowStatus,
  summarizeQuants,
  createOdooClient,
  getLocalStock,
  odooConfigFromEnv,
};
