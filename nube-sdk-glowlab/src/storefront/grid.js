// Etiquetas y textos sobre las cards del listado y la foto de la ficha.
import { Box, Col, Field, Btn, Img, Link, MOBILE, Row, Txt } from "../lib/ui.js";
import { clock, fontStack, hexA, money, post, validEmail, variantPrice } from "../lib/util.js";

const POSITIONS = ["top-left", "top-right", "bottom-left", "bottom-right"];
const spot = (p, fallback) => (POSITIONS.includes(p) ? p : fallback).replace("-", "_");
const GRID = (pos) => `product_grid_item_image_${pos}`;
const PDP = (pos) => `product_detail_image_${pos}`;

// ---- Badges (y "Nuevo", que llega como un badge mas) ----
const ANIMATIONS = {
	pulse: "@keyframes gl-pulse{50%{transform:scale(1.05)}}animation:gl-pulse 2s ease-in-out infinite;",
	bounce: "@keyframes gl-bounce{50%{transform:translateY(-5px)}}animation:gl-bounce 1.5s ease-in-out infinite;",
	shake: "@keyframes gl-shake{25%{transform:rotate(-3deg)}75%{transform:rotate(3deg)}}animation:gl-shake .5s ease-in-out infinite;",
	glow: "@keyframes gl-glow{50%{box-shadow:0 0 20px currentColor}}animation:gl-glow 2s ease-in-out infinite;",
};

const NEEDS_EXTRA = new Set(["new_products", "price_min", "price_max", "discount", "stock_low", "category", "tags"]);

/** Reglas de badges, iguales a las del script viejo. `x` = datos del backend. */
export function badgeMatches(b, id, x, now) {
	const c = b.ruleConfig || {};
	const num = Number.parseFloat;
	if (b.ruleType === "all_products") return true;
	if (b.ruleType === "manual") return (c.productIds || []).some((p) => String(p) === id);
	if (!x) return false;
	switch (b.ruleType) {
		case "new_products": return !!x.created_at && Math.floor((now - Date.parse(x.created_at)) / 864e5) <= (c.daysToShowAsNew || 7);
		case "price_min": return num(x.price) >= (c.minPrice || 0);
		case "price_max": return num(x.price) <= (c.maxPrice || Number.POSITIVE_INFINITY);
		case "discount": {
			const before = num(x.compare_at_price) || num(x.price);
			const price = variantPrice(x);
			return before > price && ((before - price) / before) * 100 >= (c.minDiscount || 0);
		}
		case "stock_low": return x.stock > 0 && x.stock <= (c.maxStock || 5);
		case "category": return (c.categoryIds || []).some((k) => (x.categories || []).includes(String(k)));
		case "tags": return (c.tags || []).some((t) => (x.tags || []).includes(String(t).trim().toLowerCase()));
		default: return false;
	}
}

function badgeNode(b, id) {
	const d = b.design || {};
	const circle = d.shape === "circle";
	return Box({ id, direction: "row", children: [Txt({ id: `${id}-t`, inline: true, children: `${d.showIcon && d.icon ? `${d.icon} ` : ""}${b.badgeText}` }, "color:inherit;font-size:inherit;font-weight:inherit;margin:0;line-height:1.2;text-align:center;")] },
		`display:flex;align-items:center;justify-content:center;margin:10px;pointer-events:none;text-transform:uppercase;letter-spacing:.5px;box-shadow:0 2px 8px rgba(0,0,0,.15);`
		+ `background:${d.backgroundColor || "#FF6B6B"};color:${d.textColor || "#FFFFFF"};font-size:${d.fontSize || 12}px;font-weight:${d.fontWeight || "bold"};`
		+ (circle ? "width:60px;height:60px;border-radius:50%;padding:0;" : `padding:6px 12px;border-radius:${d.borderRadius ?? 4}px;`)
		+ (d.shape === "flag" ? "clip-path:polygon(0 0,100% 0,85% 50%,100% 100%,0 100%);padding-right:20px;" : "")
		+ (ANIMATIONS[d.animation] || ""));
}

