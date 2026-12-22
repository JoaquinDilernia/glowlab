// Aviso de Factura A (Alto Rancho). Se dibuja recien cuando llega la config del panel, y solo si esta prendido.
import { Col, Link, Txt } from "../lib/ui.js";
import { API } from "../lib/util.js";

const STORE = "2547699";
const SLOTS = ["before_payment_options", "after_contact_form"];

export function App(nube) {
	const storeId = String(nube.getState().store?.id ?? "");
	if (storeId !== STORE) return;
	return fetch(`${API}/api/checkout-notice-config?storeId=${storeId}`).then((r) => r.json()).then(({ config: c }) => {
		if (!c || c.enabled !== true || !c.message) return;
		const phone = String(c.whatsappPhone || "").replace(/\D/g, "");
		const color = c.textColor || "#7c2d12";
		const notice = Col({ id: "gl-factura-a", children: [
			...(c.title ? [Txt({ id: "gl-fa-t", children: `${c.iconEmoji ? `${c.iconEmoji} ` : ""}${c.title}` }, `margin:0;font-size:16px;font-weight:700;color:${color};`)] : []),
			Txt({ id: "gl-fa-m", children: c.message }, `margin:0;font-size:14px;line-height:1.5;color:${color};`),
			...(phone ? [Link({ id: "gl-fa-l", href: `https://wa.me/${phone}?text=${encodeURIComponent(c.whatsappMessage || "")}`, target: "_blank", children: c.buttonText || "WhatsApp" },
				`align-self:flex-start;padding:10px 16px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600;background:${c.buttonBgColor || "#25d366"};color:${c.buttonTextColor || "#ffffff"};`)] : []),
		] }, `gap:12px;padding:16px;margin:16px 0;border-radius:${c.borderRadius ?? 12}px;background:${c.bgColor || "#fff7ed"};border:2px solid ${c.borderColor || "#fb923c"};font-family:Poppins,system-ui,sans-serif;`);
		for (const slot of SLOTS) nube.render(slot, notice);
	}).catch(() => {});
}
