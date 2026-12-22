"use strict";

// "IPs permitidas" de Tiendanube (Portal > app 23137). Cada respuesta de la API
// trae X-Ip-Allowlist: allowed | would-block | blocked cuando la lista tiene al
// menos una entrada. Se anota la primera vez de cada combinacion estado+IP (y
// despues una vez por hora si no es "allowed") para saber si alguna llamada
// nuestra sale por una IP que no esta en la lista. Solo observa: no cambia nada.

const API_HOSTS = new Set(["api.tiendanube.com", "api.nuvemshop.com.br"]);
const REPEAT_MS = 60 * 60 * 1000;

function hostOf(input) {
  try {
    return new URL(typeof input === "string" ? input : input.url || String(input)).hostname;
  } catch {
    return "";
  }
}

function monitorFetch(realFetch, { warn = console.warn, now = Date.now } = {}) {
  const seen = new Map();
  return async function fetchWithIpMonitor(input, init) {
    const res = await realFetch(input, init);
    try {
      const status = API_HOSTS.has(hostOf(input)) && res.headers.get("x-ip-allowlist");
      if (status) {
        const key = `${status} ${res.headers.get("x-ip-allowlist-client-ip") || "ip-desconocida"}`;
        const last = seen.get(key);
        if (last === undefined || (status !== "allowed" && now() - last >= REPEAT_MS)) {
          seen.set(key, now());
          warn(`[ip-allowlist] ${key}`);
        }
      }
    } catch { /* observar nunca puede romper una llamada */ }
    return res;
  };
}

module.exports = { monitorFetch };
