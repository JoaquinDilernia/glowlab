"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { monitorFetch } = require("./ip-allowlist-monitor");

const reply = (h) => ({ ok: true, headers: new Headers(h) });
const API = "https://api.tiendanube.com/v1/1/products";

test("anota una vez cada estado+IP y devuelve la misma respuesta", async () => {
  const logs = [];
  const res = reply({ "X-Ip-Allowlist": "allowed", "X-Ip-Allowlist-Client-Ip": "1.2.3.4" });
  const f = monitorFetch(async () => res, { warn: (m) => logs.push(m) });
  assert.equal(await f(API), res);
  await f(new URL(API));
  assert.deepEqual(logs, ["[ip-allowlist] allowed 1.2.3.4"]);
});

test("would-block se repite cada hora", async () => {
  const logs = [];
  let t = 0;
  const f = monitorFetch(async () => reply({ "X-Ip-Allowlist": "would-block" }), { warn: (m) => logs.push(m), now: () => t });
  await f(API); await f(API);
  t = 3600000;
  await f(API);
  assert.equal(logs.length, 2);
});

test("ignora otros hosts y respuestas sin header, y deja pasar los errores", async () => {
  const logs = [];
  const opts = { warn: (m) => logs.push(m) };
  await monitorFetch(async () => reply({ "X-Ip-Allowlist": "blocked" }), opts)("https://example.com/");
  await monitorFetch(async () => reply({}), opts)(API);
  await monitorFetch(async () => ({ ok: true }), opts)(API);
  await assert.rejects(monitorFetch(async () => { throw new Error("red"); }, opts)(API), /red/);
  assert.deepEqual(logs, []);
});
