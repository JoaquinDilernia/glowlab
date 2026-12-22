// Bloques de contenido: banner, carrusel de categorias, Shop the Look y bloques del home.
import { Box, Btn, Col, Img, Link, MOBILE, Row, Scroll, Txt } from "../lib/ui.js";
import { fontStack, localized } from "../lib/util.js";

const t = (id, children, css) => Txt({ id, children }, `margin:0;${css}`);

export function banner(host, B) {
	const align = { left: "flex-start", center: "center", right: "flex-end" }[B.contentAlign] || "center";
	const valign = { top: "flex-start", middle: "center", bottom: "flex-end" }[B.contentValign] || "center";
	const desktop = B.imageUrl || B.imageMobileUrl;
	const img = Img({ id: "gl-bn-i", src: desktop, alt: B.imageAlt || "", ...(B.imageMobileUrl ? { sources: [{ src: B.imageMobileUrl, media: "(max-width: 767px)" }] } : {}) }, "display:block;width:100%;height:auto;");
	const elements = (B.elements || []).map((el, i) => (el.type === "button"
		? Link({ id: `gl-bn-${i}`, href: el.url || "/", ...(host.internal(el.url) ? {} : { target: "_blank" }), children: el.text || "" },
			`display:inline-block;pointer-events:auto;background:${el.backgroundColor || "#ffffff"};color:${el.textColor || "#111111"};border-radius:${el.borderRadius || 6}px;padding:${el.paddingV || 14}px ${el.paddingH || 28}px;font-size:${el.fontSize || 15}px;font-weight:${el.fontWeight || "600"};text-decoration:none;margin:0 0 12px;`)
		: t(`gl-bn-${i}`, el.text || "", `font-size:${el.fontSize || 24}px;font-weight:${el.fontWeight || "700"};color:${el.color || "#ffffff"};text-align:${el.textAlign || "center"};margin:0 0 12px;line-height:1.25;`)));
	const node = Box({ id: "gl-banner", children: [
		B.linkUrl ? Link({ id: "gl-bn-l", href: B.linkUrl, ...(host.internal(B.linkUrl) ? {} : { target: "_blank" }), children: [img] }, "display:block;line-height:0;") : img,
		...(Number(B.overlayOpacity) > 0 ? [Box({ id: "gl-bn-o" }, `position:absolute;inset:0;pointer-events:none;background:${B.overlayColor || "#000000"};opacity:${Number(B.overlayOpacity)};`)] : []),
		...(elements.length ? [Col({ id: "gl-bn-c", children: elements }, `position:absolute;inset:0;box-sizing:border-box;pointer-events:none;padding:${Number(B.contentPadding) || 48}px;align-items:${align};justify-content:${valign};${MOBILE}{padding:20px}`)] : []),
	] }, `position:relative;width:100%;max-width:${B.width === "contained" ? "1200px" : "100%"};margin:0 auto;overflow:hidden;`);
	// El script viejo lo ubicaba con un selector CSS; en SDK va arriba o abajo del contenido del home.
	const slot = B.injectSelector && B.injectPosition === "before" ? "before_main_content" : "before_footer";
	host.onPage(() => host.slot(slot, "banner", host.page().type === "home" ? node : null, 20));
}

export function categoryCarousel(host, { style: S, carousels }) {
	const size = { small: 14, medium: 18, large: 24 }[S.titleFontSize] || Number.parseInt(S.titleFontSize, 10) || 18;
	host.onPage(() => {
		const page = host.page();
		const id = page.type === "category" ? String(page.data?.id) : null;
		const c = id && carousels.find((x) => x.categoryIds.includes(id));
		const width = (n) => `calc((100% - ${S.gap * (n - 1)}px) / ${n})`;
		host.slot("before_main_content", "categoryCarousel", c ? Col({ id: "gl-cc", children: [
			...(c.heading ? [t("gl-cc-h", c.heading, `font-family:${fontStack(S.titleFontFamily)};font-size:${size + 4}px;font-weight:700;color:${S.titleColor};text-align:${S.titleAlign};margin:0 0 14px;`)] : []),
			Scroll({ id: "gl-cc-s", children: c.tiles.map((x, i) => {
				const kids = [
					Img({ id: `gl-cc-i-${i}`, src: x.imageUrl, alt: x.title, loading: "lazy" }, `display:block;width:100%;height:auto;border-radius:${S.borderRadius}px;`),
					...(x.title ? [t(`gl-cc-t-${i}`, x.title, `margin-top:8px;font-family:${fontStack(S.titleFontFamily)};font-size:${size}px;color:${S.titleColor};text-align:${S.titleAlign};`)] : []),
				];
				const css = `display:block;flex:0 0 ${width(S.desktopVisible)};text-decoration:none;${MOBILE}{flex-basis:${width(S.mobileVisible)}}`;
				return x.url ? Link({ id: `gl-cc-${i}`, href: x.url, children: kids }, css) : Box({ id: `gl-cc-${i}`, children: kids }, css);
			}) }, `display:flex;gap:${S.gap}px;width:100%;`),
		] }, `box-sizing:border-box;padding:${S.marginTop}px ${S.marginRight}px ${S.marginBottom}px ${S.marginLeft}px;`) : null, 30);
	});
}

