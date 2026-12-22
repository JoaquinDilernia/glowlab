/* GlowLab · Checkout unico en NubeSDK.
   Envios agrupados y Aviso de transferencia se importan tal cual estan en produccion (no se reescriben): cada uno
   usa sus propios slots y se gatea solo por tienda.
   Antes de arrancar le pregunta al servidor (NUBE_SDK_CHECKOUT_STORES): mientras los scripts viejos #12612 y #12631
   sigan activos en la tienda, este no hace nada, para que ningun bloque salga dos veces. */
import { App as envios } from "../../nube-sdk-envios-checkout/src/main.js";
import { App as transferencia } from "../../nube-sdk-aviso-transferencia/src/main.js";
import { App as facturaA } from "./checkout/factura-a.js";

const API = "https://glowlab-production.up.railway.app";
const STORES = ["2547699"]; // solo Alto Rancho tiene modulos de checkout

export function App(nube) {
	const storeId = String(nube.getState().store?.id ?? "");
	if (!STORES.includes(storeId)) return;
	fetch(`${API}/api/sdk/checkout?store=${storeId}`)
		.then((r) => r.json())
		.then((gate) => {
			if (gate?.enabled !== true) return;
			for (const [name, start] of Object.entries({ envios, transferencia, facturaA })) {
				try {
					start(nube);
				} catch (e) {
					console.error(`[GlowLab checkout] ${name}`, e);
				}
			}
		})
		.catch((e) => console.error("[GlowLab checkout] sin respuesta del servidor", e));
}
