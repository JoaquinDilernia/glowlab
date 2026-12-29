"use strict";

// GlowLab en NubeSDK: un solo script de storefront para toda la app
// (nube-sdk-glowlab/). El script pide GET /api/sdk/storefront?store=X y recibe
// la config publica de todos los modulos que estan prendidos.
//
// Convivencia con los scripts viejos (Tiendanube pide tener los dos subidos
// mientras dura la re-homologacion): solo las tiendas de NUBE_SDK_STORES usan
// el SDK. En esas, los widgets viejos ya migrados se apagan solos para que nada
// salga dos veces. En el resto no cambia nada.
//   NUBE_SDK_STORES="6854698,123"  -> esas tiendas
//   NUBE_SDK_STORES="*"            -> todas
//   sin definir                    -> solo la tienda demo

const countdown = require("./countdown");
const topAnnouncement = require("./top-announcement");
const topHeader = require("./style-top-header");
const whatsapp = require("./style-whatsapp");
const shopTheLook = require("./style-shop-the-look");
const categoryCarousel = require("./category-carousel");
const comingSoon = require("./coming-soon");
const priceFinancing = require("./price-financing");
const search = require("./search");
const { getPromoTags } = require("./promo-tag");
const { getTechSheet } = require("./tech-sheet");
const { getVariantGroupsConfig } = require("./variant-groups");

const DEMO_STORE = "6854698";
const LOCAL_STOCK_STORE = "2547699";
const CATALOG_TTL_MS = 10 * 60 * 1000;
const MAX_IDS = 250;

function inRollout(store, env = process.env.NUBE_SDK_STORES) {
  const list = String(env == null ? DEMO_STORE : env).split(",").map((s) => s.trim()).filter(Boolean);
  return !!store && (list.includes("*") || list.includes(String(store)));
}

// Checkout unificado: apagado en todas las tiendas hasta sumarlas aca. Se prende
// en el mismo momento en que se sacan #12612 (Envios) y #12631 (Transferencia).
function checkoutEnabled(store, env = process.env.NUBE_SDK_CHECKOUT_STORES) {
  return inRollout(store, env || "");
}

// Widgets viejos cubiertos por completo por el SDK.
const MUTED_PATHS = new Set([
  "/api/countdown-widget.js",
  "/api/popup-widget.js",
  "/api/spin-wheel-widget.js",
  "/api/badges-script.js",
  "/api/new-badge-script.js",
  "/api/banner-widget.js",
  "/api/top-header-widget.js",
  "/api/top-announcement-bar-widget.js",
  "/api/announcement-bar-widget.js",
  "/api/price-financing-widget.js",
  "/api/coming-soon-widget.js",
  "/api/search-widget.js",
  "/api/category-carousel-widget.js",
  "/api/local-stock-widget.js",
]);

// Sub-modulos de Style que ya estan en el SDK; el resto sigue en style-widget.js.
const MIGRATED_STYLE_KEYS = ["whatsapp", "shopTheLook", "backToTop", "flashSale"];

function stripMigratedStyle(store, config, env) {
  if (!inRollout(store, env)) return config;
  const out = { ...config };
  for (const k of MIGRATED_STYLE_KEYS) delete out[k];
  return out;
}

const on = (c) => !!c && c.enabled === true;
const docData = (doc) => (doc && doc.exists ? doc.data() : null);

function publicPopup(p) {
  return {
    id: p.popupId, type: p.type || "modal", popupType: p.popupType || "",
    content: p.content || {}, design: p.design || {}, trigger: p.trigger || {}, targeting: p.targeting || {},
  };
}

// Sin probabilidades ni valores: el premio lo sortea el servidor.
function publicWheel(id, w) {
  return {
    id,
    title: w.title || "¡Girá y ganá!",
    subtitle: w.subtitle || "Dejanos tu email y ganá descuentos exclusivos",
    buttonText: w.buttonText || "Girar ruleta",
    successMessage: w.successMessage || "¡Felicitaciones! Ganaste:",
    prizes: (w.prizes || w.segments || []).map((p) => ({ label: String(p.label || ""), color: p.color || "" })),
    primaryColor: w.primaryColor || "#667eea",
    secondaryColor: w.secondaryColor || "#764ba2",
    textColor: w.textColor || "#ffffff",
    buttonColor: w.buttonColor || "#ffffff",
    buttonTextColor: w.buttonTextColor || w.primaryColor || "#667eea",
    modalStyle: w.modalStyle || "gradient",
    wheelBorderColor: w.wheelBorderColor || "#ffffff",
    pointerColor: w.pointerColor || "#ff3860",
    borderRadiusStyle: w.borderRadiusStyle || "rounded",
    showOnce: w.showOnce !== false,
    delaySeconds: w.delaySeconds || 3,
    exitIntent: w.exitIntent === true,
    showEmailField: w.showEmailField !== false,
    requireEmail: w.requireEmail !== false,
  };
}

