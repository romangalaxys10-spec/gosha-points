(function () {
  const PLUGIN_KEY = "gosha_telegram_plugin_v1";

  function loadConfig() {
    const defaults = {
      enabled: false,
      botToken: "",
      chatId: "",
      momUsername: "",
      dadUsername: "",
      kidUsername: "",
      notifyEvents: true
    };
    try {
      const raw = localStorage.getItem(PLUGIN_KEY);
      return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
    } catch {
      return defaults;
    }
  }

  function saveConfig(cfg) {
    try {
      localStorage.setItem(PLUGIN_KEY, JSON.stringify(cfg));
    } catch {}
  }

  function isReady(cfg) {
    const c = cfg || loadConfig();
    return !!(c.enabled && (c.botToken || "").trim() && (c.chatId || "").trim());
  }

  function cleanUser(u) {
    return String(u || "").trim().replace(/^@+/, "").replace(/[^a-zA-Z0-9_]/g, "");
  }

  function openDeepLink(username, mode) {
    const u = cleanUser(username);
    if (!u) return false;
    // Telegram deep link opens official Telegram app (or web fallback)
    const tgUrl = `tg://resolve?domain=${encodeURIComponent(u)}`;
    const webUrl = `https://t.me/${encodeURIComponent(u)}`;
    if (window.GoshaNative && typeof window.GoshaNative.openExternalUrl === "function") {
      const ok = window.GoshaNative.openExternalUrl(mode === "web" ? webUrl : tgUrl);
      if (ok) return true;
    }
    window.open(webUrl, "_blank");
    return true;
  }

  async function sendMessage(text, customCfg) {
    const cfg = customCfg || loadConfig();
    if (!cfg.botToken || !cfg.chatId) {
      throw new Error("Missing Telegram Bot Token or Chat ID");
    }
    const url = `https://api.telegram.org/bot${cfg.botToken.trim()}/sendMessage`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: String(cfg.chatId).trim(),
        text: String(text || ""),
        disable_web_page_preview: true
      })
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`Telegram API ${res.status}: ${txt.slice(0, 120)}`);
    }
    return res.json();
  }

  async function sendDocument(file, caption, customCfg) {
    const cfg = customCfg || loadConfig();
    if (!cfg.botToken || !cfg.chatId) {
      throw new Error("Missing Telegram Bot Token or Chat ID");
    }
    const url = `https://api.telegram.org/bot${cfg.botToken.trim()}/sendDocument`;
    const fd = new FormData();
    fd.append("chat_id", String(cfg.chatId).trim());
    fd.append("document", file);
    if (caption) fd.append("caption", caption);
    const res = await fetch(url, { method: "POST", body: fd });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`Telegram file upload ${res.status}: ${txt.slice(0, 120)}`);
    }
    return res.json();
  }

  async function notify(eventText) {
    const cfg = loadConfig();
    if (!isReady(cfg) || !cfg.notifyEvents) return { skipped: true };
    try {
      await sendMessage(eventText, cfg);
      return { ok: true };
    } catch (e) {
      console.warn("Telegram plugin notify failed:", e);
      return { ok: false, error: e.message };
    }
  }

  window.GoshaTelegramPlugin = {
    id: "telegram-core-plugin",
    name: "Telegram Core Plugin",
    version: "1.0.0",
    loadConfig,
    saveConfig,
    isReady,
    cleanUser,
    openDeepLink,
    sendMessage,
    sendDocument,
    notify
  };
})();
