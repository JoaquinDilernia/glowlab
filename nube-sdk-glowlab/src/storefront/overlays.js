// Flotantes y modales: WhatsApp, volver arriba, popups y ruleta.
import { box, keyframes, styled, svgCircle, svgG, svgPath, svgRoot, svgText } from "@tiendanube/nube-sdk-ui";
import { Box, Btn, closeButton, Col, Field, Img, Link, MOBILE, Row, Txt } from "../lib/ui.js";
import { localized, post, validEmail } from "../lib/util.js";

/** Horario de atencion en hora de Argentina (UTC-3). */
export function inHours(h, ms) {
	if (!h?.enabled) return true;
	const d = new Date(ms - 3 * 36e5);
	const day = d.getUTCDay();
	const min = d.getUTCHours() * 60 + d.getUTCMinutes();
	const toMin = (t) => { const [a, b] = t.split(":"); return +a * 60 + +b; };
	const from = toMin(h.from), to = toMin(h.to);
	if (from === to) return h.days.includes(day);
	if (from < to) return h.days.includes(day) && min >= from && min < to;
	return (h.days.includes(day) && min >= from) || (h.days.includes((day + 6) % 7) && min < to);
}

const WA_ICON = "M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7.9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z";

export function whatsapp(host, C) {
	const slot = C.side === "left" ? "corner_bottom_left" : "corner_bottom_right";
	let greet = false;
	const href = () => {
		const p = host.product();
		const domain = String(host.nube.getState().store?.domain || "").replace(/^https?:\/\//, "");
		const url = p?.canonical_url || `https://${domain}${host.nube.getState().location?.url || "/"}`;
		const msg = String((p && C.productMessage) || C.message || "").replace(/\{producto\}/gi, p ? localized(p.name) : "").replace(/\{url\}/gi, url);
		return `https://wa.me/${C.phone}${msg ? `?text=${encodeURIComponent(msg)}` : ""}`;
	};
	function draw() {
		const mobile = host.isMobile();
		if ((C.devices === "desktop" && mobile) || (C.devices === "mobile" && !mobile) || !inHours(C.hours, host.now())) return host.slot(slot, "whatsapp", null);
		const url = href();
		const pulse = C.pulse ? `@keyframes gl-wa{0%{box-shadow:0 0 0 0 ${C.backgroundColor}88}70%{box-shadow:0 0 0 14px ${C.backgroundColor}00}100%{box-shadow:0 0 0 0 ${C.backgroundColor}00}}animation:gl-wa 2.4s ease-out infinite;` : "";
		const icon = Math.round(C.px * 0.52);
		host.slot(slot, "whatsapp", Col({ id: "gl-wa", children: [
			...(greet ? [Row({ id: "gl-wa-g", children: [
				Txt({ id: "gl-wa-gt", children: C.greeting }, "margin:0;color:#353434;font-size:13px;line-height:1.4;"),
				closeButton(() => { greet = false; host.set("gl_wa_closed", "1"); draw(); }, "#8a8a8a", "width:20px;height:20px;font-size:16px;flex:none;"),
			] }, "max-width:240px;background:#ffffff;padding:12px;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.16);align-items:flex-start;gap:6px;")] : []),
			Row({ id: "gl-wa-r", alignItems: "center", children: [
				Link({ id: "gl-wa-b", href: url, target: "_blank", children: [
					svgRoot({ viewBox: "0 0 448 512", width: `${icon}px`, height: `${icon}px`, fill: C.iconColor, children: [svgPath({ d: WA_ICON, fill: C.iconColor })] }),
				] }, `width:${C.px}px;height:${C.px}px;border-radius:${C.shape === "rounded" ? `${Math.round(C.px * 0.3)}px` : "50%"};background:${C.backgroundColor};display:grid;place-items:center;flex-shrink:0;box-shadow:0 6px 18px rgba(0,0,0,.18);transition:transform .2s ease,background .2s ease;&:hover{background:${C.hoverColor};transform:scale(1.06)}${pulse}`),
				...(C.label && C.labelMode !== "none" ? [Link({ id: "gl-wa-l", href: url, target: "_blank", children: C.label },
					`background:#ffffff;color:#353434;font-size:13px;font-weight:600;padding:8px 14px;border-radius:999px;box-shadow:0 4px 14px rgba(0,0,0,.12);white-space:nowrap;text-decoration:none;${C.labelMode === "desktop" ? `${MOBILE}{display:none}` : ""}`)] : []),
			] }, `gap:10px;flex-direction:${C.side === "left" ? "row" : "row-reverse"};`),
		] }, `gap:12px;align-items:${C.side === "left" ? "flex-start" : "flex-end"};margin:0 ${C.side === "left" ? "0" : `${C.offsetX}px`} ${C.offsetY}px ${C.side === "left" ? `${C.offsetX}px` : "0"};${MOBILE}{margin-bottom:${C.mobileOffsetY}px}`), 90);
	}
	host.onPage(draw);
	setInterval(draw, 60000);
	if (C.greeting) host.get("gl_wa_closed").then((v) => { if (!v) setTimeout(() => { greet = true; draw(); }, C.greetingDelay * 1000); });
}

export function backToTop(host, C) {
	const slot = C.position === "bottom-left" ? "corner_bottom_left" : "corner_bottom_right";
	const size = Number.parseInt(C.size, 10) || 48;
	const after = Number.parseInt(C.showAfter, 10) || 400;
	let shown = false;
	const node = () => Btn({ id: "gl-btt", ariaLabel: "Volver arriba", children: C.icon && C.icon !== "?" ? C.icon : "↑", onClick: () => host.browser.scrollTo({ top: 0, behavior: "smooth" }) },
		`width:${size}px;height:${size}px;min-width:0;padding:0;border:0;cursor:pointer;border-radius:${Number.parseInt(C.borderRadius, 10) || 50}%;background:${C.backgroundColor || "#111111"};color:${C.textColor || "#ffffff"};`
		+ `font-size:${Math.round(size * 0.42)}px;line-height:1;margin:0 ${Number.parseInt(C.offset, 10) || 30}px 12px;box-shadow:0 6px 20px rgba(0,0,0,.2);transition:transform .2s ease;&:hover{transform:translateY(-3px)}`);
	const set = (v) => { if (v !== shown) { shown = v; host.slot(slot, "backToTop", v ? node() : null, 10); } };
	host.nube.on("page:scroll", ({ eventPayload }) => set((eventPayload?.scrollY || 0) > after));
}

// ---- Popups ----
const PAGE_TYPES = { home: ["home"], product: ["product"], cart: ["cart", "checkout"] };

export function popups(host, LIST) {
	for (const p of LIST) popup(host, p).catch((e) => console.error("[GlowLab] popup", e));
}

async function popup(host, P) {
	const { id, content = {}, design: D = {}, targeting = {}, trigger = {} } = P;
	const key = `pn_popup_${id}`;
	const once = targeting.showOnce || targeting.frequency === "once";
	if (once && (await host.getForever(key))) return;
	const mobile = host.isMobile();
	if ((targeting.devices === "desktop" && mobile) || (targeting.devices === "mobile" && !mobile)) return;
	const pageOk = () => !PAGE_TYPES[targeting.pages] || PAGE_TYPES[targeting.pages].includes(host.page().type);

	const track = (event, email) => post(`/api/popups/${id}/track`, { event, storeId: host.storeId, email }).catch(() => {});
	const accent = D.accentColor || "#7C7CFF";
	const fg = D.textColor || "#1a1a1a";
	const radius = /^\d+$/.test(D.borderRadius) ? `${D.borderRadius}px` : D.borderRadius || "16px";
	// Modal en el centro; banner, franja arriba o abajo; slide_in o esquina, flotante.
	const slot = P.type === "banner" ? (/bottom/.test(D.position || "") ? "bar_bottom" : "bar_top")
		: P.type === "slide_in" || /bottom-(left|right)/.test(D.position || "") ? (D.position === "bottom-left" ? "corner_bottom_left" : "corner_bottom_right") : null;
	let email = "", error = "", sent = false, open = false;

	const close = (tracked) => {
		if (!open) return;
		open = false;
		if (tracked) track("close");
		if (slot) host.slot(slot, `popup-${id}`, null);
		else host.closeModal(`popup-${id}`);
	};
	const cta = (text, onClick) => Btn({ id: `gl-pp-b-${id}`, children: text, onClick },
		`width:100%;padding:15px 24px;border:0;border-radius:12px;background:${D.buttonColor || "#7C7CFF"};color:${D.buttonTextColor || "#ffffff"};font-size:16px;font-weight:700;cursor:pointer;&:hover{opacity:.92}`);
	const t = (k, children, css) => (children ? [Txt({ id: `gl-pp-${k}-${id}`, children }, `margin:0 0 8px;color:${fg};${css}`)] : []);

	const view = () => {
		const form = content.showEmailField || content.popupType === "email_capture" || P.popupType === "email_capture";
		const route = host.internal(content.ctaUrl);
		const action = form
			? sent ? t("ok", "✓ ¡Gracias! Te enviamos tu descuento.", "text-align:center;font-weight:600;color:#16a34a;")
				: [Field({ id: `gl-pp-m-${id}`, name: `gl-popup-email-${id}`, label: content.emailPlaceholder || "Tu email...", inputType: "email", value: email, onChange: (e) => { email = String(e.value || ""); } }),
					...t("e", error, "font-size:13px;color:#ef4444;"),
					cta(content.emailButtonText || "Suscribirme", () => {
						const v = email.trim();
						if (!validEmail(v)) { error = "Revisá el email"; return show(); }
						track("email_capture", v);
						track("click");
						sent = true;
						show();
						setTimeout(() => close(false), 2500);
					})]
			: !content.ctaText ? []
				: content.ctaUrl && !route
					? [Link({ id: `gl-pp-l-${id}`, href: content.ctaUrl, children: content.ctaText }, `display:block;text-align:center;padding:15px 24px;border-radius:12px;background:${D.buttonColor || "#7C7CFF"};color:${D.buttonTextColor || "#ffffff"};font-size:16px;font-weight:700;text-decoration:none;`)]
					: [cta(content.ctaText, () => { track("click"); if (route) host.browser.navigate(route); else close(false); })];
		return Col({ id: `gl-pp-${id}`, children: [
			// En modal_content la tienda ya pone su propia cruz.
			...(slot && D.showCloseButton !== false ? [closeButton(() => close(true), fg, "position:absolute;top:8px;right:8px;z-index:1;")] : []),
			...(content.imageUrl ? [Img({ id: `gl-pp-i-${id}`, src: content.imageUrl, alt: content.title || "" }, "width:100%;max-height:220px;object-fit:cover;display:block;")] : []),
			Col({ id: `gl-pp-c-${id}`, children: [
				...(content.discountValue ? [Txt({ id: `gl-pp-d-${id}`, inline: true, children: content.discountValue }, `align-self:flex-start;padding:4px 12px;border-radius:20px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;margin-bottom:12px;background:${accent};color:#ffffff;`)] : []),
				...t("t", content.title, `font-size:24px;font-weight:800;line-height:1.25;${MOBILE}{font-size:20px}`),
				...t("s", content.subtitle, "font-size:15px;opacity:.75;font-weight:500;"),
				...t("x", content.body, "font-size:14px;line-height:1.6;opacity:.8;margin-bottom:16px;"),
				...(content.discountCode ? [Col({ id: `gl-pp-k-${id}`, children: [
					Txt({ id: `gl-pp-kl-${id}`, children: "Usá el código" }, `margin:0;font-size:11px;text-transform:uppercase;letter-spacing:1px;opacity:.6;color:${fg};`),
					Txt({ id: `gl-pp-kc-${id}`, children: content.discountCode }, `margin:0;font-size:22px;font-weight:800;font-family:monospace;letter-spacing:3px;color:${accent};`),
				] }, "align-items:center;border:2px dashed rgba(0,0,0,.15);background:rgba(0,0,0,.05);border-radius:10px;padding:14px 18px;margin:8px 0 16px;")] : []),
				...action,
			] }, `gap:4px;padding:28px 28px 24px;${MOBILE}{padding:22px 18px 20px}`),
		] }, `position:relative;box-sizing:border-box;overflow:hidden;background:${D.backgroundColor || "#ffffff"};color:${fg};${D.fontFamily && D.fontFamily !== "inherit" ? `font-family:${D.fontFamily};` : ""}`
			+ (P.type === "banner" ? "width:100%;" : `width:100%;max-width:${slot ? "360px" : D.width || "480px"};border-radius:${radius};${slot ? "margin:16px;box-shadow:0 20px 60px rgba(0,0,0,.25);" : ""}`));
	};
	function show() {
		if (slot) host.slot(slot, `popup-${id}`, view(), 95);
		else host.openModal(`popup-${id}`, view(), () => { if (open) { open = false; track("close"); } });
	}
	let fired = false;
	const fire = () => {
		if (fired || !pageOk()) return;
		fired = true;
		open = true;
		show();
		track("view");
		host.setForever(key, "1");
		if (D.closeAfterSeconds > 0) setTimeout(() => close(false), D.closeAfterSeconds * 1000);
	};
	const event = trigger.event || "delay";
	if (event === "exitIntent") host.nube.on("page:exit_intent", fire);
	else if (event === "scroll") host.nube.on("page:scroll", ({ eventPayload }) => { if ((eventPayload?.scrollPercentage || 0) >= (trigger.scrollPercent || 50)) fire(); });
	else setTimeout(() => host.onPage(fire), event === "onLoad" ? 0 : (trigger.delaySeconds || 5) * 1000);
}

// ---- Ruleta ----
/** Porcion `i` de `n` como path SVG (centro 100,100, radio 96), empezando arriba. */
export function slicePath(i, n) {
	if (n === 1) return "M100 4A96 96 0 1 1 99.99 4Z";
	const at = (k) => { const a = ((k / n) * 360 - 90) * (Math.PI / 180); return `${(100 + 96 * Math.cos(a)).toFixed(2)} ${(100 + 96 * Math.sin(a)).toFixed(2)}`; };
	return `M100 100L${at(i)}A96 96 0 ${n < 2 ? 1 : 0} 1 ${at(i + 1)}Z`;
}
/** Giro final: 5 vueltas y el centro del premio queda bajo la flecha (arriba). */
export const finalRotation = (index, n) => 1800 + 360 - ((index + 0.5) * 360) / n;

export async function spinWheel(host, W) {
	const key = `pn_wheel_${W.id}`;
	if (W.showOnce && (await host.getForever(key))) return;
	const n = W.prizes.length;
	const modalId = "spinWheel";
	const fg = W.textColor;
	const bg = W.modalStyle === "solid" ? W.primaryColor : `linear-gradient(135deg,${W.primaryColor},${W.secondaryColor})`;
	const fill = (i) => W.prizes[i].color || (i % 2 ? W.secondaryColor : W.primaryColor);
	let email = "", error = "", state = "idle", result = null, rotation = 0;

	const wheel = () => {
		const spin = rotation ? keyframes`from{transform:rotate(0deg)}to{transform:rotate(${rotation}deg)}` : null;
		const slices = W.prizes.flatMap((p, i) => [
			svgPath({ d: slicePath(i, n), fill: fill(i), stroke: W.wheelBorderColor, strokeWidth: "1" }),
			svgG({ transform: `rotate(${((i + 0.5) * 360) / n - 90} 100 100)`, children: [
				svgText({ x: "186", y: "103", fill: "#ffffff", fontSize: n > 8 ? "7" : "9", fontWeight: "700", textAnchor: "end", children: p.label.slice(0, 18) }),
			] }),
		]);
		const root = svgRoot({ viewBox: "0 0 200 200", width: "100%", height: "100%", children: [
			...slices,
			svgCircle({ cx: "100", cy: "100", r: "96", fill: "none", stroke: W.wheelBorderColor, strokeWidth: "4" }),
			svgCircle({ cx: "100", cy: "100", r: "12", fill: W.wheelBorderColor }),
		] });
		return Box({ id: "gl-sw-w", children: [
			spin ? styled(box)`width:100%;height:100%;animation:${spin} 4s cubic-bezier(.17,.67,.2,1) forwards;`({ id: "gl-sw-s", children: [root] }) : Box({ id: "gl-sw-s", children: [root] }, "width:100%;height:100%;"),
			Box({ id: "gl-sw-p" }, `position:absolute;top:-6px;left:50%;transform:translateX(-50%);width:0;height:0;border-left:11px solid transparent;border-right:11px solid transparent;border-top:20px solid ${W.pointerColor};`),
		] }, "position:relative;width:260px;height:260px;margin:0 auto;");
	};
	const t = (k, children, css) => (children ? [Txt({ id: `gl-sw-${k}`, children }, `margin:0;text-align:center;color:${fg};${css}`)] : []);

	async function play() {
		const v = email.trim();
		if (W.showEmailField && (W.requireEmail || v) && !validEmail(v)) { error = "Revisá el email"; return draw(); }
		if (state !== "idle") return;
		state = "spinning";
		error = "";
		draw();
		const r = await post(`/api/spin-wheel/${W.id}/spin`, { email: v }).then((x) => x.json()).catch(() => null);
		if (!r?.success) { state = "idle"; error = r?.message || "No pudimos girar la ruleta. Probá de nuevo."; return draw(); }
		rotation = finalRotation(r.prizeIndex, n);
		draw();
		host.setForever(key, "1");
		setTimeout(() => { result = r; state = "done"; draw(); }, 4200);
	}
	function draw() {
		const body = state === "done"
			? [...t("m", result.couponCode ? W.successMessage : "", "font-size:15px;"), ...t("z", result.prize?.label, "font-size:24px;font-weight:800;"),
				...(result.couponCode ? [Txt({ id: "gl-sw-c", children: result.couponCode }, "margin:0 auto;padding:12px 20px;border:2px dashed currentColor;border-radius:10px;font-size:20px;font-weight:800;font-family:monospace;letter-spacing:2px;background:#ffffff;color:#1a1a1a;"),
					...t("v", `Válido por ${result.expirationMinutes} minutos`, "font-size:13px;opacity:.85;")] : [])]
			: [
				...(W.showEmailField ? [Field({ id: "gl-sw-e", name: "gl-spin-email", label: "Tu email", inputType: "email", value: email, disabled: state !== "idle", onChange: (e) => { email = String(e.value || ""); } })] : []),
				...t("r", error, "font-size:13px;font-weight:600;"),
				Btn({ id: "gl-sw-b", children: state === "idle" ? W.buttonText : "Girando...", disabled: state !== "idle", onClick: play },
					`width:100%;padding:14px 24px;border:0;border-radius:${W.borderRadiusStyle === "square" ? "0" : "12px"};background:${W.buttonColor};color:${W.buttonTextColor};font-size:16px;font-weight:700;cursor:pointer;`),
			];
		host.openModal(modalId, Col({ id: "gl-sw", children: [
			...t("h", W.title, "font-size:26px;font-weight:800;line-height:1.2;"), ...t("u", W.subtitle, "font-size:15px;opacity:.9;"), wheel(), ...body,
		] }, `gap:14px;box-sizing:border-box;width:100%;max-width:440px;padding:28px 24px;background:${bg};color:${fg};`), () => { if (W.showOnce) host.setForever(key, "1"); });
	}
	let fired = false;
	const fire = () => { if (!fired) { fired = true; draw(); } };
	if (W.exitIntent) host.nube.on("page:exit_intent", fire);
	else setTimeout(fire, W.delaySeconds * 1000);
}
