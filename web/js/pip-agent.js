/**
 * Gosha Points — Pip Agent (Freedive companion)
 * Parent-gated launch of Freedive Control (https://github.com/LarryWg/freedive).
 * MIT art: src/assistant/res/drawable-nodpi/pip_*.webp
 *
 * This does NOT embed the 103 MB Accessibility agent inside the WebView APK.
 * Parent installs Freedive Control separately. We detect, launch, copy the
 * current task to the clipboard, log minutes, and try to keep Agent mode
 * from becoming an unsupervised phone remote.
 */
(function () {
  const CFG_KEY = "gosha_pip_agent_v1";
  const PKGS = ["dev.freedive.control", "dev.freedive.assistant", "dev.freedive"];

  function loadConfig() {
    const defaults = {
      enabled: false,
      packageName: "dev.freedive.control",
      dailyMinutes: 20,
      copyTask: true,
      allowlist: "dev.freedive.control",
      updatedAt: 0
    };
    try {
      const raw = localStorage.getItem(CFG_KEY);
      return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
    } catch {
      return defaults;
    }
  }

  function saveConfig(cfg) {
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify({ ...cfg, updatedAt: Date.now() }));
    } catch {}
  }

  function native() {
    return window.GoshaNative || null;
  }

  function installedPkg(preferred) {
    const n = native();
    const order = [preferred, ...PKGS].filter(Boolean);
    for (const p of order) {
      if (n && typeof n.isAppInstalled === "function") {
        try {
          if (n.isAppInstalled(p)) return p;
        } catch {}
      }
    }
    return "";
  }

  function isInstalled(cfg) {
    return !!installedPkg((cfg || loadConfig()).packageName);
  }

  function launch(cfg, taskText) {
    const c = cfg || loadConfig();
    const pkg = installedPkg(c) || c.packageName;
    const n = native();
    if (c.copyTask && taskText && navigator.clipboard) {
      navigator.clipboard.writeText(taskText).catch(() => {});
    }
    if (n && typeof n.launchApp === "function") {
      try {
        const ok = n.launchApp(pkg);
        if (ok) return { ok: true, pkg };
      } catch {}
    }
    // Fallback: try the Play Store / browser so the parent can install.
    const url = "https://github.com/LarryWg/freedive/releases/latest";
    if (n && typeof n.openExternalUrl === "function") n.openExternalUrl(url);
    else window.open(url, "_blank");
    return { ok: false, pkg, openedStore: true };
  }

  function todayKey() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
  }

  function minutesToday(data) {
    const key = todayKey();
    const u = ((data || {}).pipUsage || {})[key] || {};
    return Number(u.minutes || 0);
  }

  function bumpMinutes(state, minutes) {
    const key = todayKey();
    if (!state.data.pipUsage) state.data.pipUsage = {};
    const u = state.data.pipUsage[key] || { minutes: 0, updatedAt: 0 };
    u.minutes = Number(u.minutes || 0) + Number(minutes || 0);
    u.updatedAt = Date.now();
    state.data.pipUsage[key] = u;
    state.data.updatedAt = Date.now();
    if (state.S) state.S.saveData(state.data);
    else if (window.GoshaStorage) window.GoshaStorage.saveData(state.data);
  }

  function remainingToday(data, cfg) {
    const c = cfg || loadConfig();
    const limit = Number(c.dailyMinutes || 0);
    if (!limit) return Infinity;
    return Math.max(0, limit - minutesToday(data));
  }

  function canKidUse(data, cfg) {
    const c = cfg || loadConfig();
    if (!c.enabled) return { ok: false, reason: "off" };
    if (!isInstalled(c)) return { ok: false, reason: "not_installed" };
    if (remainingToday(data, c) <= 0) return { ok: false, reason: "limit" };
    return { ok: true };
  }

  function mascot(stateName, size) {
    const s = size || 72;
    const map = {
      idle: "pip_blink.webp",
      listening: "pip_listening.webp",
      thinking: "pip_thinking.webp",
      working: "pip_working.webp",
      done: "pip_done.webp",
      error: "pip_error.webp",
      paused: "pip_paused.webp"
    };
    const file = map[stateName] || map.idle;
    return `<img class="pip-mascot" src="img/pip/${file}" alt="Pip" style="width:${s}px;height:${s}px;" draggable="false" />`;
  }

  function settingsSection(ctx) {
    const { t, esc } = ctx;
    const cfg = loadConfig();
    const installed = isInstalled(cfg);
    const html = `
      <section class="card" id="pipSettingsCard">
        <div class="card-header">
          <div>
            <h2 class="card-title">🐧 ${esc(t("pipTitle"))}</h2>
            <p class="card-sub">${esc(t("pipSub"))}</p>
          </div>
          <label style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:12px;">
            <input type="checkbox" id="pipEnabled" ${cfg.enabled ? "checked" : ""} />
            ${cfg.enabled ? "ON" : "OFF"}
          </label>
        </div>
        <div class="ai-prov-row" style="margin-bottom:10px;">
          <div class="ai-prov-ico">${mascot("idle", 36)}</div>
          <div class="ai-prov-body">
            <div class="ai-prov-name">${esc(t("pipFreediveControl"))}</div>
            <div class="ai-prov-meta">
              <span class="tag ${installed ? "tag-ok" : "tag-warn"}">${installed ? esc(t("pipInstalled")) : esc(t("pipNotInstalled"))}</span>
            </div>
          </div>
        </div>
        <p class="card-sub" style="margin:0 0 10px;">⚠️ ${esc(t("pipWarning"))}</p>
        <div class="form-grid">
          <div class="field">
            <label>${esc(t("pipPkg"))}</label>
            <input id="pipPkg" class="input" value="${esc(cfg.packageName)}" placeholder="dev.freedive.control" />
          </div>
          <div class="form-grid two-col">
            <div class="field">
              <label>${esc(t("pipDailyMin"))}</label>
              <input id="pipMin" type="number" min="0" max="180" class="input" value="${esc(cfg.dailyMinutes ?? 20)}" />
            </div>
            <div class="field">
              <label>${esc(t("pipAllowlist"))}</label>
              <input id="pipAllow" class="input" value="${esc(cfg.allowlist || "")}" placeholder="dev.freedive.control" />
            </div>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:13px;">
            <input type="checkbox" id="pipCopy" ${cfg.copyTask ? "checked" : ""} />
            ${esc(t("pipCopyTask"))}
          </label>
          <div class="btn-row" style="flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" id="pipSave">${esc(t("save"))}</button>
            <button type="button" class="btn btn-soft" id="pipDl">⬇ ${esc(t("pipDownload"))}</button>
            <button type="button" class="btn btn-soft" id="pipTest">${esc(t("pipLaunchTest"))}</button>
          </div>
          <p class="card-sub">🔒 ${esc(t("pipKeysNote"))}</p>
          <p class="card-sub">${esc(t("pipHowKid"))}</p>
        </div>
      </section>
    `;

    function bind(container, refresh) {
      const save = container.querySelector("#pipSave");
      if (save) {
        save.onclick = () => {
          if (ctx.requireUnlocked) {
            ctx.requireUnlocked(() => {
              saveConfig({
                ...loadConfig(),
                enabled: !!container.querySelector("#pipEnabled")?.checked,
                packageName: container.querySelector("#pipPkg")?.value.trim() || "dev.freedive.control",
                dailyMinutes: Number(container.querySelector("#pipMin")?.value || 20),
                allowlist: container.querySelector("#pipAllow")?.value.trim() || "",
                copyTask: !!container.querySelector("#pipCopy")?.checked
              });
              ctx.showToast(t("aiCfgSaved"), "success");
              if (refresh) refresh();
            });
          }
        };
      }
      const dl = container.querySelector("#pipDl");
      if (dl) {
        dl.onclick = () => {
          const url = "https://github.com/LarryWg/freedive/releases/latest";
          const n = native();
          if (n && n.openExternalUrl) n.openExternalUrl(url);
          else window.open(url, "_blank");
        };
      }
      const test = container.querySelector("#pipTest");
      if (test) {
        test.onclick = () => {
          const c = loadConfig();
          if (!isInstalled(c)) {
            ctx.showToast(t("pipNotInstalled"), "error");
            return;
          }
          launch(c, "Pip test from Gosha Points");
          ctx.showToast(t("pipLaunched"), "success");
        };
      }
      const en = container.querySelector("#pipEnabled");
      if (en) {
        en.onchange = () => {
          if (en.checked && ctx.requireUnlocked) {
            en.checked = false;
            ctx.requireUnlocked(() => {
              en.checked = true;
              saveConfig({ ...loadConfig(), enabled: true });
            });
          }
        };
      }
    }

    return { html, bind };
  }

  window.GoshaPipAgent = {
    id: "pip-agent",
    name: "Pip Agent (Freedive)",
    version: "1.0.0",
    PKGS,
    loadConfig,
    saveConfig,
    isInstalled,
    installedPkg,
    launch,
    canKidUse,
    remainingToday,
    minutesToday,
    bumpMinutes,
    mascot,
    settingsSection
  };
})();