export function badges(host, LIST) {
	host.onPage(async () => {
		const pdp = host.product();
		const ids = [...host.listed().map((p) => String(p.id)), ...(pdp ? [String(pdp.id)] : [])];
		const extra = LIST.some((b) => NEEDS_EXTRA.has(b.ruleType)) ? await host.extra(ids) : new Map();
		const pick = (id) => LIST.find((b) => badgeMatches(b, id, extra.get(id), host.now()));
		const byPos = new Map(POSITIONS.map((p) => [spot(p), new Map()]));
		for (const p of host.listed()) {
			const id = String(p.id);
			const b = pick(id);
			if (b) byPos.get(spot(b.design?.position, "top-right")).set(id, badgeNode(b, `gl-bdg-${id}`));
		}
		const own = pdp && pick(String(pdp.id));
		for (const [pos, map] of byPos) {
			host.grid(GRID(pos), "badges", map, 20);
			host.slot(PDP(pos), "badges", own && spot(own.design?.position, "top-right") === pos ? badgeNode(own, "gl-bdg-pdp") : null, 20);
		}
	});
}

// ---- Etiquetas promo / ULTIMAS UNIDADES / NEW IN (Alto Rancho) ----
export function promoTags(host, LIST) {
	const sets = LIST.map((t) => new Set(t.ids));
	const node = (t, id) => Box({ id, children: [Txt({ id: `${id}-t`, inline: true, children: t.text }, "color:inherit;font-size:inherit;font-weight:inherit;line-height:1;margin:0;")] },
		`display:inline-flex;align-items:center;justify-content:center;align-self:flex-end;margin:10px 10px 0 0;pointer-events:none;box-sizing:border-box;white-space:nowrap;background:${t.bg};color:${t.color};`
		+ `font-family:${fontStack(t.font)};font-weight:${t.bold ? 700 : 400};font-size:${t.fontPx}px;letter-spacing:.03em;min-height:${t.height}px;padding:0 ${t.padX}px;border-radius:${t.radius}px;`
		+ `${MOBILE}{font-size:${t.fontPx * 0.7}px;min-height:${Math.round(t.height * 0.7)}px;padding:0 ${Math.round(t.padX * 0.7)}px;border-radius:${Math.round(t.radius * 0.7)}px;margin:6px 6px 0 0}`);
	const stack = (id, where, key) => {
		const nodes = LIST.filter((t, i) => t[where] && sets[i].has(id)).map((t, i) => node(t, `gl-pt-${key}-${i}`));
		return nodes.length ? Col({ id: `gl-pt-${key}`, children: nodes }, "align-items:flex-end;pointer-events:none;") : null;
	};
	host.onPage(() => {
		const map = new Map();
		for (const p of host.listed()) {
			const n = stack(String(p.id), "listing", p.id);
			if (n) map.set(String(p.id), n);
		}
		host.grid(GRID("top_right"), "promoTags", map, 10);
		const pdp = host.product();
		host.slot(PDP("top_right"), "promoTags", pdp && stack(String(pdp.id), "pdp", "pdp"), 10);
	});
}

// ---- Precios y cuotas ----
/** Renglones de precio: [{ kind, text }]. */
export function financingLines(C, price) {
	const lines = [];
	const off = (pct, label) => pct > 0 && lines.push({ kind: "discount", text: `${money(price * (1 - pct / 100))} ${label} (${pct}% OFF)` });
	off(C.transferDiscountPercent, C.transferLabel);
	off(C.cashDiscountPercent, C.cashLabel);
	// Un solo plan: el de mas cuotas cuyo monto minimo alcanza el precio.
	const plan = (C.installmentPlans || []).filter((p) => p?.months && price >= (p.minAmount || 0)).sort((a, b) => b.months - a.months)[0];
	if (plan) {
		const each = price / plan.months;
		lines.push({ kind: "installments", text: plan.interestFree
			? `Hasta ${plan.months} ${C.installmentsFreeLabel} ${money(each)}`
			: `${plan.months} ${C.installmentsPaidLabel} ${money(each * (1 + (Number(plan.interestRate) || 0) / 100))}` });
	}
	if (C.customMessage) lines.push({ kind: "message", text: C.customMessage });
	return lines;
}

/** Los precios del carrito vienen por item como texto en pesos. */
export const cartTotal = (cart) => (cart?.items || []).reduce((n, i) => n + (Number.parseFloat(i.price) || 0) * (Number(i.quantity) || 0), 0);

