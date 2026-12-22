// Franjas: Barra de encabezado, Barra de anuncios, segunda barra, ML Bar y Cuenta regresiva.
import { Box, Btn, closeButton, DESKTOP, Img, Link, MOBILE, Row, Txt } from "../lib/ui.js";
import { contrast, fontStack, hexA, pad, post, splitTime } from "../lib/util.js";

// Orden de arriba hacia abajo cuando varias franjas caen en el mismo lugar.
const ORDER = { topHeader: 10, countdown: 20, topBar: 30, secondBar: 40, mlBar: 45 };

// En SDK no se puede meter una franja adentro del header: "arriba" es la barra
// superior fija, y las que no quedan fijas van debajo del header.
export function barSlot(placement, sticky) {
	if (placement === "bottom") return "bar_bottom_sticky";
	if (placement === "below-header") return "after_header";
	return sticky === false ? "after_header" : "bar_top_sticky";
}

const JUSTIFY = { left: "flex-start", center: "center", right: "flex-end", "space-between": "space-between" };

export function topHeader(host, C) {
	const domain = String(host.nube.getState().store?.domain || "").replace(/^www\./, "");
	const hostOf = (u) => (/^https?:\/\/([^/?#]+)/i.exec(u || "") || [])[1]?.replace(/^www\./, "") || (u?.startsWith("/") ? domain : "");
	const manual = C.items.some((i) => i.current);
	const isCurrent = (i) => i.current || (!manual && C.autoCurrent && i.link && hostOf(i.link) === domain);
	const only = (i) => (i.devices === "desktop" ? `${MOBILE}{display:none}` : i.devices === "mobile" ? `${DESKTOP}{display:none}` : "");

	const item = (i, n) => {
		const cur = isCurrent(i);
		let css = `display:inline-flex;align-items:center;white-space:nowrap;text-decoration:none;color:${cur ? C.accentColor : C.textColor};opacity:${cur ? 1 : 0.78};font-size:inherit;`;
		if (cur && C.currentStyle === "bold") css += "font-weight:700;";
		if (cur && C.currentStyle === "underline") css += "text-decoration:underline;text-underline-offset:3px;";
		if (cur && C.currentStyle === "pill") css += `background:${C.accentColor};color:${C.backgroundColor};padding:2px 9px;border-radius:999px;`;
		const children = `${i.icon ? `${i.icon} ` : ""}${i.text}`;
		const id = `gl-th-${n}`;
		return i.link ? Link({ id, href: i.link, ...(i.newTab ? { target: "_blank" } : {}), children }, css + only(i)) : Txt({ id, inline: true, children }, css + only(i));
	};
	const group = (list, key) => Row({
		id: `gl-th-g-${key}`, alignItems: "center",
		children: list.flatMap((i, n) => [
			...(n && C.separator ? [Txt({ id: `gl-th-s-${key}${n}`, inline: true, children: C.separator }, `opacity:.35;padding:0 10px;color:${C.textColor};${only(i)}`)] : []),
			item(i, `${key}${n}`),
		]),
	});
	const left = C.items.filter((i) => i.side !== "right");
	const right = C.items.filter((i) => i.side === "right");
	const split = C.alignment === "space-between" && right.length;
	host.slot(barSlot(C.placement, C.sticky), "topHeader", Box({
		id: "gl-top-header", direction: "row", role: "region", ariaLabel: "Sitios",
		children: split ? [group(left, "l"), group(right, "r")] : [group([...left, ...right], "l")],
	}, `width:100%;box-sizing:border-box;display:flex;align-items:center;justify-content:${JUSTIFY[C.alignment]};gap:24px;background:${C.backgroundColor};`
		+ `color:${C.textColor};font-size:${C.fontSize}px;line-height:1.3;padding:${C.padding}px 24px;letter-spacing:${C.letterSpacing}px;font-family:${fontStack(C.font)};`
		+ (C.borderBottom ? `border-bottom:1px solid ${C.borderColor};` : "") + (C.uppercase ? "text-transform:uppercase;" : "")
		+ `${MOBILE}{font-size:${C.mobileFontSize}px;padding-left:12px;padding-right:12px;justify-content:flex-start;gap:14px;`
		+ (C.mobileMode === "hide" ? "display:none;" : "overflow-x:auto;scrollbar-width:none;") + "}"), ORDER.topHeader);
}

export function announcement(host, C, name) {
	const live = () => C.messages.filter((m) => (m.start == null || m.start <= host.now()) && (m.end == null || m.end > host.now()));
	let index = 0, timer = null;

	const message = (m, key) => {
		let css = `display:inline-flex;align-items:center;gap:6px;white-space:nowrap;color:${C.textColor};font-size:inherit;font-weight:inherit;text-decoration:${C.linkUnderline === "always" ? "underline" : "none"};`;
		if (m.highlight !== "none") css += "font-weight:800;";
		if (m.highlight === "color") css += `color:${m.highlightColor};`;
		if (m.highlight === "pill") css += `background:${m.highlightColor};color:${contrast(m.highlightColor)};padding:2px 10px;border-radius:999px;`;
		if (m.link && C.linkUnderline === "hover") css += "&:hover{text-decoration:underline}";
		const props = { id: `gl-${name}-${key}`, children: `${m.emoji ? `${m.emoji} ` : ""}${m.text}` };
		return m.link ? Link({ ...props, href: m.link, ...(m.newTab ? { target: "_blank" } : {}) }, css) : Txt({ ...props, inline: true }, css);
	};
	const sep = (key) => Txt({ id: `gl-${name}-s-${key}`, inline: true, ariaHidden: true, children: C.separator || " " },
		`opacity:.5;font-weight:300;color:${C.textColor};padding:0 ${C.separator ? C.messageGap : Math.round(C.messageGap / 2)}px;`);

	function draw() {
		clearInterval(timer);
		const list = live();
		const mobile = host.isMobile();
		const slot = barSlot(C.placement === "above-logo" || C.placement === "between-logo-menu" ? "top" : C.placement, C.sticky);
		if (!list.length || (C.visibility === "desktop" && mobile) || (C.visibility === "mobile" && !mobile)) {
			host.slot(slot, name, null);
			return;
		}
		let mode = mobile ? C.mobileMode : C.desktopMode;
		if (list.length === 1 && mode === "rotate") mode = "static";
		const justify = JUSTIFY[C.alignment] || "center";
		const show = () => {
			let inner;
			if (mode === "rotate") {
				inner = Row({ id: `gl-${name}-r`, children: [message(list[index % list.length], `m${index % list.length}`)] }, `justify-content:${justify};width:100%;`);
			} else if (mode === "marquee") {
				// Dos mitades iguales: la animacion corre -50% y vuelve sin salto. El ancho se estima por cantidad de letras.
				const width = list.reduce((n, m) => n + (m.text.length + 3) * C.fontSize * 0.58 + 2 * C.messageGap, 0);
				const reps = Math.max(1, Math.ceil((host.nube.getState().device?.screen?.width || 1440) / width));
				const half = (h) => Array.from({ length: reps }).flatMap((_, r) => list.flatMap((m, i) => [message(m, `${h}${r}-${i}`), sep(`${h}${r}-${i}`)]));
				inner = Row({ id: `gl-${name}-q`, alignItems: "center", children: [...half("a"), ...half("b")] },
					`@keyframes gl-marquee{from{transform:translateX(0)}to{transform:translateX(-50%)}}width:max-content;flex-wrap:nowrap;animation:gl-marquee ${Math.max(5, Math.round((width * reps) / C.marqueeSpeed))}s linear infinite;`
					+ "&:hover{animation-play-state:paused}@media (prefers-reduced-motion:reduce){animation:none}");
			} else {
				inner = Row({ id: `gl-${name}-f`, alignItems: "center", children: list.flatMap((m, i) => [...(i ? [sep(i)] : []), message(m, i)]) },
					`flex-wrap:wrap;row-gap:4px;width:100%;justify-content:${justify};`);
			}
			host.slot(slot, name, Box({ id: `gl-${name}`, role: "region", ariaLabel: "Anuncios", children: [inner] },
				`width:100%;box-sizing:border-box;overflow:hidden;background:${C.backgroundColor};color:${C.textColor};padding:${C.padding}px 16px;line-height:1.4;`
				+ `font-family:${fontStack(C.font)};font-size:${C.fontSize}px;font-weight:${C.fontWeight};letter-spacing:${C.letterSpacing}px;`
				+ (C.uppercase ? "text-transform:uppercase;" : "") + (C.borderTop ? `border-top:1px solid ${C.borderColor};` : "") + (C.borderBottom ? `border-bottom:1px solid ${C.borderColor};` : "")
				+ `${MOBILE}{font-size:${C.mobileFontSize}px;padding-left:12px;padding-right:12px;}`), ORDER[name]);
		};
		show();
		if (mode === "rotate") timer = setInterval(() => { index += 1; show(); }, C.rotateSeconds * 1000);
	}
	draw();
	host.nube.on("device:updated", draw);
	// Mensajes programados: aparecen y vencen solos.
	let sig = live().length + live().map((m) => m.text).join("|");
	setInterval(() => {
		const s = live().length + live().map((m) => m.text).join("|");
		if (s !== sig) { sig = s; draw(); }
	}, 60000);
}

export function mlBar(host, B) {
	host.slot("bar_top_sticky", "mlBar", Row({
		id: "gl-ml-bar", alignItems: "center",
		children: [
			...(B.logoUrl ? [Img({ id: "gl-ml-logo", src: B.logoUrl, alt: "" }, "height:28px;width:auto;margin-right:8px;")] : []),
			Txt({ id: "gl-ml-txt", inline: true, children: B.text }, "color:inherit;font-size:inherit;font-weight:inherit;"),
			...(B.buttonText && B.buttonUrl ? [Link({ id: "gl-ml-btn", href: B.buttonUrl, target: "_blank", children: B.buttonText },
				`background:${B.buttonBgColor || "#3483FA"};color:${B.buttonTextColor || "#ffffff"};border-radius:${B.buttonBorderRadius || 4}px;padding:5px 14px;font-size:13px;font-weight:600;text-decoration:none;margin-left:12px;white-space:nowrap;`)] : []),
		],
	}, `width:100%;box-sizing:border-box;justify-content:center;flex-wrap:wrap;gap:4px;background:${B.bgColor || "#FFE600"};color:${B.textColor || "#333333"};`
		+ `font-size:${Number(B.fontSize) || 14}px;font-weight:${B.fontWeight || "600"};padding:${Number(B.paddingV) || 10}px 20px;`), ORDER.mlBar);
}

const SIZES = { sm: { msg: 13, digit: 15, label: 9, padY: 7, box: 34, btn: 12 }, md: { msg: 15, digit: 18, label: 10, padY: 9, box: 40, btn: 13 }, lg: { msg: 17, digit: 22, label: 11, padY: 12, box: 48, btn: 14 } };
const SCALE = 0.85; // celular
const UNITS = [["d", "días", "d"], ["h", "hs", "h"], ["m", "min", "m"], ["s", "seg", "s"]];

export function countdown(host, LIST) {
	const closed = new Set();
	const closedKey = (c) => `gl_cd_closed_${c.id}_${c.v}`;
	const track = (c, action) => post(`/api/countdowns/${encodeURIComponent(c.id)}/track`, { action }).catch(() => {});
	let shown = null; // { id, slot }

	async function impression(c) {
		const k = `gl_cd_seen_${c.id}`;
		if (await host.get(k)) return;
		host.set(k, "1");
		track(c, "impression");
	}

	function view(c) {
		const base = SIZES[c.size] || SIZES.md;
		const digit = c.digitPx || base.digit;
		const s = { msg: c.msgPx || base.msg, digit, padY: base.padY, btn: base.btn, box: Math.max(base.box, Math.round(digit * 2.2)), label: Math.max(base.label, Math.round(digit * 0.5)) };
		const m = (n) => `${Math.round(n * SCALE)}px`;
		const t = splitTime(c.end - host.now());
		const units = UNITS.filter(([k]) => k !== "d" || t.d > 0);
		const timer = units.flatMap(([k, long, short], i) => {
			const lbl = c.timerStyle === "inline" ? short : c.timerStyle === "boxes" && c.labels ? long : "";
			const inline = c.timerStyle === "inline";
			return [
				...(i && c.timerStyle === "clock" ? [Txt({ id: `gl-cd-sep-${k}`, inline: true, children: ":" }, `font-size:${s.digit}px;font-weight:700;opacity:.6;color:${c.timer};${MOBILE}{font-size:${m(s.digit)}}`)] : []),
				Box({
					id: `gl-cd-u-${k}`, direction: inline ? "row" : "col",
					children: [
						Txt({ id: `gl-cd-n-${k}`, inline: true, children: k === "d" ? String(t.d) : pad(t[k]) },
							`font-size:${s.digit}px;font-weight:700;color:${c.timer};line-height:1;font-variant-numeric:tabular-nums;${MOBILE}{font-size:${m(s.digit)}}`),
						...(lbl ? [Txt({ id: `gl-cd-l-${k}`, inline: true, children: lbl },
							inline ? `font-size:${Math.round(s.digit * 0.7)}px;opacity:.8;color:${c.timer};line-height:1;` : `font-size:${s.label}px;font-weight:500;text-transform:uppercase;letter-spacing:.06em;opacity:.75;margin-top:3px;color:${c.timer};line-height:1;`)] : []),
					],
				}, `align-items:${inline ? "baseline" : "center"};justify-content:center;${c.timerStyle === "boxes"
					? `min-width:${s.box}px;box-sizing:border-box;padding:5px 4px;border-radius:6px;border:1px solid ${hexA(c.box, 0.35)};background:${hexA(c.box, 0.12)};${MOBILE}{min-width:${m(s.box)};padding:4px 3px}` : ""}`),
			];
		});
		const btnCss = `display:inline-block;width:auto;border:0;cursor:pointer;background:${c.btnBg};color:${c.btnFg};font-size:${s.btn}px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;text-decoration:none;padding:8px 18px;border-radius:999px;white-space:nowrap;`
			+ `${MOBILE}{font-size:${m(s.btn)};padding:6px 12px;${c.hideBtnMobile ? "display:none;" : ""}}`;
		const route = host.internal(c.buttonUrl);
		const cta = !c.buttonText || !c.buttonUrl ? [] : [route
			? Btn({ id: "gl-cd-btn", children: c.buttonText, onClick: () => { track(c, "click"); host.browser.navigate(route); } }, btnCss)
			: Link({ id: "gl-cd-btn", href: c.buttonUrl, children: c.buttonText }, btnCss)];
		return Box({
			id: "gl-countdown", direction: "row", role: "region", ariaLabel: "Cuenta regresiva",
			children: [
				...(c.message ? [Txt({ id: "gl-cd-msg", children: c.message }, `margin:0;color:${c.fg};font-size:${s.msg}px;font-weight:600;${MOBILE}{font-size:${m(s.msg)};${c.message.length > 22 ? "flex-basis:100%;" : ""}}`)] : []),
				Row({ id: "gl-cd-timer", alignItems: "center", children: timer }, `gap:${c.timerStyle === "inline" ? 7 : 4}px;`),
				...cta,
				...(c.close ? [closeButton(() => { closed.add(closedKey(c)); host.set(closedKey(c), "1"); tick(); }, c.fg, "position:absolute;right:8px;top:50%;transform:translateY(-50%);")] : []),
			],
		}, `position:relative;width:100%;box-sizing:border-box;background:${c.bg};color:${c.fg};font-family:${fontStack(c.font)};padding:${s.padY}px 48px;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px 18px;line-height:1.2;text-align:center;`
			+ `${MOBILE}{padding:${m(s.padY)} 40px ${m(s.padY)} 12px;gap:6px 10px}`);
	}

	function tick() {
		const now = host.now();
		const c = LIST.find((x) => x.end > now && (x.start == null || x.start <= now) && !closed.has(closedKey(x)) && (x.pages !== "home" || host.page().type === "home"));
		const slot = c && barSlot(c.placement === "header" ? "top" : c.placement, c.sticky);
		if (shown && (!c || shown.slot !== slot)) { host.slot(shown.slot, "countdown", null); shown = null; }
		if (!c) return;
		if (!shown || shown.id !== c.id) { impression(c); shown = { id: c.id, slot }; }
		host.slot(slot, "countdown", view(c), ORDER.countdown);
	}

	return Promise.all(LIST.map(async (c) => { if (await host.get(closedKey(c))) closed.add(closedKey(c)); })).then(() => {
		tick();
		setInterval(tick, 1000);
	});
}