function publicFlashSale(fs, now = Date.now()) {
  if (!on(fs)) return null;
  const end = fs.endDate ? Date.parse(fs.endDate) : null;
  if (end && end <= now) return null;
  const { featuredProducts, sectionMaxProducts, ...rest } = fs;
  return {
    ...rest,
    start: fs.startDate ? Date.parse(fs.startDate) : null,
    end,
    featuredProducts: (Array.isArray(featuredProducts) ? featuredProducts : []).slice(0, sectionMaxProducts || 8),
  };
}

function publicBadge(b) {
  return { ruleType: b.ruleType, ruleConfig: b.ruleConfig || {}, badgeText: b.badgeText || "", design: b.design || {} };
}

// "Nuevo" usa el mismo motor de badges: es una regla de dias desde el alta.
function newBadgeAsBadge(c) {
  return {
    ruleType: "new_products",
    ruleConfig: { daysToShowAsNew: Number(c.daysToShowAsNew) || 30 },
    badgeText: c.badgeText || "NUEVO",
    design: {
      position: c.badgePosition || "top-left",
      shape: c.badgeShape === "circular" ? "circle" : c.badgeShape,
      backgroundColor: c.backgroundColor || "#ff4757",
      textColor: c.textColor || "#ffffff",
      fontSize: parseInt(c.fontSize, 10) || 12,
      fontWeight: c.fontWeight || "700",
      borderRadius: parseInt(c.borderRadius, 10) || 4,
    },
  };
}

const LOCAL_STOCK_DEFAULTS = {
  title: "Disponibilidad en sucursales",
  buttonText: "Ver disponibilidad en locales",
  inStockLabel: "Disponible",
  lowStockLabel: "Quedan pocos",
  outOfStockLabel: "No disponible",
  lowThreshold: 5,
  disclaimer: "El stock puede variar por las ventas del local.",
  textColor: "#353434",
  allowedWarehouses: ["Belgrano", "Las Lomas", "Alcorta"],
  displayOnlyPrefix: "M",
  displayOnlyTitle: "Producto solo de exhibición",
  displayOnlyText: "Disponible para ver en el local pero no hay stock para llevárselo en el momento. Se puede comprar y coordinar el envío.",
  displayOnlyExhibitedLabel: "Exhibido",
  displayOnlyNotExhibitedLabel: "No exhibido",
  askLabel: "Consultar",
};

function publicLocalStock(cfg) {
  if (cfg && cfg.enabled === false) return null;
  const out = {};
  for (const [k, v] of Object.entries(LOCAL_STOCK_DEFAULTS)) out[k] = cfg && cfg[k] != null && cfg[k] !== "" ? cfg[k] : v;
  return out;
}

