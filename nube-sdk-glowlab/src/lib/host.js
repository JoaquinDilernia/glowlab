// Lo que comparten todos los modulos: slots, productos de la pagina, modal,
// storage y navegacion.
//
// nube.render() pisa lo que hubiera en el slot, asi que ningun modulo lo llama
// directo: cada uno deja su parte con slot()/grid() y aca se arma el conjunto.
import { Box } from "./ui.js";
import { getJson, variantPrice } from "./util.js";

export function createHost(nube, storeId) {
	const slots = new Map(); // slot -> Map(modulo -> {order, node})
	const grids = new Map(); // slot -> Map(modulo -> {order, byId})
	const painted = new Set();
	const dirty = new Set();
	const browser = nube.getBrowserAPIs();

	const sorted = (m) => [...m.values()].sort((a, b) => a.order - b.order);

	function paint(name) {
		const parts = [];
		if (slots.has(name)) for (const { node } of sorted(slots.get(name))) parts.push(...[].concat(node));
		if (grids.has(name)) {
			// Slots de la grilla: un elemento por producto, con key = id del producto.
			const perId = new Map();
			for (const { byId } of sorted(grids.get(name))) {
				for (const [id, node] of byId) perId.set(id, [...(perId.get(id) || []), node]);
			}
			for (const [id, children] of perId) parts.push(Box({ key: id, id: `gl-${name}-${id}`, direction: "col", children }));
		}
		if (parts.length) { nube.render(name, parts); painted.add(name); }
		else if (painted.delete(name)) nube.clearSlot(name);
	}

	function mark(name) {
		if (!dirty.size) queueMicrotask(() => {
			const names = [...dirty];
			dirty.clear();
			for (const n of names) {
				try { paint(n); } catch (e) { console.error(`[GlowLab] slot ${n}`, e); }
			}
		});
		dirty.add(name);
	}

	function put(store, name, mod, value) {
		if (!store.has(name)) store.set(name, new Map());
		if (value) store.get(name).set(mod, value);
		else if (!store.get(name).delete(mod)) return;
		mark(name);
	}

	const host = {
		nube, storeId, browser,

		/** Pone (o saca, con node = null) el contenido de un modulo en un slot. */
		slot(name, mod, node, order = 50) { put(slots, name, mod, node && { node, order }); },

		/** Igual, en los slots por producto: byId = Map(idProducto -> componente). */
		grid(name, mod, byId, order = 50) { put(grids, name, mod, byId && byId.size ? { byId, order } : null); },

		page: () => nube.getState().location?.page || { type: "", data: null },
		isMobile: () => nube.getState().device?.type === "mobile" || (nube.getState().device?.screen?.width || 1000) < 768,
		now: () => Date.now(),

		/** Todos los productos de los listados de la pagina, sin repetir. */
		listed() {
			const data = host.page().data || {};
			const all = [...(data.products || []), ...(data.sections || []).flatMap((s) => s.products || [])];
			return [...new Map(all.filter((p) => p && p.id).map((p) => [String(p.id), p])).values()];
		},
		/** Producto de la ficha, o null. */
		product() {
			const p = host.page();
			return p.type === "product" ? p.data?.product || null : null;
		},
		variant() {
			const p = host.product();
			if (!p) return null;
			const vs = p.variants || [];
			return vs.find((v) => String(v.id) === String(selectedVariant)) || vs[0] || null;
		},

		// Datos que el estado del SDK no trae o recorta (state_level "minimal").
		async extra(ids) {
			const missing = ids.filter((id) => !extraCache.has(id));
			for (let i = 0; i < missing.length; i += 90) {
				const chunk = missing.slice(i, i + 90);
				try {
					const { products } = await getJson(`/api/sdk/products?store=${storeId}&ids=${chunk.join(",")}`);
					for (const id of chunk) extraCache.set(id, (products || {})[id] || null);
				} catch { /* se reintenta en la proxima pasada */ }
			}
			return extraCache;
		},
		/** Map(id -> precio) de los productos dados; pide solo los que no vienen en el estado. */
		async prices(products) {
			const out = new Map();
			const missing = [];
			for (const p of products) {
				const price = variantPrice((p.variants || [])[0]);
				if (price) out.set(String(p.id), price);
				else missing.push(String(p.id));
			}
			if (missing.length) {
				const extra = await host.extra(missing);
				for (const id of missing) {
					const price = variantPrice(extra.get(id));
					if (price) out.set(id, price);
				}
			}
			return out;
		},

		/** Corre `fn` ahora y cada vez que cambia la pagina (scroll infinito, filtros, navegacion). */
		onPage(fn) { pageFns.push(fn); safe(fn); },
		onVariant(fn) { variantFns.push(fn); },

		get: (key) => browser.asyncSessionStorage.getItem(key).catch(() => null),
		set: (key, v) => browser.asyncSessionStorage.setItem(key, v).catch(() => {}),
		getForever: (key) => browser.asyncLocalStorage.getItem(key).catch(() => null),
		setForever: (key, v) => browser.asyncLocalStorage.setItem(key, v).catch(() => {}),

		/** Ruta interna ("/...") o null si el link va a otro sitio. */
		internal(url) {
			if (!url) return null;
			if (/^\/(?!\/)/.test(url)) return url;
			const m = /^https?:\/\/([^/?#]+)(.*)$/i.exec(url);
			const bare = (h) => String(h || "").replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");
			if (!m || bare(m[1]) !== bare(nube.getState().store?.domain)) return null;
			return m[2].startsWith("/") ? m[2] : `/${m[2]}`;
		},

		/** Un modal por vez: el segundo espera a que se cierre el primero. onClose corre si lo cierra el cliente. */
		openModal(id, node, onClose) {
			if (modal && modal.id !== id) {
				queue = [...queue.filter((q) => q.id !== id), { id, node, onClose }];
				return;
			}
			modal = { id, onClose };
			host.slot("modal_content", "modal", node);
		},
		closeModal(id) {
			if (modal?.id !== id) { queue = queue.filter((q) => q.id !== id); return; }
			modal = null;
			host.slot("modal_content", "modal", null);
			const next = queue.shift();
			if (next) setTimeout(() => host.openModal(next.id, next.node, next.onClose), 400);
		},
	};

	let modal = null;
	let queue = [];
	let selectedVariant = null;
	const extraCache = new Map();
	const pageFns = [];
	const variantFns = [];
	const safe = (fn) => {
		try {
			const r = fn();
			if (r && r.catch) r.catch((e) => console.error("[GlowLab]", e));
		} catch (e) { console.error("[GlowLab]", e); }
	};

	let pageTimer = null;
	const refresh = () => {
		clearTimeout(pageTimer);
		pageTimer = setTimeout(() => { for (const fn of pageFns) safe(fn); }, 60);
	};
	nube.on("location:updated", () => { selectedVariant = null; refresh(); });
	nube.on("page:loaded", refresh);
	// El cliente cerro el modal con la cruz de la tienda o tocando afuera.
	nube.on("custom:modal:close", () => {
		if (!modal) return;
		const { id, onClose } = modal;
		host.closeModal(id);
		if (onClose) safe(onClose);
	});
	nube.on("product:variant_selected", (state) => {
		selectedVariant = state?.eventPayload?.id ?? selectedVariant;
		for (const fn of variantFns) safe(fn);
	});

	return host;
}
