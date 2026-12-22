(function () {
  const I = window.GoshaI18N;
  const D = window.GoshaData;
  const S = window.GoshaStorage;

  const state = {
    data: S.loadData(),
    prefs: S.loadPrefs(),
    syncCfg: S.loadSyncConfig(),
    kidsList: [],
    tab: "today", // today | week | goals | chat | learn | history | settings
    weekStart: D.toDateKey(D.getMonday(new Date())),
    selectedDate: D.toDateKey(new Date()),
    historySearch: "",
    historyCat: "",
    historyType: "all",
    monFilter: "all",
    modalOpen: false
  };

  function effectiveSyncConfig() {
    return state.syncCfg;
  }

  const syncEngine = window.GoshaSync.createSyncEngine({
    getConfig: () => state.syncCfg,
    setConfig: (cfg) => {
      state.syncCfg.lastSyncedAt = cfg.lastSyncedAt || state.syncCfg.lastSyncedAt;
      state.syncCfg.lastSha = cfg.lastSha || state.syncCfg.lastSha;
      S.saveSyncConfig(state.syncCfg);
      if (state.tab === "settings") {
        const el = document.getElementById("lastSyncedLabel");
        if (el) el.textContent = formatLastSynced();
      }
    },
    getData: () => state.data,
    setData: (merged, opts) => {
      state.data = merged;
      S.saveData(merged);
      if (!opts || !opts.skipSync) syncEngine.schedulePush();
      if (!state.modalOpen && state.tab !== "settings") {
        renderChrome();
        render();
      }
    },
    onStatus: () => updateSyncPill(),
    onLog: (logs) => {
      const box = document.getElementById("syncLogBox");
      if (box) {
        box.innerHTML = logs.map((l) => `<div>${esc(l)}</div>`).join("");
      }
    }
  });

  function t(key) {
    return I.t(state.prefs.lang, key);
  }

  function pick(obj) {
    return I.pick(state.prefs.lang, obj);
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function activeCategories() {
    return (state.data.categories || []).filter((c) => !c.deletedAt);
  }

  function activePresets() {
    return (state.data.presets || []).filter((p) => !p.deletedAt);
  }

  function activeGoals() {
    return (state.data.goals || []).filter((g) => !g.deletedAt);
  }

  function activeTasks() {
    return (state.data.tasks || []).filter((tk) => !tk.deletedAt);
  }

  function taskCompletionKey(task, dateKey, weekStart) {
    if (task.freq === "once") return `${task.id}__once`;
    if (task.freq === "weekly") return `${task.id}__w_${weekStart}`;
    return `${task.id}__d_${dateKey}`;
  }

  function getTaskStatus(task, dateKey, weekStart) {
    const key = taskCompletionKey(task, dateKey, weekStart);
    const comp = state.data.taskCompletions?.[key];
    if (comp && comp.done) return "done";
    if (comp && comp.failed) return "failed";
    const pend = activeRequests().some((r) => r.status === "pending" && r.taskKey === key);
    if (pend) return "pending";
    return "todo";
  }

  function freqLabel(freq) {
    if (freq === "weekly") return t("freqWeekly");
    if (freq === "once") return t("freqOnce");
    return t("freqDaily");
  }

  function activeRewards() {
    return (state.data.rewards || []).filter((r) => !r.deletedAt);
  }

  function activeEntries() {
    return (state.data.entries || []).filter((e) => !e.deletedAt);
  }

  function activeRedemptions() {
    return (state.data.redemptions || []).filter((r) => !r.deletedAt);
  }

  function getCategory(id) {
    return (state.data.categories || []).find((c) => c.id === id) || {
      id: "other",
      icon: "⭐",
      color: "#3B5BDB",
      defaultPts: 5,
      name: { en: "Points", ru: "Баллы" }
    };
  }

  function childName() {
    return pick(state.data.profile?.childName) || (state.prefs.lang === "ru" ? "Гоша" : "Gosha");
  }

  function isDeviceMom() {
    return state.prefs.role === "mom" || !state.prefs.role;
  }

  function isDeviceDad() {
    return state.prefs.role === "dad";
  }

  function isDeviceParent() {
    return isDeviceMom() || isDeviceDad();
  }

  function dadCanManage() {
    return state.data.pairing?.fatherCanManage !== false;
  }

  function isKid() {
    return (state.prefs.viewRole || state.prefs.role) === "kid";
  }

  function isPreviewingKid() {
    return isDeviceParent() && isKid();
  }

  function momDisplayName() {
    if (state.prefs.role === "mom" && state.prefs.myName) return state.prefs.myName;
    if (state.data.pairing?.motherName) return state.data.pairing.motherName;
    return t("roleMom");
  }

  function dadDisplayName() {
    if (state.prefs.role === "dad" && state.prefs.myName) return state.prefs.myName;
    if (state.data.pairing?.fatherName) return state.data.pairing.fatherName;
    return t("roleDad");
  }

  function parentDisplayName() {
    return isDeviceDad() ? dadDisplayName() : momDisplayName();
  }

  function kidDisplayName() {
    if (state.prefs.role === "kid" && state.prefs.myName) return state.prefs.myName;
    if (state.data.pairing?.sonName) return state.data.pairing.sonName;
    return childName();
  }

  function activeRequests() {
    return (state.data.requests || []).filter((r) => !r.deletedAt);
  }

  function pendingRequests() {
    return activeRequests()
      .filter((r) => r.status === "pending")
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  function isLocked() {
    if (isKid()) return true;
    if (isDeviceDad() && !dadCanManage()) return true;
    return !!(state.prefs.parentPin && state.prefs.pinLocked);
  }

  function commitData() {
    state.data.updatedAt = Date.now();
    S.saveData(state.data);
    syncEngine.schedulePush();
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.prefs.theme || "system");
    document.documentElement.dataset.calm = state.prefs.calm ? "1" : "0";
  }

  function revealStagger(root) {
    if (!root) return;
    if (state.prefs.calm || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    Array.from(root.children).forEach((el, i) => {
      if (i > 8) return;
      el.classList.remove("reveal-in");
      void el.offsetWidth;
      el.style.setProperty("--ri", String(i));
      el.classList.add("reveal-in");
    });
  }

  function showToast(msg, type, undoFn) {
    const c = document.getElementById("toastContainer");
    const el = document.createElement("div");
    el.className = "toast" + (type ? ` ${type}` : "");
    el.innerHTML = esc(msg);
    if (undoFn) {
      el.style.pointerEvents = "auto";
      const btn = document.createElement("button");
      btn.textContent = " " + t("undo");
      btn.style.cssText = "margin-left:10px;text-decoration:underline;font-weight:900;color:#FFD43B;";
      btn.onclick = () => {
        undoFn();
        el.remove();
      };
      el.appendChild(btn);
    }
    c.appendChild(el);
    setTimeout(() => el.remove(), undoFn ? 4200 : 2400);
  }

  const ASMR = window.GoshaASMR;
  const TG = window.GoshaTelegramPlugin;

  function floatPop(text, isDown) {
    const el = document.createElement("div");
    el.className = "float-pop" + (isDown ? " soft-down" : "");
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 980);
  }

  function haptic() {
    try {
      if (navigator.vibrate) navigator.vibrate(12);
    } catch {}
  }

  function launchConfetti() {
    haptic();
    if (ASMR) ASMR.celebrate();
    const canvas = document.getElementById("confettiCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = (canvas.width = window.innerWidth);
    const h = (canvas.height = window.innerHeight);
    const colors = ["#3B5BDB", "#F59E0B", "#10B981", "#EC4899", "#FFD43B", "#5C7CFA"];
    const pieces = Array.from({ length: 65 }, () => ({
      x: w * 0.5 + (Math.random() - 0.5) * w * 0.5,
      y: h * 0.25,
      vx: (Math.random() - 0.5) * 9,
      vy: -Math.random() * 8 - 3,
      size: Math.random() * 7 + 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * 360,
      vr: (Math.random() - 0.5) * 14
    }));
    let frame = 0;
    function tick() {
      ctx.clearRect(0, 0, w, h);
      pieces.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.28;
        p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rot * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
        ctx.restore();
      });
      frame++;
      if (frame < 75) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, w, h);
    }
    requestAnimationFrame(tick);
  }

  // Modal helpers
  function openModal(title, bodyHtml, onMount) {
    state.modalOpen = true;
    const backdrop = document.getElementById("modalBackdrop");
    const card = document.getElementById("modalCard");
    card.innerHTML = `
      <div class="modal-handle" aria-hidden="true"></div>
      <div class="modal-header">
        <h2 class="modal-title">${esc(title)}</h2>
        <button class="modal-close" type="button" id="modalCloseBtn">×</button>
      </div>
      <div id="modalBody">${bodyHtml}</div>
    `;
    backdrop.classList.remove("hidden");
    card.querySelector("#modalCloseBtn").onclick = closeModal;
    backdrop.onclick = (ev) => {
      if (ev.target === backdrop) closeModal();
    };
    if (onMount) onMount(card);
  }

  function closeModal() {
    state.modalOpen = false;
    if (ASMR) ASMR.stopAmbience();
    document.getElementById("modalBackdrop").classList.add("hidden");
    document.getElementById("modalCard").innerHTML = "";
  }

  function confirmModal(message, onConfirm, danger) {
    openModal(
      childName(),
      `<p style="margin:0 0 18px;color:var(--text-2);font-weight:600;">${esc(message)}</p>
       <div class="btn-row" style="justify-content:flex-end;">
         <button type="button" class="btn btn-soft" id="cfmCancel">${esc(t("cancel"))}</button>
         <button type="button" class="btn ${danger ? "btn-danger" : "btn-primary"}" id="cfmOk">${esc(t("save") === "Save" ? "Confirm" : "Подтвердить")}</button>
       </div>`,
      (card) => {
        card.querySelector("#cfmCancel").onclick = closeModal;
        card.querySelector("#cfmOk").onclick = () => {
          closeModal();
          onConfirm();
        };
      }
    );
  }

  function requireUnlocked(cb) {
    if (!isLocked()) {
      cb();
      return;
    }
    if (isDeviceDad() && !dadCanManage() && !state.prefs.parentPin) {
      showToast(t("partnerMonitorOnly"), "error");
      return;
    }
    if (!state.prefs.parentPin) {
      showToast(t("parentLocked"), "error");
      return;
    }
    openPinModal(cb);
  }

  function openPinModal(onSuccess) {
    let entered = "";
    openModal(
      t("enterPin"),
      `<div style="text-align:center;">
         <div class="pin-dots" id="pinDots">
           <span class="pin-dot"></span><span class="pin-dot"></span><span class="pin-dot"></span><span class="pin-dot"></span>
         </div>
         <div class="pin-pad" id="pinPad">
           ${[1, 2, 3, 4, 5, 6, 7, 8, 9, "C", 0, "⌫"].map((k) => `<button type="button" class="pin-key" data-k="${k}">${k}</button>`).join("")}
         </div>
       </div>`,
      (card) => {
        const dots = card.querySelectorAll(".pin-dot");
        const paint = () => dots.forEach((d, i) => d.classList.toggle("filled", i < entered.length));
        card.querySelector("#pinPad").onclick = (ev) => {
          const btn = ev.target.closest(".pin-key");
          if (!btn) return;
          const k = btn.dataset.k;
          if (k === "C") entered = "";
          else if (k === "⌫") entered = entered.slice(0, -1);
          else if (entered.length < 4) entered += k;
          paint();
          if (entered.length === 4) {
            if (entered === state.prefs.parentPin) {
              state.prefs.pinLocked = false;
              S.savePrefs(state.prefs);
              closeModal();
              showToast(t("pinUnlocked"), "success");
              renderChrome();
              if (onSuccess) onSuccess();
              else render();
            } else {
              entered = "";
              paint();
              showToast(t("wrongPin"), "error");
            }
          }
        };
      }
    );
  }

  // Stats helpers
  function computeWeekStats(weekStart) {
    const dates = D.getWeekDates(weekStart);
    const dateSet = new Set(dates);
    const entries = activeEntries().filter((e) => dateSet.has(e.date));
    let total = 0, earned = 0, deducted = 0;
    const byCat = {};
    const byDay = {};
    dates.forEach((d) => (byDay[d] = 0));
    const activeDays = new Set();

    entries.forEach((e) => {
      const p = Number(e.pts || 0);
      total += p;
      if (p >= 0) earned += p;
      else deducted += Math.abs(p);
      byCat[e.catId] = (byCat[e.catId] || 0) + p;
      byDay[e.date] = (byDay[e.date] || 0) + p;
      activeDays.add(e.date);
    });

    return { dates, entries, total, earned, deducted, byCat, byDay, activeDays: activeDays.size };
  }

  function totalAvailableBalance() {
    const earnedAll = activeEntries().reduce((sum, e) => sum + Number(e.pts || 0), 0);
    const spentAll = activeRedemptions().reduce((sum, r) => sum + Number(r.cost || 0), 0);
    return Math.max(0, earnedAll - spentAll);
  }

  function computeGoalProgress(goal, weekStart, weekStats) {
    const target = Math.max(1, Number(goal.target || 1));
    let current = 0;
    if (goal.type === "points") {
      current = Math.max(0, weekStats.total);
    } else if (goal.type === "cat_points") {
      current = Math.max(0, weekStats.byCat[goal.catId] || 0);
    } else if (goal.type === "cat_days") {
      const days = new Set(
        weekStats.entries.filter((e) => e.catId === goal.catId && Number(e.pts) > 0).map((e) => e.date)
      );
      current = days.size;
    } else if (goal.type === "manual") {
      const ck = state.data.goalChecks?.[`${weekStart}__${goal.id}`];
      current = ck && ck.done ? target : 0;
    }
    const pct = Math.min(100, Math.round((current / target) * 100));
    return { current, target, pct, done: current >= target };
  }

  function formatDateShort(dateKey) {
    const d = D.parseDateKey(dateKey);
    const months = t("monthsShort");
    return `${d.getDate()} ${months[d.getMonth()]}`;
  }

  function formatWeekRange(weekStart) {
    const dates = D.getWeekDates(weekStart);
    return `${formatDateShort(dates[0])} – ${formatDateShort(dates[6])}`;
  }

  function formatLastSynced() {
    const ts = Number(state.syncCfg.lastSyncedAt || 0);
    if (!ts) return t("neverSynced");
    return `${t("lastSynced")}: ${new Date(ts).toLocaleString()}`;
  }

  function levelLabel(score, target) {
    const pct = target > 0 ? score / target : 0;
    if (pct >= 1) return { label: t("levelLegend"), emoji: "👑" };
    if (pct >= 0.7) return { label: t("levelChampion"), emoji: "🏆" };
    if (pct >= 0.35) return { label: t("levelExplorer"), emoji: "🚀" };
    return { label: t("levelStarter"), emoji: "🌱" };
  }

  // Entry actions
  function addPointEntry(catId, pts, dateKey, note) {
    requireUnlocked(() => {
      const prevStats = computeWeekStats(state.weekStart);
      const target = Number(state.data.profile?.weeklyTarget || 100);
      const now = Date.now();
      const entry = {
        id: D.uid("ent"),
        date: dateKey || state.selectedDate || D.toDateKey(new Date()),
        catId,
        pts: Number(pts),
        note: (note || "").trim(),
        by: parentDisplayName(),
        createdAt: now,
        updatedAt: now
      };
      state.data.entries.push(entry);
      commitData();

      const newStats = computeWeekStats(state.weekStart);
      if (prevStats.total < target && newStats.total >= target) {
        launchConfetti();
      } else if (ASMR) {
        pts >= 0 ? ASMR.sparkle() : ASMR.softDown();
      }
      floatPop(`${pts >= 0 ? "+" : ""}${pts} ${pts >= 0 ? "⭐" : ""}`, pts < 0);
      haptic();

      showToast(
        `${pts >= 0 ? "+" : ""}${pts} ${t("pts")} — ${pick(getCategory(catId).name)}`,
        pts >= 0 ? "success" : "error",
        () => {
          entry.deletedAt = Date.now();
          entry.updatedAt = Date.now();
          commitData();
          render();
        }
      );
      render();
    });
  }

  function deleteEntry(id) {
    requireUnlocked(() => {
      const entry = state.data.entries.find((e) => e.id === id);
      if (!entry) return;
      entry.deletedAt = Date.now();
      entry.updatedAt = Date.now();
      commitData();
      showToast(t("deleted"), "", () => {
        delete entry.deletedAt;
        entry.updatedAt = Date.now();
        commitData();
        render();
      });
      render();
    });
  }

  function openAddEntryModal(catId, initialPts, dateKey) {
    requireUnlocked(() => {
      const cats = activeCategories();
      const chosenCat = catId || (cats[0] && cats[0].id) || "behavior";
      let pts = initialPts !== undefined ? Number(initialPts) : Number(getCategory(chosenCat).defaultPts || 5);
      const dKey = dateKey || state.selectedDate || D.toDateKey(new Date());

      const reasons = t("penaltyReasons") || [];
      openModal(
        pts < 0 ? t("deductModalTitle") : t("addEntry"),
        `<form id="entryForm" class="form-grid">
          <div class="field">
            <label>${esc(t("category"))}</label>
            <select id="efCat" class="select">
              ${cats.map((c) => `<option value="${esc(c.id)}" ${c.id === chosenCat ? "selected" : ""}>${esc(c.icon)} ${esc(pick(c.name))}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label>${esc(t("points"))}</label>
            <div class="pt-stepper">
              <button type="button" class="pt-stepper-btn" id="ptMinus5">−5</button>
              <button type="button" class="pt-stepper-btn" id="ptMinus1">−</button>
              <div class="pt-stepper-val" id="ptVal">${pts > 0 ? "+" + pts : pts}</div>
              <button type="button" class="pt-stepper-btn" id="ptPlus1">+</button>
              <button type="button" class="pt-stepper-btn" id="ptPlus5">+5</button>
            </div>
          </div>
          <div class="field">
            <label>${esc(t("date"))}</label>
            <input id="efDate" type="date" class="input" value="${esc(dKey)}" />
          </div>
          ${
            pts < 0 && Array.isArray(reasons) && reasons.length
              ? `<div class="preset-row">${reasons.map((r) => `<button type="button" class="preset-chip neg" data-reason="${esc(r)}">${esc(r)}</button>`).join("")}</div>`
              : ""
          }
          <div class="field">
            <label>${esc(t("editEntry"))}</label>
            <textarea id="efNote" class="textarea" placeholder="${esc(t("notePlaceholder"))}"></textarea>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-soft" id="efCancel">${esc(t("cancel"))}</button>
            <button type="submit" class="btn ${pts < 0 ? "btn-danger" : "btn-primary"}">${esc(pts < 0 ? t("saveDeduction") : t("save"))}</button>
          </div>
        </form>`,
        (card) => {
          const valEl = card.querySelector("#ptVal");
          const updateVal = () => {
            valEl.textContent = pts > 0 ? "+" + pts : String(pts);
            valEl.style.color = pts >= 0 ? "var(--success)" : "var(--danger)";
          };
          updateVal();
          card.querySelectorAll("[data-reason]").forEach((btn) => {
            btn.onclick = () => {
              if (ASMR) ASMR.pop();
              card.querySelector("#efNote").value = btn.dataset.reason;
            };
          });
          card.querySelector("#ptMinus5").onclick = () => { pts -= 5; updateVal(); };
          card.querySelector("#ptMinus1").onclick = () => { pts -= 1; updateVal(); };
          card.querySelector("#ptPlus1").onclick = () => { pts += 1; updateVal(); };
          card.querySelector("#ptPlus5").onclick = () => { pts += 5; updateVal(); };
          card.querySelector("#efCancel").onclick = closeModal;
          card.querySelector("#entryForm").onsubmit = (ev) => {
            ev.preventDefault();
            if (pts === 0) return;
            const c = card.querySelector("#efCat").value;
            const dt = card.querySelector("#efDate").value || dKey;
            const note = card.querySelector("#efNote").value;
            closeModal();
            addPointEntry(c, pts, dt, note);
          };
        }
      );
    });
  }

  // Render Chrome (Nav, Header, Sync Pill)
  function updateSyncPill() {
    const pill = document.getElementById("syncPill");
    const txt = document.getElementById("syncPillText");
    if (!pill || !txt) return;
    const s = syncEngine.getStatus();
    pill.className = `sync-pill status-${s}`;
    const map = {
      local: t("syncLocal"),
      synced: t("syncSynced"),
      syncing: t("syncSyncing"),
      error: t("syncError"),
      offline: t("syncOffline")
    };
    txt.textContent = map[s] || t("syncLocal");
  }

  function normalizePairCode(s) {
    return String(s || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
  }

  function isPaired() {
    const mine = normalizePairCode(state.prefs.myPairCode);
    const peer = normalizePairCode(state.prefs.peerPairCode);
    if (!mine || !peer) return false;
    const p = state.data.pairing || {};
    if (state.prefs.role === "kid") {
      return !p.motherCode || normalizePairCode(p.motherCode) === peer;
    }
    if (state.prefs.role === "dad") {
      return (
        (!p.motherCode && !p.sonCode) ||
        normalizePairCode(p.motherCode) === peer ||
        normalizePairCode(p.sonCode) === peer
      );
    }
    return !p.sonCode || normalizePairCode(p.sonCode) === peer;
  }

  function savePairCodes(role, myCode, peerCode, myName) {
    const m = normalizePairCode(myCode);
    const p = normalizePairCode(peerCode);
    const nm = String(myName || "").trim();
    state.prefs.myPairCode = m;
    state.prefs.peerPairCode = p;
    if (nm) state.prefs.myName = nm;
    S.savePrefs(state.prefs);

    if (!state.data.pairing) {
      state.data.pairing = { motherCode: "", motherName: "", fatherCode: "", fatherName: "", fatherCanManage: true, sonCode: "", sonName: "", motherUpdatedAt: 0, fatherUpdatedAt: 0, sonUpdatedAt: 0 };
    }
    const now = Date.now();
    if (role === "kid") {
      state.data.pairing.sonCode = m;
      if (nm) state.data.pairing.sonName = nm;
      state.data.pairing.sonUpdatedAt = now;
    } else if (role === "dad") {
      state.data.pairing.fatherCode = m;
      if (nm) state.data.pairing.fatherName = nm;
      state.data.pairing.fatherUpdatedAt = now;
    } else {
      state.data.pairing.motherCode = m;
      if (nm) state.data.pairing.motherName = nm;
      state.data.pairing.motherUpdatedAt = now;
    }
    commitData();
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(t("codeCopied"), "success")).catch(() => showToast(text, "success"));
    } else {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch {}
      document.body.removeChild(ta);
      showToast(t("codeCopied"), "success");
    }
  }

  function openPairSetupStep(chosenRole, closable) {
    const isSon = chosenRole === "kid";
    const isDad = chosenRole === "dad";
    const prefix = isSon ? "S" : isDad ? "D" : "M";
    let myCode = normalizePairCode(state.prefs.myPairCode);
    if (!myCode || !myCode.startsWith(prefix + "-")) {
      myCode = D.generatePairCode(prefix);
    }
    const existingName = state.prefs.role === chosenRole ? (state.prefs.myName || "") : "";
    const existingPeer = normalizePairCode(state.prefs.peerPairCode);
    const subText = isSon ? t("pairSubKid") : isDad ? t("pairSubDad") : t("pairSubMom");
    const namePh = isSon ? t("yourNamePlaceholderKid") : isDad ? t("yourNamePlaceholderDad") : t("yourNamePlaceholderMom");
    const peerLbl = isSon ? t("peerPairCodeKid") : isDad ? t("peerPairCodeKid") : t("peerPairCodeMom");
    const peerPh = isSon ? "M-4K8P2Q" : isDad ? "M-4K8P2Q" : "S-9T3W7X";

    openModal(
      t("pairTitle"),
      `<p style="margin:0 0 12px;color:var(--text-2);font-size:13px;font-weight:600;">${esc(subText)}</p>
       <form id="pairSetupForm" class="form-grid">
         <div class="field">
           <label>${esc(t("yourNameLabel"))}</label>
           <input id="psMyName" class="input" value="${esc(existingName)}" placeholder="${esc(namePh)}" required />
         </div>
         <div class="field">
           <label>${esc(t("myPairCode"))}</label>
           <div class="pair-code-box">
             <input id="psMyCode" class="pair-code-input" value="${esc(myCode)}" maxlength="12" required />
             <div class="pair-code-btns">
               <button type="button" class="btn btn-soft btn-sm" id="psGenBtn">↻ ${esc(t("generateCode"))}</button>
               <button type="button" class="btn btn-soft btn-sm" id="psCopyBtn">📋 ${esc(t("copyCode"))}</button>
             </div>
           </div>
         </div>
         <div class="field">
           <label>${esc(peerLbl)}</label>
           <input id="psPeerCode" class="input" value="${esc(existingPeer)}" placeholder="${peerPh}" style="font-family:ui-monospace,monospace;text-transform:uppercase;font-weight:800;letter-spacing:0.06em;" />
         </div>
         ${
           isSon
             ? `<button type="button" class="btn btn-success" id="psConnectBtn" style="width:100%;margin-bottom:4px;">☁️ ${esc(t("connectFamilyBtn"))}</button>`
             : ""
         }
         <div class="modal-actions">
           <button type="submit" class="btn btn-primary">${esc(t("completeSetup"))}</button>
         </div>
       </form>`,
      (card) => {
        if (!closable) {
          const cb = card.querySelector("#modalCloseBtn");
          if (cb) cb.style.display = "none";
          document.getElementById("modalBackdrop").onclick = null;
        }
        const myInp = card.querySelector("#psMyCode");
        const cBtn = card.querySelector("#psConnectBtn");
        if (cBtn) {
          cBtn.onclick = () => {
            if (ASMR) ASMR.pop();
            openKidConnectModal();
          };
        }
        card.querySelector("#psGenBtn").onclick = () => {
          myInp.value = D.generatePairCode(prefix);
        };
        card.querySelector("#psCopyBtn").onclick = () => copyText(normalizePairCode(myInp.value));
        card.querySelector("#pairSetupForm").onsubmit = (ev) => {
          ev.preventDefault();
          const finalName = card.querySelector("#psMyName").value.trim() || (isSon ? childName() : isDad ? t("roleDad") : t("roleMom"));
          const finalMy = normalizePairCode(myInp.value) || D.generatePairCode(prefix);
          const finalPeer = normalizePairCode(card.querySelector("#psPeerCode").value);
          state.prefs.role = chosenRole;
          state.prefs.viewRole = chosenRole;
          state.prefs.pinLocked = false;
          if (chosenRole === "kid" && state.tab === "settings") state.tab = "today";
          savePairCodes(chosenRole, finalMy, finalPeer, finalName);
          closeModal();
          showToast(t("pairSaved"), "success");
          renderChrome();
          render();
        };
      }
    );
  }

  function enterKidPreview() {
    state.prefs.viewRole = "kid";
    if (state.tab === "settings" || state.tab === "insights" || state.tab === "trainer") state.tab = "today";
    S.savePrefs(state.prefs);
    closeModal();
    renderChrome();
    render();
  }

  function exitKidPreview() {
    state.prefs.viewRole = isDeviceDad() ? "dad" : "mom";
    S.savePrefs(state.prefs);
    closeModal();
    renderChrome();
    render();
  }

  function openPairModal() {
    const devParent = isDeviceParent();
    const devRole = state.prefs.role || "mom";
    const kid = isKid();
    const prefix = devRole === "kid" ? "S" : devRole === "dad" ? "D" : "M";
    const myCode = normalizePairCode(state.prefs.myPairCode) || D.generatePairCode(prefix);
    const myName = state.prefs.myName || (devRole === "kid" ? kidDisplayName() : devRole === "dad" ? dadDisplayName() : momDisplayName());
    const peerCode = normalizePairCode(state.prefs.peerPairCode);
    const paired = isPaired();
    const pData = state.data.pairing || {};
    const remotePeerCode = normalizePairCode(devRole === "kid" || devRole === "dad" ? pData.motherCode : pData.sonCode);
    const peerLabel = devRole === "mom" ? t("peerPairCodeMom") : t("peerPairCodeKid");
    const pairedText = devRole === "kid"
      ? `${t("pairedWithMom")} (${momDisplayName()})`
      : devRole === "dad"
      ? `${t("partnerLinked")} (${momDisplayName()})`
      : `${t("pairedWithSon")} (${kidDisplayName()})`;

    openModal(
      t("pairModalTitle"),
      `<div class="form-grid">
         <div class="pair-status-bar ${paired ? "ok" : "warn"}">
           <span>${paired ? "🔗 " + esc(pairedText) : "⏳ " + esc(t("waitingPairStatus"))}</span>
           <span>${paired ? "✓" : "!"}</span>
         </div>
         <div class="field">
           <label>${esc(t("yourNameLabel"))}</label>
           <input id="pmMyName" class="input" value="${esc(myName)}" />
         </div>
         <div class="field">
           <label>${esc(t("myPairCode"))}</label>
           <div class="pair-code-box">
             <input id="pmMyCode" class="pair-code-input" value="${esc(myCode)}" maxlength="12" />
             <div class="pair-code-btns">
               <button type="button" class="btn btn-soft btn-sm" id="pmGenBtn">↻ ${esc(t("generateCode"))}</button>
               <button type="button" class="btn btn-soft btn-sm" id="pmCopyBtn">📋 ${esc(t("copyCode"))}</button>
             </div>
           </div>
         </div>
         <div class="field">
           <label>${esc(peerLabel)}</label>
           <input id="pmPeerCode" class="input" value="${esc(peerCode)}" placeholder="${remotePeerCode || (devRole === "mom" ? "S-9T3W7X" : "M-4K8P2Q")}" style="font-family:ui-monospace,monospace;text-transform:uppercase;font-weight:800;letter-spacing:0.06em;" />
         </div>
         ${
           devParent
             ? `<button type="button" class="btn btn-soft" id="pmPreviewBtn" style="width:100%;">
                  ${kid ? (devRole === "dad" ? "👨 " + esc(t("backToParentBtn")) : "👩 " + esc(t("backToMomBtn"))) : "👀 " + esc(t("previewKidBtn")) + " (" + esc(kidDisplayName()) + ")"}
                </button>`
             : `<button type="button" class="btn btn-success" id="pmConnectBtn" style="width:100%;">
                  ☁️ ${esc(t("connectFamilyBtn"))}
                </button>`
         }
         <div class="modal-actions">
           <button type="button" class="btn btn-soft" id="pmSwitchRole">${esc(t("changeRoleBtn"))}</button>
           <button type="button" class="btn btn-primary" id="pmSaveBtn">${esc(t("savePair"))}</button>
         </div>
       </div>`,
      (card) => {
        const myInp = card.querySelector("#pmMyCode");
        card.querySelector("#pmGenBtn").onclick = () => {
          myInp.value = D.generatePairCode(prefix);
        };
        card.querySelector("#pmCopyBtn").onclick = () => copyText(normalizePairCode(myInp.value));
        const prevBtn = card.querySelector("#pmPreviewBtn");
        if (prevBtn) {
          prevBtn.onclick = () => (kid ? exitKidPreview() : enterKidPreview());
        }
        const conBtn = card.querySelector("#pmConnectBtn");
        if (conBtn) {
          conBtn.onclick = () => {
            if (ASMR) ASMR.pop();
            openKidConnectModal();
          };
        }
        card.querySelector("#pmSaveBtn").onclick = () => {
          savePairCodes(devRole, myInp.value, card.querySelector("#pmPeerCode").value, card.querySelector("#pmMyName").value);
          closeModal();
          showToast(t("pairSaved"), "success");
          renderChrome();
          render();
        };
        card.querySelector("#pmSwitchRole").onclick = () => {
          if (!devParent && state.prefs.parentPin) {
            closeModal();
            openPinModal(() => openRolePickerModal(true));
          } else {
            openRolePickerModal(true);
          }
        };
      }
    );
  }

  function switchRole(targetRole) {
    if (targetRole === "kid") {
      if (!state.prefs.myPairCode || !state.prefs.myPairCode.startsWith("S-")) {
        openPairSetupStep("kid", !!state.prefs.role);
        return;
      }
      state.prefs.role = "kid";
      state.prefs.viewRole = "kid";
      state.prefs.pinLocked = !!state.prefs.parentPin;
      if (state.tab === "settings") state.tab = "today";
      S.savePrefs(state.prefs);
      closeModal();
      renderChrome();
      render();
      return;
    }
    if (targetRole === "dad") {
      const proceedDad = () => {
        if (!state.prefs.myPairCode || !state.prefs.myPairCode.startsWith("D-")) {
          openPairSetupStep("dad", !!state.prefs.role);
          return;
        }
        state.prefs.role = "dad";
        state.prefs.viewRole = "dad";
        state.prefs.pinLocked = false;
        S.savePrefs(state.prefs);
        closeModal();
        renderChrome();
        render();
      };
      if (state.prefs.parentPin && state.prefs.pinLocked) {
        openPinModal(proceedDad);
        return;
      }
      proceedDad();
      return;
    }
    // Switching to Mom mode
    const proceedMom = () => {
      if (!state.prefs.myPairCode || !state.prefs.myPairCode.startsWith("M-")) {
        openPairSetupStep("mom", !!state.prefs.role);
        return;
      }
      state.prefs.role = "mom";
      state.prefs.viewRole = "mom";
      state.prefs.pinLocked = false;
      S.savePrefs(state.prefs);
      closeModal();
      renderChrome();
      render();
    };
    if (state.prefs.parentPin && state.prefs.pinLocked) {
      openPinModal(proceedMom);
      return;
    }
    proceedMom();
  }

  function openRolePickerModal(closable) {
    openModal(
      t("roleChooseTitle"),
      `<p style="margin:0 0 14px;color:var(--text-2);font-size:13px;font-weight:600;">${esc(t("roleChooseSub"))}</p>
       <div class="role-picker-grid">
         <button type="button" class="role-choice-card" id="pickMomBtn">
           <div class="role-choice-emoji">👩</div>
           <div>
             <div class="role-choice-title">${esc(t("roleMom"))}</div>
             <div class="role-choice-desc">${esc(t("roleMomDesc"))}</div>
           </div>
         </button>
         <button type="button" class="role-choice-card" id="pickDadBtn">
           <div class="role-choice-emoji">👨</div>
           <div>
             <div class="role-choice-title">${esc(t("roleDad"))}</div>
             <div class="role-choice-desc">${esc(t("roleDadDesc"))}</div>
           </div>
         </button>
         <button type="button" class="role-choice-card kid-choice" id="pickKidBtn">
           <div class="role-choice-emoji">👦</div>
           <div>
             <div class="role-choice-title">${esc(childName())} · ${esc(t("kidBadge"))}</div>
             <div class="role-choice-desc">${esc(t("roleKidDesc"))}</div>
           </div>
         </button>
       </div>`,
      (card) => {
        if (!closable) {
          const cb = card.querySelector("#modalCloseBtn");
          if (cb) cb.style.display = "none";
          document.getElementById("modalBackdrop").onclick = null;
        }
        card.querySelector("#pickMomBtn").onclick = () => switchRole("mom");
        card.querySelector("#pickDadBtn").onclick = () => switchRole("dad");
        card.querySelector("#pickKidBtn").onclick = () => switchRole("kid");
      }
    );
  }

  function openKidClaimModal(catId) {
    const cat = getCategory(catId);
    const pts = Math.max(1, Math.abs(Number(cat.defaultPts || 5)));
    openModal(
      t("claimModalTitle"),
      `<form id="claimForm" class="form-grid">
        <div style="display:flex;align-items:center;gap:12px;background:var(--surface-2);padding:12px;border-radius:14px;">
          <span style="font-size:28px;">${esc(cat.icon)}</span>
          <div>
            <div style="font-weight:800;font-size:16px;">${esc(pick(cat.name))}</div>
            <div style="color:var(--success);font-weight:800;font-size:13px;">+${pts} ${esc(t("pts"))}</div>
          </div>
        </div>
        <div class="field">
          <label>${esc(t("editEntry"))}</label>
          <textarea id="clNote" class="textarea" placeholder="${esc(t("claimNotePlaceholder"))}"></textarea>
        </div>
        <div class="btn-row" style="justify-content:flex-end;">
          <button type="button" class="btn btn-soft" id="clCancel">${esc(t("cancel"))}</button>
          <button type="submit" class="btn btn-success">🚀 ${esc(t("sendClaim"))}</button>
        </div>
      </form>`,
      (card) => {
        card.querySelector("#clCancel").onclick = closeModal;
        card.querySelector("#claimForm").onsubmit = (ev) => {
          ev.preventDefault();
          const now = Date.now();
          if (!Array.isArray(state.data.requests)) state.data.requests = [];
          state.data.requests.push({
            id: D.uid("req"),
            kind: "points",
            catId: cat.id,
            pts,
            rewardId: "",
            title: cat.name,
            icon: cat.icon,
            date: state.selectedDate || D.toDateKey(new Date()),
            note: card.querySelector("#clNote").value.trim(),
            status: "pending",
            createdAt: now,
            updatedAt: now
          });
          commitData();
          closeModal();
          showToast(t("kidClaimSent"), "success");
          render();
        };
      }
    );
  }

  function submitRewardRequest(reward) {
    if (totalAvailableBalance() < Number(reward.cost || 0)) {
      showToast(t("notEnoughPoints"), "error");
      return;
    }
    const now = Date.now();
    if (!Array.isArray(state.data.requests)) state.data.requests = [];
    state.data.requests.push({
      id: D.uid("req"),
      kind: "reward",
      catId: "",
      pts: -Number(reward.cost || 0),
      rewardId: reward.id,
      title: reward.title,
      icon: reward.icon,
      date: D.toDateKey(new Date()),
      note: "",
      status: "pending",
      createdAt: now,
      updatedAt: now
    });
    commitData();
    showToast(t("kidRewardRequestSent"), "success");
    render();
  }

  function resolveRequest(reqId, approve) {
    requireUnlocked(() => {
      const req = (state.data.requests || []).find((r) => r.id === reqId);
      if (!req || req.status !== "pending") return;
      const now = Date.now();
      if (approve) {
        if (req.kind === "reward") {
          const cost = Math.abs(Number(req.pts || 0));
          if (totalAvailableBalance() < cost) {
            showToast(t("notEnoughPoints"), "error");
            return;
          }
          state.data.redemptions.push({
            id: D.uid("rdm"),
            rewardId: req.rewardId || req.id,
            title: req.title,
            icon: req.icon || "🎁",
            cost,
            date: D.toDateKey(new Date()),
            createdAt: now,
            updatedAt: now
          });
        } else {
          state.data.entries.push({
            id: D.uid("ent"),
            date: req.date || D.toDateKey(new Date()),
            catId: req.catId,
            pts: Number(req.pts || 0),
            note: req.note || "",
            createdAt: now,
            updatedAt: now
          });
          if (req.taskKey) {
            if (!state.data.taskCompletions) state.data.taskCompletions = {};
            state.data.taskCompletions[req.taskKey] = { done: true, updatedAt: now };
          }
        }
        req.status = "approved";
        launchConfetti();
        showToast(t("approvedToast"), "success");
      } else {
        req.status = "declined";
        showToast(t("declinedToast"));
      }
      req.resolvedAt = now;
      req.updatedAt = now;
      commitData();
      renderChrome();
      render();
    });
  }

  function renderChrome() {
    const kid = isKid();
    const pendCount = !kid ? pendingRequests().length : 0;
    const navItems = [
      { id: "today", icon: kid ? "🎮" : "⭐", label: t("navToday"), badge: pendCount },
      { id: "week", icon: "📅", label: t("navWeek"), badge: 0 },
      { id: "goals", icon: "🎯", label: kid ? t("kidQuestsTitle") : t("navGoals"), badge: 0 },
      { id: "chat", icon: "💬", label: t("navChat"), badge: unreadChatCount() },
      { id: "learn", icon: "🤖", label: t("navLearn"), badge: 0 },
      { id: "history", icon: "📜", label: t("navHistory"), badge: 0 }
    ];
    if (kid) {
      navItems.splice(5, 0, { id: "trainer", icon: "🧘", label: t("navTrainer"), badge: 0 });
    } else {
      navItems.push({ id: "settings", icon: "⚙️", label: t("navSettings"), badge: 0 });
    }

    document.getElementById("railTitle").textContent = childName();
    document.getElementById("railSub").textContent = kid ? t("kidBadge") : t("momBadge");
    document.getElementById("topbarTitle").textContent = kid ? `${childName()} · XP` : `${childName()} — ${t("appTitle")}`;
    document.getElementById("topbarSubtitle").textContent = kid ? t("kidBadge") : formatWeekRange(state.weekStart);

    const paired = isPaired();
    const roleIcon = kid ? "👦" : isDeviceDad() ? "👨" : "👩";
    const roleText = kid ? kidDisplayName() : parentDisplayName();
    const roleLabel = `${paired ? "🔗 " : ""}${roleIcon} ${roleText}`;
    const pBanner = document.getElementById("previewBanner");
    if (pBanner) {
      if (isPreviewingKid()) {
        pBanner.classList.remove("hidden");
        document.getElementById("previewBannerText").textContent = `👀 ${t("previewBannerPrefix")} ${kidDisplayName()}`;
        document.getElementById("backToMomBtn").textContent = `← ${isDeviceDad() ? t("backToParentBtn") : t("backToMomBtn")}`;
      } else {
        pBanner.classList.add("hidden");
      }
    }
    const topRole = document.getElementById("topRoleBtn");
    const railRole = document.getElementById("railRoleBtn");
    if (topRole) {
      topRole.textContent = roleLabel;
      topRole.className = "role-pill" + (kid ? " is-kid" : "");
    }
    if (railRole) {
      railRole.textContent = roleLabel;
      railRole.className = "role-pill" + (kid ? " is-kid" : "");
    }

    const langBtnLabel = state.prefs.lang === "ru" ? "EN" : "RU";
    document.getElementById("topLangBtn").textContent = langBtnLabel;
    document.getElementById("railLangBtn").textContent = state.prefs.lang === "ru" ? "EN" : "RU";

    const pinIcon = state.prefs.parentPin ? (isLocked() ? "🔒" : "🔓") : "🔓";
    document.getElementById("topPinBtn").textContent = pinIcon;
    document.getElementById("railPinBtn").textContent = pinIcon;
    document.getElementById("topPinBtn").style.display = kid ? "none" : "inline-flex";
    document.getElementById("railPinBtn").style.display = kid ? "none" : "flex";
    document.getElementById("topPinBtn").style.opacity = state.prefs.parentPin ? "1" : "0.55";
    document.getElementById("railPinBtn").style.opacity = state.prefs.parentPin ? "1" : "0.55";

    document.getElementById("railNav").innerHTML = navItems
      .map(
        (n) => `<button type="button" class="rail-nav-btn ${state.tab === n.id ? "active" : ""}" data-tab="${n.id}">
          <span class="nav-icon">${n.icon}</span><span>${esc(n.label)}</span>
          ${n.badge ? `<span class="pending-badge">${n.badge}</span>` : ""}
        </button>`
      )
      .join("");

    document.getElementById("bottomNav").innerHTML = navItems
      .map(
        (n) => `<button type="button" class="bottom-nav-btn ${state.tab === n.id ? "active" : ""}" data-tab="${n.id}">
          <span class="nav-icon">${n.icon}${n.badge ? `<span class="pending-badge" style="position:absolute;top:4px;margin-left:14px;">${n.badge}</span>` : ""}</span>
          <span>${esc(n.label)}</span>
        </button>`
      )
      .join("");

    document.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.onclick = () => {
        state.tab = btn.dataset.tab;
        if (ASMR) ASMR.pop();
        renderChrome();
        render();
      };
    });

    updateSyncPill();
  }

  function weekBarHtml() {
    const currentMon = D.toDateKey(D.getMonday(new Date()));
    const sub =
      state.weekStart === currentMon
        ? t("thisWeek")
        : state.weekStart < currentMon
        ? t("pastWeek")
        : t("futureWeek");
    return `
      <div class="week-bar">
        <button type="button" class="week-nav-btn" id="weekPrev" aria-label="Previous week">‹</button>
        <div class="week-label-wrap" id="weekJump" style="cursor:pointer;">
          <div class="week-label-main">${esc(formatWeekRange(state.weekStart))}</div>
          <div class="week-label-sub">${esc(sub)}${state.weekStart !== currentMon ? ` · ${esc(t("jumpToday"))}` : ""}</div>
        </div>
        <button type="button" class="week-nav-btn" id="weekNext" aria-label="Next week">›</button>
      </div>
    `;
  }

  function bindWeekBar() {
    const prev = document.getElementById("weekPrev");
    const next = document.getElementById("weekNext");
    const jump = document.getElementById("weekJump");
    if (prev)
      prev.onclick = () => {
        state.weekStart = D.addDays(state.weekStart, -7);
        state.selectedDate = state.weekStart;
        renderChrome();
        render();
      };
    if (next)
      next.onclick = () => {
        state.weekStart = D.addDays(state.weekStart, 7);
        state.selectedDate = state.weekStart;
        renderChrome();
        render();
      };
    if (jump)
      jump.onclick = () => {
        state.weekStart = D.toDateKey(D.getMonday(new Date()));
        state.selectedDate = D.toDateKey(new Date());
        renderChrome();
        render();
      };
  }

  function computeTotalStreak() {
    const posDays = new Set(activeEntries().filter((e) => Number(e.pts) > 0).map((e) => e.date));
    let streak = 0;
    let cursor = D.toDateKey(new Date());
    if (!posDays.has(cursor)) {
      cursor = D.addDays(cursor, -1);
    }
    while (posDays.has(cursor)) {
      streak++;
      cursor = D.addDays(cursor, -1);
    }
    return streak;
  }

  function greetingText() {
    const h = new Date().getHours();
    const base = h < 12 ? t("greetMorning") : h < 18 ? t("greetAfternoon") : t("greetEvening");
    const who = isKid() ? kidDisplayName() : parentDisplayName();
    return `${base}, ${who}!`;
  }

  function dailyQuote() {
    const list = isKid() ? t("dailyQuoteKid") : t("dailyQuoteParent");
    if (!Array.isArray(list) || !list.length) return "";
    const idx = Math.floor(Date.now() / 86400000) % list.length;
    return list[idx];
  }

  function toggleReaction(entryId, emoji) {
    const entry = (state.data.entries || []).find((x) => x.id === entryId);
    if (!entry) return;
    if (!entry.reactions || typeof entry.reactions !== "object") entry.reactions = {};
    entry.reactions[emoji] = (entry.reactions[emoji] || 0) + 1;
    entry.updatedAt = Date.now();
    commitData();
    if (ASMR) ASMR.pop();
    haptic();
    floatPop(emoji);
    render();
  }

  function entryItemHtml(e, showDate) {
    const cat = getCategory(e.catId);
    const p = Number(e.pts || 0);
    const canDel = !isKid();
    const reactOpts = ["❤️", "🔥", "👏", "⭐"];
    const rx = e.reactions || {};
    const rxHtml = p > 0
      ? `<div class="reaction-row">
           ${reactOpts
             .map((em) => {
               const cnt = Number(rx[em] || 0);
               return `<button type="button" class="react-chip ${cnt ? "active" : ""}" data-react-id="${esc(e.id)}" data-react-em="${em}">${em}${cnt ? `<span>${cnt}</span>` : ""}</button>`;
             })
             .join("")}
         </div>`
      : "";
    return `
      <div class="entry-item">
        <div class="entry-emoji">${esc(cat.icon)}</div>
        <div class="entry-body">
          <div class="entry-title">${esc(pick(cat.name))}</div>
          <div class="entry-meta">${showDate ? esc(formatDateShort(e.date)) + " · " : ""}${new Date(e.createdAt || e.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}${e.by ? ` · ${esc(t("loggedBy"))} ${esc(e.by)}` : ""}</div>
          ${e.note ? `<div class="entry-note">${esc(e.note)}</div>` : ""}
          ${rxHtml}
        </div>
        <div class="entry-pts ${p >= 0 ? "pos" : "neg"}">${p >= 0 ? "+" : ""}${p}</div>
        ${canDel ? `<button type="button" class="entry-del" data-del-entry="${esc(e.id)}" title="${esc(t("delete"))}">🗑</button>` : ""}
      </div>
    `;
  }

  function bindDeleteEntries(root) {
    root.querySelectorAll("[data-del-entry]").forEach((btn) => {
      btn.onclick = () => deleteEntry(btn.dataset.delEntry);
    });
    root.querySelectorAll("[data-react-id]").forEach((btn) => {
      btn.onclick = () => toggleReaction(btn.dataset.reactId, btn.dataset.reactEm);
    });
  }

  // ==================== VIEWS ====================
  function openFocusQuestModal() {
    const tasks = activeTasks();
    const todo = tasks.filter((tk) => getTaskStatus(tk, state.selectedDate, state.weekStart) === "todo");
    if (!todo.length) {
      openModal(
        t("focusModeTitle"),
        `<div class="focus-stage">
           <div style="font-size:56px;">🏆</div>
           <div style="font-size:18px;font-weight:900;">${esc(t("focusAllDone"))}</div>
           <button type="button" class="btn btn-primary" id="fqClose" style="width:100%;">${esc(t("close"))}</button>
         </div>`,
        (card) => {
          if (ASMR) ASMR.celebrate();
          card.querySelector("#fqClose").onclick = closeModal;
        }
      );
      return;
    }
    if (todo.length > 1) {
      openModal(
        t("focusModeTitle"),
        `<div class="focus-stage">
           <div style="font-size:16px;font-weight:900;margin-bottom:10px;">${esc(t("focusPickTask"))}</div>
           <div style="display:flex;flex-direction:column;gap:8px;width:100%;">
             ${todo
               .map(
                 (tk) => `<button type="button" class="focus-cta" data-fq-pick="${esc(tk.id)}">
                   <div style="text-align:left;">
                     <div>${esc(tk.icon || "📋")} ${esc(pick(tk.title))}</div>
                     <div class="focus-cta-sub">+${tk.pts} ${esc(t("pts"))}</div>
                   </div>
                   <span style="font-size:22px;">▶</span>
                 </button>`
               )
               .join("")}
           </div>
         </div>`,
        (card) => {
          card.querySelectorAll("[data-fq-pick]").forEach((btn) => {
            btn.onclick = () => {
              const tk = todo.find((x) => x.id === btn.dataset.fqPick);
              closeModal();
              if (tk) setTimeout(() => startFocusTask(tk), 90);
            };
          });
        }
      );
      return;
    }
    startFocusTask(todo[0]);
  }

  function askPip(taskText) {
    const PIP = window.GoshaPipAgent;
    if (!PIP) return;
    const chk = PIP.canKidUse(state.data);
    if (!chk.ok) {
      if (chk.reason === "not_installed") showToast(t("pipNotInstalled"), "error");
      else if (chk.reason === "limit") showToast(t("pipLimit"));
      else showToast(t("pipOff"));
      return;
    }
    const text = taskText ? `${taskText}\n(from Gosha Points — homework buddy, kid 11, ADHD, one small step at a time)` : taskText;
    const AI = window.GoshaLearnAI;
    if (AI) {
      const provs = AI.activeProviders(state.data);
      const cfg = state.data.aiConfig || {};
      const provider = provs.find((p) => p.id === cfg.defaultProviderId) || provs[0];
      if (provider) {
        const key = AI.getKey(state.data, provider.id);
        if (key && window.GoshaNative && window.GoshaNative.setPipModel) {
          window.GoshaNative.setPipModel(provider.baseUrl, key, provider.model);
        }
      }
    }
    if (window.GoshaNative && window.GoshaNative.setPipBlock) {
      window.GoshaNative.setPipBlock(PIP.loadConfig().allowlist || "");
    }
    const r = PIP.launch(PIP.loadConfig(), text);
    PIP.bumpMinutes(state, 5);
    if (r.ok) {
      showToast(t("pipLaunched"), "success");
      if (ASMR) ASMR.whoosh();
      haptic();
    } else {
      showToast(t("pipNotInstalled"), "error");
    }
  }

  function startFocusTask(task) {

    let totalSec = 10 * 60;
    let leftSec = totalSec;
    let running = false;
    let timerId = null;
    const r = 74;
    const circ = 2 * Math.PI * r;

    const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

    openModal(
      t("focusModeTitle"),
      `<div class="focus-stage">
         <p style="margin:0;font-size:13px;color:var(--text-2);font-weight:700;">${esc(t("focusModeSub"))}</p>
         <div class="focus-task-badge">
           <div style="font-size:32px;margin-bottom:4px;">${esc(task.icon || "📋")}</div>
           <div style="font-size:18px;font-weight:900;">${esc(pick(task.title))}</div>
           <span class="tag tag-ok" style="margin-top:6px;">+${task.pts} ${esc(t("pts"))}</span>
         </div>
         <div class="focus-presets">
           ${[5, 10, 15, 25].map((m) => `<button type="button" class="focus-chip ${m === 10 ? "active" : ""}" data-fmin="${m}">${m} min</button>`).join("")}
         </div>
         <div class="focus-timer-ring">
           <svg width="176" height="176" viewBox="0 0 176 176">
             <circle cx="88" cy="88" r="${r}" fill="none" stroke="var(--surface-3)" stroke-width="11"/>
             <circle id="fqRing" cx="88" cy="88" r="${r}" fill="none" stroke="#3B5BDB" stroke-width="11" stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="0" style="transition:stroke-dashoffset 0.5s ease;"/>
           </svg>
           <div class="focus-timer-text" id="fqTime">${fmt(leftSec)}</div>
         </div>
         <div class="btn-row" style="justify-content:center;width:100%;">
           <button type="button" class="btn btn-primary" id="fqStart">▶ ${esc(t("focusStart"))}</button>
           <button type="button" class="btn btn-soft" id="fqReset">↻ ${esc(t("focusReset"))}</button>
           <button type="button" class="btn btn-soft" id="fqNoise">🌧 ${esc(ASMR && ASMR.isAmbienceOn() ? t("focusNoiseOn") : t("focusNoiseOff"))}</button>
         </div>
         <div class="btn-row" style="width:100%;margin-top:4px;gap:8px;">
           <button type="button" class="btn btn-success" id="fqDone" style="flex:1;">🚀 ${esc(t("taskClaimBtn"))} (+${task.pts})</button>
           <button type="button" class="btn btn-soft" id="fqPip" style="flex:1;">🐧 ${esc(t("pipAskBtn"))}</button>
         </div>
       </div>`,
      (card) => {
        const stopTimer = () => {
          running = false;
          clearInterval(timerId);
          timerId = null;
        };
        const paint = () => {
          const tEl = card.querySelector("#fqTime");
          const rEl = card.querySelector("#fqRing");
          if (tEl) tEl.textContent = fmt(leftSec);
          if (rEl) rEl.style.strokeDashoffset = String(circ * (1 - leftSec / Math.max(1, totalSec)));
        };
        card.querySelectorAll("[data-fmin]").forEach((btn) => {
          btn.onclick = () => {
            if (ASMR) ASMR.pop();
            stopTimer();
            totalSec = Number(btn.dataset.fmin) * 60;
            leftSec = totalSec;
            card.querySelectorAll("[data-fmin]").forEach((b) => b.classList.remove("active"));
            btn.classList.add("active");
            card.querySelector("#fqStart").textContent = "▶ " + t("focusStart");
            paint();
          };
        });
        card.querySelector("#fqStart").onclick = () => {
          if (ASMR) ASMR.pop();
          if (running) {
            stopTimer();
            card.querySelector("#fqStart").textContent = "▶ " + t("focusStart");
          } else {
            running = true;
            card.querySelector("#fqStart").textContent = "⏸ " + t("focusPause");
            timerId = setInterval(() => {
              if (!state.modalOpen) {
                stopTimer();
                if (ASMR) ASMR.stopAmbience();
                return;
              }
              if (leftSec > 0) {
                leftSec--;
                paint();
              } else {
                stopTimer();
                if (ASMR) ASMR.celebrate();
                launchConfetti();
              }
            }, 1000);
          }
        };
        card.querySelector("#fqReset").onclick = () => {
          if (ASMR) ASMR.pop();
          stopTimer();
          leftSec = totalSec;
          card.querySelector("#fqStart").textContent = "▶ " + t("focusStart");
          paint();
        };
        card.querySelector("#fqNoise").onclick = () => {
          if (!ASMR) return;
          if (ASMR.isAmbienceOn()) {
            ASMR.stopAmbience();
            card.querySelector("#fqNoise").textContent = "🌧 " + t("focusNoiseOff");
          } else {
            ASMR.setEnabled(true);
            ASMR.startAmbience();
            card.querySelector("#fqNoise").textContent = "🌧 " + t("focusNoiseOn");
          }
        };
        const pipBtn = card.querySelector("#fqPip");
        if (pipBtn) pipBtn.onclick = () => askPip(`${task.icon || "📋"} ${pick(task.title)} — ${task.note || "one small step"}`);
        card.querySelector("#fqDone").onclick = () => {
          stopTimer();
          if (ASMR) {
            ASMR.stopAmbience();
            ASMR.whoosh();
          }
          const now = Date.now();
          const key = taskCompletionKey(task, state.selectedDate, state.weekStart);
          if (!Array.isArray(state.data.requests)) state.data.requests = [];
          state.data.requests.push({
            id: D.uid("req"),
            kind: "points",
            taskId: task.id,
            taskKey: key,
            catId: task.catId || "home_help",
            pts: Number(task.pts || 5),
            rewardId: "",
            title: task.title,
            icon: task.icon || getCategory(task.catId).icon,
            date: state.selectedDate,
            note: task.note || "",
            status: "pending",
            createdAt: now,
            updatedAt: now
          });
          commitData();
          closeModal();
          floatPop(`+${task.pts} ⭐`);
          launchConfetti();
          showToast(t("kidClaimSent"), "success");
          render();
        };
        const origClose = closeModal;
        card.querySelector("#modalCloseBtn").onclick = () => {
          stopTimer();
          if (ASMR) ASMR.stopAmbience();
          origClose();
        };
      }
    );
  }

  function openMagicWeekWizard(initialWeekStart) {
    requireUnlocked(() => {
      const thisMon = D.toDateKey(D.getMonday(new Date()));
      const nextMon = D.addDays(thisMon, 7);
      let step = 1;
      let targetWeek = initialWeekStart || nextMon;
      let targetPts = Number(state.data.profile?.weeklyTarget || 100);
      const cats = activeCategories();
      const themes = t("wizThemes") || ["📚 Study Power", "🧹 Home Team"];
      let focuses = new Set(cats.slice(0, 3).map((c) => c.id));
      let activeDayIdx = 0;

      const buildEmptyDays = (wk) => {
        const days = {};
        D.getWeekDates(wk).forEach((dk, i) => {
          days[dk] = {
            theme: themes[i % themes.length],
            missions: []
          };
        });
        return days;
      };

      const existingPlan = state.data.weekPlans?.[targetWeek];
      let daysData = existingPlan && existingPlan.days ? JSON.parse(JSON.stringify(existingPlan.days)) : buildEmptyDays(targetWeek);
      if (existingPlan?.target) targetPts = Number(existingPlan.target);
      if (Array.isArray(existingPlan?.focuses) && existingPlan.focuses.length) focuses = new Set(existingPlan.focuses);

      const quickMissions = [
        { icon: "📚", catId: "homework", pts: 10, title: { en: "Homework before 6 PM", ru: "Уроки до 18:00" } },
        { icon: "📖", catId: "discipline", pts: 10, title: { en: "Read 20 minutes", ru: "Читать 20 минут" } },
        { icon: "🛏️", catId: "home_help", pts: 5, title: { en: "Make bed & tidy room", ru: "Заправить кровать" } },
        { icon: "👂", catId: "listening", pts: 5, title: { en: "Listen first time", ru: "Послушаться с 1-го раза" } },
        { icon: "🏆", catId: "tests", pts: 15, title: { en: "Practice for quiz", ru: "Подготовка к тесту" } },
        { icon: "🌙", catId: "discipline", pts: 5, title: { en: "Bedtime on time", ru: "Спать вовремя" } }
      ];

      function autoFill7Days() {
        const wDates = D.getWeekDates(targetWeek);
        wDates.forEach((dk, idx) => {
          const isWeekend = idx >= 5;
          const mList = isWeekend
            ? [quickMissions[2], quickMissions[3], quickMissions[1]]
            : [quickMissions[0], quickMissions[2], idx % 2 === 0 ? quickMissions[1] : quickMissions[4]];
          daysData[dk] = {
            theme: themes[idx % themes.length],
            missions: mList.map((m) => ({
              id: D.uid("wm"),
              icon: m.icon,
              catId: m.catId,
              pts: m.pts,
              title: { en: m.title.en, ru: m.title.ru }
            }))
          };
        });
        if (ASMR) ASMR.sparkle();
        haptic();
      }

      function paintWizard() {
        const wDates = D.getWeekDates(targetWeek);
        const daysShort = t("daysShort");
        const stepBar = `<div class="wizard-steps">${[1, 2, 3, 4].map((s) => `<div class="wizard-step-bar ${s <= step ? "active" : ""}"></div>`).join("")}</div>`;
        let body = "";

        if (step === 1) {
          body = `
            <div style="font-weight:800;font-size:15px;margin-bottom:8px;">${esc(t("wizardStep1Title"))}</div>
            <div class="field">
              <label>${esc(t("wizardWhichWeek"))}</label>
              <div class="provider-tabs">
                <button type="button" class="provider-tab ${targetWeek === nextMon ? "active" : ""}" id="wizNextWk">✨ ${esc(t("wizardNextWeek"))}<br/><small style="font-weight:600;opacity:0.75;">${esc(formatWeekRange(nextMon))}</small></button>
                <button type="button" class="provider-tab ${targetWeek === thisMon ? "active" : ""}" id="wizThisWk">📅 ${esc(t("wizardThisWeek"))}<br/><small style="font-weight:600;opacity:0.75;">${esc(formatWeekRange(thisMon))}</small></button>
              </div>
            </div>
            <div class="field" style="margin-top:12px;">
              <label>${esc(t("weeklyTarget"))}</label>
              <div class="pt-stepper">
                <button type="button" class="pt-stepper-btn" id="wizTgtM">−10</button>
                <div class="pt-stepper-val" id="wizTgtV">${targetPts}</div>
                <button type="button" class="pt-stepper-btn" id="wizTgtP">+10</button>
              </div>
            </div>
          `;
        } else if (step === 2) {
          body = `
            <div style="font-weight:800;font-size:15px;margin-bottom:4px;">${esc(t("wizardStep2Title"))}</div>
            <p class="card-sub" style="margin-bottom:12px;">${esc(t("wizardStep2Sub"))}</p>
            <div class="preset-row">
              ${cats.map((c) => `<button type="button" class="preset-chip ${focuses.has(c.id) ? "pos" : ""}" data-wfocus="${esc(c.id)}">${esc(c.icon)} ${esc(pick(c.name))}</button>`).join("")}
            </div>
          `;
        } else if (step === 3) {
          const dk = wDates[activeDayIdx];
          const dInfo = daysData[dk] || { theme: themes[0], missions: [] };
          daysData[dk] = dInfo;
          body = `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
              <div style="font-weight:800;font-size:15px;">${esc(t("wizardStep3Title"))}</div>
              <button type="button" class="btn btn-soft btn-sm" id="wizAutoBtn">✨ ${esc(t("wizardAutoFill"))}</button>
            </div>
            <div class="wizard-day-strip">
              ${wDates
                .map((d, i) => {
                  const cnt = (daysData[d]?.missions || []).length;
                  return `<button type="button" class="wizard-day-btn ${i === activeDayIdx ? "active" : ""}" data-wday="${i}">
                    <span>${esc(daysShort[i])}</span>
                    <span style="font-size:10px;opacity:0.75;">${cnt ? "●" + cnt : "·"}</span>
                  </button>`;
                })
                .join("")}
            </div>
            <div class="field" style="margin-bottom:10px;">
              <label>${esc(t("wizardDayTheme"))} (${esc(daysShort[activeDayIdx])} · ${esc(formatDateShort(dk))})</label>
              <select id="wizThemeSel" class="select">
                ${themes.map((th) => `<option value="${esc(th)}" ${dInfo.theme === th ? "selected" : ""}>${esc(th)}</option>`).join("")}
              </select>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px;">
              ${(dInfo.missions || [])
                .map(
                  (m, mi) => `<div class="wizard-mission-pill">
                    <span>${esc(m.icon)} ${esc(pick(m.title))} <span class="tag tag-ok">+${m.pts}</span></span>
                    <button type="button" class="entry-del" data-wrm="${mi}">✕</button>
                  </div>`
                )
                .join("")}
            </div>
            <div class="field" style="margin-bottom:8px;">
              <label>${esc(t("wizardQuickMissions"))}</label>
              <div class="preset-row">
                ${quickMissions.map((qm, qi) => `<button type="button" class="preset-chip" data-wadd="${qi}">${esc(qm.icon)} ${esc(pick(qm.title))} <strong>+${qm.pts}</strong></button>`).join("")}
              </div>
            </div>
            <div class="input-with-btn">
              <input id="wizCustIn" class="input" placeholder="${esc(t("wizardCustomMission"))}" />
              <button type="button" class="btn btn-primary btn-sm" id="wizCustBtn">+ ${esc(t("wizardAdd"))}</button>
            </div>
          `;
        } else {
          let totalM = 0;
          let totalP = 0;
          wDates.forEach((d) => {
            (daysData[d]?.missions || []).forEach((m) => {
              totalM++;
              totalP += Number(m.pts || 0);
            });
          });
          body = `
            <div style="font-weight:800;font-size:16px;margin-bottom:10px;">🚀 ${esc(t("wizardStep4Title"))}</div>
            <div class="wizard-summary-grid">
              <div class="wizard-summary-box">
                <div class="wizard-summary-val">${totalM}</div>
                <div class="wizard-summary-lbl">${esc(t("wizardSummaryMissions"))}</div>
              </div>
              <div class="wizard-summary-box">
                <div class="wizard-summary-val">+${totalP}</div>
                <div class="wizard-summary-lbl">${esc(t("wizardSummaryPts"))}</div>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;max-height:210px;overflow-y:auto;">
              ${wDates
                .map((d, i) => {
                  const di = daysData[d] || { theme: "", missions: [] };
                  return `<div class="plan-day-row">
                    <div class="plan-day-badge">${esc(daysShort[i])}</div>
                    <div style="flex:1;min-width:0;">
                      <div style="font-weight:800;font-size:12px;">${esc(di.theme || "—")}</div>
                      <div style="font-size:11px;color:var(--text-2);">${di.missions.length ? di.missions.map((m) => `${esc(m.icon)} ${esc(pick(m.title))}`).join(" · ") : "—"}</div>
                    </div>
                  </div>`;
                })
                .join("")}
            </div>
          `;
        }

        const navBtns = `
          <div class="modal-actions" style="margin-top:14px;">
            ${step > 1 ? `<button type="button" class="btn btn-soft" id="wizPrev">← ${esc(t("wizardBack"))}</button>` : `<button type="button" class="btn btn-soft" id="wizCancel">${esc(t("cancel"))}</button>`}
            ${step < 4 ? `<button type="button" class="btn btn-primary" id="wizNext">${esc(t("wizardNext"))} →</button>` : `<button type="button" class="btn btn-success" id="wizLaunch">🪄 ${esc(t("wizardLaunchBtn"))}</button>`}
          </div>
        `;

        openModal(
          `🪄 ${t("wizardTitle")} · ${t("wizardStepLabel")} ${step}/4`,
          `${stepBar}${body}${navBtns}`,
          (card) => {
            const pBtn = card.querySelector("#wizPrev");
            if (pBtn) pBtn.onclick = () => { if (ASMR) ASMR.pop(); step--; paintWizard(); };
            const cBtn = card.querySelector("#wizCancel");
            if (cBtn) cBtn.onclick = closeModal;
            const nBtn = card.querySelector("#wizNext");
            if (nBtn) nBtn.onclick = () => { if (ASMR) ASMR.pop(); step++; paintWizard(); };

            const nextWkBtn = card.querySelector("#wizNextWk");
            if (nextWkBtn) nextWkBtn.onclick = () => { targetWeek = nextMon; daysData = state.data.weekPlans?.[targetWeek]?.days ? JSON.parse(JSON.stringify(state.data.weekPlans[targetWeek].days)) : buildEmptyDays(targetWeek); paintWizard(); };
            const thisWkBtn = card.querySelector("#wizThisWk");
            if (thisWkBtn) thisWkBtn.onclick = () => { targetWeek = thisMon; daysData = state.data.weekPlans?.[targetWeek]?.days ? JSON.parse(JSON.stringify(state.data.weekPlans[targetWeek].days)) : buildEmptyDays(targetWeek); paintWizard(); };
            const tM = card.querySelector("#wizTgtM");
            if (tM) tM.onclick = () => { targetPts = Math.max(20, targetPts - 10); card.querySelector("#wizTgtV").textContent = String(targetPts); if (ASMR) ASMR.pop(); };
            const tP = card.querySelector("#wizTgtP");
            if (tP) tP.onclick = () => { targetPts = Math.min(500, targetPts + 10); card.querySelector("#wizTgtV").textContent = String(targetPts); if (ASMR) ASMR.pop(); };

            card.querySelectorAll("[data-wfocus]").forEach((fb) => {
              fb.onclick = () => {
                const id = fb.dataset.wfocus;
                if (focuses.has(id)) focuses.delete(id); else focuses.add(id);
                if (ASMR) ASMR.pop();
                paintWizard();
              };
            });

            const autoBtn = card.querySelector("#wizAutoBtn");
            if (autoBtn) autoBtn.onclick = () => { autoFill7Days(); paintWizard(); };
            card.querySelectorAll("[data-wday]").forEach((db) => {
              db.onclick = () => { activeDayIdx = Number(db.dataset.wday); if (ASMR) ASMR.pop(); paintWizard(); };
            });
            const thSel = card.querySelector("#wizThemeSel");
            if (thSel) thSel.onchange = () => { daysData[wDates[activeDayIdx]].theme = thSel.value; };
            card.querySelectorAll("[data-wadd]").forEach((ab) => {
              ab.onclick = () => {
                const qm = quickMissions[Number(ab.dataset.wadd)];
                daysData[wDates[activeDayIdx]].missions.push({ id: D.uid("wm"), icon: qm.icon, catId: qm.catId, pts: qm.pts, title: { ...qm.title } });
                if (ASMR) ASMR.pop();
                paintWizard();
              };
            });
            card.querySelectorAll("[data-wrm]").forEach((rb) => {
              rb.onclick = () => {
                daysData[wDates[activeDayIdx]].missions.splice(Number(rb.dataset.wrm), 1);
                paintWizard();
              };
            });
            const custBtn = card.querySelector("#wizCustBtn");
            if (custBtn) custBtn.onclick = () => {
              const txt = card.querySelector("#wizCustIn").value.trim();
              if (!txt) return;
              daysData[wDates[activeDayIdx]].missions.push({ id: D.uid("wm"), icon: "⭐", catId: "discipline", pts: 10, title: { en: txt, ru: txt } });
              if (ASMR) ASMR.pop();
              paintWizard();
            };

            const launchBtn = card.querySelector("#wizLaunch");
            if (launchBtn) launchBtn.onclick = () => {
              if (!state.data.weekPlans) state.data.weekPlans = {};
              state.data.weekPlans[targetWeek] = {
                target: targetPts,
                focuses: Array.from(focuses),
                days: daysData,
                updatedAt: Date.now()
              };
              state.data.profile.weeklyTarget = targetPts;
              state.data.profile.updatedAt = Date.now();
              state.weekStart = targetWeek;
              state.selectedDate = targetWeek;
              commitData();
              closeModal();
              launchConfetti();
              showToast(t("wizardLaunched"), "success");
              renderChrome();
              render();
            };
          }
        );
      }

      paintWizard();
    });
  }

  function renderWeekPlanCardHtml(weekStart, kid) {
    const plan = state.data.weekPlans?.[weekStart];
    const wDates = D.getWeekDates(weekStart);
    const daysShort = t("daysShort");
    if (!plan || !plan.days) {
      if (kid) return "";
      return `<section class="card">
        <div class="card-header">
          <h2 class="card-title">🪄 ${esc(t("weekPlanTitle"))}</h2>
          <button type="button" class="btn btn-primary btn-sm" id="openWizWeekBtn">🪄 ${esc(t("wizardBtn"))}</button>
        </div>
        <div class="empty-state" style="padding:14px;"><div>${esc(t("weekPlanEmpty"))}</div></div>
      </section>`;
    }
    return `<section class="card">
      <div class="card-header">
        <h2 class="card-title">🪄 ${esc(t("weekPlanTitle"))}</h2>
        ${!kid ? `<button type="button" class="btn btn-soft btn-sm" id="openWizWeekBtn">✎ ${esc(t("wizardBtn"))}</button>` : ""}
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${wDates
          .map((dk, i) => {
            const di = plan.days[dk] || { theme: "", missions: [] };
            return `<div class="plan-day-row">
              <div class="plan-day-badge">${esc(daysShort[i])}<br/><small>${D.parseDateKey(dk).getDate()}</small></div>
              <div style="flex:1;min-width:0;">
                <div style="font-weight:800;font-size:13px;">${esc(di.theme || "—")}</div>
                <div style="font-size:12px;color:var(--text-2);margin-top:2px;">${(di.missions || []).length ? di.missions.map((m) => `${esc(m.icon)} ${esc(pick(m.title))} (+${m.pts})`).join(" · ") : "—"}</div>
              </div>
            </div>`;
          })
          .join("")}
      </div>
    </section>`;
  }

  function renderToday(container) {
    const kid = isKid();
    const ws = computeWeekStats(state.weekStart);
    const target = Math.max(1, Number(state.data.profile?.weeklyTarget || 100));
    const pct = Math.min(100, Math.max(0, Math.round((ws.total / target) * 100)));
    const r = 38;
    const circ = 2 * Math.PI * r;
    const offset = circ - (pct / 100) * circ;
    const lvl = levelLabel(ws.total, target);
    const cats = activeCategories();
    const presets = activePresets();
    const dayEntries = ws.entries
      .filter((e) => e.date === state.selectedDate)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    const todayKey = D.toDateKey(new Date());
    const daysShort = t("daysShort");
    const pend = pendingRequests();
    const myRecentReqs = activeRequests()
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, 8);

    const momInboxHtml = !kid && pend.length
      ? `<section class="card approval-card">
          <div class="card-header">
            <h2 class="card-title">🔔 ${esc(t("approvalsTitle"))} <span class="pending-badge">${pend.length}</span></h2>
          </div>
          <div class="entry-list">
            ${pend
              .map((req) => {
                const isRew = req.kind === "reward";
                return `<div class="approval-item">
                  <div class="approval-top">
                    <div class="entry-emoji">${esc(req.icon || "⭐")}</div>
                    <div class="entry-body">
                      <div class="entry-title">${esc(pick(req.title))} ${isRew ? `(${esc(t("rewardsShop"))})` : ""}</div>
                      <div class="entry-meta">${esc(formatDateShort(req.date))} · ${new Date(req.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
                      ${req.note ? `<div class="entry-note">"${esc(req.note)}"</div>` : ""}
                    </div>
                    <div class="entry-pts ${isRew ? "neg" : "pos"}">${isRew ? "−" + Math.abs(req.pts) : "+" + Math.abs(req.pts)}</div>
                  </div>
                  <div class="approval-actions">
                    <button type="button" class="btn btn-success btn-sm" data-approve="${esc(req.id)}">✓ ${esc(t("approve"))}</button>
                    <button type="button" class="btn btn-soft btn-sm" data-decline="${esc(req.id)}">✕ ${esc(t("decline"))}</button>
                  </div>
                </div>`;
              })
              .join("")}
          </div>
        </section>`
      : "";

    const flameDays = computeTotalStreak();

    container.innerHTML = `
      <div class="sweet-greeting">
        <div>
          <div class="sweet-greet-main">${esc(greetingText())}</div>
          <div class="sweet-greet-sub">${esc(dailyQuote())}</div>
        </div>
        <div class="flame-pill"><span class="flame-icon">🔥</span> ${flameDays} ${esc(t("streakFlame"))}</div>
      </div>

      ${weekBarHtml()}

      ${momInboxHtml}

      <section class="hero-card ${kid ? "kid-hero" : ""}">
        <div class="hero-top">
          <div class="hero-score-block">
            <div class="hero-eyebrow">${esc(kid ? t("kidHeroEyebrow") : childName() + " · " + t("weeklyScore"))}</div>
            <div class="hero-points">${ws.total} <span>/ ${target} ${esc(t("pts"))}</span></div>
            <div class="hero-level-pill">${lvl.emoji} ${esc(lvl.label)}</div>
          </div>
          <div class="progress-ring-wrap">
            <svg width="92" height="92" viewBox="0 0 92 92">
              <circle cx="46" cy="46" r="${r}" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="9"/>
              <circle cx="46" cy="46" r="${r}" fill="none" stroke="#FFD43B" stroke-width="9"
                stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${offset}" style="transition:stroke-dashoffset 0.4s ease"/>
            </svg>
            <div class="progress-ring-text">${pct}%<small>${esc(t("target"))}</small></div>
          </div>
        </div>
        <div class="hero-stats">
          <div class="hero-stat">
            <div class="hero-stat-val">+${ws.earned}</div>
            <div class="hero-stat-lbl">${esc(t("earned"))}</div>
          </div>
          <div class="hero-stat">
            <div class="hero-stat-val">${kid ? totalAvailableBalance() : "−" + ws.deducted}</div>
            <div class="hero-stat-lbl">${esc(kid ? t("balance") : t("deducted"))}</div>
          </div>
          <div class="hero-stat">
            <div class="hero-stat-val">${ws.activeDays}/7</div>
            <div class="hero-stat-lbl">${esc(t("streak"))}</div>
          </div>
        </div>
      </section>

      <div class="day-pill-strip">
        ${ws.dates
          .map((dk, i) => {
            const dObj = D.parseDateKey(dk);
            const pts = ws.byDay[dk] || 0;
            return `<button type="button" class="day-pill-btn ${dk === state.selectedDate ? "active" : ""} ${dk === todayKey ? "is-today" : ""}" data-day="${dk}">
              <span class="day-pill-name">${esc(daysShort[i])}</span>
              <span class="day-pill-num">${dObj.getDate()}</span>
              <span class="day-pill-pts ${pts < 0 ? "neg" : ""}">${pts === 0 ? "·" : (pts > 0 ? "+" : "") + pts}</span>
            </button>`;
          })
          .join("")}
      </div>

      <div class="dashboard-grid">
        <div style="display:flex;flex-direction:column;gap:16px;">
          ${
            kid
              ? `<button type="button" class="focus-cta" id="openFocusBtn">
                   <div style="text-align:left;">
                     <div>🎯 ${esc(t("focusModeBtn"))}</div>
                     <div class="focus-cta-sub">${esc(t("focusModeSub"))}</div>
                   </div>
                   <span style="font-size:24px;">▶</span>
                 </button>
                 <button type="button" class="focus-cta ai-cta" id="openLearnBtn">
                   <div style="text-align:left;">
                     <div>🤖 ${esc(t("aiTitle"))}</div>
                     <div class="focus-cta-sub">${esc(t("aiSub"))}</div>
                   </div>
                   <span style="font-size:24px;">✨</span>
                 </button>
                 <button type="button" class="focus-cta ai-insights-cta" id="openTrainerBtn">
                   <div style="text-align:left;">
                     <div>🧘 ${esc(t("adhdTitle"))}</div>
                     <div class="focus-cta-sub">${esc(t("adhdSub"))}</div>
                   </div>
                   <span style="font-size:24px;">🧰</span>
                 </button>
                 <section class="card">
                  <div class="card-header">
                    <h2 class="card-title">📋 ${esc(t("kidTasksTitle"))}</h2>
                  </div>
                  ${renderTaskCardsHtml(activeTasks(), state.selectedDate, state.weekStart, true)}
                </section>
                <section class="card">
                  <div class="card-header">
                    <div>
                      <h2 class="card-title">🚀 ${esc(t("kidClaimTitle"))}</h2>
                      <p class="card-sub">${esc(t("kidClaimSub"))}</p>
                    </div>
                  </div>
                  <div class="claim-grid">
                    ${cats
                      .map((c) => {
                        const dp = Math.abs(Number(c.defaultPts || 5));
                        return `<button type="button" class="claim-btn-card" data-claim-cat="${esc(c.id)}">
                          <span class="claim-emoji">${esc(c.icon)}</span>
                          <span>${esc(pick(c.name))}</span>
                          <span class="claim-pts">+${dp} · ${esc(t("kidClaimBtn"))}</span>
                        </button>`;
                      })
                      .join("")}
                  </div>
                </section>
                ${
                  myRecentReqs.length
                    ? `<section class="card">
                        <div class="card-header"><h2 class="card-title">📬 ${esc(t("kidMyRequests"))}</h2></div>
                        <div class="entry-list">
                          ${myRecentReqs
                            .map((req) => {
                              const tagCls = req.status === "approved" ? "tag-ok" : req.status === "declined" ? "tag-err" : "tag-warn";
                              const tagLbl = req.status === "approved" ? t("statusApproved") : req.status === "declined" ? t("statusDeclined") : t("statusPending");
                              return `<div class="entry-item">
                                <div class="entry-emoji">${esc(req.icon || "⭐")}</div>
                                <div class="entry-body">
                                  <div class="entry-title">${esc(pick(req.title))}</div>
                                  <div class="entry-meta">${esc(formatDateShort(req.date))}${req.note ? " · " + esc(req.note) : ""}</div>
                                </div>
                                <span class="tag ${tagCls}">${esc(tagLbl)}</span>
                              </div>`;
                            })
                            .join("")}
                        </div>
                      </section>`
                    : ""
                }`
              : `<div class="parent-cta-row">
                 <button type="button" class="wizard-cta" id="openWizTodayBtn">
                   <div style="text-align:left;">
                     <div>🪄 ${esc(t("wizardBtn"))}</div>
                     <div class="wizard-cta-sub">${esc(t("wizardBtnSub"))}</div>
                   </div>
                   <span style="font-size:24px;">✨</span>
                 </button>
                 <button type="button" class="wizard-cta ai-insights-cta" id="openInsightsBtn">
                   <div style="text-align:left;">
                     <div>🧠 ${esc(t("insightsCta"))}</div>
                     <div class="wizard-cta-sub">${esc(t("insightsCtaSub"))}</div>
                   </div>
                   <span style="font-size:24px;">📊</span>
                 </button>
                 <button type="button" class="wizard-cta ai-insights-cta" id="openHwBtn">
                   <div style="text-align:left;">
                     <div>📷 ${esc(t("hwCta"))}</div>
                     <div class="wizard-cta-sub">${esc(t("hwCtaSub"))}</div>
                   </div>
                   <span style="font-size:24px;">📚</span>
                 </button>
                 <button type="button" class="wizard-cta ai-insights-cta" id="openMonitorBtn">
                   <div style="text-align:left;">
                     <div>👁 ${esc(t("navMonitor"))}</div>
                     <div class="wizard-cta-sub">${esc(t("monSub"))}</div>
                   </div>
                   <span style="font-size:24px;">📽</span>
                 </button>
                 </div>
                 <section class="card">
                    <div class="card-header">
                      <div>
                        <h2 class="card-title">⚡ ${esc(t("quickAward"))}</h2>
                        <p class="card-sub">${esc(t("quickAwardSub"))} · ${esc(formatDateShort(state.selectedDate))}</p>
                      </div>
                      <div class="btn-row" style="gap:6px;">
                        <button type="button" class="btn btn-soft-danger btn-sm" id="customDeductBtn">− ${esc(t("deductBtn"))}</button>
                        <button type="button" class="btn btn-primary btn-sm" id="customAddBtn">+ ${esc(t("addEntry"))}</button>
                      </div>
                    </div>
                  <div class="cat-grid">
                    ${cats
                      .map((c) => {
                        const cp = ws.byCat[c.id] || 0;
                        const dp = Math.abs(Number(c.defaultPts || 5));
                        return `<div class="cat-tile">
                          <div class="cat-tile-top">
                            <div class="cat-icon" style="background:${esc(c.color)}22;">${esc(c.icon)}</div>
                            <span class="cat-week-pts ${cp > 0 ? "pos" : cp < 0 ? "neg" : ""}">${cp > 0 ? "+" : ""}${cp}</span>
                          </div>
                          <div class="cat-name">${esc(pick(c.name))}</div>
                          <div class="cat-actions">
                            <button type="button" class="btn-pt btn-pt-plus" data-qadd="${esc(c.id)}" data-qpts="${dp}">+${dp}</button>
                            <button type="button" class="btn-pt btn-pt-minus" data-qadd="${esc(c.id)}" data-qpts="-${Math.min(dp, 5)}">−${Math.min(dp, 5)}</button>
                            <button type="button" class="btn-pt btn-pt-note" data-qnote="${esc(c.id)}" title="${esc(t("editEntry"))}">✎</button>
                          </div>
                        </div>`;
                      })
                      .join("")}
                  </div>
                </section>

                <section class="card">
                  <div class="card-header">
                    <h2 class="card-title">✨ ${esc(t("quickPresets"))}</h2>
                  </div>
                  <div class="preset-row">
                    ${presets
                      .map(
                        (p) => `<button type="button" class="preset-chip ${p.pts >= 0 ? "pos" : "neg"}" data-preset="${esc(p.id)}">
                          <span>${esc(getCategory(p.catId).icon)}</span>
                          <span>${esc(pick(p.label))}</span>
                          <strong>${p.pts >= 0 ? "+" : ""}${p.pts}</strong>
                        </button>`
                      )
                      .join("")}
                  </div>
                </section>`
          }
        </div>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">📝 ${esc(t("todayLog"))} · ${esc(formatDateShort(state.selectedDate))}</h2>
            <button type="button" class="btn btn-soft btn-sm" id="viewAllHistBtn">${esc(t("viewAll"))}</button>
          </div>
          ${
            dayEntries.length
              ? `<div class="entry-list">${dayEntries.map((e) => entryItemHtml(e, false)).join("")}</div>`
              : `<div class="empty-state"><div class="empty-emoji">🌟</div><div>${esc(t("noEntriesToday"))}</div></div>`
          }
        </section>
      </div>
    `;

    bindWeekBar();
    const wizT = container.querySelector("#openWizTodayBtn");
    if (wizT) wizT.onclick = () => { if (ASMR) ASMR.pop(); openMagicWeekWizard(); };
    const wizW = container.querySelector("#openWizWeekBtn");
    if (wizW) wizW.onclick = () => { if (ASMR) ASMR.pop(); openMagicWeekWizard(state.weekStart); };
    const insT = container.querySelector("#openInsightsBtn");
    if (insT) insT.onclick = () => { if (ASMR) ASMR.pop(); haptic(); state.tab = "insights"; renderChrome(); render(); };
    const monT = container.querySelector("#openMonitorBtn");
    if (monT) monT.onclick = () => { if (ASMR) ASMR.pop(); haptic(); state.tab = "monitor"; renderChrome(); render(); };
    const hwT = container.querySelector("#openHwBtn");
    if (hwT) hwT.onclick = () => {
      const HW = window.GoshaHomeworkScanner;
      if (!HW) return;
      if (ASMR) ASMR.pop();
      haptic();
      HW.openScanner(learnCtx());
    };
    const fBtn = container.querySelector("#openFocusBtn");
    if (fBtn) fBtn.onclick = () => { if (ASMR) ASMR.pop(); openFocusQuestModal(); };
    bindTaskCardActions(container, state.selectedDate, state.weekStart);
    container.querySelectorAll("[data-day]").forEach((btn) => {
      btn.onclick = () => {
        state.selectedDate = btn.dataset.day;
        render();
      };
    });
    container.querySelectorAll("[data-approve]").forEach((btn) => {
      btn.onclick = () => resolveRequest(btn.dataset.approve, true);
    });
    container.querySelectorAll("[data-decline]").forEach((btn) => {
      btn.onclick = () => resolveRequest(btn.dataset.decline, false);
    });
    container.querySelectorAll("[data-claim-cat]").forEach((btn) => {
      btn.onclick = () => openKidClaimModal(btn.dataset.claimCat);
    });
    container.querySelectorAll("[data-qadd]").forEach((btn) => {
      btn.onclick = () => addPointEntry(btn.dataset.qadd, Number(btn.dataset.qpts), state.selectedDate, "");
    });
    container.querySelectorAll("[data-qnote]").forEach((btn) => {
      btn.onclick = () => openAddEntryModal(btn.dataset.qnote, getCategory(btn.dataset.qnote).defaultPts, state.selectedDate);
    });
    container.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.onclick = () => {
        const p = activePresets().find((x) => x.id === btn.dataset.preset);
        if (p) addPointEntry(p.catId, p.pts, state.selectedDate, pick(p.label));
      };
    });
    const customBtn = container.querySelector("#customAddBtn");
    if (customBtn) customBtn.onclick = () => openAddEntryModal(null, 5, state.selectedDate);
    const deductBtn = container.querySelector("#customDeductBtn");
    if (deductBtn) deductBtn.onclick = () => openAddEntryModal(null, -5, state.selectedDate);
    const histAll = container.querySelector("#viewAllHistBtn");
    if (histAll) {
      histAll.onclick = () => {
        state.tab = "history";
        renderChrome();
        render();
      };
    }
    bindDeleteEntries(container);
  }

  function renderDailyBarSvg(ws) {
    const daysShort = t("daysShort");
    const vals = ws.dates.map((d) => ws.byDay[d] || 0);
    const maxAbs = Math.max(20, ...vals.map((v) => Math.abs(v)));
    const W = 560, H = 170, padL = 20, padR = 20, baseY = 124, maxH = 88;
    const step = (W - padL - padR) / 7;

    const bars = vals
      .map((v, i) => {
        const h = Math.round((Math.abs(v) / maxAbs) * maxH);
        const x = padL + i * step + step * 0.2;
        const bw = step * 0.6;
        const y = v >= 0 ? baseY - h : baseY;
        const color = v > 0 ? "#3B5BDB" : v < 0 ? "#DC2626" : "#CBD5E1";
        return `
          <rect x="${x}" y="${y}" width="${bw}" height="${Math.max(4, h)}" rx="7" fill="${color}" opacity="${v === 0 ? 0.35 : 0.92}"/>
          <text x="${x + bw / 2}" y="${v >= 0 ? y - 6 : y + Math.max(4, h) + 13}" text-anchor="middle" font-size="12" font-weight="800" fill="currentColor">${v > 0 ? "+" : ""}${v}</text>
          <text x="${x + bw / 2}" y="${H - 12}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--text-3)">${esc(daysShort[i])}</text>
        `;
      })
      .join("");

    return `<svg viewBox="0 0 ${W} ${H}" class="svg-chart">
      <line x1="${padL}" y1="${baseY}" x2="${W - padR}" y2="${baseY}" stroke="var(--border)" stroke-width="1.5"/>
      ${bars}
    </svg>`;
  }

  function renderWeek(container) {
    const ws = computeWeekStats(state.weekStart);
    const cats = activeCategories();
    const daysShort = t("daysShort");
    const todayKey = D.toDateKey(new Date());

    const rows = cats
      .map((c) => {
        let sum = 0;
        const cells = ws.dates
          .map((dk) => {
            const p = ws.entries
              .filter((e) => e.catId === c.id && e.date === dk)
              .reduce((a, b) => a + Number(b.pts || 0), 0);
            sum += p;
            const cls = p > 0 ? "cell-pos" : p < 0 ? "cell-neg" : "cell-zero";
            return `<td class="${cls} ${dk === todayKey ? "cell-today" : ""}" data-cell-cat="${esc(c.id)}" data-cell-date="${dk}" style="cursor:pointer;">${p === 0 ? "·" : (p > 0 ? "+" : "") + p}</td>`;
          })
          .join("");
        return `<tr>
          <td>${esc(c.icon)} ${esc(pick(c.name))}</td>
          ${cells}
          <td class="${sum > 0 ? "cell-pos" : sum < 0 ? "cell-neg" : "cell-zero"}">${sum > 0 ? "+" : ""}${sum}</td>
        </tr>`;
      })
      .join("");

    const dayTotals = ws.dates
      .map((dk) => {
        const p = ws.byDay[dk] || 0;
        return `<td class="${p > 0 ? "cell-pos" : p < 0 ? "cell-neg" : "cell-zero"}">${p > 0 ? "+" : ""}${p}</td>`;
      })
      .join("");

    const flameDays = computeTotalStreak();

    container.innerHTML = `
      <div class="sweet-greeting">
        <div>
          <div class="sweet-greet-main">${esc(greetingText())}</div>
          <div class="sweet-greet-sub">${esc(dailyQuote())}</div>
        </div>
        <div class="flame-pill"><span class="flame-icon">🔥</span> ${flameDays} ${esc(t("streakFlame"))}</div>
      </div>

      ${weekBarHtml()}

      ${renderWeekPlanCardHtml(state.weekStart, isKid())}

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">📊 ${esc(t("dailyChart"))}</h2>
          <span class="tag tag-ok">${esc(t("total"))}: ${ws.total >= 0 ? "+" : ""}${ws.total} ${esc(t("pts"))}</span>
        </div>
        ${renderDailyBarSvg(ws)}
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">📅 ${esc(t("weeklyMatrix"))}</h2>
        </div>
        <div class="matrix-scroll">
          <table class="week-table">
            <thead>
              <tr>
                <th class="col-cat">${esc(t("category"))}</th>
                ${ws.dates.map((dk, i) => `<th class="${dk === todayKey ? "is-today" : ""}">${esc(daysShort[i])}<br/>${D.parseDateKey(dk).getDate()}</th>`).join("")}
                <th>${esc(t("total"))}</th>
              </tr>
            </thead>
            <tbody>
              ${rows}
              <tr>
                <td><strong>${esc(t("total"))}</strong></td>
                ${dayTotals}
                <td class="${ws.total >= 0 ? "cell-pos" : "cell-neg"}"><strong>${ws.total > 0 ? "+" : ""}${ws.total}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    `;

    bindWeekBar();
    const wizT = container.querySelector("#openWizTodayBtn");
    if (wizT) wizT.onclick = () => { if (ASMR) ASMR.pop(); openMagicWeekWizard(); };
    const wizW = container.querySelector("#openWizWeekBtn");
    if (wizW) wizW.onclick = () => { if (ASMR) ASMR.pop(); openMagicWeekWizard(state.weekStart); };
    const insT = container.querySelector("#openInsightsBtn");
    if (insT) insT.onclick = () => { if (ASMR) ASMR.pop(); haptic(); state.tab = "insights"; renderChrome(); render(); };
    const monT = container.querySelector("#openMonitorBtn");
    if (monT) monT.onclick = () => { if (ASMR) ASMR.pop(); haptic(); state.tab = "monitor"; renderChrome(); render(); };
    const hwT = container.querySelector("#openHwBtn");
    if (hwT) hwT.onclick = () => {
      const HW = window.GoshaHomeworkScanner;
      if (!HW) return;
      if (ASMR) ASMR.pop();
      haptic();
      HW.openScanner(learnCtx());
    };
    const fBtn = container.querySelector("#openFocusBtn");
    if (fBtn) fBtn.onclick = () => { if (ASMR) ASMR.pop(); openFocusQuestModal(); };
    bindTaskCardActions(container, state.selectedDate, state.weekStart);
    if (!isKid()) {
      container.querySelectorAll("[data-cell-cat]").forEach((td) => {
        td.onclick = () => {
          state.selectedDate = td.dataset.cellDate;
          openAddEntryModal(td.dataset.cellCat, getCategory(td.dataset.cellCat).defaultPts, td.dataset.cellDate);
        };
      });
    }
  }

  function renderTaskCardsHtml(tasks, dateKey, weekStart, kid) {
    if (!tasks.length) {
      return `<div class="empty-state"><div class="empty-emoji">✅</div><div>${esc(t("noTasksYet"))}</div></div>`;
    }
    return `<div class="task-list">
      ${tasks
        .map((tk) => {
          const st = getTaskStatus(tk, dateKey, weekStart);
          const cat = getCategory(tk.catId);
          const statusTag =
            st === "done"
              ? `<span class="tag tag-ok">✓ ${esc(t("taskStatusDone"))}</span>`
              : st === "failed"
              ? `<span class="tag tag-err">✕ ${esc(t("taskStatusFailed"))}</span>`
              : st === "pending"
              ? `<span class="tag tag-warn">⏳ ${esc(t("taskStatusPending"))}</span>`
              : `<span class="tag">${esc(t("taskStatusTodo"))}</span>`;
          return `<div class="task-card ${st}">
            <div class="task-top">
              <div class="entry-emoji">${esc(tk.icon || cat.icon)}</div>
              <div class="task-info">
                <div class="task-title">${esc(pick(tk.title))}</div>
                <div class="task-meta">
                  <span class="tag tag-ok">+${tk.pts} ${esc(t("pts"))}</span>
                  <span class="tag">${esc(freqLabel(tk.freq))}</span>
                  ${statusTag}
                </div>
                ${tk.note ? `<div class="task-note">${esc(tk.note)}</div>` : ""}
              </div>
            </div>
            <div class="task-actions">
              <div class="btn-row" style="gap:6px;">
              ${
                st === "done"
                  ? `<span style="font-size:12px;font-weight:800;color:var(--success);">✓ ${esc(t("taskStatusDone"))}</span>`
                  : kid
                  ? st === "pending"
                    ? `<span style="font-size:12px;font-weight:700;color:var(--warning);">⏳ ${esc(t("taskStatusPending"))}</span>`
                    : `<button type="button" class="btn btn-success btn-sm" data-claim-task="${esc(tk.id)}">🚀 ${esc(t("taskClaimBtn"))}</button>`
                  : `<button type="button" class="btn btn-success btn-sm" data-done-task="${esc(tk.id)}">✓ ${esc(t("taskMarkDone"))} (+${tk.pts})</button>
                     <button type="button" class="btn btn-soft-danger btn-sm" data-fail-task="${esc(tk.id)}">✕ ${esc(t("taskFailedBtn"))}</button>`
              }
              </div>
              ${
                !kid
                  ? `<div class="task-actions-right">
                      <button type="button" class="entry-del" data-edit-task="${esc(tk.id)}" title="${esc(t("editTask"))}">✎</button>
                      <button type="button" class="entry-del" data-del-task="${esc(tk.id)}" title="${esc(t("delete"))}">🗑</button>
                    </div>`
                  : ""
              }
            </div>
          </div>`;
        })
        .join("")}
    </div>`;
  }

  function bindTaskCardActions(root, dateKey, weekStart) {
    root.querySelectorAll("[data-claim-task]").forEach((btn) => {
      btn.onclick = () => {
        const tk = activeTasks().find((x) => x.id === btn.dataset.claimTask);
        if (!tk) return;
        const now = Date.now();
        const key = taskCompletionKey(tk, dateKey, weekStart);
        if (!Array.isArray(state.data.requests)) state.data.requests = [];
        state.data.requests.push({
          id: D.uid("req"),
          kind: "points",
          taskId: tk.id,
          taskKey: key,
          catId: tk.catId || "home_help",
          pts: Number(tk.pts || 5),
          rewardId: "",
          title: tk.title,
          icon: tk.icon || getCategory(tk.catId).icon,
          date: dateKey,
          note: tk.note || "",
          status: "pending",
          createdAt: now,
          updatedAt: now
        });
        commitData();
        showToast(t("kidClaimSent"), "success");
        render();
      };
    });
    root.querySelectorAll("[data-done-task]").forEach((btn) => {
      btn.onclick = () =>
        requireUnlocked(() => {
          const tk = activeTasks().find((x) => x.id === btn.dataset.doneTask);
          if (!tk) return;
          const now = Date.now();
          const key = taskCompletionKey(tk, dateKey, weekStart);
          if (!state.data.taskCompletions) state.data.taskCompletions = {};
          state.data.taskCompletions[key] = { done: true, updatedAt: now };
          state.data.entries.push({
            id: D.uid("ent"),
            date: dateKey,
            catId: tk.catId || "home_help",
            pts: Number(tk.pts || 5),
            note: pick(tk.title),
            createdAt: now,
            updatedAt: now
          });
          commitData();
          launchConfetti();
          showToast(`+${tk.pts} ${t("pts")} — ${pick(tk.title)}`, "success");
          render();
        });
    });
    root.querySelectorAll("[data-fail-task]").forEach((btn) => {
      btn.onclick = () =>
        requireUnlocked(() => {
          const tk = activeTasks().find((x) => x.id === btn.dataset.failTask);
          if (!tk) return;
          let pen = -Math.max(1, Math.min(Number(tk.pts || 5), 10));
          const reasons = t("penaltyReasons") || [];
          openModal(
            t("taskFailedTitle"),
            `<p style="margin:0 0 10px;color:var(--text-2);font-size:13px;font-weight:600;">${esc(t("taskFailedHint"))}</p>
             <form id="failForm" class="form-grid">
               <div style="font-weight:800;font-size:15px;">${esc(tk.icon || "📋")} ${esc(pick(tk.title))}</div>
               <div class="pt-stepper">
                 <button type="button" class="pt-stepper-btn" id="fpM5">−5</button>
                 <button type="button" class="pt-stepper-btn" id="fpM1">−</button>
                 <div class="pt-stepper-val" id="fpVal" style="color:var(--danger);">${pen}</div>
                 <button type="button" class="pt-stepper-btn" id="fpP1">+</button>
               </div>
               <div class="preset-row">${reasons.map((r) => `<button type="button" class="preset-chip neg" data-freason="${esc(r)}">${esc(r)}</button>`).join("")}</div>
               <textarea id="fpNote" class="textarea" placeholder="${esc(t("notePlaceholder"))}"></textarea>
               <div class="modal-actions">
                 <button type="button" class="btn btn-soft" id="fpCancel">${esc(t("cancel"))}</button>
                 <button type="submit" class="btn btn-danger">${esc(t("saveDeduction"))}</button>
               </div>
             </form>`,
            (card) => {
              const vEl = card.querySelector("#fpVal");
              const paint = () => {
                if (pen > -1) pen = -1;
                vEl.textContent = String(pen);
              };
              card.querySelector("#fpM5").onclick = () => { pen -= 5; paint(); };
              card.querySelector("#fpM1").onclick = () => { pen -= 1; paint(); };
              card.querySelector("#fpP1").onclick = () => { pen += 1; paint(); };
              card.querySelectorAll("[data-freason]").forEach((rb) => {
                rb.onclick = () => {
                  if (ASMR) ASMR.pop();
                  card.querySelector("#fpNote").value = rb.dataset.freason;
                };
              });
              card.querySelector("#fpCancel").onclick = closeModal;
              card.querySelector("#failForm").onsubmit = (ev) => {
                ev.preventDefault();
                const now = Date.now();
                const key = taskCompletionKey(tk, dateKey, weekStart);
                if (!state.data.taskCompletions) state.data.taskCompletions = {};
                state.data.taskCompletions[key] = { done: false, failed: true, penalty: pen, updatedAt: now };
                const extraNote = card.querySelector("#fpNote").value.trim();
                state.data.entries.push({
                  id: D.uid("ent"),
                  date: dateKey,
                  catId: tk.catId || "discipline",
                  pts: pen,
                  note: `${pick(tk.title)}${extraNote ? " — " + extraNote : ""}`,
                  by: parentDisplayName(),
                  createdAt: now,
                  updatedAt: now
                });
                commitData();
                closeModal();
                if (ASMR) ASMR.softDown();
                floatPop(`${pen}`, true);
                haptic();
                showToast(`${pen} ${t("pts")} — ${pick(tk.title)}`, "error");
                render();
              };
            }
          );
        });
    });
    root.querySelectorAll("[data-edit-task]").forEach((btn) => {
      btn.onclick = () => {
        const tk = activeTasks().find((x) => x.id === btn.dataset.editTask);
        if (tk) requireUnlocked(() => openTaskModal(tk));
      };
    });
    root.querySelectorAll("[data-del-task]").forEach((btn) => {
      btn.onclick = () =>
        requireUnlocked(() => {
          const tk = (state.data.tasks || []).find((x) => x.id === btn.dataset.delTask);
          if (tk) {
            tk.deletedAt = Date.now();
            tk.updatedAt = Date.now();
            commitData();
            render();
          }
        });
    });
  }

  function openTaskModal(existing) {
    const cats = activeCategories();
    const isEdit = !!existing;
    openModal(
      isEdit ? t("editTask") : t("addTask"),
      `<form id="taskForm" class="form-grid">
        <div class="field"><label>${esc(t("taskTitleEn"))}</label><input id="tfEn" class="input" required value="${esc(existing?.title?.en || "")}" placeholder="Clean your room" /></div>
        <div class="field"><label>${esc(t("taskTitleRu"))}</label><input id="tfRu" class="input" value="${esc(existing?.title?.ru || "")}" placeholder="Убрать комнату" /></div>
        <div class="form-grid two-col">
          <div class="field"><label>${esc(t("icon"))}</label><input id="tfIcon" class="input" value="${esc(existing?.icon || "📋")}" /></div>
          <div class="field"><label>${esc(t("points"))}</label><input id="tfPts" type="number" min="1" class="input" value="${esc(existing?.pts || 10)}" /></div>
        </div>
        <div class="form-grid two-col">
          <div class="field">
            <label>${esc(t("category"))}</label>
            <select id="tfCat" class="select">
              ${cats.map((c) => `<option value="${esc(c.id)}" ${existing?.catId === c.id ? "selected" : ""}>${esc(c.icon)} ${esc(pick(c.name))}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label>${esc(t("taskFreq"))}</label>
            <select id="tfFreq" class="select">
              <option value="daily" ${!existing || existing.freq === "daily" ? "selected" : ""}>${esc(t("freqDaily"))}</option>
              <option value="weekly" ${existing?.freq === "weekly" ? "selected" : ""}>${esc(t("freqWeekly"))}</option>
              <option value="once" ${existing?.freq === "once" ? "selected" : ""}>${esc(t("freqOnce"))}</option>
            </select>
          </div>
        </div>
        <div class="field"><label>${esc(t("editEntry"))}</label><textarea id="tfNote" class="textarea" placeholder="${esc(t("taskDescPlaceholder"))}">${esc(existing?.note || "")}</textarea></div>
        <div class="modal-actions">
          <button type="button" class="btn btn-soft" id="tfCancel">${esc(t("cancel"))}</button>
          <button type="submit" class="btn btn-primary">${esc(t("save"))}</button>
        </div>
      </form>`,
      (card) => {
        card.querySelector("#tfCancel").onclick = closeModal;
        card.querySelector("#taskForm").onsubmit = (ev) => {
          ev.preventDefault();
          const en = card.querySelector("#tfEn").value.trim();
          const ru = card.querySelector("#tfRu").value.trim() || en;
          const now = Date.now();
          if (!Array.isArray(state.data.tasks)) state.data.tasks = [];
          const payload = {
            id: existing ? existing.id : D.uid("task"),
            icon: card.querySelector("#tfIcon").value.trim() || "📋",
            catId: card.querySelector("#tfCat").value,
            pts: Math.max(1, Number(card.querySelector("#tfPts").value || 5)),
            freq: card.querySelector("#tfFreq").value,
            title: { en, ru },
            note: card.querySelector("#tfNote").value.trim(),
            updatedAt: now
          };
          if (existing) {
            Object.assign(existing, payload);
          } else {
            state.data.tasks.push(payload);
          }
          commitData();
          closeModal();
          render();
        };
      }
    );
  }

  function renderGoals(container) {
    const kid = isKid();
    const ws = computeWeekStats(state.weekStart);
    const goals = activeGoals();
    const tasks = activeTasks();
    const rewards = activeRewards();
    const balance = totalAvailableBalance();
    const redemptions = activeRedemptions().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 12);

    const flameDays = computeTotalStreak();

    container.innerHTML = `
      <div class="sweet-greeting">
        <div>
          <div class="sweet-greet-main">${esc(greetingText())}</div>
          <div class="sweet-greet-sub">${esc(dailyQuote())}</div>
        </div>
        <div class="flame-pill"><span class="flame-icon">🔥</span> ${flameDays} ${esc(t("streakFlame"))}</div>
      </div>

      ${weekBarHtml()}

      <div class="balance-banner">
        <div>
          <div class="balance-lbl">${esc(t("availablePoints"))}</div>
          <div class="balance-val">${balance} ${esc(t("pts"))}</div>
        </div>
        <div style="font-size:38px;">🏆</div>
      </div>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">📋 ${esc(kid ? t("kidTasksTitle") : t("tasksTitle"))}</h2>
          ${!kid ? `<button type="button" class="btn btn-primary btn-sm" id="addTaskBtn">+ ${esc(t("addTask"))}</button>` : ""}
        </div>
        ${renderTaskCardsHtml(tasks, state.selectedDate, state.weekStart, kid)}
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🎯 ${esc(kid ? t("kidQuestsTitle") : t("weeklyGoals"))}</h2>
          ${!kid ? `<button type="button" class="btn btn-primary btn-sm" id="addGoalBtn">+ ${esc(t("addGoal"))}</button>` : ""}
        </div>
        <div class="goal-list">
          ${goals
            .map((g) => {
              const pr = computeGoalProgress(g, state.weekStart, ws);
              return `<div class="goal-card ${pr.done ? "done" : ""}">
                <div class="goal-top">
                  <div class="goal-icon">${esc(g.icon)}</div>
                  <div class="goal-info">
                    <div class="goal-title">${esc(pick(g.title))}</div>
                    <div class="goal-desc">${pr.done ? "✅ " + esc(t("goalCompleted")) : `${pr.current} / ${pr.target}`}</div>
                  </div>
                  ${
                    !kid && g.type === "manual"
                      ? `<button type="button" class="btn ${pr.done ? "btn-success" : "btn-soft"} btn-sm" data-toggle-goal="${esc(g.id)}">${pr.done ? "✓" : esc(t("markDone"))}</button>`
                      : `<span class="tag ${pr.done ? "tag-ok" : ""}">${pr.pct}%</span>`
                  }
                  ${!kid ? `<button type="button" class="entry-del" data-edit-goal="${esc(g.id)}" title="${esc(t("editGoal"))}">✎</button>` : ""}
                  ${!kid ? `<button type="button" class="entry-del" data-del-goal="${esc(g.id)}">🗑</button>` : ""}
                </div>
                <div class="progress-bar-bg">
                  <div class="progress-bar-fill" style="width:${pr.pct}%"></div>
                </div>
              </div>`;
            })
            .join("")}
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🎁 ${esc(t("rewardsShop"))}</h2>
          ${!kid ? `<button type="button" class="btn btn-primary btn-sm" id="addRewardBtn">+ ${esc(t("addReward"))}</button>` : ""}
        </div>
        <div class="reward-grid">
          ${rewards
            .map((r) => {
              const canBuy = balance >= Number(r.cost || 0);
              return `<div class="reward-card">
                <div class="reward-icon">${esc(r.icon)}</div>
                <div class="reward-info">
                  <div class="reward-title">${esc(pick(r.title))}</div>
                  <div class="reward-cost">⭐ ${r.cost} ${esc(t("pts"))}</div>
                </div>
                <button type="button" class="btn ${canBuy ? "btn-success" : "btn-soft"} btn-sm" data-redeem="${esc(r.id)}" ${canBuy ? "" : "disabled"}>${esc(kid ? t("kidRewardRequestBtn") : t("redeem"))}</button>
                ${!kid ? `<button type="button" class="entry-del" data-del-reward="${esc(r.id)}">🗑</button>` : ""}
              </div>`;
            })
            .join("")}
        </div>
      </section>

      ${
        redemptions.length
          ? `<section class="card">
              <div class="card-header"><h2 class="card-title">🛍️ ${esc(t("redeemedHistory"))}</h2></div>
              <div class="entry-list">
                ${redemptions
                  .map(
                    (rd) => `<div class="entry-item">
                      <div class="entry-emoji">${esc(rd.icon || "🎁")}</div>
                      <div class="entry-body">
                        <div class="entry-title">${esc(pick(rd.title))}</div>
                        <div class="entry-meta">${esc(formatDateShort(rd.date))}</div>
                      </div>
                      <div class="entry-pts neg">−${rd.cost}</div>
                    </div>`
                  )
                  .join("")}
              </div>
            </section>`
          : ""
      }
    `;

    bindWeekBar();
    const wizT = container.querySelector("#openWizTodayBtn");
    if (wizT) wizT.onclick = () => { if (ASMR) ASMR.pop(); openMagicWeekWizard(); };
    const wizW = container.querySelector("#openWizWeekBtn");
    if (wizW) wizW.onclick = () => { if (ASMR) ASMR.pop(); openMagicWeekWizard(state.weekStart); };
    const insT = container.querySelector("#openInsightsBtn");
    if (insT) insT.onclick = () => { if (ASMR) ASMR.pop(); haptic(); state.tab = "insights"; renderChrome(); render(); };
    const monT = container.querySelector("#openMonitorBtn");
    if (monT) monT.onclick = () => { if (ASMR) ASMR.pop(); haptic(); state.tab = "monitor"; renderChrome(); render(); };
    const hwT = container.querySelector("#openHwBtn");
    if (hwT) hwT.onclick = () => {
      const HW = window.GoshaHomeworkScanner;
      if (!HW) return;
      if (ASMR) ASMR.pop();
      haptic();
      HW.openScanner(learnCtx());
    };
    const fBtn = container.querySelector("#openFocusBtn");
    if (fBtn) fBtn.onclick = () => { if (ASMR) ASMR.pop(); openFocusQuestModal(); };
    bindTaskCardActions(container, state.selectedDate, state.weekStart);
    const at = container.querySelector("#addTaskBtn");
    if (at) at.onclick = () => requireUnlocked(() => openTaskModal(null));
    const ag = container.querySelector("#addGoalBtn");
    if (ag) ag.onclick = () => requireUnlocked(() => openAddGoalModal(null));
    const ar = container.querySelector("#addRewardBtn");
    if (ar) ar.onclick = () => requireUnlocked(openAddRewardModal);
    container.querySelectorAll("[data-edit-goal]").forEach((btn) => {
      btn.onclick = () => {
        const g = activeGoals().find((x) => x.id === btn.dataset.editGoal);
        if (g) requireUnlocked(() => openAddGoalModal(g));
      };
    });
    container.querySelectorAll("[data-toggle-goal]").forEach((btn) => {
      btn.onclick = () =>
        requireUnlocked(() => {
          const k = `${state.weekStart}__${btn.dataset.toggleGoal}`;
          const prev = state.data.goalChecks[k];
          const nextDone = !(prev && prev.done);
          state.data.goalChecks[k] = { done: nextDone, updatedAt: Date.now() };
          commitData();
          if (nextDone) launchConfetti();
          render();
        });
    });
    container.querySelectorAll("[data-del-goal]").forEach((btn) => {
      btn.onclick = () =>
        requireUnlocked(() => {
          const g = state.data.goals.find((x) => x.id === btn.dataset.delGoal);
          if (g) {
            g.deletedAt = Date.now();
            g.updatedAt = Date.now();
            commitData();
            render();
          }
        });
    });
    container.querySelectorAll("[data-redeem]").forEach((btn) => {
      btn.onclick = () => {
        const r = activeRewards().find((x) => x.id === btn.dataset.redeem);
        if (!r) return;
        if (kid) {
          submitRewardRequest(r);
          return;
        }
        requireUnlocked(() => {
          if (totalAvailableBalance() < Number(r.cost)) {
            showToast(t("notEnoughPoints"), "error");
            return;
          }
          const now = Date.now();
          state.data.redemptions.push({
            id: D.uid("rdm"),
            rewardId: r.id,
            title: r.title,
            icon: r.icon,
            cost: Number(r.cost),
            date: D.toDateKey(new Date()),
            createdAt: now,
            updatedAt: now
          });
          commitData();
          launchConfetti();
          showToast(t("rewardRedeemed"), "success");
          render();
        });
      };
    });
    container.querySelectorAll("[data-del-reward]").forEach((btn) => {
      btn.onclick = () =>
        requireUnlocked(() => {
          const r = state.data.rewards.find((x) => x.id === btn.dataset.delReward);
          if (r) {
            r.deletedAt = Date.now();
            r.updatedAt = Date.now();
            commitData();
            render();
          }
        });
    });
  }

  function openAddGoalModal(existing) {
    const cats = activeCategories();
    const gType = existing?.type || "points";
    const showCat = gType === "cat_points" || gType === "cat_days";
    openModal(
      existing ? t("editGoal") : t("addGoal"),
      `<form id="goalForm" class="form-grid">
        <div class="field"><label>${esc(t("goalTitleEn"))}</label><input id="gfEn" class="input" required value="${esc(existing?.title?.en || "")}" placeholder="Read 20 min daily" /></div>
        <div class="field"><label>${esc(t("goalTitleRu"))}</label><input id="gfRu" class="input" value="${esc(existing?.title?.ru || "")}" placeholder="Читать 20 мин каждый день" /></div>
        <div class="field"><label>${esc(t("icon"))}</label><input id="gfIcon" class="input" value="${esc(existing?.icon || "🎯")}" /></div>
        <div class="field">
          <label>${esc(t("goalType"))}</label>
          <select id="gfType" class="select">
            <option value="points" ${gType === "points" ? "selected" : ""}>${esc(t("goalTypePoints"))}</option>
            <option value="cat_points" ${gType === "cat_points" ? "selected" : ""}>${esc(t("goalTypeCatPoints"))}</option>
            <option value="cat_days" ${gType === "cat_days" ? "selected" : ""}>${esc(t("goalTypeCatDays"))}</option>
            <option value="manual" ${gType === "manual" ? "selected" : ""}>${esc(t("goalTypeManual"))}</option>
          </select>
        </div>
        <div class="field" id="gfCatWrap" style="display:${showCat ? "flex" : "none"};">
          <label>${esc(t("category"))}</label>
          <select id="gfCat" class="select">
            ${cats.map((c) => `<option value="${esc(c.id)}" ${existing?.catId === c.id ? "selected" : ""}>${esc(c.icon)} ${esc(pick(c.name))}</option>`).join("")}
          </select>
        </div>
        <div class="field"><label>${esc(t("goalTargetVal"))}</label><input id="gfTarget" type="number" min="1" class="input" value="${esc(existing?.target || 50)}" /></div>
        <div class="modal-actions">
          <button type="button" class="btn btn-soft" id="gfCancel">${esc(t("cancel"))}</button>
          <button type="submit" class="btn btn-primary">${esc(t("save"))}</button>
        </div>
      </form>`,
      (card) => {
        const typeEl = card.querySelector("#gfType");
        const catWrap = card.querySelector("#gfCatWrap");
        typeEl.onchange = () => {
          catWrap.style.display = typeEl.value === "cat_points" || typeEl.value === "cat_days" ? "flex" : "none";
        };
        card.querySelector("#gfCancel").onclick = closeModal;
        card.querySelector("#goalForm").onsubmit = (ev) => {
          ev.preventDefault();
          const en = card.querySelector("#gfEn").value.trim();
          const ru = card.querySelector("#gfRu").value.trim() || en;
          const now = Date.now();
          const payload = {
            id: existing ? existing.id : D.uid("goal"),
            icon: card.querySelector("#gfIcon").value.trim() || "🎯",
            type: typeEl.value,
            catId: card.querySelector("#gfCat").value,
            target: Math.max(1, Number(card.querySelector("#gfTarget").value || 1)),
            title: { en, ru },
            updatedAt: now
          };
          if (existing) {
            Object.assign(existing, payload);
          } else {
            state.data.goals.push(payload);
          }
          commitData();
          closeModal();
          render();
        };
      }
    );
  }

  function openAddRewardModal() {
    openModal(
      t("addReward"),
      `<form id="rewardForm" class="form-grid">
        <div class="field"><label>${esc(t("rewardTitleEn"))}</label><input id="rfEn" class="input" required placeholder="Pizza night" /></div>
        <div class="field"><label>${esc(t("rewardTitleRu"))}</label><input id="rfRu" class="input" placeholder="Вечер пиццы" /></div>
        <div class="field"><label>${esc(t("icon"))}</label><input id="rfIcon" class="input" value="🎁" /></div>
        <div class="field"><label>${esc(t("rewardCost"))}</label><input id="rfCost" type="number" min="1" class="input" value="50" /></div>
        <div class="btn-row" style="justify-content:flex-end;">
          <button type="button" class="btn btn-soft" id="rfCancel">${esc(t("cancel"))}</button>
          <button type="submit" class="btn btn-primary">${esc(t("save"))}</button>
        </div>
      </form>`,
      (card) => {
        card.querySelector("#rfCancel").onclick = closeModal;
        card.querySelector("#rewardForm").onsubmit = (ev) => {
          ev.preventDefault();
          const en = card.querySelector("#rfEn").value.trim();
          const ru = card.querySelector("#rfRu").value.trim() || en;
          state.data.rewards.push({
            id: D.uid("rew"),
            icon: card.querySelector("#rfIcon").value.trim() || "🎁",
            cost: Math.max(1, Number(card.querySelector("#rfCost").value || 10)),
            title: { en, ru },
            updatedAt: Date.now()
          });
          commitData();
          closeModal();
          render();
        };
      }
    );
  }

  function renderHistory(container) {
    const cats = activeCategories();
    const all = activeEntries().sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : (b.createdAt || 0) - (a.createdAt || 0)));

    // Build weekly archive (unique weeks)
    const weekSet = new Set([D.toDateKey(D.getMonday(new Date()))]);
    all.forEach((e) => weekSet.add(D.toDateKey(D.getMonday(e.date))));
    const weeks = Array.from(weekSet).sort().reverse();

    const q = state.historySearch.trim().toLowerCase();
    const filtered = all.filter((e) => {
      if (state.historyCat && e.catId !== state.historyCat) return false;
      if (state.historyType === "pos" && Number(e.pts) < 0) return false;
      if (state.historyType === "neg" && Number(e.pts) >= 0) return false;
      if (q) {
        const cn = pick(getCategory(e.catId).name).toLowerCase();
        if (!cn.includes(q) && !(e.note || "").toLowerCase().includes(q) && !e.date.includes(q)) return false;
      }
      return true;
    });

    container.innerHTML = `
      <section class="card">
        <div class="card-header"><h2 class="card-title">📈 ${esc(t("weeklyArchive"))}</h2></div>
        <div class="entry-list">
          ${weeks
            .map((wk) => {
              const ws = computeWeekStats(wk);
              const goals = activeGoals();
              const doneCount = goals.filter((g) => computeGoalProgress(g, wk, ws).done).length;
              return `<button type="button" class="entry-item" data-open-week="${wk}" style="text-align:left;width:100%;">
                <div class="entry-emoji">📅</div>
                <div class="entry-body">
                  <div class="entry-title">${esc(formatWeekRange(wk))}</div>
                  <div class="entry-meta">${esc(t("goalsDone"))}: ${doneCount}/${goals.length} · ${ws.activeDays}/7 ${esc(t("streak"))}</div>
                </div>
                <div class="entry-pts ${ws.total >= 0 ? "pos" : "neg"}">${ws.total >= 0 ? "+" : ""}${ws.total}</div>
              </button>`;
            })
            .join("")}
        </div>
      </section>

      <section class="card">
        <div class="card-header"><h2 class="card-title">📜 ${esc(t("todayLog"))} (${filtered.length})</h2></div>
        <div class="filter-row" style="margin-bottom:12px;">
          <input id="histSearch" class="input" placeholder="${esc(t("searchPlaceholder"))}" value="${esc(state.historySearch)}" />
          <select id="histCat" class="select">
            <option value="">${esc(t("allCategories"))}</option>
            ${cats.map((c) => `<option value="${esc(c.id)}" ${state.historyCat === c.id ? "selected" : ""}>${esc(c.icon)} ${esc(pick(c.name))}</option>`).join("")}
          </select>
          <select id="histType" class="select">
            <option value="all" ${state.historyType === "all" ? "selected" : ""}>${esc(t("allTypes"))}</option>
            <option value="pos" ${state.historyType === "pos" ? "selected" : ""}>${esc(t("onlyPositive"))}</option>
            <option value="neg" ${state.historyType === "neg" ? "selected" : ""}>${esc(t("onlyNegative"))}</option>
          </select>
        </div>
        ${
          filtered.length
            ? `<div class="entry-list">${filtered.slice(0, 150).map((e) => entryItemHtml(e, true)).join("")}</div>`
            : `<div class="empty-state"><div class="empty-emoji">🔍</div><div>${esc(t("noEntriesFilter"))}</div></div>`
        }
      </section>
    `;

    container.querySelectorAll("[data-open-week]").forEach((btn) => {
      btn.onclick = () => {
        state.weekStart = btn.dataset.openWeek;
        state.selectedDate = state.weekStart;
        state.tab = "week";
        renderChrome();
        render();
      };
    });
    container.querySelector("#histSearch").oninput = (ev) => {
      state.historySearch = ev.target.value;
      renderHistory(container);
      const inp = container.querySelector("#histSearch");
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    };
    container.querySelector("#histCat").onchange = (ev) => {
      state.historyCat = ev.target.value;
      renderHistory(container);
    };
    container.querySelector("#histType").onchange = (ev) => {
      state.historyType = ev.target.value;
      renderHistory(container);
    };
    bindDeleteEntries(container);
  }

  function openKidConnectModal() {
    let provider = state.syncCfg.provider || "github";
    let serverUrl = provider === "gitlab" ? "https://gitlab.com" : "https://api.github.com";
    let token = state.syncCfg.token || "";
    let repoHint = state.syncCfg.repo || "";
    let foundRepo = "";
    let foundBranch = "main";
    let foundKids = [];

    function paintConnect() {
      const isGL = provider === "gitlab";
      openModal(
        t("connectFamilyTitle"),
        `<p style="margin:0 0 12px;color:var(--text-2);font-size:13px;font-weight:600;">${esc(t("connectFamilySub"))}</p>
         <div class="form-grid">
           <div class="provider-tabs">
             <button type="button" class="provider-tab ${!isGL ? "active" : ""}" id="kcGH">🐙 GitHub</button>
             <button type="button" class="provider-tab ${isGL ? "active" : ""}" id="kcGL">🦊 GitLab</button>
           </div>
           <div class="field">
             <label>${esc(t("token"))}</label>
             <input id="kcToken" type="password" class="input" value="${esc(token)}" placeholder="${isGL ? "glpat-..." : "ghp_... or github_pat_..."}" autocomplete="off" />
           </div>
           <div class="field">
             <label>${esc(t("repoPath"))} (${isGL ? "optional" : "optional"})</label>
             <input id="kcHint" class="input" value="${esc(repoHint)}" placeholder="owner/family-points-private" />
           </div>
           <button type="button" class="btn btn-primary" id="kcFindBtn" style="width:100%;">🔍 ${esc(t("findKidsBtn"))}</button>
           ${
             foundKids.length
               ? `<div style="margin-top:6px;">
                    <div style="font-size:12px;font-weight:800;color:var(--text-2);margin-bottom:8px;">${esc(t("selectKidPrompt"))} (${esc(foundRepo)})</div>
                    <div class="role-picker-grid">
                      ${foundKids
                        .map(
                          (k) => `<button type="button" class="role-choice-card kid-choice" data-pick-kid="${esc(k.id)}" data-pick-kname="${esc(k.name)}">
                            <div class="role-choice-emoji">👦</div>
                            <div>
                              <div class="role-choice-title">${esc(k.name)}</div>
                              <div class="role-choice-desc">kids/${esc(k.id)}/data.json</div>
                            </div>
                          </button>`
                        )
                        .join("")}
                    </div>
                  </div>`
               : ""
           }
         </div>`,
        (card) => {
          if (!state.prefs.role) {
            const cb = card.querySelector("#modalCloseBtn");
            if (cb) cb.style.display = "none";
            const bd = document.getElementById("modalBackdrop");
            if (bd) bd.onclick = null;
          }
          card.querySelector("#kcGH").onclick = () => {
            token = card.querySelector("#kcToken").value.trim();
            repoHint = card.querySelector("#kcHint").value.trim();
            provider = "github";
            serverUrl = "https://api.github.com";
            paintConnect();
          };
          card.querySelector("#kcGL").onclick = () => {
            token = card.querySelector("#kcToken").value.trim();
            repoHint = card.querySelector("#kcHint").value.trim();
            provider = "gitlab";
            serverUrl = "https://gitlab.com";
            paintConnect();
          };
          card.querySelector("#kcFindBtn").onclick = async () => {
            token = card.querySelector("#kcToken").value.trim();
            repoHint = card.querySelector("#kcHint").value.trim();
            if (!token) {
              showToast(t("tokenMissing"), "error");
              return;
            }
            try {
              showToast(t("findingKids"));
              const res = await window.GoshaSync.discoverFamilyRepo(provider, serverUrl, token, repoHint);
              if (!res.repo || !res.kids.length) {
                foundKids = [];
                foundRepo = "";
                showToast(t("noKidsFound"), "error");
              } else {
                foundRepo = res.repo;
                foundBranch = res.branch || "main";
                foundKids = res.kids;
                if (ASMR) ASMR.sparkle();
              }
              paintConnect();
            } catch (e) {
              showToast(e.message || "Error", "error");
            }
          };
          card.querySelectorAll("[data-pick-kid]").forEach((btn) => {
            btn.onclick = async () => {
              const kidId = btn.dataset.pickKid;
              const kidName = btn.dataset.pickKname || kidId;
              state.syncCfg = {
                provider,
                serverUrl,
                repo: foundRepo,
                branch: foundBranch,
                kidSlug: kidId,
                filePath: `kids/${kidId}/data.json`,
                token,
                intervalSec: 15,
                lastSyncedAt: 0,
                lastSha: ""
              };
              S.saveSyncConfig(state.syncCfg);
              state.prefs.role = "kid";
              state.prefs.viewRole = "kid";
              state.prefs.myName = kidName;
              if (!state.prefs.myPairCode || !state.prefs.myPairCode.startsWith("S-")) {
                state.prefs.myPairCode = D.generatePairCode("S");
              }
              S.savePrefs(state.prefs);
              savePairCodes("kid", state.prefs.myPairCode, normalizePairCode(state.data.pairing?.motherCode || state.prefs.peerPairCode), kidName);
              syncEngine.restartPolling();
              await syncEngine.syncNow("pull");
              closeModal();
              launchConfetti();
              showToast(t("kidConnectedToast"), "success");
              renderChrome();
              render();
            };
          });
        }
      );
    }

    paintConnect();
  }

  function renderSettings(container) {
    const cfg = state.syncCfg;
    const isGitLab = cfg.provider === "gitlab";
    const cats = activeCategories();
    const presets = activePresets();
    const logs = syncEngine.getLogs();
    const kids = state.kidsList && state.kidsList.length ? state.kidsList : [{ id: cfg.kidSlug || "gosha", name: childName() }];
    const AI = window.GoshaLearnAI;
    const aiSec = AI ? AI.settingsSection(learnCtx()) : { html: "", bind: () => {} };
    const PIP = window.GoshaPipAgent;
    const pipSec = PIP ? PIP.settingsSection(learnCtx()) : { html: "", bind: () => {} };

    container.innerHTML = `
      <!-- Device Pairing Card -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">🔗 ${esc(t("pairModalTitle"))}</h2>
            <p class="card-sub">${esc(t("pairSubMom"))}</p>
          </div>
          <span class="tag ${isPaired() ? "tag-ok" : "tag-warn"}">${esc(isPaired() ? t("pairedStatus") : t("waitingPairStatus"))}</span>
        </div>
        <div class="field" style="margin-bottom:10px;">
          <label>${esc(t("yourNameLabel"))}</label>
          <input id="stMyName" class="input" value="${esc(state.prefs.myName || momDisplayName())}" placeholder="${esc(t("yourNamePlaceholderMom"))}" />
        </div>
        <div class="form-grid two-col">
          <div class="field">
            <label>${esc(t("myPairCode"))}</label>
            <div class="pair-code-box">
              <input id="stMyPair" class="pair-code-input" value="${esc(state.prefs.myPairCode || "")}" maxlength="12" />
              <div class="pair-code-btns">
                <button type="button" class="btn btn-soft btn-sm" id="stGenPair">↻ ${esc(t("generateCode"))}</button>
                <button type="button" class="btn btn-soft btn-sm" id="stCopyPair">📋 ${esc(t("copyCode"))}</button>
              </div>
            </div>
          </div>
          <div class="field">
            <label>${esc(t("peerPairCodeMom"))}</label>
            <input id="stPeerPair" class="input" value="${esc(state.prefs.peerPairCode || "")}" placeholder="${esc(state.data.pairing?.sonCode || "S-9T3W7X")}" style="font-family:ui-monospace,monospace;text-transform:uppercase;font-weight:800;letter-spacing:0.06em;" />
          </div>
        </div>
        <div class="btn-row" style="margin-top:12px;">
          <button type="button" class="btn btn-primary" id="stSavePair">${esc(t("savePair"))}</button>
          <button type="button" class="btn btn-soft" id="stPreviewKid">👀 ${esc(t("previewKidBtn"))}</button>
        </div>
      </section>

      <!-- Life Partner / Father Card -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">👨 ${esc(t("partnerCardTitle"))}</h2>
            <p class="card-sub">${esc(t("partnerCardSub"))}</p>
          </div>
          <span class="tag ${state.data.pairing?.fatherCode ? "tag-ok" : "tag-warn"}">${esc(state.data.pairing?.fatherCode ? t("partnerLinked") : t("partnerWaiting"))}</span>
        </div>
        <div class="form-grid two-col">
          <div class="field">
            <label>${esc(t("partnerNameLabel"))}</label>
            <input id="ptName" class="input" value="${esc(state.data.pairing?.fatherName || "")}" placeholder="${esc(t("partnerNamePlaceholder"))}" />
          </div>
          <div class="field">
            <label>${esc(t("partnerAccessLabel"))}</label>
            <select id="ptAccess" class="select">
              <option value="manage" ${dadCanManage() ? "selected" : ""}>${esc(t("partnerFullManage"))}</option>
              <option value="monitor" ${!dadCanManage() ? "selected" : ""}>${esc(t("partnerMonitorOnly"))}</option>
            </select>
          </div>
        </div>
        <div class="field" style="margin-top:10px;">
          <label>${esc(t("partnerCodeLabel"))}</label>
          <div class="pair-code-box">
            <input id="ptCode" class="pair-code-input" value="${esc(state.data.pairing?.fatherCode || "")}" placeholder="D-XXXXXX" maxlength="12" />
            <div class="pair-code-btns">
              <button type="button" class="btn btn-soft btn-sm" id="ptGenBtn">↻ ${esc(t("generateCode"))}</button>
              <button type="button" class="btn btn-soft btn-sm" id="ptCopyBtn">📋 ${esc(t("copyCode"))}</button>
            </div>
          </div>
        </div>
        <div class="btn-row" style="margin-top:12px;">
          <button type="button" class="btn btn-primary" id="ptSaveBtn">${esc(t("save"))}</button>
          ${state.data.pairing?.fatherCode ? `<button type="button" class="btn btn-danger btn-sm" id="ptRemBtn">${esc(t("partnerRemoveBtn"))}</button>` : ""}
        </div>
      </section>

      <!-- Sync Section -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">☁️ ${esc(t("syncTitle"))}</h2>
            <p class="card-sub">${esc(t("syncSub"))}</p>
          </div>
        </div>
        <div class="form-grid">
          <div class="field">
            <label>${esc(t("provider"))}</label>
            <div class="provider-tabs">
              <button type="button" class="provider-tab ${!isGitLab ? "active" : ""}" id="provGithub">🐙 GitHub</button>
              <button type="button" class="provider-tab ${isGitLab ? "active" : ""}" id="provGitlab">🦊 GitLab</button>
            </div>
          </div>
          <div class="field">
            <label>${esc(t("token"))}</label>
            <div class="input-with-btn">
              <input id="syToken" type="password" class="input" value="${esc(isLocked() ? "••••••••" : cfg.token)}" placeholder="${isGitLab ? "glpat-..." : "ghp_... or github_pat_..."}" autocomplete="off" />
              <button type="button" class="btn btn-soft" id="syEye">👁</button>
            </div>
          </div>
          <div class="form-grid two-col">
            <div class="field">
              <label>${esc(t("repoNameLabel"))}</label>
              <input id="syRepoName" class="input" value="family-points-private" placeholder="family-points-private" />
            </div>
            <div class="field">
              <label>${esc(t("activeKidLabel"))}</label>
              <input id="syKidName" class="input" value="${esc(childName())}" placeholder="Gosha" />
            </div>
          </div>
          <button type="button" class="btn btn-success" id="syAutoSetupBtn" style="width:100%;">⚡ ${esc(t("autoSetupBtn"))}</button>

          <div class="form-grid two-col">
            <div class="field">
              <label>${esc(t("serverUrl"))}</label>
              <input id="syServer" class="input" value="${esc(cfg.serverUrl)}" placeholder="${isGitLab ? "https://gitlab.com" : "https://api.github.com"}" />
            </div>
            <div class="field">
              <label>${esc(t("repoPath"))}</label>
              <input id="syRepo" class="input" value="${esc(cfg.repo)}" placeholder="${isGitLab ? "group/family-points-private" : "username/family-points-private"}" />
            </div>
          </div>
          <div class="form-grid two-col">
            <div class="field">
              <label>${esc(t("branch"))}</label>
              <input id="syBranch" class="input" value="${esc(cfg.branch || "main")}" placeholder="main" />
            </div>
            <div class="field">
              <label>${esc(t("filePath"))}</label>
              <input id="syPath" class="input" value="${esc(cfg.filePath || "kids/gosha/data.json")}" />
            </div>
          </div>
          <div class="field">
            <label>${esc(t("kidsFoldersTitle"))}</label>
            <div class="preset-row">
              ${kids
                .map(
                  (k) => `<button type="button" class="preset-chip ${cfg.kidSlug === k.id ? "pos" : ""}" data-switch-kid="${esc(k.id)}" data-switch-kname="${esc(k.name)}">👦 ${esc(k.name)} <small style="opacity:0.7;">/${esc(k.id)}</small></button>`
                )
                .join("")}
              <button type="button" class="preset-chip" id="syAddKidBtn">+ ${esc(t("addKidBtn"))}</button>
            </div>
          </div>
          <div class="field">
            <label>${esc(t("autoSync"))}</label>
            <select id="syInterval" class="select">
              <option value="0" ${Number(cfg.intervalSec) === 0 ? "selected" : ""}>${esc(t("off"))}</option>
              <option value="15" ${Number(cfg.intervalSec) === 15 ? "selected" : ""}>${esc(t("every15s"))}</option>
              <option value="30" ${Number(cfg.intervalSec) === 30 ? "selected" : ""}>${esc(t("every30s"))}</option>
              <option value="60" ${Number(cfg.intervalSec) === 60 ? "selected" : ""}>${esc(t("every60s"))}</option>
              <option value="300" ${Number(cfg.intervalSec) === 300 ? "selected" : ""}>${esc(t("every5m"))}</option>
            </select>
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-primary" id="sySaveBtn">${esc(t("saveSync"))}</button>
            <button type="button" class="btn btn-soft" id="syTestBtn">${esc(t("testConn"))}</button>
            <button type="button" class="btn btn-success" id="syNowBtn">↻ ${esc(t("syncNow"))}</button>
            <button type="button" class="btn btn-soft" id="syPullBtn">↓ ${esc(t("forcePull"))}</button>
            <button type="button" class="btn btn-soft" id="syPushBtn">↑ ${esc(t("forcePush"))}</button>
          </div>
          <div id="lastSyncedLabel" class="card-sub">${esc(formatLastSynced())}</div>
          <div class="sync-log" id="syncLogBox">${logs.length ? logs.map((l) => `<div>${esc(l)}</div>`).join("") : "<div>—</div>"}</div>
        </div>
      </section>

      <!-- Telegram Core Plugin Card -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">✈️ ${esc(t("tgPluginTitle"))}</h2>
            <p class="card-sub">${esc(t("tgPluginSub"))}</p>
          </div>
          <label style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:12px;">
            <input type="checkbox" id="tgEnabled" ${TG && TG.loadConfig().enabled ? "checked" : ""} />
            ${esc(TG && TG.loadConfig().enabled ? "ON" : "OFF")}
          </label>
        </div>
        <div class="form-grid">
          <div class="form-grid two-col">
            <div class="field"><label>${esc(t("tgBotToken"))}</label><input id="tgBotTok" type="password" class="input" value="${esc(TG ? TG.loadConfig().botToken : "")}" placeholder="123456:ABC-..." autocomplete="off" /></div>
            <div class="field"><label>${esc(t("tgChatId"))}</label><input id="tgChatId" class="input" value="${esc(TG ? TG.loadConfig().chatId : "")}" placeholder="-1001234567890" /></div>
          </div>
          <div class="form-grid two-col">
            <div class="field"><label>${esc(t("tgMomUser"))}</label><input id="tgMomU" class="input" value="${esc(TG ? TG.loadConfig().momUsername : "")}" placeholder="@mom_name" /></div>
            <div class="field"><label>${esc(t("tgDadUser"))}</label><input id="tgDadU" class="input" value="${esc(TG ? TG.loadConfig().dadUsername : "")}" placeholder="@dad_name" /></div>
          </div>
          <div class="field"><label>${esc(t("tgKidUser"))}</label><input id="tgKidU" class="input" value="${esc(TG ? TG.loadConfig().kidUsername : "")}" placeholder="@kid_name" /></div>
          <div class="btn-row">
            <button type="button" class="btn btn-primary" id="tgSaveBtn">✈️ ${esc(t("tgSaveTest"))}</button>
          </div>
        </div>
      </section>

      <!-- Profile & Appearance -->
      <section class="card">
        <div class="card-header"><h2 class="card-title">👦 ${esc(t("settingsProfile"))}</h2></div>
        <div class="form-grid two-col">
          <div class="field"><label>${esc(t("childNameEn"))}</label><input id="pfEn" class="input" value="${esc(state.data.profile?.childName?.en || "Gosha")}" /></div>
          <div class="field"><label>${esc(t("childNameRu"))}</label><input id="pfRu" class="input" value="${esc(state.data.profile?.childName?.ru || "Гоша")}" /></div>
          <div class="field"><label>${esc(t("weeklyTarget"))}</label><input id="pfTarget" type="number" min="10" class="input" value="${esc(state.data.profile?.weeklyTarget || 100)}" /></div>
          <div class="field">
            <label>${esc(t("theme"))}</label>
            <select id="pfTheme" class="select">
              <option value="system" ${state.prefs.theme === "system" ? "selected" : ""}>${esc(t("themeSystem"))}</option>
              <option value="light" ${state.prefs.theme === "light" ? "selected" : ""}>${esc(t("themeLight"))}</option>
              <option value="dark" ${state.prefs.theme === "dark" ? "selected" : ""}>${esc(t("themeDark"))}</option>
            </select>
          </div>
          <div class="field" style="grid-column:1/-1;">
            <label style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:13px;">
              <input type="checkbox" id="pfCalm" ${state.prefs.calm ? "checked" : ""} />
              🧘 ${esc(t("uiCalm"))}
            </label>
            <div class="setting-item-desc">${esc(t("uiCalmDesc"))}</div>
          </div>
        </div>
        <div class="btn-row" style="margin-top:12px;">
          <button type="button" class="btn btn-primary" id="pfSaveBtn">${esc(t("save"))}</button>
        </div>

        <div class="setting-item" style="margin-top:10px;">
          <div>
            <div class="setting-item-title">🔒 ${esc(t("parentPin"))}</div>
            <div class="setting-item-desc">${esc(t("parentPinDesc"))} · <strong>${esc(state.prefs.parentPin ? t("pinSetLabel") : t("pinNotSet"))}</strong></div>
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-soft btn-sm" id="pinSetBtn">${esc(t("setPin"))}</button>
            ${state.prefs.parentPin ? `<button type="button" class="btn btn-danger btn-sm" id="pinRemBtn">${esc(t("removePin"))}</button>` : ""}
          </div>
        </div>
      </section>

      <!-- Local File Memory & Backup -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">💾 ${esc(t("storageTitle"))}</h2>
            <p class="card-sub">${esc(S.hasNative() ? t("storageNative") : t("storageWeb"))}</p>
          </div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-primary" id="expBtn">📤 ${esc(t("exportJson"))}</button>
          <button type="button" class="btn btn-soft" id="impBtn">📥 ${esc(t("importJson"))}</button>
          <button type="button" class="btn btn-soft" id="demoBtn">✨ ${esc(t("resetDemo"))}</button>
          <button type="button" class="btn btn-danger" id="clearBtn">🗑 ${esc(t("clearAll"))}</button>
        </div>
      </section>

      ${aiSec.html}

      ${pipSec.html}

      <!-- Manage Categories -->
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">🏷️ ${esc(t("categoriesTitle"))}</h2>
          <button type="button" class="btn btn-primary btn-sm" id="addCatBtn">+ ${esc(t("addCategory"))}</button>
        </div>
        <div class="manage-list">
          ${cats
            .map(
              (c) => `<div class="manage-item">
                <span style="font-size:22px;">${esc(c.icon)}</span>
                <div style="flex:1;min-width:0;">
                  <div style="font-weight:800;">${esc(c.name.en)} / ${esc(c.name.ru)}</div>
                  <div style="font-size:12px;color:var(--text-3);">${esc(t("defaultPts"))}: +${c.defaultPts}</div>
                </div>
                <button type="button" class="entry-del" data-del-cat="${esc(c.id)}">🗑</button>
              </div>`
            )
            .join("")}
        </div>
      </section>

      <!-- Manage Quick Presets -->
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">⚡ ${esc(t("presetsTitle"))}</h2>
          <button type="button" class="btn btn-primary btn-sm" id="addPresetBtn">+ ${esc(t("addPreset"))}</button>
        </div>
        <div class="manage-list">
          ${presets
            .map(
              (p) => `<div class="manage-item">
                <span style="font-size:20px;">${esc(getCategory(p.catId).icon)}</span>
                <div style="flex:1;min-width:0;">
                  <div style="font-weight:700;">${esc(p.label.en)} / ${esc(p.label.ru)}</div>
                </div>
                <span class="tag ${p.pts >= 0 ? "tag-ok" : "tag-err"}">${p.pts >= 0 ? "+" : ""}${p.pts}</span>
                <button type="button" class="entry-del" data-del-preset="${esc(p.id)}">🗑</button>
              </div>`
            )
            .join("")}
        </div>
      </section>
    `;

    aiSec.bind(container, () => renderSettings(container));
    pipSec.bind(container, () => renderSettings(container));

    container.querySelector("#stCopyPair").onclick = () => copyText(normalizePairCode(container.querySelector("#stMyPair").value));
    container.querySelector("#stGenPair").onclick = () => {
      container.querySelector("#stMyPair").value = D.generatePairCode("M");
    };
    container.querySelector("#stSavePair").onclick = () => {
      savePairCodes(isDeviceDad() ? "dad" : "mom", container.querySelector("#stMyPair").value, container.querySelector("#stPeerPair").value, container.querySelector("#stMyName").value);
      showToast(t("pairSaved"), "success");
      renderChrome();
      renderSettings(container);
    };
    container.querySelector("#stPreviewKid").onclick = () => enterKidPreview();

    // Life Partner / Father management
    container.querySelector("#ptGenBtn").onclick = () => {
      container.querySelector("#ptCode").value = D.generatePairCode("D");
    };
    container.querySelector("#ptCopyBtn").onclick = () => {
      const val = normalizePairCode(container.querySelector("#ptCode").value);
      if (val) copyText(val);
    };
    container.querySelector("#ptSaveBtn").onclick = () => {
      requireUnlocked(() => {
        if (!state.data.pairing) {
          state.data.pairing = { motherCode: "", motherName: "", fatherCode: "", fatherName: "", fatherCanManage: true, sonCode: "", sonName: "", motherUpdatedAt: 0, fatherUpdatedAt: 0, sonUpdatedAt: 0 };
        }
        state.data.pairing.fatherName = container.querySelector("#ptName").value.trim() || t("roleDad");
        state.data.pairing.fatherCode = normalizePairCode(container.querySelector("#ptCode").value) || D.generatePairCode("D");
        state.data.pairing.fatherCanManage = container.querySelector("#ptAccess").value === "manage";
        state.data.pairing.fatherUpdatedAt = Date.now();
        commitData();
        showToast(t("partnerSaved"), "success");
        renderSettings(container);
      });
    };
    const ptRem = container.querySelector("#ptRemBtn");
    if (ptRem) {
      ptRem.onclick = () =>
        requireUnlocked(() => {
          state.data.pairing.fatherCode = "";
          state.data.pairing.fatherName = "";
          state.data.pairing.fatherUpdatedAt = Date.now();
          commitData();
          showToast(t("partnerRemoved"));
          renderSettings(container);
        });
    }

    // Provider & Private Repo Auto-Setup
    const readSyncForm = () => {
      const iv = Number(container.querySelector("#syInterval").value || 15);
      const rawTok = (container.querySelector("#syToken")?.value || "").trim();
      const token = isLocked() || rawTok === "••••••••" || !rawTok ? state.syncCfg.token || "" : rawTok;
      return {
        ...state.syncCfg,
        serverUrl: (container.querySelector("#syServer")?.value || state.syncCfg.serverUrl || "").trim(),
        repo: (container.querySelector("#syRepo")?.value || state.syncCfg.repo || "").trim(),
        branch: (container.querySelector("#syBranch")?.value || state.syncCfg.branch || "main").trim() || "main",
        filePath: (container.querySelector("#syPath")?.value || state.syncCfg.filePath || "kids/gosha/data.json").trim() || "kids/gosha/data.json",
        token,
        intervalSec: iv
      };
    };

    container.querySelector("#syAutoSetupBtn").onclick = () =>
      requireUnlocked(async () => {
        const cur = readSyncForm();
        if (!cur.token) {
          showToast(t("tokenMissing"), "error");
          return;
        }
        const repoName = container.querySelector("#syRepoName").value.trim() || "family-points-private";
        const kidName = container.querySelector("#syKidName").value.trim() || childName();
        try {
          showToast(t("autoSettingUp"));
          const res = await window.GoshaSync.autoSetupFamilyRepo(cur, repoName, kidName, state.data);
          state.syncCfg = res.cfg;
          state.kidsList = res.kids;
          S.saveSyncConfig(state.syncCfg);
          syncEngine.restartPolling();
          launchConfetti();
          showToast(t("autoSetupDone"), "success");
          updateSyncPill();
          renderSettings(container);
        } catch (e) {
          showToast(e.message || "Error", "error");
        }
      });

    container.querySelector("#syAddKidBtn").onclick = () =>
      requireUnlocked(() => {
      openModal(
        t("addKidBtn"),
        `<form id="addKidForm" class="form-grid">
          <div class="field"><label>${esc(t("addKidPrompt"))}</label><input id="akName" class="input" required placeholder="Katya" /></div>
          <div class="modal-actions">
            <button type="button" class="btn btn-soft" id="akCancel">${esc(t("cancel"))}</button>
            <button type="submit" class="btn btn-primary">${esc(t("save"))}</button>
          </div>
        </form>`,
        (card) => {
          card.querySelector("#akCancel").onclick = closeModal;
          card.querySelector("#addKidForm").onsubmit = async (ev) => {
            ev.preventDefault();
            const nm = card.querySelector("#akName").value.trim();
            if (!nm) return;
            const slug = window.GoshaSync.slugifyKid(nm);
            const cur = readSyncForm();
            closeModal();
            try {
              if (window.GoshaSync.isConfigured(cur)) {
                showToast(t("autoSettingUp"));
                const fresh = D.createInitialState(false);
                fresh.profile.childName = { en: nm, ru: nm };
                const res = await window.GoshaSync.autoSetupFamilyRepo({ ...cur, kidSlug: slug }, "", nm, fresh);
                state.kidsList = res.kids;
                state.syncCfg = res.cfg;
                S.saveSyncConfig(state.syncCfg);
                syncEngine.restartPolling();
                await syncEngine.syncNow("pull");
              } else {
                state.kidsList = [...(state.kidsList || []).filter((k) => k.id !== slug), { id: slug, name: nm }];
              }
              showToast(t("kidFolderReady"), "success");
              renderChrome();
              renderSettings(container);
            } catch (e) {
              showToast(e.message || "Error", "error");
            }
          };
        }
      );
      });

    container.querySelectorAll("[data-switch-kid]").forEach((btn) => {
      btn.onclick = () =>
        requireUnlocked(async () => {
          const slug = btn.dataset.switchKid;
          state.syncCfg.kidSlug = slug;
          state.syncCfg.filePath = `kids/${slug}/data.json`;
          S.saveSyncConfig(state.syncCfg);
          if (window.GoshaSync.isConfigured(state.syncCfg)) {
            await syncEngine.syncNow("pull");
          }
          renderChrome();
          renderSettings(container);
        });
    });

    const ghBtn = container.querySelector("#provGithub");
    const glBtn = container.querySelector("#provGitlab");
    const eyeBtn = container.querySelector("#syEye");
    if (ghBtn) {
      ghBtn.onclick = () => {
        state.syncCfg = { ...readSyncForm(), provider: "github", serverUrl: "https://api.github.com" };
        renderSettings(container);
      };
    }
    if (glBtn) {
      glBtn.onclick = () => {
        state.syncCfg = { ...readSyncForm(), provider: "gitlab", serverUrl: "https://gitlab.com" };
        renderSettings(container);
      };
    }
    if (eyeBtn) {
      eyeBtn.onclick = () => {
        const inp = container.querySelector("#syToken");
        inp.type = inp.type === "password" ? "text" : "password";
      };
    }
    container.querySelector("#sySaveBtn").onclick = () => {
      requireUnlocked(() => {
        state.syncCfg = readSyncForm();
        S.saveSyncConfig(state.syncCfg);
        syncEngine.restartPolling();
        showToast(t("syncSaved"), "success");
        updateSyncPill();
      });
    };
    container.querySelector("#syTestBtn").onclick = () =>
      requireUnlocked(async () => {
        state.syncCfg = readSyncForm();
        const tmp = effectiveSyncConfig();
        if (!window.GoshaSync.isConfigured(tmp)) {
          showToast(t("tokenMissing"), "error");
          return;
        }
        try {
          const res = await syncEngine.testConnection(tmp);
          showToast(res.exists ? t("connOk") : t("fileNotFoundInit"), "success");
        } catch (e) {
          showToast(e.message || "Error", "error");
        }
      });
    container.querySelector("#syNowBtn").onclick = () =>
      requireUnlocked(async () => {
        state.syncCfg = readSyncForm();
        S.saveSyncConfig(state.syncCfg);
        syncEngine.restartPolling();
        const r = await syncEngine.syncNow("merge");
        if (r && r.ok) showToast(t("syncComplete"), "success");
        else if (r && r.error) showToast(r.error, "error");
        else if (r && r.skipped) showToast(t("tokenMissing"), "error");
      });
    container.querySelector("#syPullBtn").onclick = () =>
      requireUnlocked(async () => {
        state.syncCfg = readSyncForm();
        S.saveSyncConfig(state.syncCfg);
        const r = await syncEngine.syncNow("pull");
        if (r && r.ok) showToast(t("syncComplete"), "success");
        else if (r && r.error) showToast(r.error, "error");
      });
    container.querySelector("#syPushBtn").onclick = () =>
      requireUnlocked(async () => {
        state.syncCfg = readSyncForm();
        S.saveSyncConfig(state.syncCfg);
        const r = await syncEngine.syncNow("push");
        if (r && r.ok) showToast(t("syncComplete"), "success");
        else if (r && r.error) showToast(r.error, "error");
      });

    const tgSaveBtn = container.querySelector("#tgSaveBtn");
    if (tgSaveBtn && TG) {
      tgSaveBtn.onclick = () =>
        requireUnlocked(async () => {
          const nextTg = {
            enabled: container.querySelector("#tgEnabled").checked,
            botToken: container.querySelector("#tgBotTok").value.trim(),
            chatId: container.querySelector("#tgChatId").value.trim(),
            momUsername: container.querySelector("#tgMomU").value.trim(),
            dadUsername: container.querySelector("#tgDadU").value.trim(),
            kidUsername: container.querySelector("#tgKidU").value.trim(),
            notifyEvents: true
          };
          TG.saveConfig(nextTg);
          showToast(t("tgSaved"), "success");
          if (TG.isReady(nextTg)) {
            try {
              await TG.sendMessage(`✅ ${childName()} Points & Goals — Telegram Core Plugin connected!`, nextTg);
              showToast(t("tgTestSent"), "success");
            } catch (e) {
              showToast(e.message || "Error", "error");
            }
          }
          renderSettings(container);
        });
    }

    // Profile save
    container.querySelector("#pfSaveBtn").onclick = () => {
      requireUnlocked(() => {
        state.data.profile = {
          childName: {
            en: container.querySelector("#pfEn").value.trim() || "Gosha",
            ru: container.querySelector("#pfRu").value.trim() || "Гоша"
          },
          weeklyTarget: Math.max(10, Number(container.querySelector("#pfTarget").value || 100)),
          updatedAt: Date.now()
        };
        state.prefs.theme = container.querySelector("#pfTheme").value;
        state.prefs.calm = !!container.querySelector("#pfCalm")?.checked;
        S.savePrefs(state.prefs);
        applyTheme();
        commitData();
        renderChrome();
        showToast(t("added"), "success");
      });
    };

    container.querySelector("#pinSetBtn").onclick = () =>
      requireUnlocked(() => {
      openModal(
        t("setPin"),
        `<form id="pinForm" class="form-grid">
          <div class="field"><label>${esc(t("parentPin"))}</label><input id="newPin" type="password" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" class="input" required placeholder="1234" /></div>
          <div class="btn-row" style="justify-content:flex-end;">
            <button type="button" class="btn btn-soft" id="pnCancel">${esc(t("cancel"))}</button>
            <button type="submit" class="btn btn-primary">${esc(t("save"))}</button>
          </div>
        </form>`,
        (card) => {
          card.querySelector("#pnCancel").onclick = closeModal;
          card.querySelector("#pinForm").onsubmit = (ev) => {
            ev.preventDefault();
            const v = card.querySelector("#newPin").value.trim();
            if (!/^\d{4}$/.test(v)) return;
            state.prefs.parentPin = v;
            state.prefs.pinLocked = false;
            S.savePrefs(state.prefs);
            closeModal();
            renderChrome();
            render();
          };
        }
      );
      });

    const pinRem = container.querySelector("#pinRemBtn");
    if (pinRem)
      pinRem.onclick = () =>
        requireUnlocked(() => {
          state.prefs.parentPin = "";
          state.prefs.pinLocked = false;
          S.savePrefs(state.prefs);
          renderChrome();
          render();
        });

    // Backup & Storage
    container.querySelector("#expBtn").onclick = () =>
      requireUnlocked(() => {
        S.exportJsonFile(state.data);
        showToast(t("exportSaved"), "success");
      });
    container.querySelector("#impBtn").onclick = () => {
      requireUnlocked(() => document.getElementById("importFileInput").click());
    };
    container.querySelector("#demoBtn").onclick = () =>
      requireUnlocked(() =>
        confirmModal(t("confirmResetDemo"), () => {
          state.data = D.createInitialState(true);
          commitData();
          showToast(t("demoLoaded"), "success");
          render();
        })
      );
    container.querySelector("#clearBtn").onclick = () =>
      requireUnlocked(() =>
        confirmModal(
          t("confirmClear"),
          () => {
            const keepProfile = state.data.profile;
            const keepPairing = state.data.pairing;
            const keepAiCfg = state.data.aiConfig;
            const keepAiProv = state.data.aiProviders;
            const keepSyncVisible = true;
            state.data = D.createInitialState(false);
            if (keepProfile) state.data.profile = keepProfile;
            if (keepPairing) state.data.pairing = keepPairing;
            if (keepAiCfg) state.data.aiConfig = keepAiCfg;
            if (keepAiProv) state.data.aiProviders = keepAiProv;
            commitData();
            showToast(t("dataCleared"), "success");
            render();
          },
          true
        )
      );

    // Categories & Presets management
    container.querySelector("#addCatBtn").onclick = () =>
      requireUnlocked(() =>
        openModal(
          t("addCategory"),
          `<form id="catForm" class="form-grid">
            <div class="field"><label>${esc(t("nameEn"))}</label><input id="cfEn" class="input" required /></div>
            <div class="field"><label>${esc(t("nameRu"))}</label><input id="cfRu" class="input" /></div>
            <div class="form-grid two-col">
              <div class="field"><label>${esc(t("icon"))}</label><input id="cfIcon" class="input" value="⭐" /></div>
              <div class="field"><label>${esc(t("defaultPts"))}</label><input id="cfPts" type="number" min="1" class="input" value="5" /></div>
            </div>
            <div class="field"><label>${esc(t("color"))}</label><input id="cfColor" type="color" class="input" value="#3B5BDB" style="height:44px;padding:4px;" /></div>
            <div class="btn-row" style="justify-content:flex-end;">
              <button type="button" class="btn btn-soft" id="cfCancel">${esc(t("cancel"))}</button>
              <button type="submit" class="btn btn-primary">${esc(t("save"))}</button>
            </div>
          </form>`,
          (card) => {
            card.querySelector("#cfCancel").onclick = closeModal;
            card.querySelector("#catForm").onsubmit = (ev) => {
              ev.preventDefault();
              const en = card.querySelector("#cfEn").value.trim();
              const ru = card.querySelector("#cfRu").value.trim() || en;
              state.data.categories.push({
                id: D.uid("cat"),
                icon: card.querySelector("#cfIcon").value.trim() || "⭐",
                color: card.querySelector("#cfColor").value || "#3B5BDB",
                defaultPts: Math.max(1, Number(card.querySelector("#cfPts").value || 5)),
                name: { en, ru },
                updatedAt: Date.now()
              });
              commitData();
              closeModal();
              render();
            };
          }
        )
      );

    container.querySelectorAll("[data-del-cat]").forEach((btn) => {
      btn.onclick = () =>
        requireUnlocked(() => {
          const c = state.data.categories.find((x) => x.id === btn.dataset.delCat);
          if (c) {
            c.deletedAt = Date.now();
            c.updatedAt = Date.now();
            commitData();
            render();
          }
        });
    });

    container.querySelector("#addPresetBtn").onclick = () =>
      requireUnlocked(() =>
        openModal(
          t("addPreset"),
          `<form id="prForm" class="form-grid">
            <div class="field"><label>${esc(t("category"))}</label>
              <select id="prCat" class="select">${cats.map((c) => `<option value="${esc(c.id)}">${esc(c.icon)} ${esc(pick(c.name))}</option>`).join("")}</select>
            </div>
            <div class="field"><label>${esc(t("nameEn"))}</label><input id="prEn" class="input" required /></div>
            <div class="field"><label>${esc(t("nameRu"))}</label><input id="prRu" class="input" /></div>
            <div class="field"><label>${esc(t("points"))}</label><input id="prPts" type="number" class="input" value="5" /></div>
            <div class="btn-row" style="justify-content:flex-end;">
              <button type="button" class="btn btn-soft" id="prCancel">${esc(t("cancel"))}</button>
              <button type="submit" class="btn btn-primary">${esc(t("save"))}</button>
            </div>
          </form>`,
          (card) => {
            card.querySelector("#prCancel").onclick = closeModal;
            card.querySelector("#prForm").onsubmit = (ev) => {
              ev.preventDefault();
              const en = card.querySelector("#prEn").value.trim();
              const ru = card.querySelector("#prRu").value.trim() || en;
              const pts = Number(card.querySelector("#prPts").value || 5);
              if (!pts) return;
              state.data.presets.push({
                id: D.uid("pre"),
                catId: card.querySelector("#prCat").value,
                pts,
                label: { en, ru },
                updatedAt: Date.now()
              });
              commitData();
              closeModal();
              render();
            };
          }
        )
      );

    container.querySelectorAll("[data-del-preset]").forEach((btn) => {
      btn.onclick = () =>
        requireUnlocked(() => {
          const p = state.data.presets.find((x) => x.id === btn.dataset.delPreset);
          if (p) {
            p.deletedAt = Date.now();
            p.updatedAt = Date.now();
            commitData();
            render();
          }
        });
    });
  }

  function activeMessages() {
    return (state.data.messages || [])
      .filter((m) => !m.deletedAt)
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  }

  function unreadChatCount() {
    if (state.tab === "chat") return 0;
    const seenAt = Number(state.prefs.chatSeenAt || 0);
    const myRole = isKid() ? "kid" : state.prefs.role || "mom";
    return activeMessages().filter((m) => Number(m.createdAt || 0) > seenAt && m.senderRole !== myRole).length;
  }

  function familyCallRoomId() {
    const seed = [
      state.syncCfg.repo || "local-family",
      state.syncCfg.kidSlug || "gosha",
      state.data.pairing?.motherCode || "M",
      state.data.pairing?.sonCode || "S"
    ].join("|");
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < seed.length; i++) {
      const ch = seed.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 0x01000193);
      h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b);
    }
    const hex = ((h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0"));
    return `GoshaFamily-${hex}`;
  }

  function sendChatMessage(text, kind, room) {
    const clean = String(text || "").trim();
    if (!clean) return;
    if (!Array.isArray(state.data.messages)) state.data.messages = [];
    const now = Date.now();
    const myRole = isKid() ? "kid" : state.prefs.role || "mom";
    const myName = isKid() ? kidDisplayName() : parentDisplayName();
    state.data.messages.push({
      id: D.uid("msg"),
      senderRole: myRole,
      senderName: myName,
      text: clean,
      kind: kind || "text",
      room: room || "",
      createdAt: now,
      updatedAt: now
    });
    state.prefs.chatSeenAt = now;
    S.savePrefs(state.prefs);
    commitData();
    if (TG && TG.isReady()) {
      TG.notify(`${myName}: ${clean}`);
    }
    if (ASMR) ASMR.whoosh();
    haptic();
    render();
  }

  function openCallModal(roomId, isVideo) {
    const room = roomId || familyCallRoomId();
    const name = isKid() ? kidDisplayName() : parentDisplayName();
    // disableDeepLinking — Jitsi loves to bounce Android into intent:// and crash the WebView.
    const hash = "#config.prejoinPageEnabled=false&config.disableDeepLinking=true&config.startWithVideoMuted=" + (isVideo ? "false" : "true") + "&userInfo.displayName=" + encodeURIComponent(name);
    const url = `https://meet.jit.si/${encodeURIComponent(room)}${hash}`;

    openModal(
      `${isVideo ? "📹" : "📞"} ${t("callRoomTitle")}`,
      `<div class="form-grid">
         <div class="call-iframe-wrap" id="callWrap">
           <div class="empty-state" id="callHint">
             <div class="empty-emoji">${isVideo ? "📹" : "📞"}</div>
             <div>${esc(t("callHint"))}</div>
             <div class="card-sub">${esc(t("callHintSub"))}</div>
           </div>
         </div>
         <div class="modal-actions">
           <button type="button" class="btn btn-soft" id="callCopyBtn">📋 ${esc(t("copyCode"))}</button>
           <button type="button" class="btn btn-soft" id="callExtBtn">↗ ${esc(t("callOpenExt"))}</button>
           <button type="button" class="btn btn-danger" id="callEndBtn">${esc(t("callEndBtn"))}</button>
         </div>
       </div>`,
      (card) => {
        const openExt = () => {
          const u = "https://meet.jit.si/" + encodeURIComponent(room) + hash;
          if (window.GoshaNative && typeof window.GoshaNative.openExternalUrl === "function") {
            window.GoshaNative.openExternalUrl(u);
          } else {
            window.open(u, "_blank");
          }
        };
        card.querySelector("#callCopyBtn").onclick = () => {
          const u = "https://meet.jit.si/" + encodeURIComponent(room);
          if (navigator.clipboard) navigator.clipboard.writeText(u).then(() => showToast(t("codeCopied"), "success"));
        };
        card.querySelector("#callExtBtn").onclick = openExt;
        card.querySelector("#callEndBtn").onclick = closeModal;

        // Prefer the official Jitsi IFrame API: it does not bounce to intent://.
        function mount() {
          const wrap = card.querySelector("#callWrap");
          if (!wrap) return;
          if (typeof JitsiMeetExternalAPI === "undefined") {
            const s = document.createElement("script");
            s.src = "https://meet.jit.si/external_api.js";
            s.onload = () => mount();
            s.onerror = () => {
              wrap.innerHTML = `<iframe class="call-iframe" src="${esc(url)}" allow="camera; microphone; fullscreen; display-capture; autoplay" allowfullscreen></iframe>`;
            };
            document.head.appendChild(s);
            return;
          }
          try {
            wrap.innerHTML = "";
            // eslint-disable-next-line no-new
            new JitsiMeetExternalAPI("meet.jit.si", {
              roomName: room,
              parentNode: wrap,
              width: "100%",
              height: "100%",
              configOverwrite: {
                prejoinPageEnabled: false,
                disableDeepLinking: true,
                startWithVideoMuted: !isVideo,
                startAudioMuted: false
              },
              interfaceConfigOverwrite: { MOBILE_APP_PROMO: false },
              userInfo: { displayName: name }
            });
          } catch (e) {
            wrap.innerHTML = `<iframe class="call-iframe" src="${esc(url)}" allow="camera; microphone; fullscreen; display-capture; autoplay" allowfullscreen></iframe>`;
          }
        }
        setTimeout(mount, 30);
      }
    );
  }

  function renderChat(container) {
    const msgs = activeMessages();
    state.prefs.chatSeenAt = Date.now();
    S.savePrefs(state.prefs);
    const myRole = isKid() ? "kid" : state.prefs.role || "mom";
    const chips = t("quickChatChips") || [];

    const tgCfg = TG ? TG.loadConfig() : {};
    const tgBtns = [];
    if (tgCfg.momUsername && isKid()) tgBtns.push(`<button type="button" class="btn btn-soft btn-sm" data-tg-open="${esc(tgCfg.momUsername)}">✈️ ${esc(momDisplayName())}</button>`);
    if (tgCfg.dadUsername && isKid()) tgBtns.push(`<button type="button" class="btn btn-soft btn-sm" data-tg-open="${esc(tgCfg.dadUsername)}">✈️ ${esc(dadDisplayName())}</button>`);
    if (tgCfg.kidUsername && !isKid()) tgBtns.push(`<button type="button" class="btn btn-soft btn-sm" data-tg-open="${esc(tgCfg.kidUsername)}">✈️ ${esc(kidDisplayName())}</button>`);

    container.innerHTML = `
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">💬 ${esc(t("chatTitle"))}</h2>
            <p class="card-sub">${esc(t("chatSub"))}</p>
          </div>
          ${tgBtns.length ? `<div class="btn-row" style="gap:5px;">${tgBtns.join("")}</div>` : ""}
        </div>
        <div class="call-bar" style="margin-bottom:12px;">
          <button type="button" class="btn btn-success" id="btnVoiceCall">📞 ${esc(t("voiceCallBtn"))}</button>
          <button type="button" class="btn btn-primary" id="btnVideoCall">📹 ${esc(t("videoCallBtn"))}</button>
        </div>
        <div class="chat-feed" id="chatFeed">
          ${
            msgs.length
              ? msgs
                  .map((m) => {
                    const isMine = m.senderRole === myRole;
                    const icon = m.senderRole === "kid" ? "👦" : m.senderRole === "dad" ? "👨" : "👩";
                    const timeStr = new Date(m.createdAt || m.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
                    if (m.kind === "voice_call" || m.kind === "video_call") {
                      return `<div class="chat-bubble call-invite">
                        <div class="chat-meta">${icon} ${esc(m.senderName || "")} · ${timeStr}</div>
                        <div class="chat-text" style="font-weight:800;margin-bottom:8px;">${m.kind === "video_call" ? "📹" : "📞"} ${esc(m.text)}</div>
                        <button type="button" class="btn btn-success btn-sm" data-join-room="${esc(m.room)}" data-join-video="${m.kind === "video_call" ? "1" : "0"}">${esc(t("callJoinBtn"))}</button>
                      </div>`;
                    }
                    return `<div class="chat-bubble ${isMine ? "mine" : ""}">
                      <div class="chat-meta">${icon} ${esc(m.senderName || "")} · ${timeStr}</div>
                      <div class="chat-text">${esc(m.text)}</div>
                    </div>`;
                  })
                  .join("")
              : `<div class="empty-state"><div class="empty-emoji">💬</div><div>${esc(t("chatEmpty"))}</div></div>`
          }
        </div>
        <div class="preset-row" style="margin-top:10px;">
          ${chips.map((c) => `<button type="button" class="preset-chip" data-qchat="${esc(c)}">${esc(c)}</button>`).join("")}
        </div>
        <form id="chatForm" class="chat-composer">
          <button type="button" class="btn btn-soft" id="chatAttachBtn" title="${esc(t("tgAttachBtn"))}" style="padding:0 12px;">📎</button>
          <input id="chatInput" class="input" placeholder="${esc(t("chatPlaceholder"))}" autocomplete="off" />
          <button type="submit" class="btn btn-primary">${esc(t("chatSend"))}</button>
        </form>
      </section>
    `;

    const feed = container.querySelector("#chatFeed");
    if (feed) feed.scrollTop = feed.scrollHeight;

    container.querySelector("#btnVoiceCall").onclick = () => {
      const room = familyCallRoomId();
      sendChatMessage(t("callInviteVoice"), "voice_call", room);
      openCallModal(room, false);
    };
    container.querySelector("#btnVideoCall").onclick = () => {
      const room = familyCallRoomId();
      sendChatMessage(t("callInviteVideo"), "video_call", room);
      openCallModal(room, true);
    };
    container.querySelectorAll("[data-join-room]").forEach((btn) => {
      btn.onclick = () => openCallModal(btn.dataset.joinRoom, btn.dataset.joinVideo === "1");
    });
    container.querySelectorAll("[data-qchat]").forEach((btn) => {
      btn.onclick = () => sendChatMessage(btn.dataset.qchat, "text", "");
    });
    container.querySelectorAll("[data-tg-open]").forEach((btn) => {
      btn.onclick = () => { if (TG) TG.openDeepLink(btn.dataset.tgOpen); };
    });
    const attachBtn = container.querySelector("#chatAttachBtn");
    if (attachBtn) {
      attachBtn.onclick = () => {
        if (window.GoshaAttachChoice) window.GoshaAttachChoice();
        else {
          const fi = document.getElementById("chatFileInput");
          if (fi) fi.click();
        }
      };
    }
    container.querySelector("#chatForm").onsubmit = (ev) => {
      ev.preventDefault();
      const inp = container.querySelector("#chatInput");
      const val = inp.value.trim();
      if (!val) return;
      inp.value = "";
      sendChatMessage(val, "text", "");
    };
  }

  function learnCtx() {
    return {
      state, t, pick, esc, commitData, showToast, ASMR, haptic,
      openModal, closeModal, isKid, isDeviceParent, isPreviewingKid,
      kidDisplayName, childName, D, S, floatPop, launchConfetti,
      computeWeekStats, renderChrome, render, requireUnlocked
    };
  }

  function renderTrainer(container) {
    const T = window.GoshaADHDTrainer;
    if (!T) {
      container.innerHTML = `<section class="card"><div class="empty-state"><div class="empty-emoji">🧘</div><div>ADHD Trainer module missing</div></div></section>`;
      return;
    }
    T.renderTrainer(container, learnCtx());
  }

  function renderLearn(container) {
    const AI = window.GoshaLearnAI;
    if (!AI) {
      container.innerHTML = `<section class="card"><div class="empty-state"><div class="empty-emoji">🤖</div><div>Learn with AI module missing</div></div></section>`;
      return;
    }
    AI.renderLearn(container, learnCtx());
  }

  function weeklyTaskStats(weekStart) {
    const tasks = activeTasks();
    const dates = D.getWeekDates(weekStart);
    let total = 0, done = 0, failed = 0, todo = 0;
    tasks.forEach((tk) => {
      if (tk.deletedAt) return;
      if (tk.freq === "once" || tk.freq === "weekly") {
        total++;
        const st = getTaskStatus(tk, dates[0], weekStart);
        if (st === "done") done++;
        else if (st === "failed") failed++;
        else todo++;
      } else {
        dates.forEach((d) => {
          total++;
          const st = getTaskStatus(tk, d, weekStart);
          if (st === "done") done++;
          else if (st === "failed") failed++;
          else todo++;
        });
      }
    });
    return { total, done, failed, todo, pct: total ? Math.round((done / total) * 100) : 0 };
  }

  function collectKidSnapshot() {
    const ws = computeWeekStats(state.weekStart);
    const prev = computeWeekStats(D.addDays(state.weekStart, -7));
    const target = Number(state.data.profile?.weeklyTarget || 100);
    const cats = activeCategories().map((c) => {
      const list = ws.entries.filter((e) => e.catId === c.id);
      return {
        name: pick(c.name),
        icon: c.icon,
        pts: ws.byCat[c.id] || 0,
        count: list.length,
        neg: list.filter((e) => Number(e.pts) < 0).length
      };
    });
    const ranked = [...cats].sort((a, b) => b.pts - a.pts);
    const posNotes = ws.entries
      .filter((e) => Number(e.pts) > 0 && e.note)
      .sort((a, b) => Number(b.pts) - Number(a.pts))
      .slice(0, 8)
      .map((e) => ({ pts: e.pts, cat: pick(getCategory(e.catId).name), note: String(e.note).slice(0, 90), by: e.by || "" }));
    const negNotes = ws.entries
      .filter((e) => Number(e.pts) < 0)
      .slice(0, 10)
      .map((e) => ({ pts: e.pts, cat: pick(getCategory(e.catId).name), note: String(e.note || "").slice(0, 90), by: e.by || "" }));
    const goals = activeGoals().map((g) => {
      const pr = computeGoalProgress(g, state.weekStart, ws);
      return { title: pick(g.title), current: pr.current, target: pr.target, pct: pr.pct, done: pr.done };
    });
    const tasks = weeklyTaskStats(state.weekStart);
    const weekStartTs = new Date(D.parseDateKey(state.weekStart)).getTime();
    const weekEndTs = weekStartTs + 7 * 86400000;
    const learnSessions = (state.data.aiSessions || []).filter((s) => s && !s.deletedAt && Number(s.updatedAt || 0) >= weekStartTs);
    const learnTopics = [];
    learnSessions.forEach((s) => {
      (s.messages || []).filter((m) => m.role === "user").slice(-4).forEach((m) => {
        learnTopics.push({ mode: s.mode, text: String(m.content || "").slice(0, 90) });
      });
    });
    const famMsgs = activeMessages().filter((m) => Number(m.createdAt || 0) >= weekStartTs);
    const rews = activeRedemptions().filter((r) => r.date >= state.weekStart && r.date <= D.addDays(state.weekStart, 6));
    const plan = state.data.weekPlans?.[state.weekStart];
    const planMissions = [];
    if (plan && plan.days) {
      Object.values(plan.days).forEach((d) => {
        (d.missions || []).forEach((m) => planMissions.push(pick(m.title) || m.title));
      });
    }
    return {
      kid: kidDisplayName(),
      age: 11,
      week: formatWeekRange(state.weekStart),
      weekStart: state.weekStart,
      lang: state.prefs.lang,
      target,
      total: ws.total,
      earned: ws.earned,
      deducted: ws.deducted,
      activeDays: ws.activeDays,
      streak: computeTotalStreak(),
      prevTotal: prev.total,
      balance: totalAvailableBalance(),
      pctOfTarget: Math.round((ws.total / Math.max(1, target)) * 100),
      categories: cats,
      topCategory: ranked[0] ? { name: ranked[0].name, pts: ranked[0].pts } : null,
      hardCategory: ranked[ranked.length - 1] ? { name: ranked[ranked.length - 1].name, pts: ranked[ranked.length - 1].pts } : null,
      tasks,
      goals,
      positiveNotes: posNotes,
      negativeNotes: negNotes,
      learnAI: { sessions: learnSessions.length, topics: learnTopics.slice(-10) },
      familyMessages: famMsgs.length,
      redemptions: rews.map((r) => ({ title: typeof r.title === "object" ? pick(r.title) : r.title, cost: r.cost })),
      magicWeek: plan
        ? { target: plan.target, focuses: plan.focuses || [], missions: planMissions.length }
        : null,
      byDay: ws.byDay
    };
  }

  function renderInsights(container) {
    const AI = window.GoshaLearnAI;
    if (!AI) {
      container.innerHTML = `<section class="card"><div class="empty-state"><div class="empty-emoji">🧠</div><div>Learn with AI module missing</div></div></section>`;
      return;
    }
    if (isKid()) {
      container.innerHTML = `<section class="card"><div class="empty-state"><div class="empty-emoji">🔒</div><div>${esc(t("parentLocked"))}</div></div></section>`;
      return;
    }
    const AIc = AI;
    const snap = collectKidSnapshot();
    const cfg = state.data.aiConfig || {};
    const provs = AIc.activeProviders(state.data);
    const provider = provs.find((p) => p.id === (cfg.defaultProviderId || "")) || provs[0] || null;
    const insight = (state.data.aiInsights || {})[state.weekStart] || null;
    const taskPct = snap.tasks.pct;
    const delta = snap.total - snap.prevTotal;
    const deltaHtml = delta > 0 ? `▲ +${delta}` : delta < 0 ? `▼ ${delta}` : "＝";

    container.innerHTML = `
      <div class="sweet-greeting">
        <div>
          <div class="sweet-greet-main">🧠 ${esc(t("insightsTitle"))}</div>
          <div class="sweet-greet-sub">${esc(t("insightsSub"))} · ${esc(snap.kid)} · ${esc(snap.week)}</div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-soft btn-sm" id="insBackBtn">← ${esc(t("insightsBack"))}</button>
          <button type="button" class="btn btn-soft btn-sm" id="insTrainerBtn">🧘 ${esc(t("navTrainer"))}</button>
        </div>
      </div>

      <div class="ins-tiles">
        <div class="ins-tile">
          <div class="ins-tile-val">${snap.total}<small>/${snap.target}</small></div>
          <div class="ins-tile-lbl">${esc(t("weeklyScore"))} · ${deltaHtml} ${esc(t("insightsVsLast"))}</div>
        </div>
        <div class="ins-tile">
          <div class="ins-tile-val">${snap.streak}🔥</div>
          <div class="ins-tile-lbl">${esc(t("insightsStreak"))}</div>
        </div>
        <div class="ins-tile">
          <div class="ins-tile-val">${taskPct}%</div>
          <div class="ins-tile-lbl">${esc(t("insightsTasks"))} (${snap.tasks.done}/${snap.tasks.total})</div>
        </div>
        <div class="ins-tile">
          <div class="ins-tile-val">${snap.balance}</div>
          <div class="ins-tile-lbl">${esc(t("insightsBalance"))}</div>
        </div>
        <div class="ins-tile">
          <div class="ins-tile-val">${snap.earned}<small>+</small></div>
          <div class="ins-tile-lbl">${esc(t("earned"))}</div>
        </div>
        <div class="ins-tile">
          <div class="ins-tile-val">${snap.deducted}<small>−</small></div>
          <div class="ins-tile-lbl">${esc(t("insightsDeduct"))}</div>
        </div>
        <div class="ins-tile">
          <div class="ins-tile-val">${snap.topCategory ? esc(snap.topCategory.name) : "—"}</div>
          <div class="ins-tile-lbl">${esc(t("insightsTopCat"))}${snap.topCategory ? ` +${snap.topCategory.pts}` : ""}</div>
        </div>
        <div class="ins-tile">
          <div class="ins-tile-val">${snap.hardCategory ? esc(snap.hardCategory.name) : "—"}</div>
          <div class="ins-tile-lbl">${esc(t("insightsHardCat"))}${snap.hardCategory ? ` ${snap.hardCategory.pts}` : ""}</div>
        </div>
      </div>

      ${
        !provs.length
          ? `<section class="card">
              <div class="empty-state">
                <div class="empty-emoji">🤖</div>
                <div>${esc(t("insightsNeedAI"))}</div>
                <button type="button" class="btn btn-primary" id="insGoSettings" style="margin-top:10px;">⚙️ ${esc(t("navSettings"))}</button>
              </div>
            </section>`
          : `<section class="card ai-chat-card">
              <div class="card-header">
                <div>
                  <h2 class="card-title">🧠 ${esc(t("insightsThisWeek"))}</h2>
                  <p class="card-sub">${esc(t("insightsPrivacy"))}</p>
                </div>
                <div class="btn-row" style="gap:6px;flex-wrap:wrap;">
                  <select id="insProv" class="select" style="max-width:170px;">
                    ${provs.map((p) => `<option value="${esc(p.id)}" ${provider && p.id === provider.id ? "selected" : ""}>${esc(p.icon)} ${esc(p.name)}</option>`).join("")}
                  </select>
                  <button type="button" class="btn btn-primary btn-sm" id="insGenBtn">✨ ${esc(t("insightsGenerate"))}</button>
                  ${insight ? `<button type="button" class="btn btn-soft btn-sm" id="insCopyBtn">📋</button>` : ""}
                </div>
              </div>
              <div class="ai-feed" id="insFeed">
                ${
                  insight && insight.content
                    ? `<div class="ai-msg bot"><div class="ai-ava">🧠</div><div class="ai-bubble">
                        <div class="ai-meta">${esc(insight.model || "")} · ${new Date(insight.updatedAt || insight.createdAt).toLocaleString()}</div>
                        <div class="ai-text">${AIc.mdToHtml ? AIc.mdToHtml(insight.content) : esc(insight.content)}</div>
                      </div></div>`
                    : `<div class="empty-state">
                        <div class="empty-emoji">🧠</div>
                        <div>${esc(t("insightsEmpty"))}</div>
                        <div class="card-sub">${esc(t("insightsEmptySub"))}</div>
                      </div>`
                }
              </div>
            </section>`
      }
    `;

    container.querySelector("#insBackBtn").onclick = () => {
      state.tab = "today";
      if (ASMR) ASMR.pop();
      renderChrome();
      render();
    };
    const insTr = container.querySelector("#insTrainerBtn");
    if (insTr) {
      insTr.onclick = () => {
        state.tab = "trainer";
        if (ASMR) ASMR.pop();
        renderChrome();
        render();
      };
    }
    const goSet = container.querySelector("#insGoSettings");
    if (goSet) {
      goSet.onclick = () => {
        state.tab = "settings";
        renderChrome();
        render();
      };
    }

    const genBtn = container.querySelector("#insGenBtn");
    const feed = container.querySelector("#insFeed");
    const provSel = container.querySelector("#insProv");
    let currentProvider = provider;

    function paintStreaming() {
      if (genBtn) {
        genBtn.innerHTML = `⏹ ${esc(t("insightsStop"))}`;
        genBtn.onclick = () => {
          AIc.stopStream();
          showToast(t("insightsStop"));
          render();
        };
      }
    }
    function paintIdle() {
      if (genBtn) {
        genBtn.innerHTML = `✨ ${esc(t("insightsGenerate"))}`;
        genBtn.onclick = generate;
      }
    }

    async function generate() {
      if (!currentProvider) return;
      const apiKey = AIc.getKey(state.data, currentProvider.id);
      if (!apiKey) {
        showToast(t("insightsNoKey"), "error");
        return;
      }
      if (AIc.isStreaming()) return;
      const fresh = collectKidSnapshot();
      const content = { content: "", createdAt: Date.now(), updatedAt: Date.now(), weekStart: state.weekStart, providerId: currentProvider.id, model: currentProvider.model, kid: fresh.kid };
      if (!state.data.aiInsights) state.data.aiInsights = {};
      state.data.aiInsights[state.weekStart] = content;
      if (feed) {
        feed.innerHTML = `<div class="ai-msg bot"><div class="ai-ava">🧠</div><div class="ai-bubble">
          <div class="ai-meta">${esc(t("insightsGenerating"))}</div>
          <div class="ai-text"></div>
          <div class="ai-typing"><span></span><span></span><span></span></div>
        </div></div>`;
        feed.scrollTop = feed.scrollHeight;
      }
      paintStreaming();
      if (ASMR) ASMR.whoosh();
      const textEl = feed ? feed.querySelector(".ai-text") : null;
      try {
        await AIc.generateInsights({
          provider: currentProvider,
          apiKey,
          snap: fresh,
          lang: state.prefs.lang,
          extra: cfg.extraSystem || "",
          signal: AIc.startAbort(),
          onDelta: (chunk) => {
            content.content += chunk;
            if (textEl) {
              textEl.innerHTML = AIc.mdToHtml ? AIc.mdToHtml(content.content) : esc(content.content);
              if (feed) feed.scrollTop = feed.scrollHeight;
            }
          },
          onReasoning: () => {}
        });
        content.updatedAt = Date.now();
        commitData();
        if (ASMR) ASMR.celebrate();
        showToast(t("insightsSaved"), "success");
      } catch (e) {
        if (e && e.name === "AbortError") {
          content.content = content.content || t("insightsStop");
        } else {
          content.content = `⚠️ ${e.message || t("insightsFailed")}`;
          showToast(e.message || t("insightsFailed"), "error");
        }
        content.updatedAt = Date.now();
        commitData();
      } finally {
        AIc.stopStream();
        paintIdle();
        render();
      }
    }

    paintIdle();
    if (provSel) {
      provSel.onchange = () => {
        currentProvider = provs.find((p) => p.id === provSel.value) || currentProvider;
      };
    }
    const copyBtn = container.querySelector("#insCopyBtn");
    if (copyBtn) {
      copyBtn.onclick = async () => {
        const ins = (state.data.aiInsights || {})[state.weekStart];
        if (!ins) return;
        try {
          await navigator.clipboard.writeText(ins.content || "");
          showToast(t("insightsCopied"), "success");
        } catch {}
      };
    }
  }

  function renderMonitor(container) {
    if (isKid()) {
      container.innerHTML = `<section class="card"><div class="empty-state"><div class="empty-emoji">🔒</div><div>${esc(t("parentLocked"))}</div></div></section>`;
      return;
    }
    const n = window.GoshaNative;
    let acts = [];
    try {
      acts = JSON.parse(n && n.readActivity ? n.readActivity() : "[]") || [];
    } catch {}
    acts = acts.filter((a) => a && !a.deletedAt).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const last = acts[0] || null;
    const today = D.toDateKey(new Date());
    const todays = acts.filter((a) => new Date(a.createdAt || 0).toDateString() === new Date().toDateString());
    const pipN = todays.filter((a) => a.kind === "pip").length;
    const appN = todays.filter((a) => a.kind === "app").length;
    const ws = computeWeekStats(state.weekStart);
    const aiN = (state.data.aiSessions || []).filter((s) => s && !s.deletedAt).length;
    const adhdN = (state.data.adhdLogs || []).filter((s) => s && !s.deletedAt).length;
    const pipMin = window.GoshaPipAgent ? window.GoshaPipAgent.minutesToday(state.data) : 0;
    let filter = state.monFilter || "all";
    const shown = acts.filter((a) => {
      if (filter === "app") return a.kind === "app";
      if (filter === "pip") return a.kind === "pip";
      if (filter === "pts") return a.kind === "points";
      return true;
    });
    // merge points from entries as kind points for today
    const ptToday = activeEntries().filter((e) => e.date === today);

    container.innerHTML = `
      <div class="sweet-greeting">
        <div>
          <div class="sweet-greet-main">👁 ${esc(t("monTitle"))}</div>
          <div class="sweet-greet-sub">${esc(t("monSub"))}</div>
        </div>
        <button type="button" class="btn btn-soft btn-sm" id="monBackBtn">← ${esc(t("insightsBack"))}</button>
      </div>
      <div class="ins-tiles">
        <div class="ins-tile"><div class="ins-tile-val">${esc(last ? (last.pkg || "").split(".").pop() : "—")}</div><div class="ins-tile-lbl">${esc(t("monCurrent"))}</div></div>
        <div class="ins-tile"><div class="ins-tile-val">${ws.total}</div><div class="ins-tile-lbl">${esc(t("monPointsToday"))}</div></div>
        <div class="ins-tile"><div class="ins-tile-val">${aiN}</div><div class="ins-tile-lbl">${esc(t("monAiChats"))}</div></div>
        <div class="ins-tile"><div class="ins-tile-val">${adhdN}</div><div class="ins-tile-lbl">${esc(t("monAdhd"))}</div></div>
        <div class="ins-tile"><div class="ins-tile-val">${pipMin}</div><div class="ins-tile-lbl">${esc(t("monPipMin"))}</div></div>
        <div class="ins-tile"><div class="ins-tile-val">${appN}</div><div class="ins-tile-lbl">${esc(t("monFilterApp"))}</div></div>
      </div>
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">📽 ${esc(t("monToday"))} (${todays.length})</h2>
          <div class="preset-row">
            ${["all", "app", "pip"].map((f) => `<button type="button" class="preset-chip ${filter === f ? "pos" : ""}" data-mon-f="${f}">${esc(t("monFilter" + (f === "all" ? "All" : f === "app" ? "App" : "Pip")))}</button>`).join("")}
          </div>
        </div>
        ${
          shown.length
            ? `<div class="entry-list">
                ${shown.slice(0, 80).map((a) => {
                  const ic = a.kind === "pip" ? "🐧" : a.kind === "points" ? "⭐" : "📱";
                  return `<div class="entry-item">
                    <div class="entry-emoji">${ic}</div>
                    <div class="entry-body">
                      <div class="entry-title">${esc(a.title || a.pkg || a.kind)}</div>
                      <div class="entry-meta">${esc(a.pkg || "")} · ${new Date(a.createdAt || 0).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
                      ${a.detail ? `<div class="entry-note">${esc(a.detail)}</div>` : ""}
                    </div>
                  </div>`;
                }).join("")}
              </div>`
            : `<div class="empty-state"><div class="empty-emoji">👁</div><div>${esc(t("monEmpty"))}</div></div>`
        }
        <p class="card-sub">${esc(t("monKidNote"))}</p>
      </section>
    `;
    container.querySelector("#monBackBtn").onclick = () => {
      state.tab = "today";
      if (ASMR) ASMR.pop();
      renderChrome();
      render();
    };
    container.querySelectorAll("[data-mon-f]").forEach((btn) => {
      btn.onclick = () => {
        state.monFilter = btn.dataset.monF;
        renderMonitor(container);
      };
    });
  }

  function render() {
    const c = document.getElementById("viewContainer");
    if (!c) return;
    c.classList.remove("animate-in");
    void c.offsetWidth;
    c.classList.add("animate-in");
    if (state.tab === "today") renderToday(c);
    else if (state.tab === "week") renderWeek(c);
    else if (state.tab === "goals") renderGoals(c);
    else if (state.tab === "chat") renderChat(c);
    else if (state.tab === "learn") renderLearn(c);
    else if (state.tab === "trainer") renderTrainer(c);
    else if (state.tab === "insights") renderInsights(c);
    else if (state.tab === "monitor") renderMonitor(c);
    else if (state.tab === "history") renderHistory(c);
    else if (state.tab === "settings") renderSettings(c);
    requestAnimationFrame(() => revealStagger(c));
  }

  // Global Listeners
  function toggleLanguage() {
    state.prefs.lang = state.prefs.lang === "ru" ? "en" : "ru";
    S.savePrefs(state.prefs);
    document.documentElement.lang = state.prefs.lang;
    renderChrome();
    render();
  }

  function togglePinLock() {
    if (!state.prefs.parentPin) {
      state.tab = "settings";
      renderChrome();
      render();
      return;
    }
    if (state.prefs.pinLocked) {
      openPinModal();
    } else {
      state.prefs.pinLocked = true;
      S.savePrefs(state.prefs);
      showToast(t("pinLocked"));
      renderChrome();
      render();
    }
  }

  function init() {
    applyTheme();
    document.documentElement.lang = state.prefs.lang;

    const asmrBtn = document.getElementById("topAsmrBtn");
    if (asmrBtn) {
      asmrBtn.classList.add("asmr-on");
      asmrBtn.onclick = () => {
        if (!ASMR) return;
        const next = !ASMR.isEnabled();
        ASMR.setEnabled(next);
        asmrBtn.textContent = next ? "🎧" : "🔇";
        asmrBtn.classList.toggle("asmr-on", next);
        if (next) ASMR.pop();
        showToast(next ? t("asmrOn") : t("asmrOff"));
      };
    }
    document.getElementById("topLangBtn").onclick = toggleLanguage;
    document.getElementById("railLangBtn").onclick = toggleLanguage;
    document.getElementById("topPinBtn").onclick = togglePinLock;
    document.getElementById("railPinBtn").onclick = togglePinLock;
    document.getElementById("topRoleBtn").onclick = () => openPairModal();
    document.getElementById("railRoleBtn").onclick = () => openPairModal();
    document.getElementById("backToMomBtn").onclick = () => exitKidPreview();
    document.getElementById("syncPill").onclick = async () => {
      if (isKid()) return;
      if (!window.GoshaSync.isConfigured(effectiveSyncConfig())) {
        state.tab = "settings";
        renderChrome();
        render();
        return;
      }
      const r = await syncEngine.syncNow("merge");
      if (r && r.ok) showToast(t("syncComplete"), "success");
      else if (r && r.error) showToast(r.error, "error");
    };

    // Orion-style drag-to-dismiss sheet
    const sheet = document.getElementById("modalCard");
    let sheetY = null;
    sheet.addEventListener("touchstart", (e) => {
      if (e.target.closest("input, textarea, select, .chat-feed, .ai-feed, .pin-pad, .ai-composer")) return;
      sheetY = e.touches[0].clientY;
    }, { passive: true });
    sheet.addEventListener("touchmove", (e) => {
      if (sheetY == null) return;
      const dy = e.touches[0].clientY - sheetY;
      if (dy > 0) {
        sheet.style.transition = "none";
        sheet.style.transform = `translateY(${dy}px)`;
      }
    }, { passive: true });
    sheet.addEventListener("touchend", (e) => {
      if (sheetY == null) return;
      const dy = e.changedTouches[0].clientY - sheetY;
      sheet.style.transition = "";
      sheet.style.transform = "";
      sheetY = null;
      if (dy > 110) closeModal();
    });

    // Orion-style pull-to-refresh character
    const pullEl = document.createElement("div");
    pullEl.className = "pull-refresh";
    pullEl.textContent = "⭐";
    document.body.appendChild(pullEl);
    const vc = document.getElementById("viewContainer");
    let pullY = null;
    let pulling = false;
    vc.addEventListener("touchstart", (e) => {
      if (vc.scrollTop <= 0) pullY = e.touches[0].clientY;
      else pullY = null;
    }, { passive: true });
    vc.addEventListener("touchmove", (e) => {
      if (pullY == null) return;
      const dy = e.touches[0].clientY - pullY;
      if (dy > 12) {
        pulling = true;
        pullEl.classList.add("show");
        pullEl.style.transform = `translate(-50%, ${Math.min(28, dy / 4)}px) scale(${Math.min(1, 0.6 + dy / 200)})`;
      }
    }, { passive: true });
    vc.addEventListener("touchend", () => {
      if (!pulling) { pullY = null; return; }
      pulling = false;
      pullY = null;
      pullEl.classList.add("spin");
      setTimeout(() => {
        pullEl.classList.remove("show", "spin");
        pullEl.style.transform = "";
      }, 700);
      if (!isKid() && window.GoshaSync.isConfigured(effectiveSyncConfig())) {
        syncEngine.syncNow("merge");
      } else {
        showToast(t("syncLocal"));
      }
    });

    const chatFi = document.getElementById("chatFileInput");
    const camFi = document.getElementById("cameraFileInput");
    if (camFi) {
      camFi.onchange = () => {
        const f = camFi.files && camFi.files[0];
        camFi.value = "";
        if (!f || !chatFi) return;
        try {
          const dt = new DataTransfer();
          dt.items.add(f);
          chatFi.files = dt.files;
          chatFi.dispatchEvent(new Event("change"));
        } catch (e) {
          // DataTransfer unsupported — fall back to direct handler reuse
          chatFi.dispatchEvent(new Event("change"));
        }
      };
    }
    window.GoshaAttachChoice = () => {
      openModal(
        t("hwChooseTitle"),
        `
        <div style="display:flex;flex-direction:column;gap:10px;">
          <button type="button" class="focus-cta ai-cta" id="attCamBtn">
            <div style="text-align:left;">
              <div>📷 ${esc(t("hwFromCamera"))}</div>
              <div class="focus-cta-sub">${esc(t("hwFromCameraSub"))}</div>
            </div>
            <span style="font-size:24px;">📸</span>
          </button>
          <button type="button" class="focus-cta ai-insights-cta" id="attGalBtn">
            <div style="text-align:left;">
              <div>🖼 ${esc(t("hwFromGallery"))}</div>
              <div class="focus-cta-sub">${esc(t("hwFromGallerySub"))}</div>
            </div>
            <span style="font-size:24px;">🖼</span>
          </button>
          <button type="button" class="btn btn-soft" id="attCancel" style="width:100%;">${esc(t("cancel"))}</button>
        </div>`,
        (card) => {
          card.querySelector("#attCamBtn").onclick = () => { closeModal(); if (camFi) camFi.click(); else if (chatFi) chatFi.click(); };
          card.querySelector("#attGalBtn").onclick = () => { closeModal(); if (chatFi) chatFi.click(); };
          card.querySelector("#attCancel").onclick = closeModal;
        }
      );
    };
    if (chatFi) {
      chatFi.onchange = async (ev) => {
        const file = ev.target.files && ev.target.files[0];
        ev.target.value = "";
        if (!file) return;
        showToast(t("tgFileUploading"));
        let sharedNote = `📎 ${file.name}`;
        if (TG && TG.isReady()) {
          try {
            await TG.sendDocument(file, `${isKid() ? kidDisplayName() : parentDisplayName()}: ${file.name}`);
            sharedNote += " (Telegram)";
          } catch (e) {
            console.warn("Telegram sendDocument failed:", e);
          }
        }
        if (window.GoshaSync.isConfigured(state.syncCfg)) {
          try {
            const dataUrl = await new Promise((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result || ""));
              r.onerror = reject;
              r.readAsDataURL(file);
            });
            const b64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
            const up = await window.GoshaSync.uploadKidFile(state.syncCfg, file.name, b64);
            sharedNote = `📎 ${file.name} (${up.path})`;
          } catch (e) {
            console.warn("Repo file upload failed:", e);
          }
        }
        sendChatMessage(sharedNote, "text", "");
        showToast(t("tgFileSent"), "success");
      };
    }

    document.getElementById("importFileInput").onchange = (ev) => {
      const file = ev.target.files && ev.target.files[0];
      ev.target.value = "";
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!parsed || !Array.isArray(parsed.entries)) throw new Error("bad");
          state.data = D.mergeStates(state.data, parsed);
          commitData();
          showToast(t("importSuccess"), "success");
          render();
        } catch {
          showToast(t("importError"), "error");
        }
      };
      reader.readAsText(file);
    };

    document.addEventListener("click", (ev) => {
      const learnBtn = ev.target && ev.target.closest ? ev.target.closest("#openLearnBtn") : null;
      const trainBtn = ev.target && ev.target.closest ? ev.target.closest("#openTrainerBtn") : null;
      if (!learnBtn && !trainBtn) return;
      state.tab = learnBtn ? "learn" : "trainer";
      if (ASMR) ASMR.pop();
      haptic();
      renderChrome();
      render();
    });

    window.addEventListener("online", () => syncEngine.syncNow("merge"));
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") syncEngine.syncNow("merge");
    });

    // Android hardware back button hook
    window.GoshaBackHandler = () => {
      if (state.modalOpen) {
        closeModal();
        return true;
      }
      if (state.tab !== "today") {
        state.tab = "today";
        renderChrome();
        render();
        return true;
      }
      return false;
    };

    renderChrome();
    render();
    if (!state.prefs.role) {
      openRolePickerModal(false);
    } else if (!state.prefs.myPairCode) {
      openPairSetupStep(state.prefs.role, false);
    }
    syncEngine.restartPolling();
    if (window.GoshaSync.isConfigured(effectiveSyncConfig())) {
      syncEngine.syncNow("merge");
    }
  }

  init();
})();