/** Barras del carrito: [{ text, pct, reached }]. */
export function cartBars(C, total) {
	if (!(total > 0)) return [];
	const bars = [];
	if (C.cartProgressBar?.enabled) {
		const next = (C.installmentPlans || []).filter((p) => p?.minAmount > total).sort((a, b) => a.minAmount - b.minAmount)[0];
		if (next) bars.push({ text: `Te faltan ${money(next.minAmount - total)} para acceder a ${next.months} cuotas sin interés`, pct: Math.min(100, Math.round((total / next.minAmount) * 100)) });
	}
	const t = C.discountThresholdBar;
	if (t?.enabled && t.minAmount) {
		const reached = total >= t.minAmount;
		bars.push({
			reached, pct: Math.min(100, Math.round((total / t.minAmount) * 100)),
			text: reached ? `¡Ya tenés tu ${t.discountPercent}% OFF aplicado!` : `Te faltan ${money(t.minAmount - total)} para tu ${t.discountPercent}% OFF`,
		});
	}
	return bars;
}

export function priceFinancing(host, C, all) {
	const hidden = new Set((all.comingSoon?.products || []).map((p) => p.productId)); // sin precio hasta el lanzamiento
	const font = `font-family:${C.blockFontFamily === "inherit" ? "inherit" : `${C.blockFontFamily}, inherit`};`;
	const css = {
		discount: `color:${C.blockDiscountColor};font-weight:${C.blockDiscountBold ? 600 : 400};font-size:${C.blockFontSize}px;`,
		installments: `color:${C.blockInstallmentsColor};font-size:${C.blockFontSize}px;`,
		message: `color:#777777;font-size:${Math.max(10, C.blockFontSize - 1)}px;`,
	};
	const block = (price, key) => {
		const lines = financingLines(C, price);
		return lines.length ? Col({ id: `gl-pf-${key}`, children: lines.map((l, i) => Txt({ id: `gl-pf-${key}-${i}`, children: l.text }, `${css[l.kind]}${font}margin:2px 0;line-height:1.4;`)) }, "margin:6px 0;") : null;
	};
	const pdp = () => {
		const p = host.product();
		const price = C.showOnPDP && p && !hidden.has(String(p.id)) && variantPrice(host.variant());
		host.slot("after_product_detail_price", "priceFinancing", price ? block(price, "pdp") : null, 10);
	};
	host.onPage(async () => {
		pdp();
		if (!C.showOnListing) return;
		const map = new Map();
		for (const [id, price] of await host.prices(host.listed())) {
			const b = !hidden.has(id) && block(price, id);
			if (b) map.set(id, b);
		}
		host.grid("after_product_grid_item_price", "priceFinancing", map, 10);
	});
	host.onVariant(pdp);

	const cart = () => {
		const bars = cartBars(C, cartTotal(host.nube.getState().cart));
		host.slot("after_line_items", "priceFinancing", bars.length ? Col({ id: "gl-pf-cart", children: bars.map((b, i) => Col({ id: `gl-pf-bar-${i}`, children: [
			Txt({ id: `gl-pf-bar-t-${i}`, children: b.text }, `margin:0;font-size:${C.blockFontSize}px;${font}${b.reached ? `color:${C.blockDiscountColor};font-weight:600;` : ""}`),
			Box({ id: `gl-pf-bar-b-${i}`, children: [Box({ id: `gl-pf-bar-f-${i}` }, `height:100%;width:${b.pct}%;background:${C.blockDiscountColor};`)] }, "height:6px;border-radius:999px;background:#eeeeee;overflow:hidden;margin-top:4px;width:100%;"),
		] }, "margin:10px 0;width:100%;")) }) : null, 10);
	};
	cart();
	host.nube.on("cart:update", cart);
}

