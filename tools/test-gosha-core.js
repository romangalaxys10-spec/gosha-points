/**
 * Differential test: Rust core (wasm) vs JS data.js implementations.
 * Run: node tools/test-gosha-core.js
 * Exit 0 = identical behavior.
 */
const fs = require("fs");
const path = require("path");

const web = path.join(__dirname, "..", "web", "js");
const wasmPath = path.join(__dirname, "..", "core", "target", "wasm32-unknown-unknown", "release", "gosha_core.wasm");

// Load JS reference
global.window = {};
require(path.join(web, "data.js"));
const JS = window.GoshaData;

(async () => {
  const bytes = fs.readFileSync(wasmPath);
  const res = await WebAssembly.instantiate(bytes, {});
  const exp = res.instance.exports;
  const mem = exp.memory;

  function allocStr(s) {
    const bytes = new TextEncoder().encode(s);
    const ptr = exp.gosha_alloc(bytes.length);
    if (!ptr) throw new Error("alloc failed");
    new Uint8Array(mem.buffer, ptr, bytes.length).set(bytes);
    return [ptr, bytes.length];
  }
  function readPacked(ret) {
    const big = typeof ret === "bigint" ? ret : BigInt(ret);
    const ptr = Number(big >> 32n) >>> 0;
    const len = Number(big & 0xffffffffn) >>> 0;
    const s = new TextDecoder().decode(new Uint8Array(mem.buffer, ptr, len));
    try { exp.gosha_free(ptr, len); } catch (e) {}
    return s;
  }
  const rustMonday = (k) => readPacked(exp.gosha_monday(...allocStr(k)));
  const rustAdd = (k, n) => {
    const [p, l] = allocStr(k);
    return readPacked(exp.gosha_add_days(p, l, n));
  };
  const rustWeek = (k) => JSON.parse(readPacked(exp.gosha_week_dates(...allocStr(k))));
  const rustMerge = (a, b) =>
    JSON.parse(readPacked(exp.gosha_merge_states(...allocStr(JSON.stringify(a)), ...allocStr(JSON.stringify(b)))));

  let pass = 0, fail = 0;
  function eq(name, a, b) {
    const sa = JSON.stringify(a);
    const sb = JSON.stringify(b);
    if (sa === sb) { pass++; console.log("  ok  " + name); }
    else { fail++; console.log("  FAIL " + name + "\n    rust: " + sa + "\n    js:   " + sb); }
  }

  console.log("== monday ==");
  for (const k of ["2026-12-22", "2026-12-21", "2026-12-27", "2026-12-28", "1970-01-01", "2024-02-29", "2000-01-01", "1999-12-31"]) {
    eq("monday " + k, rustMonday(k), JS.getMonday(new Date(k)).toISOString ? (() => {
      const d = JS.getMonday(new Date(k));
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${d.getFullYear()}-${m}-${day}`;
    })() : null);
  }

  console.log("== add_days ==");
  for (const [k, n] of [["2026-12-22", 7], ["2026-01-31", 1], ["2026-03-01", -1], ["2026-02-30", 0], ["2024-02-28", 1], ["2026-12-31", 1], ["2026-06-15", -30]]) {
    eq(`add ${k} ${n}`, rustAdd(k, n), JS.addDays(k, n));
  }

  console.log("== week_dates ==");
  for (const k of ["2026-12-22", "2026-12-28", "2027-01-04"]) {
    eq("week " + k, rustWeek(k), JS.getWeekDates(k));
  }

  console.log("== merge_states ==");
  // fixture modeled on real app data
  const mk = (over) => Object.assign({
    schemaVersion: 1,
    updatedAt: 1000,
    profile: { childName: { en: "Gosha", ru: "Гоша" }, weeklyTarget: 100, updatedAt: 10 },
    pairing: { motherCode: "M-AAAAAA", motherName: "Elena", motherUpdatedAt: 10, fatherCode: "", fatherName: "", fatherUpdatedAt: 0, fatherCanManage: true, sonCode: "S-CCCCCC", sonName: "Gosha", sonUpdatedAt: 10 },
    categories: [{ id: "behavior", icon: "😊", defaultPts: 5, name: { en: "Behavior", ru: "Поведение" }, updatedAt: 5 }],
    presets: [],
    goals: [{ id: "g1", title: { en: "Reach 100" }, target: 100, updatedAt: 3 }],
    tasks: [{ id: "t1", title: { en: "Bed" }, pts: 5, freq: "daily", updatedAt: 4 }],
    rewards: [{ id: "r1", title: { en: "30 min game" }, cost: 40, updatedAt: 2 }],
    goalChecks: { "g1__2026-12-21": { done: true, updatedAt: 5 } },
    taskCompletions: { "t1__d_2026-12-21": { done: true, updatedAt: 5 } },
    weekPlans: { "2026-12-21": { target: 120, days: {}, updatedAt: 7 } },
    entries: [
      { id: "e1", date: "2026-12-21", catId: "homework", pts: 10, note: "math", createdAt: 5, updatedAt: 5 },
      { id: "e2", date: "2026-12-21", catId: "home_help", pts: -5, note: "", createdAt: 6, updatedAt: 6 }
    ],
    redemptions: [{ id: "rd1", cost: 40, date: "2026-12-21", updatedAt: 6 }],
    messages: [{ id: "m1", text: "привет", senderRole: "kid", createdAt: 5, updatedAt: 5 }],
    requests: [{ id: "q1", status: "pending", pts: 10, createdAt: 7, updatedAt: 7 }],
    aiConfig: { enabled: true, kidDailyLimit: 40, updatedAt: 3 },
    aiProviders: [{ id: "p1", name: "DeepSeek", model: "deepseek-chat", updatedAt: 3 }],
    aiSessions: [{ id: "s1", mode: "homework", messages: [], updatedAt: 9 }],
    aiUsage: { "2026-12-21": { messages: 3, tokens: 900, updatedAt: 5 } },
    aiInsights: {},
    adhdLogs: [{ id: "a1", tool: "checkin", createdAt: 8, updatedAt: 8 }],
    adhdReports: {},
    pipUsage: { "2026-12-21": { minutes: 5, updatedAt: 6 } },
    aiKeyRing: { p1: "sk-test" }
  }, over);

  const local = mk({ updatedAt: 1000, entries: [{ id: "e1", date: "2026-12-21", catId: "homework", pts: 10, note: "local-note", createdAt: 5, updatedAt: 9 }] });
  const remote = mk({ updatedAt: 2000, entries: [{ id: "e1", date: "2026-12-21", catId: "homework", pts: 10, note: "remote-note", createdAt: 5, updatedAt: 8 }], aiConfig: { enabled: true, kidDailyLimit: 20, updatedAt: 50 } });
  const mergedLocalFirst = JS.mergeStates(JSON.parse(JSON.stringify(local)), JSON.parse(JSON.stringify(remote)));
  const mergedRust = rustMerge(local, remote);

  // structural compare of the whole merged object
  eq("merge.updatedAt", mergedRust.updatedAt, mergedLocalFirst.updatedAt);
  eq("merge.profile", mergedRust.profile, mergedLocalFirst.profile);
  eq("merge.pairing", mergedRust.pairing, mergedLocalFirst.pairing);
  for (const k of ["categories","presets","goals","tasks","rewards","goalChecks","taskCompletions","weekPlans","entries","redemptions","messages","requests","aiConfig","aiProviders","aiSessions","aiUsage","aiInsights","adhdLogs","adhdReports","pipUsage","aiKeyRing"]) {
    eq("merge." + k, mergedRust[k], mergedLocalFirst[k]);
  }

  // reverse direction (remote/local swapped) must also match
  const swappedJS = JS.mergeStates(JSON.parse(JSON.stringify(remote)), JSON.parse(JSON.stringify(local)));
  const swappedRust = rustMerge(remote, local);
  eq("merge-swapped.entries", swappedRust.entries, swappedJS.entries);
  eq("merge-swapped.pairing", swappedRust.pairing, swappedJS.pairing);

  // deletedAt tombstones survive merge
  const tomL = mk({ entries: [{ id: "e1", pts: 5, deletedAt: 50, updatedAt: 50 }] });
  const tomR = mk({ entries: [{ id: "e1", pts: 5, createdAt: 5, updatedAt: 5 }] });
  eq("merge.tombstone", rustMerge(tomL, tomR).entries, JS.mergeStates(JSON.parse(JSON.stringify(tomL)), JSON.parse(JSON.stringify(tomR))).entries);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error("HARNESS ERROR:", e);
  process.exit(2);
});
