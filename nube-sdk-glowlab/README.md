# GlowLab · los dos scripts NubeSDK

| Archivo a subir | Ubicación en el Portal | Qué trae |
| --- | --- | --- |
| `dist/glowlab-storefront.js` | Tienda (store), con "Usa NubeSDK" | Todos los módulos de la tienda |
| `dist/glowlab-checkout.js` | Checkout, con "Usa NubeSDK" | Envíos agrupados + Aviso de transferencia + Factura A (solo Alto Rancho) |

`npm install` · `npm run build` · `npm test` (simula la tienda con todos los módulos prendidos).

## Cómo funciona

- El script pide `GET /api/sdk/storefront?store=X` (`functions/nube-sdk.js`) y recibe la config pública de los módulos
  prendidos. Un cambio en el panel no requiere volver a subir nada; tarda hasta unos minutos (Style, hasta 10).
- Un módulo = una función en `src/storefront/`, registrada en `src/storefront.js`. Nunca llamar a `nube.render`
  directo: `host.slot()` / `host.grid()` juntan lo que varios módulos ponen en el mismo lugar.
- Animaciones: escribir `@keyframes` en el css de `lib/ui.js`; ahí se pasan por el helper del SDK, que borra los
  escritos a mano.

## Qué tiendas lo usan

Variable `NUBE_SDK_STORES` en Railway: sin definir = solo la demo (6854698); lista separada por comas; `*` = todas.
En esas tiendas los scripts viejos ya migrados responden vacío, así nada sale dos veces.

El checkout usa otra: `NUBE_SDK_CHECKOUT_STORES` (sin definir = apagado en todas).

## No borrar los scripts viejos

Tiendanube pide tener el viejo y el nuevo configurados a la vez mientras dura la re-homologación. Además, siguen
siendo necesarios para lo que NubeSDK no permite o no está portado:

- `style-widget`: menú principal, textos sobre los banners del tema, modo claro/oscuro, cambio de tema, buscador de
  Style, scroll reveal, cursor, título de pestaña.
- Grupos de Variantes (#10101): Combos y Lista de regalos.
- Envíos en el carrito (#12611).

## Checkout: orden para no duplicar

`glowlab-checkout.js` reemplaza a Envíos (#12612) y Aviso de transferencia (#12631). Si los dos quedan activos en
Alto Rancho, los bloques salen duplicados. Por eso el nuevo no dibuja nada hasta poner `NUBE_SDK_CHECKOUT_STORES=2547699` en Railway: hacerlo en el
mismo momento en que se sacan esos dos.