export function shopTheLook(host, P) {
	const open = new Map(); // look -> punto abierto
	const dotLabel = (it, i) => it.label || (P.dotStyle === "number" ? String(i + 1) : P.dotStyle === "plus" ? "+" : "");
	const price = (it, id) => (P.showPrice && it.price ? [Row({ id, children: [
		t(`${id}-p`, it.price, "font-size:14px;font-weight:600;color:inherit;"),
		...(it.compareAt ? [t(`${id}-c`, it.compareAt, "font-size:13px;text-decoration:line-through;opacity:.55;color:inherit;")] : []),
	] }, "gap:8px;")] : []);
	const thumb = (it, id, px) => (it.image ? [Img({ id, src: it.image, alt: it.name, loading: "lazy" }, `width:${px}px;height:${px}px;object-fit:cover;border-radius:8px;flex:none;`)] : []);

	const look = (l, n) => {
		const on = open.get(n);
		const media = Box({ id: `gl-stl-m-${n}`, children: [
			Img({ id: `gl-stl-i-${n}`, src: l.imageUrl, alt: l.caption || P.title || "", ...(l.mobileImageUrl ? { sources: [{ src: l.mobileImageUrl, media: "(max-width: 767px)" }] } : {}) }, "width:100%;height:auto;display:block;border-radius:12px;"),
			...l.items.map((it, i) => {
				const small = P.dotStyle === "dot" && !it.label;
				return Btn({ id: `gl-stl-d-${n}-${i}`, ariaLabel: it.name, children: dotLabel(it, i) || " ", onClick: () => { open.set(n, on === i ? undefined : i); draw(); } },
					`position:absolute;left:${it.x}%;top:${it.y}%;transform:translate(-50%,-50%)${on === i ? " scale(1.15)" : ""};width:${small ? 16 : 30}px;height:${small ? 16 : 30}px;min-width:0;padding:0;border:0;border-radius:50%;cursor:pointer;background:${P.dotColor};color:${P.dotTextColor};font-size:13px;font-weight:700;line-height:1;`
					+ (P.pulse ? `@keyframes gl-stl{0%{box-shadow:0 0 0 0 ${P.dotColor}88}100%{box-shadow:0 0 0 14px ${P.dotColor}00}}animation:gl-stl 2s ease-out infinite;` : "box-shadow:0 2px 10px rgba(0,0,0,.25);"));
			}),
			...(on != null && l.items[on] ? [Link({ id: `gl-stl-o-${n}`, href: l.items[on].url, children: [
				...thumb(l.items[on], `gl-stl-oi-${n}`, 56),
				Col({ id: `gl-stl-ob-${n}`, children: [t(`gl-stl-on-${n}`, l.items[on].name, "font-size:13px;font-weight:600;"), ...price(l.items[on], `gl-stl-op-${n}`), t(`gl-stl-ov-${n}`, P.buttonLabel, `font-size:12px;text-decoration:underline;color:${P.accentColor};`)] }, "gap:2px;"),
			] }, "position:absolute;left:12px;right:12px;bottom:12px;max-width:320px;display:flex;gap:10px;align-items:center;background:#ffffff;color:#353434;text-decoration:none;padding:10px;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.18);")] : []),
		] }, "position:relative;");
		const parts = [media];
		if (P.layout === "split") {
			parts.push(Col({ id: `gl-stl-l-${n}`, children: l.items.map((it, i) => Link({ id: `gl-stl-li-${n}-${i}`, href: it.url, children: [
				...thumb(it, `gl-stl-lt-${n}-${i}`, 72),
				Col({ id: `gl-stl-lb-${n}-${i}`, children: [t(`gl-stl-ln-${n}-${i}`, it.name, "font-size:14px;font-weight:500;"), ...price(it, `gl-stl-lp-${n}-${i}`)] }, "gap:4px;flex:1;min-width:0;"),
				t(`gl-stl-lv-${n}-${i}`, P.buttonLabel, `font-size:12px;font-weight:600;white-space:nowrap;color:${P.accentColor};${MOBILE}{display:none}`),
			] }, `display:flex;gap:12px;align-items:center;padding:12px;border-radius:12px;text-decoration:none;color:#353434;border:1px solid ${on === i ? P.accentColor : "#e7e2db"};`)) }, `gap:10px;${P.imageSide === "right" ? "order:-1;" : ""}${MOBILE}{order:0}`));
		}
		return Col({ id: `gl-stl-k-${n}`, children: [
			Box({ id: `gl-stl-g-${n}`, children: parts }, P.layout === "split" ? `display:grid;gap:32px;align-items:start;grid-template-columns:${P.imageSide === "right" ? "minmax(0,1fr) minmax(0,1.45fr)" : "minmax(0,1.45fr) minmax(0,1fr)"};${MOBILE}{grid-template-columns:minmax(0,1fr);gap:16px}` : ""),
			...(l.caption ? [t(`gl-stl-c-${n}`, l.caption, "margin-top:10px;font-size:13px;opacity:.7;text-align:center;")] : []),
		] });
	};
	let slot = null;
	function draw() {
		if (!slot) return;
		host.slot(slot, "shopTheLook", host.page().type === "home" ? Col({ id: "gl-stl", children: [
			...(P.title ? [t("gl-stl-t", P.title, "font-size:24px;font-weight:600;text-align:center;")] : []),
			...(P.subtitle ? [t("gl-stl-s", P.subtitle, "font-size:14px;opacity:.7;text-align:center;")] : []),
			...P.looks.map(look),
		] }, "max-width:1400px;box-sizing:border-box;margin:48px auto;padding:0 16px;gap:24px;color:#353434;") : null, 20);
	}
	host.onPage(async () => {
		if (host.page().type !== "home") return draw();
		// La seccion elegida en el panel es un slot dinamico del tema; si no esta, va abajo del contenido.
		let next = "before_footer";
		if (P.placement?.sectionId) {
			const list = await host.nube.api.getAvailableSlots().getDynamic().catch(() => []);
			const hit = list.find((d) => String(d.sectionId) === P.placement.sectionId && d.type === P.placement.position);
			if (hit) next = hit.slotId;
		}
		if (slot && slot !== next) host.slot(slot, "shopTheLook", null);
		slot = next;
		draw();
	});
}

