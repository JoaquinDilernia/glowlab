/* GlowLab · Storefront unico en NubeSDK.
   Una sola descarga trae la config de todos los modulos (GET /api/sdk/storefront); aca se prende cada uno.
   Un modulo que falla no corta a los demas. */
import { createHost } from "./lib/host.js";
import { getJson } from "./lib/util.js";
import { announcement, countdown, mlBar, topHeader } from "./storefront/bars.js";
import { badges, comingSoon, flashSale, priceFinancing, promoTags, variantGroups } from "./storefront/grid.js";
import { backToTop, popups, spinWheel, whatsapp } from "./storefront/overlays.js";
import { localStock, techSheet } from "./storefront/product.js";
import { search } from "./storefront/search.js";
import { banner, blocks, categoryCarousel, shopTheLook } from "./storefront/sections.js";

const MODULES = {
	topHeader,
	topBar: (host, c) => announcement(host, c, "topBar"),
	secondBar: (host, c) => announcement(host, c, "secondBar"),
	countdowns: countdown,
	banner: (host, c) => { if (c.banner) banner(host, c.banner); if (c.bar) mlBar(host, c.bar); },
	whatsapp, backToTop, popups, spinWheel, badges, promoTags, priceFinancing,
	variantGroups: (host, c, all) => variantGroups(host, c, all, { getJson }),
	comingSoon, flashSale, search, categoryCarousel, shopTheLook, blocks, localStock, techSheet,
};

export function App(nube) {
	const storeId = String(nube.getState().store?.id ?? "");
	if (!storeId) return;
	return getJson(`/api/sdk/storefront?store=${storeId}`).then(({ modules = {} }) => {
		if (!Object.keys(modules).length) return;
		const host = createHost(nube, storeId);
		return Promise.all(Object.entries(modules).map(async ([name, config]) => {
			try {
				await MODULES[name]?.(host, config, modules);
			} catch (e) {
				console.error(`[GlowLab] ${name}`, e);
			}
		}));
	}).catch((e) => console.error("[GlowLab]", e));
}