/** Arma la config de todos los modulos. Si uno falla, se saltea y siguen los demas. */
async function buildStorefrontPayload(store, deps) {
  const { db, FieldValue, getCachedDoc, fetchStoreProduct } = deps;
  const sid = String(store);
  const modules = {};
  const now = Date.now();
  const read = (collection, id) => db.collection(collection).doc(id).get();
  const active = (collection, field) =>
    db.collection(collection).where("storeId", "==", sid).where(field, "==", true).get();

  // La config de Style se lee una sola vez para sus 6 sub-modulos.
  let stylePromise = null;
  const style = () => (stylePromise = stylePromise || getCachedDoc("promonube_style_config", sid).then((d) => docData(d) || {}));

  const loaders = {
    topHeader: async () => {
      const c = (await style()).topHeader;
      const p = on(c) ? topHeader.payload(c) : null;
      return p && p.items.length ? p : null;
    },
    topBar: async () => {
      const c = (await style()).topAnnouncementBar;
      const p = on(c) ? topAnnouncement.widgetPayload(c) : null;
      return p && p.messages.length ? p : null;
    },
    secondBar: async () => {
      const c = (await style()).announcementBar;
      const p = on(c) ? topAnnouncement.widgetPayload(c) : null;
      return p && p.messages.length ? p : null;
    },
    whatsapp: async () => {
      const c = (await style()).whatsapp;
      const p = on(c) ? whatsapp.widgetPayload(c) : null;
      return p && p.phone ? p : null; // sin numero no hay boton (el SDK no puede leer el del tema)
    },
    backToTop: async () => {
      const c = (await style()).backToTop;
      return on(c) ? c : null;
    },
    flashSale: async () => publicFlashSale((await style()).flashSale, now),
    shopTheLook: async () => {
      const c = (await style()).shopTheLook;
      if (!on(c)) return null;
      const p = await shopTheLook.livePayload(c, fetchStoreProduct.bind(null, sid));
      return p.looks.length ? p : null;
    },
    countdowns: async () => {
      const snap = await active(countdown.COLLECTION, "enabled");
      const list = snap.docs.map((d) => ({ ...countdown.normalize(d.data()), id: d.id, updatedAt: d.data().updatedAt }));
      const out = countdown.upcomingForWidget(list, now).map((c) => countdown.widgetPayload(c.id, c));
      return out.length ? out : null;
    },
    popups: async () => {
      const snap = await active("promonube_popups", "active");
      return snap.empty ? null : snap.docs.map((d) => publicPopup({ popupId: d.id, ...d.data() }));
    },
    spinWheel: async () => {
      const snap = await active("promonube_spin_wheels", "active");
      if (snap.empty) return null;
      const w = publicWheel(snap.docs[0].id, snap.docs[0].data());
      return w.prizes.length ? w : null;
    },
    badges: async () => {
      const [snap, nuevo] = await Promise.all([
        active("promonube_badges", "isActive"),
        read("promonube_new_badge_config", sid),
      ]);
      const list = snap.docs.map((d) => publicBadge(d.data()));
      const n = docData(nuevo);
      if (on(n)) list.push(newBadgeAsBadge(n));
      return list.length ? list : null;
    },
    banner: async () => {
      const b = docData(await read("promonube_banners", `banner_${sid}`));
      if (!b) return null;
      const bar = b.announcementBar || {};
      const banner = b.enabled && (b.imageUrl || b.imageMobileUrl);
      const barOn = !!bar.enabled && !!String(bar.text || "").trim();
      if (!banner && !barOn) return null;
      const { announcementBar, announcementBarStats, storeId, ...rest } = b;
      return { banner: banner ? rest : null, bar: barOn ? bar : null };
    },
    priceFinancing: async () => priceFinancing.toWidgetConfig(docData(await read("promonube_price_financing", sid))),
    search: async () => search.toWidgetConfig(docData(await read("promonube_search_config", sid))),
    comingSoon: async () => {
      const c = comingSoon.mergeConfig(docData(await db.collection("promonube_coming_soon").doc(sid).get()));
      if (c.enabled === false) return null;
      const products = comingSoon.shapeWidgetProducts(c.products, now);
      return products.length ? { style: c.style, products } : null;
    },
    categoryCarousel: async () => {
      const c = categoryCarousel.buildWidgetConfig(categoryCarousel.mergeConfig(docData(await read("promonube_category_carousel_config", sid))));
      return c.enabled && c.carousels.length ? c : null;
    },
    blocks: async () => {
      const d = docData(await read("promonube_storefront_blocks", sid));
      const list = ((d && d.blocks) || []).filter((b) => b && b.enabled).sort((a, b) => (a.order || 0) - (b.order || 0));
      return list.length ? list : null;
    },
    // --- Alto Rancho ---
    localStock: async () => (sid === LOCAL_STOCK_STORE ? publicLocalStock(docData(await read("promonube_local_stock_config", sid))) : null),
    variantGroups: () => getVariantGroupsConfig(db, sid),
    promoTags: () => getPromoTags(db, sid, { FieldValue }),
    techSheet: () => getTechSheet(db, sid),
  };

  await Promise.all(Object.entries(loaders).map(async ([name, load]) => {
    try {
      const cfg = await load();
      if (cfg) modules[name] = cfg;
    } catch (error) {
      console.error(`[NubeSDK] modulo ${name} (${sid}):`, error.message);
    }
  }));
  return modules;
}

