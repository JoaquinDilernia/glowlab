/* GlowLab · Envíos agrupados en el checkout (Alto Rancho) — NubeSDK.
   Portado de la app "Altorancho Envios Checkout" que armó logística de Alto Rancho (nube/main.js, paquete del
   12/11/2026). Es el experimento "agrupado" del original, ahora siempre prendido. Se sacó el resto del laboratorio
   (estado, eventos, slots, selector_propio, opciones_mod, modal, validar, etc.) y el OCULTAR_PRUEBA.
   Corre aislado (Web Worker): lee las opciones de envío con precio y fechas, dibuja tres desplegables (domicilio /
   locales / punto de retiro), preselecciona la más barata a domicilio si el cliente no eligió, pone nombres cortos
   (custom labels) y manda una "foto" de las opciones al backend. Con esa foto la regla shipping/before-filter
   oculta opciones solo con datos reales.
   Diseño: docs/superpowers/specs/2026-11-13-alto-envios-design.md */
const BASE = "https://glowlab-production.up.railway.app";
const ALLOWED_STORES = ["2547699"];

export function App(nube) {
	const storeId = String(nube.getState().store?.id ?? "");
	if (!ALLOWED_STORES.includes(storeId)) return;

	// Los desplegables y las etiquetas se prenden desde el panel de GlowLab (enabled). La foto se manda siempre,
	// porque el filtro del checkout la necesita.
	let habilitado = false;
	// Diseño editable desde el panel (llega con la config); los defaults son el diseño de diseño gráfico de Alto
	// Rancho (13/11/2026). fondoTitulo = fondo de los grupos; fondoTituloElegida = fondo de la opción elegida.
	let E = {
		fuente: "Poppins", tamano: 14, radio: 10, mostrarIconos: true,
		colorTexto: "#111111", colorElegida: "#111111", colorBorde: "#dddddd",
		fondoTitulo: "#ffffff", fondoTituloElegida: "#f4f4f4",
		ecoFondo: "#E2EFDA", ecoTexto: "#2E6B1F", rapFondo: "#DDEBF7", rapTexto: "#1F4E79",
		pregunta: "¿cómo querés recibirlo?",
		tituloDomicilio: "Envío a domicilio", tituloLocal: "Retiro en nuestros locales", tituloPunto: "Entrega en punto de retiro",
		textoEco: "más económico", textoRap: "más rápido",
		tituloRapidoHoy: "Entrega en el día", tituloRapidoManana: "Entrega mañana", tituloRapidoOtro: "Entrega rápida",
	};
	const px = (n) => `${Math.round(n * 10) / 10}px`;

	let ultimaFirma = "";
	let preseleccionado = "";   // firma de las opciones para las que ya preseleccionamos
	let seleccionPropia = "";   // code de la opción que eligió el script (no el cliente)
	let fotoEnviada = "";

	const fecha = (d) => (d ? Date.parse(d) : Number.NaN);
	// El checkout identifica las opciones por su code (state.shipping.selected trae el code, no el id largo).
	const clave = (o) => String(o.code || o.id);

	// ---- reglas de locales por SKU (16/11/2026) ----
	// La regla shipping/before-filter depende de que TiendaNube llame al backend, y dejó de llamar el 13/11 a la
	// tarde (entraron compras de muebles con retiro en Belgrano). El script se lo pregunta directo al backend (igual
	// que el carrito): saca esos locales de los desplegables y, si igual queda uno elegido, lo cambia y frena el pago.
	let ocultar = new Set();     // códigos de catálogo de los locales que no van con estos productos
	let ocultarDe = null;        // ids de productos para los que ya se preguntó
	let bloqueado = false;
	let corregido = "";
	const codigoLocal = (o) => String(o.code || "").replace(/^pickup-point[_-]/, "");
	const prohibida = (o) => ocultar.size > 0 && (ocultar.has(codigoLocal(o)) || ocultar.has(String(o.code || "")));
	// Regla fija en el script (16/11/2026): en el checkout real el pedido al backend no alcanzaba (en el worker de
	// NubeSDK los items no siempre traen product_id). Con el SKU del carrito alcanza, sin red.
	const REGLAS_FIJAS = [{ prefijos: ["M"], locales: ["01K1DYMNDS36MF0N96D7R5M0YZ"] }];   // muebles y sillas sin Belgrano
	function fijos(st) {
		const skus = (st.cart?.items || []).map((i) => String(i.sku || "").trim().toUpperCase()).filter(Boolean);
		const fuera = [];
		for (const r of REGLAS_FIJAS) if (skus.some((s) => r.prefijos.some((p) => s.startsWith(p)))) fuera.push(...r.locales);
		return fuera;
	}
	function pedirOcultos(st) {
		const items = st.cart?.items || [];
		const ids = [...new Set(items.map((i) => String(i.product_id || "")).filter((x) => /^\d+$/.test(x)))].sort();
		const vars = [...new Set(items.map((i) => String(i.variant_id || "")).filter((x) => /^\d+$/.test(x)))].sort();
		const base = fijos(st);
		const k = ids.join(",") + "|" + vars.join(",") + "|" + base.join(",");
		if (k === ocultarDe) return;
		ocultarDe = k;
		ocultar = new Set(base);
		if (base.length) { ultimaFirma = ""; preseleccionado = ""; }
		if (!ids.length && !vars.length) return;
		fetch(`${BASE}/api/alto-envios/locales-ocultos?store=${storeId}&productos=${ids.join(",")}&variantes=${vars.join(",")}`)
			.then((r) => (r.ok ? r.json() : null))
			.then((d) => {
				if (ocultarDe !== k) return;
				ocultar = new Set([...base, ...((d && d.ocultar) || []).map(String)]);
				ultimaFirma = ""; preseleccionado = "";   // redibujar y re-preseleccionar sin los locales sacados
				evaluar();
			})
			.catch(() => { if (ocultarDe === k) ocultarDe = null; });   // se reintenta en el próximo cambio
	}
	// Si la elegida es un local prohibido: elegir la más barata a domicilio y no dejar pagar mientras siga elegido.
	function controlarElegida(st, opciones) {
		const sel = String(st.shipping?.selected || "");
		const mala = sel ? opciones.find((o) => clave(o) === sel && prohibida(o)) : null;
		if (mala) {
			if (!bloqueado) {
				bloqueado = true;
				nube.send("cart:validate", () => ({ cart: { validation: { status: "fail",
					reason: `El retiro en ${titulo(String(mala.name || "este local").replace(/^altorancho\s+/i, ""))} no está disponible para algunos productos de tu carrito. Elegí otra opción de envío.` } } }));
			}
			if (corregido !== sel) {
				corregido = sel;
				const { barata } = elegir(opciones.filter((o) => o.type !== "pickup" && !prohibida(o)));
				const otra = barata || opciones.find((o) => !prohibida(o));
				if (otra) { seleccionPropia = clave(otra); nube.send("shipping:select", () => ({ shipping: { selected: clave(otra) } })); }
			}
		} else {
			corregido = "";
			if (bloqueado) { bloqueado = false; nube.send("cart:validate", () => ({ cart: { validation: { status: "success" } } })); }
		}
	}

	// Componentes de UI sin JSX: objetos {type, ...props, __internalId} como arma @tiendanube/nube-sdk-ui.
	function hash(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = (h * 33) ^ str.charCodeAt(i); return (h >>> 0).toString(36); }
	function ui(type, props) {
		// OJO: el id tiene que distinguir componentes con hijos distintos (si no, un toque disparaba el onClick de
		// todas las filas y ganaba la última; visto por logística el 27/10/2026). Entran los ids de los hijos.
		const hijo = (c) => (c && typeof c === "object" ? c.__internalId || JSON.stringify(c) : c);
		const k = JSON.stringify(props, (key, v) => (key === "children" && typeof v !== "string" ? (Array.isArray(v) ? v.map(hijo) : hijo(v))
			: typeof v === "function" ? String(v) : v));
		const appId = (self.__APP_DATA__ && self.__APP_DATA__.id) || "app";
		return { type, ...props, __internalId: `${type}-${appId}-${hash(k)}` };
	}
	const txt = (children, extra) => ui("txt", { children, ...(extra || {}) });

	// Códigos reales de altorancho.com (26/10/2026): table_* (envío propio), api_<id>_ne-...-domicilio|sucursal
	// (Envío Nube), api_<id>_zippin_standard_N|pickup_N (Zipnova) y pickup-point_* (locales).
	function clasificar(o) {
		const cod = String(o.code || "").toLowerCase();
		const t = `${cod} ${o.name || ""} ${o.method || ""} ${o.type || ""}`.toLowerCase();
		// MiRuta (17/12/2026, Pedro): su propio desplegable "rapido", arriba de todo; ahí solo entra MiRuta (app 5630648)
		if (/miruta|5630648/.test(`${t} ${o.app_id || ""}`) && o.type !== "pickup") return { grupo: "rapido", transp: "MiRuta" };
		let grupo = "domicilio";
		if (o.method === "pickup-point" || cod.startsWith("pickup-point") || (o.type === "pickup" && !o.app_id && !/sucursal|zippin|ne-/.test(t))) grupo = "local";
		else if (/sucursal|pickup|punto de retiro/.test(t) || o.type === "pickup") grupo = "punto";
		let transp = "Otro";
		if (/zippin|zipnova/.test(t)) transp = "Zipnova";
		else if (/ne-|env[ií]o nube/.test(t)) transp = "Envío Nube";
		else if (grupo === "local") transp = "Local";
		else if (o.method === "table" || cod.startsWith("table") || /^\d+$/.test(cod)) transp = "Envío propio";
		return { grupo, transp };
	}
	// Nombre para mostrar: sin el "Envío Nube - " repetido y con el transportista en los puntos de retiro.
	function nombreLindo(o) {
		const cod = String(o.code || "").toLowerCase();
		let n = String(o.name || "").replace(/^env[ií]o nube\s*-\s*/i, "");
		if (/^punto de retiro$/i.test(n)) {
			if (cod.includes("andreani")) n = "Andreani a sucursal";
			else if (cod.includes("expreso")) n = "Correo Argentino Expreso a sucursal";
			else if (cod.includes("clasico")) n = "Correo Argentino Clásico a sucursal";
			else if (/pickup_(\d+)/.test(cod)) n = `Punto de retiro ${cod.match(/pickup_(\d+)/)[1]}`;
		}
		return n;
	}
	// ---- nombres y fechas cortos (igual que el carrito) ----
	const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
	const NE = { "correo-arg-clasico": "Correo Argentino", "correo-arg-expreso": "Correo Argentino Expreso", andreani: "Andreani", oca: "OCA" };
	const titulo = (x) => String(x).toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
	const hoy0 = () => { const h = new Date(); h.setHours(0, 0, 0, 0); return h; };
	const aDia = (iso) => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
	const diaCorto = (f) => {
		const d = Math.round((f - hoy0()) / 86400000);
		if (d === 0) return "hoy";
		if (d === 1) return "mañana";
		return `${DIAS[f.getDay()]} ${String(f.getDate()).padStart(2, "0")}/${String(f.getMonth() + 1).padStart(2, "0")}`;
	};
	// 18/12/2026 (logística): para MiRuta, la fecha de su propio nombre ("Llega hoy", "Llega lunes 21/12")
	const diaMiRuta = (o) => {
		if (!/miruta|5630648/i.test(`${o.code || ""} ${o.name || ""} ${o.app_id || ""}`)) return null;
		const m = String(o.name || "").match(/llega\s+(hoy|ma[ñn]ana|[a-záéíóú]*\s*(\d{1,2})\/(\d{1,2}))/i);
		if (!m) return null;
		const h = hoy0();
		if (/^hoy/i.test(m[1])) return h;
		if (/^ma[ñn]ana/i.test(m[1])) { h.setDate(h.getDate() + 1); return h; }
		let f = new Date(h.getFullYear(), +m[3] - 1, +m[2]);
		if (f < h && h - f > 60 * 86400000) f = new Date(h.getFullYear() + 1, +m[3] - 1, +m[2]);
		return f;
	};
	const rangoCk = (o) => {
		const mr = diaMiRuta(o);
		if (mr) return diaCorto(mr);
		const a = aDia(o.min_delivery_date), b = aDia(o.max_delivery_date);
		if (!a && !b) return "";
		if (!a || !b || a.getTime() === b.getTime()) return diaCorto(a || b);
		return `entre ${diaCorto(a)} - ${diaCorto(b)}`;
	};
	const diasCk = (o) => { const b = diaMiRuta(o) || aDia(o.max_delivery_date); return b ? Math.round((b - hoy0()) / 86400000) : 999; };
	// MiRuta no entrega sábados, domingos ni feriados (18/12/2026): la entrega pasa al próximo día hábil.
	// Feriados nacionales de Argentina (con los puentes turísticos); sumar los del año que viene cada diciembre.
	const FERIADOS = ["2026-01-01","2026-02-16","2026-02-17","2026-03-23","2026-03-24","2026-04-02","2026-04-03","2026-05-01","2026-05-25","2026-06-15","2026-06-20","2026-07-09","2026-07-10","2026-08-17","2026-10-12","2026-11-23","2026-12-07","2026-12-08","2026-12-25",
		"2027-01-01","2027-02-08","2027-02-09","2027-03-24","2027-03-26","2027-04-02","2027-05-01","2027-05-25","2027-06-21","2027-06-20","2027-07-09","2027-08-16","2027-10-11","2027-11-20","2027-12-08","2027-12-25"];
	const ymd = (f) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
	const proximoHabil = (f) => {
		const x = new Date(f.getTime());
		while (x.getDay() === 0 || x.getDay() === 6 || FERIADOS.includes(ymd(x))) x.setDate(x.getDate() + 1);
		return x;
	};
	// Día de entrega de MiRuta: la fecha que trae la opción manda; si no trae, el corte de MiRuta a las 12 (antes de
	// las 12 sale hoy, después al día siguiente); en los dos casos, corrido al próximo día hábil.
	// Desde el 18/12/2026 MiRuta pone la fecha en su nombre ("Llega lunes 21/12 · …"): esa manda (diaMiRuta).
	const entregaRapido = (o) => {
		let f = diaMiRuta(o) || aDia(o.min_delivery_date) || aDia(o.max_delivery_date);
		if (!f) { f = hoy0(); if (new Date().getHours() >= 12) f.setDate(f.getDate() + 1); }
		return proximoHabil(f);
	};
	const diasRapido = (o) => Math.round((entregaRapido(o) - hoy0()) / 86400000);
	// "hoy" / "mañana" / "el lunes" (o "el lunes 21/12" si es más allá de una semana)
	const cuandoRapido = (o) => {
		const f = entregaRapido(o), d = diasRapido(o);
		if (d <= 0) return "hoy";
		if (d === 1) return "mañana";
		return `el ${DIAS[f.getDay()]}` + (d > 6 ? ` ${String(f.getDate()).padStart(2, "0")}/${String(f.getMonth() + 1).padStart(2, "0")}` : "");
	};
	function corto(o) {
		const { grupo, transp } = clasificar(o);
		const n = String(o.name || "");
		const cod = String(o.code || "").toLowerCase();
		if (grupo === "local") return { t: titulo(n.replace(/^altorancho\s+/i, "")), extra: "" };
		if (transp === "Envío propio") return { t: "Envío Altorancho", extra: /dentro/i.test(n) ? "entrega dentro de tu domicilio" : "" };
		if (transp === "MiRuta") {
			const z = n.split("·").map((x) => x.trim()).filter(Boolean);
			return { t: "MiRuta", extra: z.length > 2 ? z.slice(2).join(" · ").replace(/\.$/, "").replace(/^./, (c) => c.toLowerCase()) : "" };
		}
		const ne = cod.match(/ne-([a-z0-9-]+?)-(domicilio|sucursal)$/);
		if (ne) return { t: NE[ne[1]] || titulo(ne[1].replace(/-/g, " ")), extra: ne[2] === "sucursal" ? "Sucursal" : "" };
		if (transp === "Zipnova") {
			if (grupo === "punto") return { t: "Punto de retiro", extra: "" };
			const z = n.split(" - ");
			if (z.length > 1) return { t: z[0].trim(), extra: "" };
			return { t: n.replace(/\s*\(\d+\)\s*$/, "").replace(/\s+a domicilio$/i, "").trim() || "Envío", extra: "" };
		}
		return { t: nombreLindo(o).replace(/\s*\(\d+\)\s*$/, "").replace(/\s+a domicilio$/i, ""), extra: "" };
	}
	// Nombre para la lista nativa de TiendaNube ("Más opciones" y el modal "Cambiar" del paso de pago).
	// Los locales se dejan como vienen (TiendaNube les agrega la dirección).
	function nombreCompleto(o) {
		const { grupo, transp } = clasificar(o);
		if (grupo === "local" || transp === "Otro") return null;
		const c = corto(o);
		return c.extra ? `${c.t} · ${c.extra.toLowerCase()}` : c.t;
	}

	// Desplegables: arrancan cerrados, en el orden domicilio → locales → punto de retiro; el que el cliente abre se
	// recuerda (el script redibuja en cada cambio de estado) y el grupo con la opción elegida lleva el título más
	// oscuro. A la vista: la más barata y la más rápida; si con eso no aparece algún proveedor (Zipnova o Envío
	// Nube), su más barata; el envío propio siempre; y la elegida. El resto en "Ver N opciones más". Locales, todos.
	let grupoAbiertoCk = null;
	const verMasCk = {};
	function agrupado(st) {
		// ojo: los retiros en local vienen con shippable:false y method "pickup-point" (no filtrar por shippable)
		// ojo: TiendaNube marca hidden:true a lo que pliega en "ver más"; no es un ocultamiento real, se usan todas.
		const ops = (st.shipping?.options || []).filter((o) => o && !prohibida(o));
		if (!ops.length) return;
		const grupos = { rapido: [], domicilio: [], punto: [], local: [] };
		for (const o of ops) { const c = clasificar(o); grupos[c.grupo].push({ o, transp: c.transp, p: Number(o.price) || 0, d: diasCk(o) }); }
		const plata = (n) => (Number(n) === 0 ? "gratis" : (() => { try { return "$" + Math.round(Number(n)).toLocaleString("es-AR"); } catch (_) { return "$" + n; } })());
		const sel = st.shipping?.selected;
		const porPrecio = (a, b) => a.p - b.p || a.d - b.d;
		const T = E.tamano;   // 14 = tamaño original
		// los txt de TiendaNube traen margen y alto de línea propios; la fuente solo se ve si el checkout la tiene cargada
		const T0 = { margin: "0", lineHeight: "1.25", ...(E.fuente !== "inherit" ? { fontFamily: `'${E.fuente}', sans-serif` } : {}) };
		const etiqueta = (texto, fondo, color) => ui("box", { padding: "0 8px", borderRadius: "10px", background: fondo, children: [txt(texto, { style: { ...T0, fontSize: px(T * 11.5 / 14), fontWeight: "500", lineHeight: "1.5", color, whiteSpace: "nowrap" } })] });
		const verbos = { rapido: "llega", domicilio: "llega", local: "retirás", punto: "retirás" };
		// Fila compacta: círculo, nombre corto (+ etiqueta) y abajo cuándo; precio a la derecha.
		const filaOpcion = (x, elegida, grupo, eco, rap) => {
			const c = corto(x.o);
			const r = grupo === "rapido" ? "" : rangoCk(x.o);
			const cuando = grupo === "rapido" ? `llega ${cuandoRapido(x.o)}` : (r ? `${verbos[grupo]} ${r}` : "");
			const linea = !c.extra ? cuando : (grupo === "domicilio" || grupo === "rapido" ? [cuando, c.extra].filter(Boolean).join(" · ")
				: c.extra + (cuando ? " · " + cuando.charAt(0).toLowerCase() + cuando.slice(1) : ""));
			return ui("button", {
				variant: "transparent", width: "100%",
				style: { display: "block", width: "100%", boxSizing: "border-box", textAlign: "left", padding: "9px 12px", border: `1px solid ${elegida ? E.colorBorde : "transparent"}`,
					borderRadius: px(E.radio), background: elegida ? E.fondoTituloElegida : "transparent", color: E.colorTexto, whiteSpace: "normal", lineHeight: "1.25" },
				// al elegir, el grupo queda abierto (el script redibuja con la opción nueva)
				onClick: () => { grupoAbiertoCk = grupo; nube.send("shipping:select", () => ({ shipping: { selected: clave(x.o) } })); },
				children: [ui("row", { justifyContent: "space-between", alignItems: "center", gap: "10px", children: [
					ui("row", { alignItems: "center", gap: "9px", children: [
						txt(elegida ? "◉" : "○", { style: { ...T0, fontSize: px(T * 16 / 14), color: elegida ? E.colorElegida : "#999", lineHeight: "1" } }),
						ui("col", { gap: "1px", children: [
							ui("row", { alignItems: "center", gap: "6px", style: { flexWrap: "wrap" }, children: [
								txt(c.t, { style: { ...T0, color: E.colorTexto, fontSize: px(T * 15 / 14) } }),
								...(eco ? [etiqueta(E.textoEco, E.ecoFondo, E.ecoTexto)] : []),
								...(rap ? [etiqueta(E.textoRap, E.rapFondo, E.rapTexto)] : []),
							] }),
							...(linea ? [txt(linea, { style: { ...T0, color: "#666", fontSize: px(T * 12 / 14) } })] : []),
						] }),
					] }),
					txt(plata(x.o.price), { style: { ...T0, color: E.colorTexto, fontSize: px(T * 15 / 14), fontWeight: "600", whiteSpace: "nowrap" } }),
				] })],
			});
		};
		const oR = grupos.rapido.length ? grupos.rapido.slice().sort((a, b) => diasRapido(a.o) - diasRapido(b.o))[0].o : null;
		const dR = oR ? diasRapido(oR) : 0;
		const titulos = { rapido: dR <= 0 ? E.tituloRapidoHoy : dR === 1 ? E.tituloRapidoManana : dR <= 6 ? `Entrega ${cuandoRapido(oR)}` : E.tituloRapidoOtro,
			domicilio: E.tituloDomicilio, local: E.tituloLocal, punto: E.tituloPunto };
		// Íconos de Google (Material Symbols) servidos como SVG por el backend, del color del texto.
		const icono = (g) => ui("img", { src: `${BASE}/api/alto-envios/icono/${g}.svg?c=${String(E.colorTexto).replace("#", "")}`,
			alt: "", width: "20px", height: "20px", style: { width: "20px", height: "20px", flexShrink: 0 } });
		const items = [];
		for (const g of ["rapido", "domicilio", "local", "punto"]) {   // MiRuta arriba; sin MiRuta (cupo lleno) no aparece
			const todas = grupos[g];
			if (!todas.length) continue;
			const vista = [];
			const sumar = (x) => { if (x && !vista.includes(x)) vista.push(x); };
			if (g === "local") todas.forEach(sumar);
			else {
				sumar([...todas].sort(porPrecio)[0]);
				sumar(todas.filter((x) => x.d < 999).sort((a, b) => a.d - b.d || a.p - b.p)[0]);
				for (const prov of ["Zipnova", "Envío Nube"]) {
					if (!vista.some((x) => x.transp === prov)) sumar(todas.filter((x) => x.transp === prov).sort(porPrecio)[0]);
				}
				todas.filter((x) => x.transp === "Envío propio").forEach(sumar);
			}
			const elegidaX = todas.find((x) => clave(x.o) === sel);
			sumar(elegidaX);
			vista.sort(porPrecio);
			const resto = todas.filter((x) => !vista.includes(x)).sort(porPrecio);
			const ps = todas.map((x) => x.p), ds = todas.map((x) => x.d);
			const minP = Math.min(...ps), maxP = Math.max(...ps), minD = Math.min(...ds), maxD = Math.max(...ds);
			const eco = todas.length > 1 && minP < maxP ? [...todas].sort(porPrecio)[0] : null;
			const rap = todas.length > 1 && minD < maxD && minD < 999 ? [...todas].sort((a, b) => a.d - b.d || a.p - b.p)[0] : null;
			const sub = todas.every((x) => x.p === 0) ? "gratis" : (minP === 0 ? "con opción gratis" : `desde ${plata(minP)}`);
			const filas = (verMasCk[g] ? vista.concat(resto) : vista).map((x) => filaOpcion(x, x === elegidaX, g, x === eco, x === rap));
			if (resto.length) {
				// OJO: "grupo" va en las props para que el botón de cada grupo tenga su propio __internalId.
				filas.push(ui("button", { variant: "transparent", grupo: g, style: { padding: "2px 0 0 44px", textAlign: "left", textDecoration: "underline", color: "#333", fontSize: px(T * 12 / 14), ...(T0.fontFamily ? { fontFamily: T0.fontFamily } : {}) },
					onClick: () => { verMasCk[g] = !verMasCk[g]; grupoAbiertoCk = g; agrupado(nube.getState()); },
					children: verMasCk[g] ? "ver menos" : `ver ${resto.length} ${resto.length === 1 ? "opción más" : "opciones más"}` }));
			}
			items.push(ui("accordionItem", { value: g, onToggle: () => { grupoAbiertoCk = grupoAbiertoCk === g ? null : g; agrupado(nube.getState()); }, children: [
				ui("accordionHeader", { showIcon: false, style: { background: E.fondoTitulo, border: `1px solid ${E.colorBorde}`, borderRadius: px(E.radio) }, children: [
					ui("row", { alignItems: "center", gap: "8px", children: [
						icono(grupoAbiertoCk === g ? "abrir" : "derecha"),
						...(E.mostrarIconos ? [icono(g)] : []),
						ui("col", { gap: "1px", style: { flex: 1 }, children: [
							txt(titulos[g], { style: { ...T0, fontSize: px(T * 17 / 14), fontWeight: "600", color: E.colorTexto } }),
							...(grupoAbiertoCk === g ? [] : [txt(sub, { style: { ...T0, fontSize: px(T * 12 / 14), color: "#555" } })]),
						] }),
					] }),
				] }),
				ui("accordionContent", { children: [ui("col", { gap: "4px", children: filas })] }),
			] }));
		}
		nube.render("before_shipping_form", ui("col", { gap: "6px", padding: "4px", children: [
			...(E.pregunta ? [txt(E.pregunta, { style: { ...T0, color: E.colorTexto, fontSize: px(T * 20 / 14), fontWeight: "600", marginBottom: "6px" } })] : []),
			ui("accordionRoot", { ...(grupoAbiertoCk ? { defaultValue: grupoAbiertoCk } : {}), children: items }),
		] }));
	}

	function elegir(lista) {
		if (!lista.length) return {};
		const barata = [...lista].sort(
			(a, b) => a.price - b.price || (fecha(a.max_delivery_date) || 0) - (fecha(b.max_delivery_date) || 0),
		)[0];
		const conFecha = lista.filter((o) => !Number.isNaN(fecha(o.max_delivery_date)));
		const rapida = conFecha.sort(
			(a, b) => fecha(a.max_delivery_date) - fecha(b.max_delivery_date) || a.price - b.price,
		)[0];
		return { barata, rapida };
	}

	// Foto de las opciones cotizadas (sin datos personales: CP, ids, precios y fechas) para el filtro del checkout.
	function foto(st, opciones) {
		const firma = opciones.map((o) => `${o.id}:${o.price}`).join(",");
		if (firma === fotoEnviada) return;
		fotoEnviada = firma;
		const cuerpo = {
			store_id: st.store?.id,
			cart_id: st.cart?.id,
			zipcode: st.cart?.shipping_address?.zipcode || st.customer?.shipping_address?.zipcode || null,
			// productos y cantidades: el servicio reconoce otro carrito igual al mismo CP
			items: (st.cart?.items || []).map((i) => ({ variant_id: i.variant_id, quantity: i.quantity })),
			opciones: opciones.map((o) => ({
				id: o.id, name: o.name, original_name: o.original_name, code: o.code, type: o.type, method: o.method,
				app_id: o.app_id, price: o.price, min_delivery_date: o.min_delivery_date, max_delivery_date: o.max_delivery_date,
				min_days: o.smart_date?.min_days, max_days: o.smart_date?.max_days,
			})),
		};
		try {
			// text/plain: sin preflight de CORS
			fetch(`${BASE}/api/alto-envios/foto`, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(cuerpo) }).catch(() => {});
		} catch (_) {}
	}

	function evaluar() {
		try {
			const st = nube.getState();
			const opciones = (st.shipping?.options || []).filter((o) => o);
			if (!opciones.length) return;
			foto(st, opciones);
			pedirOcultos(st);
			controlarElegida(st, opciones);   // corre aunque los desplegables estén apagados
			if (!habilitado) return;
			// hidden de TiendaNube = plegada en "ver más", no oculta; los locales de la regla sí se sacan
			const visibles = opciones.filter((o) => !prohibida(o));
			const labels = {};
			const nombreDe = (o) => nombreCompleto(o) || o.name;
			// OJO (probado 27/10/2026): el checkout NO aplica custom_labels a las opciones type "pickup"; se mandan igual.
			for (const o of visibles) { const n = nombreCompleto(o); if (n) labels[clave(o)] = n; }
			for (const tipo of ["ship", "pickup"]) {
				const grupo = visibles.filter((o) => (tipo === "pickup" ? o.type === "pickup" : o.type !== "pickup"));
				if (grupo.length < 2) continue;
				const { barata, rapida } = elegir(grupo);
				if (barata) labels[clave(barata)] = `⭐ La más barata · ${nombreDe(barata)}`;
				if (rapida) {
					labels[clave(rapida)] = rapida === barata
						? `⭐ La más barata y la más rápida · ${nombreDe(rapida)}`
						: `⚡ La más rápida · ${nombreDe(rapida)}`;
				}
			}
			agrupado(st);
			const firma = JSON.stringify(labels) + "|" + visibles.map((o) => o.id).join(",");
			if (firma !== ultimaFirma) {
				ultimaFirma = firma;
				if (Object.keys(labels).length) nube.send("shipping:update:label", () => ({ shipping: { custom_labels: labels } }));
			}
			// Preselección: solo si el cliente no tiene una opción válida elegida (si eligió en el carrito, se respeta).
			// Al cambiar el CP, Zipnova renumera y cambian precios: si la elegida la había elegido el script (no el
			// cliente), se vuelve a elegir la más barata.
			const sel = st.shipping?.selected;
			const selValida = !!sel && opciones.some((o) => clave(o) === String(sel));
			const esNuestra = !!sel && String(sel) === seleccionPropia;
			const firmaOps = opciones.map((o) => `${clave(o)}:${o.price}:${o.name}`).sort().join(",");
			if ((!selValida || esNuestra) && preseleccionado !== firmaOps) {
				const { barata } = elegir(visibles.filter((o) => o.type !== "pickup"));
				if (barata) {
					preseleccionado = firmaOps;
					if (clave(barata) !== String(sel)) {
						seleccionPropia = clave(barata);
						nube.send("shipping:select", () => ({ shipping: { selected: clave(barata) } }));
					}
				}
			}
		} catch (e) {
			console.warn("[GlowLab Envíos] ", e);
		}
	}

	nube.on("checkout:ready", evaluar);
	nube.on("shipping:update", evaluar);
	nube.on("shipping:select:success", evaluar);
	evaluar();   // la foto sale aunque la config todavía no llegó

	fetch(`${BASE}/api/alto-envios/config?storeId=${storeId}`)
		.then((r) => (r.ok ? r.json() : null))
		.then((c) => {
			habilitado = !!(c && c.enabled);
			if (c && c.estilo && typeof c.estilo === "object") E = { ...E, ...c.estilo };
			if (habilitado) evaluar();
		})
		.catch(() => {});
}