// ---- Grupos de variantes (Alto Rancho) ----
const TEXTURES = {
	wood: "repeating-linear-gradient(94deg,rgba(0,0,0,0) 0 3px,rgba(0,0,0,.12) 3px 4px,rgba(0,0,0,0) 4px 9px,rgba(0,0,0,.07) 9px 11px),linear-gradient(90deg,rgba(0,0,0,.1),rgba(0,0,0,0) 35%,rgba(0,0,0,.07) 70%,rgba(0,0,0,0))",
	metal: "linear-gradient(135deg,rgba(255,255,255,.6) 0%,rgba(255,255,255,0) 32%,rgba(0,0,0,.2) 58%,rgba(255,255,255,.35) 82%,rgba(0,0,0,.12) 100%)",
	rattan: "repeating-linear-gradient(45deg,rgba(0,0,0,.2) 0 1px,rgba(0,0,0,0) 1px 4px),repeating-linear-gradient(-45deg,rgba(0,0,0,.2) 0 1px,rgba(0,0,0,0) 1px 4px)",
	carey: "radial-gradient(ellipse 28% 22% at 28% 30%,rgba(25,12,4,.85),rgba(25,12,4,0)),radial-gradient(ellipse 22% 30% at 72% 60%,rgba(25,12,4,.75),rgba(25,12,4,0)),radial-gradient(ellipse 26% 20% at 55% 42%,rgba(214,146,54,.65),rgba(214,146,54,0))",
};

/** Recorta a `max` dejando siempre a la vista el producto actual. */
export function visibleSiblings(list, max) {
	if (list.length <= max) return { visible: list, more: 0 };
	const visible = list.slice(0, max);
	const active = list.findIndex((s) => s.active);
	if (active >= max) visible[max - 1] = list[active];
	return { visible, more: list.length - max };
}

export async function variantGroups(host, C, all, { getJson }) {
	const px = { sm: 28, md: 36, lg: 44 }[C.swatchSize] || 36;
	const INDEX = await getJson(`/api/variant-groups-data.json?store=${host.storeId}`);
	const paint = (hex, tex) => (TEXTURES[tex] ? `${TEXTURES[tex]},${hex}` : hex);
	const swatch = (s, entry, id) => {
		const colors = s.colors || [];
		const useColor = (C.swatchMode === "color" || entry.colorMode === true) && colors.length > 0;
		const layer = (background, n) => Box({ id: `${id}-l${n}` }, `position:absolute;inset:0;background:${background};${n ? "clip-path:polygon(100% 0,100% 100%,0 100%);" : ""}`);
		const inner = useColor
			? Box({ id: `${id}-f`, children: s.swatchImage
				? [layer(`url(${s.swatchImage}) center/cover no-repeat,${colors[0]}`, 0)]
				: colors.slice(0, 2).map((hex, n) => layer(paint(hex, (s.textures || [])[n]), n)) },
			"position:relative;display:block;width:100%;height:100%;border-radius:50%;overflow:hidden;box-shadow:0 0 0 1px rgba(0,0,0,.15);")
			: s.image ? Img({ id: `${id}-i`, src: s.image, alt: s.colorName || "" }, "width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;") : null;
		const css = `display:block;flex:none;box-sizing:border-box;width:${px}px;height:${px}px;border-radius:50%;border:2px solid ${s.active ? "#111111" : "transparent"};${useColor ? "padding:2px;" : ""}`;
		const kids = inner ? [inner] : [];
		return s.active ? Box({ id, children: kids }, css) : Link({ id, href: s.url, children: kids }, css);
	};
	const rowOf = (entry, key, max) => {
		const { visible, more } = visibleSiblings(entry.siblings, max);
		return Row({ id: `gl-vg-${key}`, alignItems: "center", children: [
			...visible.map((s, i) => swatch(s, entry, `gl-vg-${key}-${i}`)),
			...(more ? [Txt({ id: `gl-vg-${key}-m`, inline: true, children: `+${more}` }, `display:inline-flex;align-items:center;justify-content:center;width:${px}px;height:${px}px;border-radius:50%;background:rgba(0,0,0,.06);color:#666666;font-size:${Math.round(px * 0.32)}px;font-weight:600;`)] : []),
		] }, `gap:6px;margin:8px 0;${max === Number.POSITIVE_INFINITY ? `flex-wrap:wrap;max-width:${px * 6 + 30}px;` : "flex-wrap:nowrap;"}`);
	};
	host.onPage(() => {
		const pdp = host.product();
		const own = C.showOnPDP && pdp && INDEX[String(pdp.id)];
		host.slot("after_product_detail_price", "variantGroups", own ? rowOf(own, "pdp", Number.POSITIVE_INFINITY) : null, 5);
		if (!C.showOnListing) return;
		const map = new Map();
		for (const p of host.listed()) {
			const entry = INDEX[String(p.id)];
			if (entry) map.set(String(p.id), rowOf(entry, p.id, host.isMobile() ? 3 : 6));
		}
		host.grid("before_product_grid_item_name", "variantGroups", map, 10);
	});
}

