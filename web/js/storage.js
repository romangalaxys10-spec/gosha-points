(function () {
  const DATA_KEY = "gosha_points_data_v1";
  const PREFS_KEY = "gosha_points_prefs_v1";
  const SYNC_KEY = "gosha_points_sync_v1"; // Stored locally only, never pushed to git repo!

  function hasNative() {
    return typeof window.GoshaNative === "object" && window.GoshaNative !== null;
  }

  function safeParse(raw) {
    if (!raw || typeof raw !== "string") return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function loadData() {
    // Prefer native Android file memory (gosha_data.json) if available
    let data = null;
    if (hasNative() && typeof window.GoshaNative.readData === "function") {
      try {
        data = safeParse(window.GoshaNative.readData());
      } catch (e) {
        console.warn("Native readData failed:", e);
      }
    }
    if (!data) {
      data = safeParse(localStorage.getItem(DATA_KEY));
    }
    if (!data) {
      data = window.GoshaData.createInitialState(true);
      saveData(data);
    }
    return data;
  }

  function saveData(data) {
    const json = JSON.stringify(data);
    try {
      localStorage.setItem(DATA_KEY, json);
    } catch (e) {
      console.warn("localStorage save failed:", e);
    }
    if (hasNative() && typeof window.GoshaNative.writeData === "function") {
      try {
        window.GoshaNative.writeData(json);
      } catch (e) {
        console.warn("Native writeData failed:", e);
      }
    }
  }

  function loadPrefs() {
    const defaults = {
      lang: (navigator.language || "en").toLowerCase().startsWith("ru") ? "ru" : "en",
      theme: "system",
      parentPin: "",
      pinLocked: false,
      role: "", // "" (first launch wizard) | "mom" | "kid" (device owner role)
      viewRole: "", // active view: "mom" | "kid" (mom can preview kid view!)
      myName: "",
      myPairCode: "",
      peerPairCode: "",
      calm: false // Orion-style Disable Animations
    };
    const saved = safeParse(localStorage.getItem(PREFS_KEY));
    return { ...defaults, ...(saved || {}) };
  }

  function savePrefs(prefs) {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch (e) {
      console.warn("savePrefs failed:", e);
    }
  }

  function loadSyncConfig() {
    const defaults = {
      provider: "github", // "github" | "gitlab"
      serverUrl: "https://api.github.com",
      repo: "",
      branch: "main",
      kidSlug: "gosha",
      filePath: "kids/gosha/data.json",
      token: "",
      intervalSec: 15,
      lastSyncedAt: 0,
      lastSha: ""
    };
    let saved = null;
    if (hasNative() && typeof window.GoshaNative.readSyncConfig === "function") {
      try {
        saved = safeParse(window.GoshaNative.readSyncConfig());
      } catch {}
    }
    if (!saved) {
      saved = safeParse(localStorage.getItem(SYNC_KEY));
    }
    return { ...defaults, ...(saved || {}) };
  }

  function saveSyncConfig(cfg) {
    const json = JSON.stringify(cfg);
    try {
      localStorage.setItem(SYNC_KEY, json);
    } catch {}
    if (hasNative() && typeof window.GoshaNative.writeSyncConfig === "function") {
      try {
        window.GoshaNative.writeSyncConfig(json);
      } catch {}
    }
  }

  function exportJsonFile(data, filename) {
    const json = JSON.stringify(data, null, 2);
    const name = filename || `gosha-points-backup-${window.GoshaData.toDateKey(new Date())}.json`;
    if (hasNative() && typeof window.GoshaNative.exportFile === "function") {
      try {
        const ok = window.GoshaNative.exportFile(name, json);
        if (ok) return true;
      } catch (e) {
        console.warn("Native exportFile failed:", e);
      }
    }
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 150);
    return true;
  }

  window.GoshaStorage = {
    hasNative,
    loadData,
    saveData,
    loadPrefs,
    savePrefs,
    loadSyncConfig,
    saveSyncConfig,
    exportJsonFile
  };
})();
