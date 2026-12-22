/**
 * Gosha Core bridge — wires the Rust wasm module into GoshaData.
 * If anything fails (old WebView without BigInt, decode error), the app
 * silently keeps the pure-JS implementations from data.js.
 */
(function () {
  const b64 = window.GOSHA_CORE_WASM_B64 || "";
  const D = window.GoshaData;
  if (!b64 || !D || typeof BigInt !== "function") {
    if (window.GoshaCore !== undefined) return;
    window.GoshaCore = { active: false, reason: !b64 ? "no wasm payload" : "no BigInt" };
    return;
  }

  let mem = null;
  let exp = null;

  function b64ToBytes(b) {
    const clean = b.replace(/\s+/g, "");
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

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
    if (!ptr) throw new Error("core returned null");
    const bytes = new Uint8Array(mem.buffer, ptr, len);
    const s = new TextDecoder().decode(bytes);
    try {
      exp.gosha_free(ptr, len);
    } catch (e) {}
    return s;
  }

  function call1(fn, a) {
    const [p, l] = allocStr(a);
    return readPacked(exp[fn](p, l));
  }
  function call2(fn, a, b) {
    const [pa, la] = allocStr(a);
    const [pb, lb] = allocStr(b);
    return readPacked(exp[fn](pa, la, pb, lb));
  }

  function dateToKey(d) {
    if (d instanceof Date) {
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return d.getFullYear() + "-" + m + "-" + day;
    }
    return String(d || "");
  }

  function keyToDate(key) {
    const parts = String(key).split("-");
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  function patch() {
    // getMonday: accepts Date or key, must return a Date (callers pass it to toDateKey)
    D.getMonday = function (dateOrKey) {
      const key = dateToKey(dateOrKey);
      return keyToDate(call1("gosha_monday", key));
    };
    D.addDays = function (dateKey, n) {
      const [p, l] = allocStr(String(dateKey || ""));
      return readPacked(exp.gosha_add_days(p, l, Number(n) | 0));
    };
    D.getWeekDates = function (weekStartKey) {
      return JSON.parse(call1("gosha_week_dates", String(weekStartKey || "")));
    };
    D.mergeStates = function (local, remote) {
      return JSON.parse(call2("gosha_merge_states", JSON.stringify(local), JSON.stringify(remote)));
    };
    D.coreStats = function (entries, weekStart) {
      try {
        return JSON.parse(call2("gosha_week_stats", JSON.stringify(entries || []), String(weekStart)));
      } catch (e) {
        return null;
      }
    };
    D.corePairCode = function (prefix) {
      const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
      const [p, l] = allocStr(String(prefix || ""));
      return readPacked(exp.gosha_pair_code(p, l, seed));
    };
  }

  try {
    const bytes = b64ToBytes(b64);
    WebAssembly.instantiate(bytes, {}).then((res) => {
      mem = res.instance.exports.memory;
      exp = res.instance.exports;
      patch();
      window.GoshaCore = { active: true, version: exp.gosha_version() };
    }).catch((e) => {
      window.GoshaCore = { active: false, reason: String(e && e.message || e) };
    });
  } catch (e) {
    window.GoshaCore = { active: false, reason: String(e && e.message || e) };
  }
})();
