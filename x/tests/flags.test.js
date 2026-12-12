// node x/tests/flags.test.js
const assert = require("assert");
const Flags = require("../flags.js");
let n = 0; const t = (name, fn) => { Flags._reset(); try { fn(); n++; } catch (e) { console.error("FAIL", name); throw e; } };

t("unknown flags are off", () => { Flags.init(""); assert.strictEqual(Flags.on("nope"), false); });
t("preview off for everyone by default", () => { Flags.init(""); assert.strictEqual(Flags.on("preview-badge-demo"), false); });
t("non-admin never gets preview, even with the master switch stored on", () => {
  Flags.init(""); Flags.setMaster(true);
  assert.strictEqual(Flags.isAdmin(), false);
  assert.strictEqual(Flags.on("preview-badge-demo"), false);
});
t("admin without the master switch: off", () => { Flags.init(""); Flags.setAdmin(true, "u1"); assert.strictEqual(Flags.on("preview-badge-demo"), false); });
t("admin + master: on; per-flag toggle turns it off", () => {
  Flags.init(""); Flags.setAdmin(true, "u1"); Flags.setMaster(true);
  assert.strictEqual(Flags.on("preview-badge-demo"), true);
  Flags.setFlag("preview-badge-demo", false);
  assert.strictEqual(Flags.on("preview-badge-demo"), false);
  Flags.setFlag("preview-badge-demo", true);
  assert.strictEqual(Flags.on("preview-badge-demo"), true);
});
t("sign-out drops admin and preview", () => {
  Flags.init(""); Flags.setAdmin(true, "u1"); Flags.setMaster(true);
  Flags.setAdmin(false);
  assert.strictEqual(Flags.isAdmin(), false); assert.strictEqual(Flags.on("preview-badge-demo"), false);
});
t("?preview=0 forces the master switch off", () => {
  Flags.init(""); Flags.setAdmin(true, "u1"); Flags.setMaster(true);
  Flags.init("?preview=0");
  assert.strictEqual(Flags.master(), false); assert.strictEqual(Flags.on("preview-badge-demo"), false);
});
t("public stage is on for everyone", () => {
  Flags.init(""); Flags.REGISTRY.__t = { stage: "public" };
  assert.strictEqual(Flags.on("__t"), true); delete Flags.REGISTRY.__t;
});
t("subscribers fire on change, unsubscribe works", () => {
  Flags.init(""); let c = 0; const off = Flags.subscribe(() => c++);
  Flags.setAdmin(true, "u1"); Flags.setMaster(true); Flags.setAdmin(true, "u1"); // last one is a no-op
  assert.strictEqual(c, 2); off(); Flags.setMaster(false); assert.strictEqual(c, 2);
});
t("list() only holds preview flags", () => { Flags.init(""); assert(Flags.list().every((f) => Flags.REGISTRY[f.name].stage === "preview")); });
t("papers is a public flag: always on, never in the preview panel", () => { Flags.init(""); assert.strictEqual(Flags.REGISTRY.papers.stage, "public"); assert.strictEqual(Flags.on("papers"), true); assert.ok(!Flags.list().some((f) => f.name === "papers")); });
t("recipes is a preview flag: off for everyone, on only for an admin with the master switch, listed in the preview panel", () => { Flags.init(""); assert.strictEqual(Flags.REGISTRY.recipes.stage, "preview"); assert.strictEqual(Flags.on("recipes"), false); Flags.setMaster(true); assert.strictEqual(Flags.on("recipes"), false); Flags.setAdmin(true, "u1"); assert.strictEqual(Flags.on("recipes"), true); assert.ok(Flags.list().some((f) => f.name === "recipes" && f.ko && f.en && f.desc_ko && f.desc_en)); Flags.setFlag("recipes", false); assert.strictEqual(Flags.on("recipes"), false); });
console.log("flags tests ok (" + n + ")");