function toProductInfo(p) {
  const v = (Array.isArray(p.variants) && p.variants[0]) || {};
  const tags = Array.isArray(p.tags) ? p.tags : String(p.tags || "").split(",");
  return {
    price: v.price, promotional_price: v.promotional_price || null, compare_at_price: v.compare_at_price || null,
    created_at: p.created_at,
    categories: (p.categories || []).map((c) => String(c.id)),
    tags: tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean),
    // null = sin control de stock (infinito)
    stock: (p.variants || []).some((x) => x.stock == null) ? null : (p.variants || []).reduce((n, x) => n + (Number(x.stock) || 0), 0),
  };
}

function registerNubeSdkRoutes(app, deps) {
  const { checkStoreActive, getStoreById, fetchImpl } = deps;

  // Va antes que las rutas viejas: las apaga en las tiendas que ya usan el SDK.
  app.use((req, res, next) => {
    if (req.method !== "GET" || !MUTED_PATHS.has(req.path) || !inRollout(req.query.store)) return next();
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.send("// GlowLab: este modulo ya corre con NubeSDK en esta tienda");
  });

  app.get("/api/sdk/storefront", async (req, res) => {
    const store = String(req.query.store || "");
    if (!/^\d+$/.test(store)) return res.status(400).json({ success: false, modules: {} });
    res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
    if (!inRollout(store)) return res.json({ success: true, rollout: false, modules: {} });
    try {
      if (!(await checkStoreActive(store))) return res.json({ success: true, active: false, modules: {} });
      res.json({ success: true, modules: await cachedPayload(store, deps) });
    } catch (error) {
      console.error("[NubeSDK storefront]", error);
      res.setHeader("Cache-Control", "no-store");
      res.status(500).json({ success: false, modules: {} });
    }
  });

  app.get("/api/sdk/checkout", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ enabled: checkoutEnabled(String(req.query.store || "")) });
  });

  // Datos de productos que el estado del SDK no trae (fecha de alta, etc).
  app.get("/api/sdk/products", async (req, res) => {
    const store = String(req.query.store || "");
    const ids = [...new Set(String(req.query.ids || "").split(",").filter((s) => /^\d+$/.test(s)))].slice(0, MAX_IDS);
    if (!inRollout(store) || !ids.length) return res.json({ products: {} });
    try {
      if (!(await checkStoreActive(store))) return res.json({ products: {} });
      const doc = await getStoreById(store);
      if (!doc || !doc.accessToken) return res.json({ products: {} });
      const products = {};
      // Cada producto se cachea solo; a Tiendanube se le piden juntos los que faltan.
      const missing = [];
      for (const id of ids) {
        const hit = productCache.get(`${store}:${id}`);
        if (hit && Date.now() - hit.ts < CATALOG_TTL_MS) products[id] = hit.data;
        else missing.push(id);
      }
      for (let i = 0; i < missing.length; i += 30) {
        const chunk = missing.slice(i, i + 30);
        const r = await (fetchImpl || fetch)(
          `https://api.tiendanube.com/v1/${store}/products?ids=${chunk.join(",")}&per_page=30&fields=id,variants,created_at,categories,tags`,
          { headers: { Authentication: `bearer ${doc.accessToken}`, "User-Agent": "GlowLab (info@techdi.com.ar)" } });
        if (!r.ok) break;
        for (const p of await r.json()) {
          const data = toProductInfo(p);
          products[String(p.id)] = data;
          if (productCache.size > 20000) productCache.clear();
          productCache.set(`${store}:${p.id}`, { data, ts: Date.now() });
        }
      }
      res.setHeader("Cache-Control", "public, max-age=300");
      res.json({ products });
    } catch (error) {
      console.error("[NubeSDK products]", error.message);
      res.json({ products: {} });
    }
  });
}

const productCache = new Map();

// Un minuto en memoria: los cambios del panel se ven enseguida y Firestore no se lee en cada visita.
const PAYLOAD_TTL_MS = 60 * 1000;
const payloadCache = new Map();
function cachedPayload(store, deps) {
  const hit = payloadCache.get(store);
  if (hit && Date.now() - hit.ts < PAYLOAD_TTL_MS) return hit.promise;
  const promise = buildStorefrontPayload(store, deps);
  promise.catch(() => payloadCache.delete(store));
  payloadCache.set(store, { promise, ts: Date.now() });
  return promise;
}

module.exports = {
  registerNubeSdkRoutes, buildStorefrontPayload, inRollout, stripMigratedStyle,
  publicWheel, publicFlashSale, newBadgeAsBadge, publicLocalStock, toProductInfo, MUTED_PATHS, MIGRATED_STYLE_KEYS,
};
