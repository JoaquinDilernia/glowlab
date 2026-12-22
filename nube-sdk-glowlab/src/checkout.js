/* GlowLab · Checkout unico en NubeSDK.
   Envios agrupados y Aviso de transferencia se importan tal cual estan en produccion (no se reescriben): cada uno
   usa sus propios slots y se gatea solo por tienda. */
import { App as envios } from "../../nube-sdk-envios-checkout/src/main.js";
import { App as transferencia } from "../../nube-sdk-aviso-transferencia/src/main.js";
import { App as facturaA } from "./checkout/factura-a.js";

export function App(nube) {
	for (const [name, start] of Object.entries({ envios, transferencia, facturaA })) {
		try {
			start(nube);
		} catch (e) {
			console.error(`[GlowLab checkout] ${name}`, e);
		}
	}
}