/** Resultado del quiz con mas etiquetas en comun con las respuestas. */
export function quizResult(results, tags) {
	let best = null, top = -1;
	for (const r of results || []) {
		const score = (r.tags || []).filter((x) => tags.includes(x)).length;
		if (score > top) { top = score; best = r; }
	}
	return best;
}

export function blocks(host, LIST) {
	const state = new Map();
	const products = (list, cols, key) => Box({ id: `gl-bk-g-${key}`, children: list.map((x, i) => {
		const kids = [
			Img({ id: `gl-bk-i-${key}-${i}`, src: x.image, alt: x.name || "", loading: "lazy" }, "display:block;width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:6px;"),
			...(x.name ? [t(`gl-bk-n-${key}-${i}`, x.name, "font-size:12px;margin-top:4px;")] : []),
			...(x.price ? [t(`gl-bk-p-${key}-${i}`, x.price, "font-size:12px;font-weight:700;")] : []),
		];
		return x.url ? Link({ id: `gl-bk-a-${key}-${i}`, href: x.url, children: kids }, "display:block;text-decoration:none;color:inherit;") : Box({ id: `gl-bk-a-${key}-${i}`, children: kids });
	}) }, `display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));gap:8px;`);

	const body = (b) => {
		const c = b.config || {};
		if (b.type === "grid") return [products((c.items || []).filter((x) => x.imageUrl).map((x) => ({ image: x.imageUrl, name: x.productName, price: x.productPrice, url: x.productUrl })), Number(c.columns) || 3, b.id)];
		if (b.type !== "quiz" || !(c.questions || []).length) return null;
		const s = state.get(b.id) || { step: 0, tags: [] };
		const go = (next) => { state.set(b.id, next); draw(); };
		const q = c.questions[s.step];
		if (q) {
			return [t(`gl-bk-q-${b.id}-${s.step}`, q.text, "font-size:15px;font-weight:600;margin-bottom:10px;"),
				...(q.options || []).map((o, i) => Btn({ id: `gl-bk-o-${b.id}-${s.step}-${i}`, variant: "secondary", children: o.label, onClick: () => go({ step: s.step + 1, tags: [...s.tags, o.tag] }) }, "width:100%;text-align:left;margin-bottom:8px;"))];
		}
		const r = quizResult(c.results, s.tags);
		return [
			...(r ? [t(`gl-bk-r-${b.id}`, r.title, "font-size:17px;font-weight:700;margin-bottom:10px;"),
				products((r.products || []).filter((x) => x.productImage).map((x) => ({ image: x.productImage, name: x.productName, price: x.productPrice, url: x.productUrl })), 3, `${b.id}-r`)] : []),
			Btn({ id: `gl-bk-x-${b.id}`, variant: "transparent", children: "Volver a hacer el quiz", onClick: () => go({ step: 0, tags: [] }) }, "margin-top:12px;"),
		];
	};
	function draw() {
		const bySlot = new Map(LIST.map((b) => [b.slot, []]));
		for (const b of LIST) {
			const inner = body(b);
			if (inner) bySlot.get(b.slot).push(Col({ id: `gl-bk-${b.id}`, children: [
				...(b.title ? [t(`gl-bk-t-${b.id}`, localized(b.title), "font-size:18px;font-weight:700;margin-bottom:4px;")] : []),
				...(b.subtitle ? [t(`gl-bk-s-${b.id}`, localized(b.subtitle), "font-size:13px;color:#666666;margin-bottom:12px;")] : []),
				...inner,
			] }, "margin:24px 0;"));
		}
		for (const [slot, nodes] of bySlot) if (slot) host.slot(slot, "blocks", nodes.length ? nodes : null, 40);
	}
	draw();
}
