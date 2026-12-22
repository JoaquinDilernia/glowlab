// Buscador: el campo es el de la tienda; GlowLab muestra resultados y destacados debajo del header.
import { Box, closeButton, Col, Img, Link, MOBILE, Row, Txt } from "../lib/ui.js";
import { fontStack, getJson, money } from "../lib/util.js";

const t = (id, children, css) => Txt({ id, children }, `margin:0;${css}`);

export function search(host, C) {
	const base = { small: 13, medium: 14, large: 16 }[C.fontSize] || Number.parseInt(C.fontSize, 10) || 14;
	const card = C.template === "grid";
	const thumb = card ? "width:100%;aspect-ratio:1/1;" : C.template === "compact" ? "width:34px;height:34px;" : "width:52px;height:52px;";
	let asked = 0;

	const close = () => { asked += 1; host.slot("after_header", "search", null); };
	const panel = (children) => host.slot("after_header", "search", Col({ id: "gl-sr", role: "region", ariaLabel: C.title, children: [closeButton(close, "#666666", "position:absolute;top:10px;right:10px;"), ...children] },
		`position:relative;box-sizing:border-box;width:100%;max-width:860px;margin:0 auto;padding:20px;gap:14px;background:#ffffff;color:#222222;border-radius:0 0 14px 14px;box-shadow:0 14px 34px rgba(0,0,0,.14);font-family:${fontStack(C.fontFamily)};font-size:${base}px;max-height:70vh;overflow-y:auto;`), 1);

	const result = (p, i) => Link({ id: `gl-sr-${i}`, href: p.url, children: [
		...(p.image ? [Img({ id: `gl-sr-i-${i}`, src: p.image, alt: p.name, loading: "lazy" }, `${thumb}object-fit:cover;border-radius:8px;flex:none;background:#f0f0f0;`)] : []),
		Col({ id: `gl-sr-c-${i}`, children: [
			t(`gl-sr-n-${i}`, p.name, `font-size:${base}px;color:#222222;`),
			...(p.price ? [t(`gl-sr-p-${i}`, money(p.price), "font-weight:700;color:#222222;")] : []),
			...(p.price && C.transferDiscountPercent > 0 ? [t(`gl-sr-t-${i}`, `${money(p.price * (1 - C.transferDiscountPercent / 100))} ${C.transferLabel}`, `font-size:${base - 1}px;color:${C.primaryColor};`)] : []),
		] }, "gap:2px;"),
	] }, `display:flex;${card ? "flex-direction:column;" : "align-items:center;"}gap:10px;padding:8px;border-radius:10px;text-decoration:none;&:hover{background:#f7f7f7}`);

	const featured = () => [
		...(C.featuredSearches.length ? [Row({ id: "gl-sr-f", children: C.featuredSearches.map((f, i) => Link({ id: `gl-sr-f-${i}`, href: f.url || `/search?q=${encodeURIComponent(f.label)}`, children: f.label },
			`padding:7px 14px;border-radius:999px;border:1px solid ${C.primaryColor};color:${C.primaryColor};text-decoration:none;font-size:${base - 1}px;`)) }, "flex-wrap:wrap;gap:8px;padding-right:36px;")] : []),
		...(C.banners.length ? [Row({ id: "gl-sr-b", children: C.banners.map((b, i) => {
			const img = Img({ id: `gl-sr-bi-${i}`, src: b.imageUrl, alt: b.title || "", loading: "lazy" }, "width:100%;height:auto;display:block;border-radius:12px;");
			return b.url ? Link({ id: `gl-sr-b-${i}`, href: b.url, children: [img] }, "flex:1;min-width:0;max-width:240px;") : Box({ id: `gl-sr-b-${i}`, children: [img] }, "flex:1;min-width:0;max-width:240px;");
		}) }, "gap:10px;")] : []),
	];
	function idle() {
		const kids = featured();
		if (kids.length) panel(kids);
		else close();
	}
	async function run(term) {
		const q = String(term || "").trim();
		if (q.length < 2) return idle();
		const mine = ++asked;
		const r = await getJson(`/api/search-query?storeId=${host.storeId}&q=${encodeURIComponent(q)}`).catch(() => null);
		if (mine !== asked || !r) return; // ya se busco otra cosa, o fallo: queda la busqueda de la tienda
		const list = r.products || [];
		panel(list.length ? [
			Box({ id: "gl-sr-g", children: list.map(result) }, card ? `display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;padding-right:28px;${MOBILE}{grid-template-columns:repeat(2,minmax(0,1fr))}` : "display:flex;flex-direction:column;padding-right:28px;"),
			...(r.hasMore ? [Link({ id: "gl-sr-m", href: `/search?q=${encodeURIComponent(q)}`, children: "Ver más productos" }, `align-self:center;color:${C.primaryColor};font-weight:600;`)] : []),
		] : [t("gl-sr-0", `No encontramos resultados para "${q}"`, "padding-right:36px;"), ...featured()]);
	}
	host.nube.on("storefront:search_focus", ({ eventPayload }) => run(eventPayload?.term));
	host.nube.on("storefront:search", ({ eventPayload }) => (eventPayload?.source === "submit" ? close() : run(eventPayload?.term)));
	host.nube.on("location:updated", () => { if (host.page().type === "search") close(); });
}