// ---- Proximamente ----
const AR_OFFSET = 3 * 36e5; // las fechas del panel son hora de Argentina
export const launchMs = (v) => Date.parse(`${String(v).slice(0, 16)}:00Z`) + AR_OFFSET;
export function launchLabel(v) {
	const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || "");
	return m ? `${m[3]}/${m[2]}` : "";
}

export function comingSoon(host, { style: S, products }) {
	const target = new Map(products.map((p) => [p.productId, { ...p, ms: launchMs(p.launchDate) }]));
	const pos = spot(S.badgePosition, "top-left");
	const customization = host.nube.api.getCustomization();
	const live = (id) => { const t = target.get(id); return t && t.ms > host.now() ? t : null; };
	const badge = (id) => Box({ id, children: [Txt({ id: `${id}-t`, inline: true, children: S.badgeText }, "color:inherit;font-size:inherit;font-weight:inherit;line-height:1.2;margin:0;")] },
		`margin:10px;pointer-events:none;background:${S.badgeBg};color:${S.badgeTextColor};font-family:${fontStack(S.badgeFontFamily)};font-size:${S.badgeFontSize}px;font-weight:700;padding:5px 10px;`
		+ `border-radius:${S.badgeShape === "pill" ? "999px" : S.badgeShape === "corner" ? "0" : "4px"};${S.badgeUppercase ? "text-transform:uppercase;" : ""}`);
	const label = (t) => (t.message || S.priceReplaceText) + (S.priceShowDate && t.launchDate ? ` · ${launchLabel(t.launchDate)}` : "");

	// El texto del precio se reemplaza por el del aviso; en el resto de los productos no se toca.
	const byProduct = (options) => (product) => { const t = product && live(String(product.id)); return t ? options(t) : undefined; };
	customization.set("product-grid-item-price", byProduct((t) => ({ text: label(t) })));
	customization.set("product-detail-price", byProduct((t) => ({ text: label(t) })));
	const lockBuy = () => customization.set("add-to-cart-button", byProduct(() => ({ text: S.badgeText, disabled: true })));
	lockBuy();
	host.onVariant(lockBuy);

	let email = "", sent = false, error = "";
	const UNIT = { days: [864e5, "días"], hours: [36e5, "hs"], minutes: [6e4, "min"], seconds: [1e3, "seg"] };
	const digits = { sm: 18, md: 24, lg: 32 }[S.countdownSize] || 24;
	const counter = (t) => {
		let rest = t.ms - host.now();
		return Col({ id: "gl-cs-cd", children: [
			...(S.countdownHeading ? [Txt({ id: "gl-cs-cd-h", children: S.countdownHeading }, `margin:0 0 6px;font-size:13px;color:${S.countdownLabelsColor};`)] : []),
			Row({ id: "gl-cs-cd-r", children: S.countdownUnits.map((u) => {
				const v = Math.floor(rest / UNIT[u][0]);
				rest -= v * UNIT[u][0];
				return Col({ id: `gl-cs-u-${u}`, children: [
					Txt({ id: `gl-cs-n-${u}`, children: String(v) }, `margin:0;font-size:${digits}px;font-weight:700;line-height:1.1;color:${S.countdownDigitsColor};font-variant-numeric:tabular-nums;`),
					Txt({ id: `gl-cs-l-${u}`, children: UNIT[u][1] }, `margin:0;font-size:11px;color:${S.countdownLabelsColor};`),
				] }, `align-items:center;min-width:52px;padding:8px 6px;box-sizing:border-box;${S.countdownLayout === "boxes" ? `border:1px solid ${hexA(S.countdownAccentColor, 0.25)};border-radius:8px;` : ""}`);
			}) }, "gap:8px;"),
		] }, `margin:12px 0;font-family:${fontStack(S.countdownFontFamily)};`);
	};
	const notify = (id) => Col({ id: "gl-cs-nt", children: sent
		? [Txt({ id: "gl-cs-ok", children: S.notifySuccessText }, `margin:0;font-weight:600;color:${S.notifyTextColor};`)]
		: [
			Txt({ id: "gl-cs-nt-h", children: S.notifyHeading }, `margin:0;font-weight:600;color:${S.notifyTextColor};`),
			Field({ id: "gl-cs-mail", name: "gl-cs-email", label: S.notifyPlaceholder, inputType: "email", value: email, onChange: (e) => { email = String(e.value || ""); } }),
			...(error ? [Txt({ id: "gl-cs-err", children: error }, "margin:0;font-size:12px;color:#b91c1c;")] : []),
			Btn({ id: "gl-cs-send", children: S.notifyButtonText, onClick: async () => {
				const value = email.trim();
				if (!validEmail(value)) error = "Revisá el email";
				else {
					const r = await post("/api/coming-soon/subscribe", { store: host.storeId, productId: id, email: value }).catch(() => null);
					sent = !!r?.ok;
					error = sent ? "" : "No pudimos guardar tu email. Probá de nuevo en un rato.";
				}
				drawNotify(id);
			} }, `background:${S.notifyButtonBg};color:${S.notifyButtonTextColor};border:0;border-radius:6px;padding:10px 16px;font-weight:600;cursor:pointer;`),
		] }, `gap:8px;padding:14px;margin:12px 0;border-radius:8px;background:${S.notifyBg};`);

	let timer = null;
	function draw() {
		const p = host.product();
		const id = p && String(p.id);
		const t = id && live(id);
		host.slot(PDP(pos), "comingSoon", t ? badge("gl-cs-b-pdp") : null, 1);
		host.slot("after_product_detail_price", "comingSoon", t && S.countdownEnabled ? counter(t) : null, 1);
		return t && id;
	}
	host.onPage(() => {
		const map = new Map();
		for (const p of host.listed()) if (live(String(p.id))) map.set(String(p.id), badge(`gl-cs-b-${p.id}`));
		host.grid(GRID(pos), "comingSoon", map, 1);
		clearInterval(timer);
		const id = draw();
		// El formulario va aparte del contador para no redibujarlo cada segundo mientras escriben.
		drawNotify(id);
		if (id && S.countdownEnabled) timer = setInterval(() => { if (!draw()) { clearInterval(timer); drawNotify(null); } }, 1000);
	});
	function drawNotify(id) { host.slot("before_product_detail_add_to_cart", "comingSoon", id && S.notifyEnabled ? notify(id) : null, 1); }
}

