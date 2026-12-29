// Ficha de producto de Alto Rancho: stock en locales y ficha tecnica.
import { Box, Btn, Col, Img, Row, Txt } from "../lib/ui.js";
import { API, localized } from "../lib/util.js";

const t = (id, children, css) => Txt({ id, children }, `margin:0;${css}`);

/** Una fila por local: { name, status: in|low|out|display, label, note }, y si el producto es solo de exhibicion. */
export function stockRows(C, stock, sku) {
	const find = (name) => (stock || []).filter((s) => String(s.warehouse || "").toLowerCase().includes(name.toLowerCase()));
	const level = (q) => (q <= 0 ? "out" : q < C.lowThreshold ? "low" : "in");
	const LABEL = { in: C.inStockLabel, low: C.lowStockLabel, out: C.outOfStockLabel };
	if ((stock || []).some((s) => s.byLocation)) {
		const rows = C.allowedWarehouses.map((name) => {
			// El backend decide el estado (functions/local-stock.js, rowStatus).
			const status = find(name)[0]?.status || "out", note = "Sucursal Altorancho";
			if (status === "ask") return { name, status: "low", label: C.askLabel || "Consultar", note: "Última unidad: confirmá con el local antes de ir" };
			if (status === "display") return { name, status, label: C.displayOnlyExhibitedLabel, note };
			if (status === "not_shown") return { name, status: "out", label: C.displayOnlyNotExhibitedLabel, note };
			return { name, status, label: LABEL[status], note };
		});
		return { rows, displayOnly: rows.some((r) => r.status === "display") && !rows.some((r) => r.status === "in" || r.status === "low") };
	}
	const displayOnly = !!C.displayOnlyPrefix && String(sku || "").trim().toUpperCase().startsWith(C.displayOnlyPrefix.toUpperCase());
	return { displayOnly, rows: C.allowedWarehouses.map((name) => {
		const qty = Math.max(0, ...find(name).map((s) => s.qty || 0));
		if (displayOnly) return { name, status: qty > 0 ? "display" : "out", label: qty > 0 ? C.displayOnlyExhibitedLabel : C.displayOnlyNotExhibitedLabel, note: "Sucursal Altorancho" };
		return { name, status: level(qty), label: LABEL[level(qty)], note: "Sucursal Altorancho" };
	}) };
}

const TONE = { in: ["#dcfce7", "#15803d"], low: ["#fef3c7", "#a16207"], out: ["#fee2e2", "#b91c1c"], display: ["#dbeafe", "#1d4ed8"] };

export function localStock(host, C) {
	const FONT = "font-family:Poppins,system-ui,sans-serif;";
	let request = 0;
	const modal = (children) => host.openModal("localStock", Col({ id: "gl-ls-m", children: [
		t("gl-ls-h", C.title, `font-size:18px;font-weight:600;color:${C.textColor};`), ...children,
		t("gl-ls-d", C.disclaimer, `font-size:12px;opacity:.7;color:${C.textColor};`),
	] }, `gap:14px;box-sizing:border-box;width:100%;max-width:460px;padding:26px 22px;background:#ffffff;${FONT}`), () => { request += 1; });

	async function open() {
		const sku = host.variant()?.sku;
		const mine = ++request;
		const say = (text) => modal([t("gl-ls-w", text, `font-size:14px;text-align:center;padding:24px 0;color:${C.textColor};`)]);
		if (!sku) return say("Este producto no tiene SKU cargado.");
		say("Consultando disponibilidad...");
		try {
			const r = await fetch(`${API}/api/odoo-stock?storeId=${host.storeId}&sku=${encodeURIComponent(sku)}`);
			const d = await r.json();
			if (mine !== request) return;
			if (!d.success) return say("No pudimos consultar el stock. Probá de nuevo en un rato.");
			const { rows, displayOnly } = stockRows(C, d.stock, sku);
			modal([
				...(displayOnly ? [Col({ id: "gl-ls-b", children: [t("gl-ls-bt", C.displayOnlyTitle, "font-size:13.5px;font-weight:600;color:#1e3a8a;"), t("gl-ls-bx", C.displayOnlyText, "font-size:12.5px;line-height:1.5;color:#1e40af;")] }, "gap:3px;padding:14px;border-radius:14px;background:#eff6ff;border:1px solid #bfdbfe;")] : []),
				...rows.map((x) => Row({ id: `gl-ls-r-${x.name}`, alignItems: "center", children: [
					Col({ id: `gl-ls-c-${x.name}`, children: [t(`gl-ls-n-${x.name}`, x.name, `font-size:15px;font-weight:600;color:${C.textColor};`), t(`gl-ls-o-${x.name}`, x.note, `font-size:11.5px;opacity:.6;color:${C.textColor};`)] }, "gap:2px;"),
					t(`gl-ls-s-${x.name}`, x.label, `padding:7px 12px;border-radius:999px;font-size:12.5px;font-weight:600;white-space:nowrap;background:${TONE[x.status][0]};color:${TONE[x.status][1]};`),
				] }, "justify-content:space-between;padding:14px;border-radius:14px;border:1px solid rgba(53,52,52,.12);")),
			]);
		} catch {
			if (mine === request) say("No pudimos consultar el stock. Probá de nuevo en un rato.");
		}
	}
	host.onPage(() => host.slot("after_product_detail_price", "localStock", host.product() ? Btn({ id: "gl-ls-t", children: C.buttonText, onClick: open },
		`align-self:flex-start;width:auto;margin:10px 0;padding:6px 0;border:0;border-bottom:1px solid ${C.textColor};border-radius:0;background:transparent;color:${C.textColor};font-size:13px;font-weight:500;cursor:pointer;${FONT}`) : null, 30));
}

export function techSheet(host, C) {
	let open = false;
	host.onPage(() => {
		const p = host.product();
		const match = p && (p.variants || []).some((v) => C.skuPrefixes.some((x) => String(v.sku || "").toUpperCase().startsWith(x)));
		const images = (p && p.images) || [];
		// La ficha es la ultima foto cargada del producto.
		const last = [...images].sort((a, b) => (a.position || 0) - (b.position || 0)).pop();
		if (!match || images.length < 2) return host.slot("before_product_description", "techSheet", null);
		const draw = () => host.slot("before_product_description", "techSheet", Col({ id: "gl-ts", children: [
			Btn({ id: "gl-ts-b", variant: "transparent", ariaExpanded: open, onClick: () => { open = !open; draw(); }, children: `${C.title}  ${open ? "−" : "+"}` },
				"width:100%;text-align:left;padding:14px 0;border:0;background:transparent;color:#353434;font-size:15px;font-weight:500;cursor:pointer;"),
			...(open ? [Box({ id: "gl-ts-c", children: [Img({ id: "gl-ts-i", src: last.src, alt: `${C.title} de ${localized(p.name)}` }, "display:block;width:100%;max-width:560px;height:auto;margin:0 0 16px;")] })] : []),
		] }, "margin:0 0 20px;border-top:1px solid #e7e2db;border-bottom:1px solid #e7e2db;font-family:Poppins,sans-serif;"));
		draw();
	});
}
