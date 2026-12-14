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
t("the removed recipes preview is gone: no \"recipes\" flag, unknown flags stay off", () => { Flags.init(""); assert.strictEqual(Flags.REGISTRY.recipes, undefined); Flags.setAdmin(true, "u1"); Flags.setMaster(true); assert.strictEqual(Flags.on("recipes"), false); assert.ok(!Flags.list().some((f) => f.name === "recipes")); });
t("the preview panel still lists badge-demo for an admin", () => { Flags.init(""); Flags.setAdmin(true, "u1"); Flags.setMaster(true); assert.ok(Flags.list().some((f) => f.name === "preview-badge-demo" && f.active)); });
t("NB-611: unifiedFeed is public (All): on for everyone, not listed as a preview any more", () => {
  Flags._reset(); Flags.init("");
  const f = Flags.REGISTRY.unifiedFeed; assert.ok(f && f.stage === "public" && f.ko === "All" && f.en === "All" && f.desc_ko && f.desc_en);
  assert.strictEqual(Flags.on("unifiedFeed"), true);
  Flags.setMaster(true); assert.strictEqual(Flags.on("unifiedFeed"), true);
  Flags.setAdmin(true, "u1"); assert.strictEqual(Flags.on("unifiedFeed"), true);
  assert.ok(!Flags.list().some((x) => x.name === "unifiedFeed"), "public flags are not in the preview panel");
  Flags.setFlag("unifiedFeed", false); assert.strictEqual(Flags.on("unifiedFeed"), true, "a public flag cannot be switched off");
  Flags._reset();
});
t("NB-611: newsFeed is public: on for everyone, not listed as a preview any more", () => {
  Flags.init("");
  const f = Flags.REGISTRY.newsFeed; assert.ok(f && f.stage === "public" && f.ko && f.en && f.desc_ko && f.desc_en);
  assert.strictEqual(Flags.on("newsFeed"), true);
  Flags.setMaster(true); assert.strictEqual(Flags.on("newsFeed"), true);
  Flags.setAdmin(true, "u1"); assert.strictEqual(Flags.on("newsFeed"), true);
  assert.ok(!Flags.list().some((x) => x.name === "newsFeed"), "public flags are not in the preview panel");
  Flags.setFlag("newsFeed", false); assert.strictEqual(Flags.on("newsFeed"), true, "a public flag cannot be switched off");
});
t("?preview=1 switches the master switch on (admins only); ?preview=0 still forces it off", () => {
  Flags.init("?preview=1"); assert.strictEqual(Flags.master(), true); assert.strictEqual(Flags.on("preview-badge-demo"), false, "not admin: still off");
  Flags.setAdmin(true, "u1"); assert.strictEqual(Flags.on("preview-badge-demo"), true);
  Flags.init("?preview=0"); assert.strictEqual(Flags.master(), false); assert.strictEqual(Flags.on("preview-badge-demo"), false);
  assert.strictEqual(Flags.on("newsFeed"), true, "public News stays on");
});
console.log("flags tests ok (" + n + ")");