// ---- Flash sale ----
export function flashSale(host, F) {
	const ids = new Set((F.productIds || []).map(String));
	const pos = spot(F.badgePosition, "top-left");
	const active = () => (!F.start || F.start <= host.now()) && (!F.end || F.end > host.now());
	const time = () => (F.end ? clock(F.end - host.now()) : "");
	const title = F.title || "🔥 Flash Sale";
	const label = F.countdownLabel || "Termina en:";
	const btn = F.buttonText || "Ver todos";
	const link = (id, css) => (F.categoryUrl ? [Link({ id, href: F.categoryUrl, children: btn }, css)] : []);
	const t = (id, children, css) => Txt({ id, children }, `margin:0;${css}`);

	function draw() {
		const on = active();
		const page = host.page();
		const inCategory = page.type === "category" && String(page.data?.id) === String(F.categoryId);
		const cards = on ? host.listed().map((p) => String(p.id)).filter((id) => inCategory || ids.has(id)) : [];
		host.grid(GRID(pos), "flashSale", new Map(cards.map((id) => [id, Box({ id: `gl-fs-b-${id}`, children: [t(`gl-fs-bt-${id}`, F.badgeText || "🔥 FLASH", "color:inherit;font-size:inherit;font-weight:inherit;")] },
			`margin:8px;pointer-events:none;background:${F.badgeBg || "#ff3c00"};color:${F.badgeTextColor || "#ffffff"};font-size:${F.badgeFontSize || 11}px;font-weight:800;padding:4px 8px;border-radius:${F.badgeBorderRadius || 6}px;`)])), 5);
		host.grid("after_product_grid_item_price", "flashSale", F.cardCountdownEnabled !== false && F.end
			? new Map(cards.map((id) => [id, t(`gl-fs-c-${id}`, `⏱ ${time()}`, `font-size:${F.cardCountdownFontSize || 11}px;font-weight:700;color:${F.cardCountdownColor || "#ff3c00"};font-variant-numeric:tabular-nums;`)])) : null, 20);

		host.slot("before_main_content", "flashSale", on && inCategory && F.categoryBannerEnabled !== false ? Row({ id: "gl-fs-cat", alignItems: "center", children: [
			Col({ id: "gl-fs-cat-l", children: [t("gl-fs-cat-t", title, "font-size:22px;font-weight:800;color:inherit;"), ...(F.subtitle ? [t("gl-fs-cat-s", F.subtitle, "font-size:14px;color:inherit;opacity:.88;")] : [])] }),
			...(F.end ? [t("gl-fs-cat-c", `${label} ${time()}`, "font-size:20px;font-weight:800;color:inherit;font-variant-numeric:tabular-nums;")] : []),
		] }, `justify-content:space-between;flex-wrap:wrap;gap:16px;padding:20px 28px;margin:16px 0;border-radius:12px;background:${F.categoryBannerBg || "#ff3c00"};color:${F.categoryBannerTextColor || "#ffffff"};`) : null, 10);

		const p = host.product();
		const inSale = p && (ids.has(String(p.id)) || (p.categories || []).some((c) => String(c.id) === String(F.categoryId)));
		host.slot("after_product_detail_name", "flashSale", on && inSale && F.detailBannerEnabled !== false ? Row({ id: "gl-fs-pdp", alignItems: "center", children: [
			t("gl-fs-pdp-t", title, "font-weight:800;color:inherit;"),
			...(F.end ? [t("gl-fs-pdp-c", `${label} ${time()}`, "font-weight:700;color:inherit;font-variant-numeric:tabular-nums;")] : []),
			...link("gl-fs-pdp-l", "color:inherit;text-decoration:underline;"),
		] }, `gap:8px;flex-wrap:wrap;padding:10px 14px;margin:10px 0;border-radius:8px;font-size:14px;border:1px solid ${F.detailBannerBorderColor || "#ff3c00"};background:${F.detailBannerBg || "#fff3f0"};color:${F.detailBannerTextColor || "#ff3c00"};`) : null, 10);

		const section = on && F.sectionEnabled !== false && page.type === "home" && F.featuredProducts.length;
		const color = F.sectionTextColor || "#111111";
		host.slot("before_footer", "flashSale", section ? Col({ id: "gl-fs-sec", children: [
			t("gl-fs-sec-t", title, `font-size:28px;font-weight:800;text-align:center;color:${color};`),
			...(F.subtitle ? [t("gl-fs-sec-s", F.subtitle, `text-align:center;color:${color};opacity:.75;`)] : []),
			...(F.end ? [t("gl-fs-sec-c", `${label} ${time()}`, `text-align:center;font-size:20px;font-weight:800;color:${color};font-variant-numeric:tabular-nums;`)] : []),
			Box({ id: "gl-fs-sec-g", children: F.featuredProducts.map((x, i) => Link({ id: `gl-fs-p-${i}`, href: x.url || F.categoryUrl || "/productos", children: [
				...(x.imageUrl ? [Img({ id: `gl-fs-pi-${i}`, src: x.imageUrl, alt: x.name || "", loading: "lazy" }, "width:100%;aspect-ratio:1/1;object-fit:cover;display:block;")] : []),
				t(`gl-fs-pn-${i}`, x.name || "", "padding:8px 10px 0;font-size:14px;"),
				t(`gl-fs-pp-${i}`, x.price || "", "padding:2px 10px 10px;font-weight:700;"),
			] }, `display:block;text-decoration:none;color:${color};background:${F.sectionCardBg || "#ffffff"};border-radius:12px;overflow:hidden;`)) },
			`display:grid;grid-template-columns:repeat(${F.sectionColumns || 4},minmax(0,1fr));gap:16px;margin:20px 0;${MOBILE}{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}`),
			...link("gl-fs-sec-b", `align-self:center;padding:12px 28px;border-radius:999px;background:${F.badgeBg || "#ff3c00"};color:${F.badgeTextColor || "#ffffff"};text-decoration:none;font-weight:700;`),
		] }, `padding:40px 20px;background:${F.sectionBg || "#ffffff"};font-family:${fontStack(F.sectionFontFamily || "inherit")};`) : null, 10);
	}
	host.onPage(draw);
	const timer = setInterval(() => { draw(); if (F.end && F.end <= host.now()) clearInterval(timer); }, 1000);
}
