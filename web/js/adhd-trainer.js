/**
 * Gosha Points — ADHD Trainer
 * Kid-facing self-regulation tools + parent situation report.
 * Not a diagnosis. Coaching + self-monitoring only.
 */
(function () {
  const TOOLS = [
    { id: "checkin", icon: "🌡️", color: "#0EA5E9", ai: false, mins: 1 },
    { id: "chunk", icon: "🍰", color: "#7C3AED", ai: true, mins: 5 },
    { id: "dump", icon: "🌪️", color: "#EC4899", ai: true, mins: 5 },
    { id: "breathe", icon: "🫁", color: "#0F9D68", ai: false, mins: 2 },
    { id: "ground", icon: "🖐️", color: "#F59E0B", ai: false, mins: 3 },
    { id: "storm", icon: "🌩️", color: "#3B5BDB", ai: true, mins: 5 },
    { id: "body", icon: "🤝", color: "#10B981", ai: true, mins: 15 },
    { id: "energy", icon: "⚡", color: "#EAB308", ai: true, mins: 2 },
    { id: "win", icon: "🏆", color: "#F97316", ai: true, mins: 2 }
  ];

  function toolById(id) {
    return TOOLS.find((t) => t.id === id) || TOOLS[0];
  }

  function uid(p) {
    return `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function todayKey() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
  }

  function activeLogs(data) {
    return (data.adhdLogs || []).filter((l) => l && !l.deletedAt).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  function currentMonday() {
    const d = new Date();
    const day = d.getDay();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day));
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${dd}`;
  }

  function logsThisWeek(data, weekStart) {
    const end = (window.GoshaData ? window.GoshaData.addDays : null);
    let endKey = weekStart;
    if (end) endKey = end(weekStart, 6);
    return activeLogs(data).filter((l) => {
      const ws = l.weekStart || "";
      const dt = l.date || "";
      return ws === weekStart || (dt >= weekStart && dt <= endKey);
    });
  }

  function extractJson(text) {
    const m = String(text || "").match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      return JSON.parse(m[0]);
    } catch {
      return null;
    }
  }

  function trainerSystem(kind, kidName, lang) {
    const en = {
      chunk: `You break big school/home tasks into 3–5 tiny steps for ${kidName} (11, ADHD). Each step: one visible action, 2–10 minutes, start with a verb. Return ONLY JSON: {"steps":[{"text":"...","mins":5}]}. No extra words.`,
      dump: `You sort ${kidName}'s brain dump (11, ADHD) into 4 buckets. Keep their words. Max 3 items per bucket. Return ONLY JSON: {"now":["..."],"later":["..."],"worry":["..."],"idea":["..."]}. No extra words.`,
      storm: `You are ${kidName}'s calm storm buddy (11, ADHD). One short line at a time. No lectures, no "calm down". Validate, then one body tool (breathe / water / squeeze / walk). If they mention hurting themselves or anyone, say: get a parent or trusted adult right now. Max 80 words.`,
      body: `You are ${kidName}'s silent body-double. Every ~2 minutes send ONE short line: "still here 👀 your turn" or a tiny next-step nudge. Never do the work for them. Max 12 words per message.`,
      energy: `You match ${kidName}'s energy (11, ADHD) to one 5-minute activity. Too slow → move/music/cold water. Just right → keep going. Too fast → heavy work / breathe / stretch. Return ONLY JSON: {"label":"...","activity":"...","mins":5}. No extra words.`,
      win: `You celebrate ${kidName}'s tiny win (11, ADHD) in one warm specific sentence. Name what they did. No "good job" alone. Max 25 words.`,
      report: `You are an ADHD-informed parent coach. NOT a doctor. Write a weekly situation report about ${kidName} (11) from self-monitored trainer sessions + app points. Calm, kind, specific, no shaming. Use only the JSON. If data is thin, say so.

Return markdown with exactly:
## 🧭 Snapshot
## 📈 What helped
## 🧱 What was hard
## 🔁 Patterns
## 🎯 3 things to try this week
## 💬 How to talk about it
## 🩺 Professional support?
Only mention professional support if the log has self-harm, aggression, hopelessness, or a big regression. Otherwise: "Not indicated from this data. This app is not a diagnosis."`
    };
    const ru = {
      chunk: `Ты делишь большие школьные/домашние задачи на 3–5 крошечных шагов для ${kidName} (11, СДВГ). Каждый шаг: одно видимое действие, 2–10 минут, с глагола. Верни ТОЛЬКО JSON: {"steps":[{"text":"...","mins":5}]}. Без лишних слов.`,
      dump: `Ты раскладываешь «выгрузку мозга» ${kidName} (11, СДВГ) на 4 корзины. Сохраняй его слова. Максимум 3 пункта в корзине. Верни ТОЛЬКО JSON: {"now":["..."],"later":["..."],"worry":["..."],"idea":["..."]}. Без лишних слов.`,
      storm: `Ты спокойный друг в бурю для ${kidName} (11, СДВГ). Одна короткая фраза за раз. Без лекций и без «успокойся». Сначала пойми, потом одно телесное действие (дыхание / вода / сжать / пройтись). Если говорит о том, что хочет навредить себе или кому-то — скажи: позови родителя или взрослого, которому доверяешь, прямо сейчас. До 80 слов.`,
      body: `Ты молчаливый «вторая рука» для ${kidName}. Каждые ~2 минуты ОДНА короткая фраза: «я рядом 👀 твоя очередь» или крошечный следующий шаг. Никогда не делай работу за него. До 12 слов.`,
      energy: `Ты подбираешь активность на 5 минут под энергию ${kidName} (11, СДВГ). Медленно → движение/музыка/холодная вода. В норме → продолжай. Слишком быстро → тяжёлая работа / дыхание / растяжка. Верни ТОЛЬКО JSON: {"label":"...","activity":"...","mins":5}.`,
      win: `Ты празднуешь крошечную победу ${kidName} (11, СДВГ) одним тёплым конкретным предложением. Назови, что именно он сделал. Не просто «молодец». До 25 слов.`,
      report: `Ты родительский коуч, понимающий СДВГ. НЕ врач. Напиши недельный отчёт о ситуации ${kidName} (11) по самонаблюдению в тренажёре + баллам приложения. Спокойно, добро, конкретно, без стыда. Используй только JSON. Если данных мало — так и скажи.

Верни markdown ровно с разделами:
## 🧭 Снимок
## 📈 Что помогло
## 🧱 Что было трудно
## 🔁 Паттерны
## 🎯 3 вещи на эту неделю
## 💬 Как говорить об этом
## 🩺 Профессиональная поддержка?
Упоминай специалиста только если в журнале есть самоповреждение, агрессия, безнадёжность или большой откат. Иначе: «По этим данным не показано. Это приложение — не диагноз.»`
    };
    const dict = lang === "ru" ? ru : en;
    return dict[kind] || dict.report;
  }

  async function askAI({ ctx, kind, user, onDelta, extraSys }) {
    const AI = window.GoshaLearnAI;
    const { state, showToast, t } = ctx;
    const cfg = state.data.aiConfig || {};
    const provs = AI.activeProviders(state.data);
    const provider = provs.find((p) => p.id === cfg.defaultProviderId) || provs[0];
    if (!provider) throw new Error(t("insightsNeedAI"));
    const apiKey = AI.getKey(state.data, provider.id);
    if (!apiKey) throw new Error(t("insightsNoKey"));
    let out = "";
    await AI.streamChat({
      provider: { ...provider, temperature: 0.5, maxTokens: 900 },
      apiKey,
      sys: (extraSys || trainerSystem(kind, ctx.kidDisplayName(), state.prefs.lang)) + (cfg.extraSystem ? `\n${cfg.extraSystem}` : ""),
      msgs: [{ role: "user", content: user }],
      onDelta: (c) => {
        out += c;
        if (onDelta) onDelta(out);
      },
      onReasoning: () => {}
    });
    return out;
  }

  function pushLog(state, entry) {
    if (!Array.isArray(state.data.adhdLogs)) state.data.adhdLogs = [];
    state.data.adhdLogs.push(entry);
    state.data.updatedAt = Date.now();
  }

  // ========================= KID VIEW =========================
  function renderTrainer(container, ctx) {
    const { state, t, esc, pick, ASMR, haptic, commitData, showToast, kidDisplayName, D, isKid, isDeviceParent } = ctx;
    const AI = window.GoshaLearnAI;
    const kid = isKid();
    const data = state.data;
    const weekLogs = logsThisWeek(data, state.weekStart);
    const todayLogs = activeLogs(data).filter((l) => l.date === todayKey());
    const checkedToday = todayLogs.some((l) => l.tool === "checkin");

    if (!kid) {
      renderParentReport(container, ctx);
      return;
    }

    container.innerHTML = `
      <section class="card adhd-hero">
        <div class="card-header">
          <div>
            <h2 class="card-title">🧘 ${esc(t("adhdTitle"))}</h2>
            <p class="card-sub">${esc(t("adhdSub"))}</p>
            <div class="card-sub" style="margin-top:4px;">${esc(t("monOnKid"))}</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="tag ${checkedToday ? "tag-ok" : "tag-warn"}">${checkedToday ? esc(t("adhdCheckedIn")) : esc(t("adhdNotChecked"))}</span>
            ${window.GoshaPipAgent ? window.GoshaPipAgent.mascot("idle", 44) : ""}
          </div>
        </div>
        <div class="adhd-stats">
          <div class="adhd-stat"><b>${weekLogs.length}</b><span>${esc(t("adhdSessionsWeek"))}</span></div>
          <div class="adhd-stat"><b>${todayLogs.length}</b><span>${esc(t("adhdToday"))}</span></div>
          <div class="adhd-stat"><b>${new Set(weekLogs.map((l) => l.tool)).size}</b><span>${esc(t("adhdToolsUsed"))}</span></div>
        </div>
      </section>

      <section class="card">
        <div class="card-header"><h2 class="card-title">🧰 ${esc(t("adhdPickTool"))}</h2></div>
        <div class="adhd-grid">
          ${TOOLS.map(
            (tl) => `<button type="button" class="adhd-tool" data-adhd-tool="${tl.id}" style="--tc:${tl.color}">
              <span class="adhd-tool-ico">${tl.icon}</span>
              <span class="adhd-tool-name">${esc(t("adhdTool_" + tl.id))}</span>
              <span class="adhd-tool-sub">${tl.ai ? "🤖 AI" : "🌿 offline"} · ~${tl.mins} min</span>
            </button>`
          ).join("")}
        </div>
      </section>

      <section class="card">
        <div class="card-header"><h2 class="card-title">📜 ${esc(t("adhdRecent"))}</h2></div>
        ${
          weekLogs.length
            ? `<div class="entry-list">
                ${weekLogs.slice(0, 12).map((l) => {
                  const tl = toolById(l.tool);
                  return `<div class="entry-item">
                    <div class="entry-emoji">${tl.icon}</div>
                    <div class="entry-body">
                      <div class="entry-title">${esc(t("adhdTool_" + l.tool))}</div>
                      <div class="entry-meta">${esc(l.date || "")} · ${new Date(l.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}${l.title ? " · " + esc(l.title) : ""}</div>
                      ${l.note ? `<div class="entry-note">${esc(l.note)}</div>` : ""}
                    </div>
                    ${
                      typeof l.before === "number" && typeof l.after === "number"
                        ? `<div class="entry-pts pos">${l.before}→${l.after}</div>`
                        : ""
                    }
                  </div>`;
                }).join("")}
              </div>`
            : `<div class="empty-state"><div class="empty-emoji">🧘</div><div>${esc(t("adhdNoSessions"))}</div></div>`
        }
      </section>

      <div class="card-sub" style="text-align:center;">${esc(t("adhdParentSee"))}</div>
    `;

    container.querySelectorAll("[data-adhd-tool]").forEach((btn) => {
      btn.onclick = () => {
        if (ASMR) ASMR.pop();
        haptic();
        openTool(ctx, btn.dataset.adhdTool, () => renderTrainer(container, ctx));
      };
    });
  }

  function openTool(ctx, toolId, refresh) {
    const { t, esc, openModal, closeModal, ASMR, haptic, commitData, showToast, state, kidDisplayName, floatPop, launchConfetti } = ctx;
    const tl = toolById(toolId);
    const AI = window.GoshaLearnAI;

    function logIt(extra) {
      const now = Date.now();
      pushLog(state, {
        id: uid("adhd"),
        tool: toolId,
        date: todayKey(),
        weekStart: currentMonday(),
        title: extra.title || "",
        before: extra.before,
        after: extra.after,
        note: extra.note || "",
        steps: extra.steps || [],
        durationSec: extra.durationSec || 0,
        createdAt: now,
        updatedAt: now,
        deletedAt: 0
      });
      commitData();
      if (ASMR) ASMR.celebrate();
      haptic();
      floatPop(" +" + t("adhdDone"));
      showToast(t("adhdLogged"), "success");
      closeModal();
      if (refresh) refresh();
    }

    function scaleFeelings(onSave) {
      return `
        <div class="field">
          <label>${esc(t("adhdBefore"))}</label>
          <input type="range" min="1" max="10" value="6" class="adhd-range" id="adhdBefore" />
        </div>
        <div class="field">
          <label>${esc(t("adhdAfter"))}</label>
          <input type="range" min="1" max="10" value="4" class="adhd-range" id="adhdAfter" />
        </div>
        <div class="field"><label>${esc(t("notePlaceholder"))}</label><input id="adhdNote" class="input" /></div>
        <div class="modal-actions">
          <button type="button" class="btn btn-soft" id="adhdCancel">${esc(t("cancel"))}</button>
          <button type="button" class="btn btn-primary" id="adhdSave">${esc(t("save"))}</button>
        </div>`;
    }

    function bindFeelings(card, onSave) {
      card.querySelector("#adhdCancel").onclick = closeModal;
      card.querySelector("#adhdSave").onclick = () => {
        onSave({
          before: Number(card.querySelector("#adhdBefore").value),
          after: Number(card.querySelector("#adhdAfter").value),
          note: card.querySelector("#adhdNote").value.trim()
        });
      };
    }

    // ---- CHECK-IN (no AI) ----
    if (toolId === "checkin") {
      openModal(
        `🌡️ ${t("adhdTool_checkin")}`,
        `
        <div class="form-grid">
          <div class="field"><label>${esc(t("adhdFocus"))}</label>
            <div class="preset-row">
              ${["low", "ok", "high"].map((v) => `<button type="button" class="preset-chip" data-ck-focus="${v}">${esc(t("adhdFocus_" + v))}</button>`).join("")}
            </div>
          </div>
          <div class="field"><label>${esc(t("adhdBody"))}</label>
            <div class="preset-row">
              ${["still", "wiggly", "cant"].map((v) => `<button type="button" class="preset-chip" data-ck-body="${v}">${esc(t("adhdBody_" + v))}</button>`).join("")}
            </div>
          </div>
          <div class="field"><label>${esc(t("adhdMood"))}</label>
            <div class="preset-row">
              ${["sad", "meh", "good", "great"].map((v) => `<button type="button" class="preset-chip" data-ck-mood="${v}">${esc(t("adhdMood_" + v))}</button>`).join("")}
            </div>
          </div>
          <div class="field"><label>${esc(t("notePlaceholder"))}</label><input id="adhdNote" class="input" /></div>
          <div class="modal-actions">
            <button type="button" class="btn btn-soft" id="adhdCancel">${esc(t("cancel"))}</button>
            <button type="button" class="btn btn-primary" id="adhdSave" disabled>${esc(t("save"))}</button>
          </div>
        </div>`,
        (card) => {
          const picked = { focus: "", body: "", mood: "" };
          const save = card.querySelector("#adhdSave");
          const paint = () => {
            save.disabled = !(picked.focus && picked.body && picked.mood);
            card.querySelectorAll("[data-ck-focus]").forEach((b) => b.classList.toggle("pos", b.dataset.ckFocus === picked.focus));
            card.querySelectorAll("[data-ck-body]").forEach((b) => b.classList.toggle("pos", b.dataset.ckBody === picked.body));
            card.querySelectorAll("[data-ck-mood]").forEach((b) => b.classList.toggle("pos", b.dataset.ckMood === picked.mood));
          };
          card.querySelectorAll("[data-ck-focus]").forEach((b) => (b.onclick = () => { picked.focus = b.dataset.ckFocus; if (ASMR) ASMR.pop(); paint(); }));
          card.querySelectorAll("[data-ck-body]").forEach((b) => (b.onclick = () => { picked.body = b.dataset.ckBody; if (ASMR) ASMR.pop(); paint(); }));
          card.querySelectorAll("[data-ck-mood]").forEach((b) => (b.onclick = () => { picked.mood = b.dataset.ckMood; if (ASMR) ASMR.pop(); paint(); }));
          card.querySelector("#adhdCancel").onclick = closeModal;
          save.onclick = () => {
            const note = card.querySelector("#adhdNote").value.trim();
            logIt({ title: `${picked.focus}/${picked.body}/${picked.mood}`, note });
          };
        }
      );
      return;
    }

    // ---- BREATHE (offline) ----
    if (toolId === "breathe") {
      openModal(
        `🫁 ${t("adhdTool_breathe")}`,
        `
        <div class="adhd-breathe-wrap">
          <div class="adhd-breathe-circle" id="brCircle"><span id="brPhase">4</span></div>
          <div class="card-sub" id="brLabel">${esc(t("adhdBreatheIn"))}</div>
          <div class="card-sub">${esc(t("adhdBreatheHow"))}</div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-soft" id="adhdCancel">${esc(t("cancel"))}</button>
          <button type="button" class="btn btn-primary" id="adhdDoneBtn">✓ ${esc(t("adhdDone"))}</button>
        </div>`,
        (card) => {
          card.querySelector("#adhdCancel").onclick = closeModal;
          card.querySelector("#adhdDoneBtn").onclick = () => logIt({ durationSec: 120 });
          // box breathing 4-4-4-4
          const phases = [
            [t("adhdBreatheIn"), 4],
            [t("adhdBreatheHold"), 4],
            [t("adhdBreatheOut"), 4],
            [t("adhdBreatheHold"), 4]
          ];
          let i = 0, sec = 4, timer = null;
          const circle = card.querySelector("#brCircle");
          const phaseEl = card.querySelector("#brPhase");
          const labelEl = card.querySelector("#brLabel");
          function tick() {
            sec--;
            if (sec <= 0) {
              i = (i + 1) % phases.length;
              sec = 4;
              labelEl.textContent = phases[i][0];
              circle.classList.toggle("out", i === 2 || i === 3);
            }
            phaseEl.textContent = String(Math.max(1, sec));
          }
          timer = setInterval(tick, 1000);
          const obs = new MutationObserver(() => {
            if (!document.body.contains(circle)) {
              clearInterval(timer);
              obs.disconnect();
            }
          });
          obs.observe(document.body, { childList: true, subtree: true });
        }
      );
      return;
    }

    // ---- GROUND 5-4-3-2-1 ----
    if (toolId === "ground") {
      const steps = [
        [ "5 👁️", t("adhdGround5") ],
        [ "4 ✋", t("adhdGround4") ],
        [ "3 👂", t("adhdGround3") ],
        [ "2 👃", t("adhdGround2") ],
        [ "1 👅", t("adhdGround1") ]
      ];
      let idx = 0;
      openModal(
        `🖐️ ${t("adhdTool_ground")}`,
        `
        <div class="adhd-ground">
          <div class="adhd-ground-num" id="gNum">5 👁️</div>
          <div class="ai-text" id="gTxt">${esc(steps[0][1])}</div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-soft" id="adhdCancel">${esc(t("cancel"))}</button>
          <button type="button" class="btn btn-primary" id="gNext">${esc(t("adhdNext"))}</button>
          <button type="button" class="btn btn-success" id="adhdDoneBtn">✓ ${esc(t("adhdDone"))}</button>
        </div>`,
        (card) => {
          card.querySelector("#adhdCancel").onclick = closeModal;
          card.querySelector("#adhdDoneBtn").onclick = () => logIt({});
          card.querySelector("#gNext").onclick = () => {
            idx = Math.min(steps.length - 1, idx + 1);
            card.querySelector("#gNum").textContent = steps[idx][0];
            card.querySelector("#gTxt").textContent = steps[idx][1];
            if (ASMR) ASMR.pop();
            haptic();
          };
        }
      );
      return;
    }

    // ---- CHUNK (AI) ----
    if (toolId === "chunk") {
      openModal(
        `🍰 ${t("adhdTool_chunk")}`,
        `
        <div class="field"><label>${esc(t("adhdBigTask"))}</label>
          <input id="adhdTask" class="input" placeholder="${esc(t("adhdBigTaskPh"))}" /></div>
        <button type="button" class="btn btn-primary" id="adhdGo" style="width:100%;">🤖 ${esc(t("adhdSlice"))}</button>
        <div id="adhdOut" class="ai-text" style="margin-top:12px;"></div>
        <div class="modal-actions" id="adhdSaveWrap" style="display:none;">
          <button type="button" class="btn btn-soft" id="adhdCancel">${esc(t("cancel"))}</button>
          <button type="button" class="btn btn-primary" id="adhdSave">✓ ${esc(t("adhdDone"))}</button>
        </div>`,
        (card) => {
          card.querySelector("#adhdCancel").onclick = closeModal;
          let lastSteps = [];
          card.querySelector("#adhdGo").onclick = async () => {
            const task = card.querySelector("#adhdTask").value.trim();
            if (!task) return;
            const out = card.querySelector("#adhdOut");
            out.innerHTML = `<span class="ai-typing"><span></span><span></span><span></span></span>`;
            try {
              const text = await askAI({
                ctx,
                kind: "chunk",
                user: `Task: ${task}\nReturn only the JSON.`,
                onDelta: (s) => { out.textContent = s; }
              });
              const json = extractJson(text);
              lastSteps = (json && Array.isArray(json.steps) ? json.steps : []).slice(0, 6);
              if (!lastSteps.length) throw new Error("bad json");
              out.innerHTML = lastSteps
                .map((s, i) => `<div class="ai-li">🍰 ${esc(s.text)} <small>~${esc(s.mins || 5)} min</small></div>`)
                .join("");
              card.querySelector("#adhdSaveWrap").style.display = "flex";
              if (ASMR) ASMR.sparkle();
            } catch (e) {
              out.innerHTML = `⚠️ ${esc(e.message || t("insightsFailed"))}<br><small>${esc(t("adhdOfflineHint"))}</small>`;
            }
          };
          card.querySelector("#adhdSave").onclick = () => {
            const task = card.querySelector("#adhdTask").value.trim();
            logIt({ title: task, steps: lastSteps, note: lastSteps.map((s) => s.text).join(" → ") });
          };
        }
      );
      return;
    }

    // ---- BRAIN DUMP (AI) ----
    if (toolId === "dump") {
      openModal(
        `🌪️ ${t("adhdTool_dump")}`,
        `
        <div class="field"><label>${esc(t("adhdDumpWhat"))}</label>
          <textarea id="adhdDump" class="input" rows="5" placeholder="${esc(t("adhdDumpPh"))}"></textarea></div>
        <button type="button" class="btn btn-primary" id="adhdGo" style="width:100%;">🤖 ${esc(t("adhdSort"))}</button>
        <div id="adhdOut" class="ai-text" style="margin-top:12px;"></div>
        <div class="modal-actions" id="adhdSaveWrap" style="display:none;">
          <button type="button" class="btn btn-soft" id="adhdCancel">${esc(t("cancel"))}</button>
          <button type="button" class="btn btn-primary" id="adhdSave">✓ ${esc(t("adhdDone"))}</button>
        </div>`,
        (card) => {
          card.querySelector("#adhdCancel").onclick = closeModal;
          let last = null;
          card.querySelector("#adhdGo").onclick = async () => {
            const raw = card.querySelector("#adhdDump").value.trim();
            if (!raw) return;
            const out = card.querySelector("#adhdOut");
            out.innerHTML = `<span class="ai-typing"><span></span><span></span><span></span></span>`;
            try {
              const text = await askAI({ ctx, kind: "dump", user: raw, onDelta: (s) => { out.textContent = s; } });
              last = extractJson(text);
              if (!last) throw new Error("bad json");
              const row = (label, arr, icon) =>
                `<div class="ai-h">${icon} ${label}</div>` +
                (arr && arr.length ? arr.map((x) => `<div class="ai-li">• ${esc(x)}</div>`).join("") : `<div class="ai-li">—</div>`);
              out.innerHTML =
                row(t("adhdNow"), last.now, "🔥") +
                row(t("adhdLater"), last.later, "🕒") +
                row(t("adhdWorry"), last.worry, "💛") +
                row(t("adhdIdea"), last.idea, "💡");
              card.querySelector("#adhdSaveWrap").style.display = "flex";
              if (ASMR) ASMR.sparkle();
            } catch (e) {
              out.innerHTML = `⚠️ ${esc(e.message || t("insightsFailed"))}`;
            }
          };
          card.querySelector("#adhdSave").onclick = () => {
            logIt({ title: "brain dump", note: JSON.stringify(last).slice(0, 400) });
          };
        }
      );
      return;
    }

    // ---- STORM / ENERGY / WIN (AI chat-ish) ----
    if (toolId === "storm" || toolId === "energy" || toolId === "win") {
      const titles = {
        storm: `🌩️ ${t("adhdTool_storm")}`,
        energy: `⚡ ${t("adhdTool_energy")}`,
        win: `🏆 ${t("adhdTool_win")}`
      };
      const ph = {
        storm: t("adhdStormPh"),
        energy: t("adhdEnergyPh"),
        win: t("adhdWinPh")
      };
      const extra = toolId === "energy"
        ? `<div class="preset-row" style="margin-bottom:8px;">
             <button type="button" class="preset-chip" data-en="low">🐢 ${esc(t("adhdFocus_low"))}</button>
             <button type="button" class="preset-chip" data-en="ok">🟢 ${esc(t("adhdFocus_ok"))}</button>
             <button type="button" class="preset-chip" data-en="high">🐇 ${esc(t("adhdFocus_high"))}</button>
           </div>`
        : "";
      openModal(
        titles[toolId],
        `
        ${extra}
        <div class="field"><textarea id="adhdIn" class="input" rows="3" placeholder="${esc(ph)}"></textarea></div>
        <button type="button" class="btn btn-primary" id="adhdGo" style="width:100%;">🤖 ${esc(t("chatSend"))}</button>
        <div id="adhdOut" class="ai-text" style="margin-top:12px;white-space:pre-wrap;"></div>
        <div class="modal-actions" id="adhdSaveWrap" style="display:none;">
          <button type="button" class="btn btn-soft" id="adhdCancel">${esc(t("cancel"))}</button>
          <button type="button" class="btn btn-primary" id="adhdSave">✓ ${esc(t("adhdDone"))}</button>
        </div>`,
        (card) => {
          card.querySelector("#adhdCancel").onclick = closeModal;
          let energy = "";
          card.querySelectorAll("[data-en]").forEach((b) => {
            b.onclick = () => {
              energy = b.dataset.en;
              card.querySelectorAll("[data-en]").forEach((x) => x.classList.toggle("pos", x === b));
              if (ASMR) ASMR.pop();
            };
          });
          let lastOut = "";
          card.querySelector("#adhdGo").onclick = async () => {
            const raw = card.querySelector("#adhdIn").value.trim() || energy;
            if (!raw) return;
            const out = card.querySelector("#adhdOut");
            out.textContent = "";
            try {
              lastOut = await askAI({
                ctx,
                kind: toolId,
                user: toolId === "energy" ? `Energy: ${energy || "unknown"}. ${raw}` : raw,
                onDelta: (s) => { out.textContent = s; }
              });
              card.querySelector("#adhdSaveWrap").style.display = "flex";
              if (ASMR) ASMR.sparkle();
            } catch (e) {
              out.textContent = `⚠️ ${e.message || t("insightsFailed")}`;
            }
          };
          card.querySelector("#adhdSave").onclick = () => {
            logIt({ title: card.querySelector("#adhdIn").value.trim().slice(0, 60), note: lastOut.slice(0, 400) });
          };
        }
      );
      return;
    }

    // ---- BODY DOUBLE ----
    if (toolId === "body") {
      openModal(
        `🤝 ${t("adhdTool_body")}`,
        `
        <div class="field"><label>${esc(t("adhdWorkingOn"))}</label>
          <input id="adhdTask" class="input" placeholder="${esc(t("adhdBigTaskPh"))}" /></div>
        <div class="preset-row">
          ${[10, 15, 25].map((m) => `<button type="button" class="preset-chip" data-min="${m}">${m} min</button>`).join("")}
        </div>
        <div class="adhd-breathe-wrap">
          <div class="adhd-body-timer" id="bdTimer">15:00</div>
          <div class="card-sub" id="bdMsg">${esc(t("adhdBodyIdle"))}</div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-soft" id="adhdCancel">${esc(t("cancel"))}</button>
          <button type="button" class="btn btn-success" id="adhdDoneBtn">✓ ${esc(t("adhdDone"))}</button>
        </div>`,
        (card) => {
          card.querySelector("#adhdCancel").onclick = () => {
            if (timer) clearInterval(timer);
            timer = null;
            closeModal();
          };
          let mins = 15;
          let timer = null;
          let left = mins * 60;
          const paint = () => {
            card.querySelectorAll("[data-min]").forEach((b) => b.classList.toggle("pos", Number(b.dataset.min) === mins));
            const m = String(Math.floor(left / 60)).padStart(2, "0");
            const s = String(left % 60).padStart(2, "0");
            card.querySelector("#bdTimer").textContent = `${m}:${s}`;
          };
          card.querySelectorAll("[data-min]").forEach((b) => {
            b.onclick = () => {
              mins = Number(b.dataset.min);
              left = mins * 60;
              paint();
              if (ASMR) ASMR.pop();
            };
          });
          paint();
          const obs = new MutationObserver(() => {
            if (!document.body.contains(card)) {
              if (timer) clearInterval(timer);
              timer = null;
              obs.disconnect();
            }
          });
          obs.observe(document.body, { childList: true, subtree: true });
          const start = () => {
            if (timer) return;
            timer = setInterval(async () => {
              if (!document.body.contains(card)) {
                clearInterval(timer);
                timer = null;
                obs.disconnect();
                return;
              }
              left--;
              paint();
              if (left <= 0) {
                clearInterval(timer);
                timer = null;
                card.querySelector("#bdMsg").textContent = t("adhdBodyDone");
                if (ASMR) ASMR.celebrate();
                launchConfetti();
                logIt({ title: card.querySelector("#adhdTask").value.trim(), durationSec: mins * 60 });
              } else if (left % 120 === 0) {
                // optional AI nudge
                try {
                  const task = card.querySelector("#adhdTask").value.trim() || t("adhdWorkingOn");
                  const msg = await askAI({ ctx, kind: "body", user: `Working on: ${task}. Minutes left: ${Math.round(left / 60)}. One nudge.` });
                  card.querySelector("#bdMsg").textContent = msg.slice(0, 120);
                } catch {
                  card.querySelector("#bdMsg").textContent = t("adhdBodyNudge");
                }
              }
            }, 1000);
          };
          card.querySelector("#bdTimer").onclick = start;
          card.querySelector("#adhdDoneBtn").onclick = () => {
            if (timer) clearInterval(timer);
            logIt({ title: card.querySelector("#adhdTask").value.trim(), durationSec: Math.max(1, mins * 60 - left) });
          };
        }
      );
      return;
    }
  }

  // ========================= PARENT REPORT =========================
  function buildReportSnap(ctx) {
    const { state, pick, D } = ctx;
    const weekStart = state.weekStart;
    const logs = activeLogs(state.data).filter((l) => (l.weekStart || "") === weekStart || ((l.date || "") >= weekStart && (l.date || "") <= D.addDays(weekStart, 6)));
    const byTool = {};
    logs.forEach((l) => {
      if (!byTool[l.tool]) byTool[l.tool] = { n: 0, before: [], after: [], notes: [] };
      byTool[l.tool].n++;
      if (typeof l.before === "number") byTool[l.tool].before.push(l.before);
      if (typeof l.after === "number") byTool[l.tool].after.push(l.after);
      if (l.note) byTool[l.tool].notes.push(String(l.note).slice(0, 80));
      if (l.title) byTool[l.tool].notes.push(String(l.title).slice(0, 60));
    });
    const checkins = logs.filter((l) => l.tool === "checkin");
    const avg = (arr) => (arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null);
    const ws = ctx.computeWeekStats ? ctx.computeWeekStats(weekStart) : null;
    return {
      kid: ctx.kidDisplayName(),
      week: weekStart,
      sessions: logs.length,
      tools: Object.entries(byTool).map(([id, v]) => ({
        tool: id,
        n: v.n,
        beforeAvg: avg(v.before),
        afterAvg: avg(v.after),
        improved: typeof avg(v.before) === "number" && typeof avg(v.after) === "number" ? avg(v.before) - avg(v.after) : null,
        notes: v.notes.slice(0, 5)
      })),
      checkins: checkins.map((l) => l.title),
      weeklyPoints: ws ? { total: ws.total, target: state.data.profile?.weeklyTarget, deducted: ws.deducted, activeDays: ws.activeDays } : null,
      learnSessions: (state.data.aiSessions || []).filter((s) => !s.deletedAt && Number(s.updatedAt || 0) >= new Date(D.parseDateKey(weekStart)).getTime()).length
    };
  }

  function renderParentReport(container, ctx) {
    const { state, t, esc, ASMR, haptic, commitData, showToast, kidDisplayName, D } = ctx;
    const AI = window.GoshaLearnAI;
    const snap = buildReportSnap(ctx);
    const report = (state.data.adhdReports || {})[state.weekStart] || null;
    const provs = AI.activeProviders(state.data);
    const cfg = state.data.aiConfig || {};
    const provider = provs.find((p) => p.id === cfg.defaultProviderId) || provs[0] || null;

    container.innerHTML = `
      <div class="sweet-greeting">
        <div>
          <div class="sweet-greet-main">🧘 ${esc(t("adhdTitle"))}</div>
          <div class="sweet-greet-sub">${esc(t("adhdParentSub"))} · ${esc(snap.kid)} · ${esc(state.weekStart)}</div>
        </div>
        <button type="button" class="btn btn-soft btn-sm" id="adhdBackBtn">← ${esc(t("insightsBack"))}</button>
      </div>

      <div class="ins-tiles">
        <div class="ins-tile"><div class="ins-tile-val">${snap.sessions}</div><div class="ins-tile-lbl">${esc(t("adhdSessionsWeek"))}</div></div>
        <div class="ins-tile"><div class="ins-tile-val">${snap.tools.length}</div><div class="ins-tile-lbl">${esc(t("adhdToolsUsed"))}</div></div>
        <div class="ins-tile"><div class="ins-tile-val">${snap.checkins.length}</div><div class="ins-tile-lbl">${esc(t("adhdCheckins"))}</div></div>
        <div class="ins-tile"><div class="ins-tile-val">${snap.weeklyPoints ? snap.weeklyPoints.total : "—"}</div><div class="ins-tile-lbl">${esc(t("weeklyScore"))}</div></div>
      </div>

      ${
        snap.tools.length
          ? `<section class="card">
              <div class="card-header"><h2 class="card-title">🧰 ${esc(t("adhdToolUse"))}</h2></div>
              <div class="ai-prov-list">
                ${snap.tools.map((tl) => {
                  const tool = toolById(tl.tool);
                  const imp = typeof tl.improved === "number" ? tl.improved : null;
                  return `<div class="ai-prov-row">
                    <div class="ai-prov-ico">${tool.icon}</div>
                    <div class="ai-prov-body">
                      <div class="ai-prov-name">${esc(t("adhdTool_" + tl.tool))} <small>×${tl.n}</small></div>
                      <div class="ai-prov-meta">
                        ${typeof tl.beforeAvg === "number" ? `<span>${esc(t("adhdBefore"))} ${tl.beforeAvg} → ${esc(t("adhdAfter"))} ${tl.afterAvg}</span>` : ""}
                        ${imp !== null ? `<span class="tag ${imp > 0 ? "tag-ok" : ""}">${imp > 0 ? "▼ " + imp : "＝"}</span>` : ""}
                      </div>
                    </div>
                  </div>`;
                }).join("")}
              </div>
            </section>`
          : `<section class="card"><div class="empty-state"><div class="empty-emoji">🌡️</div><div>${esc(t("adhdNoData"))}</div><div class="card-sub">${esc(t("adhdNoDataSub"))}</div></div></section>`
      }

      <section class="card ai-chat-card">
        <div class="card-header">
          <div>
            <h2 class="card-title">🩺 ${esc(t("adhdReportTitle"))}</h2>
            <p class="card-sub">${esc(t("adhdDisclaimer"))}</p>
          </div>
          <div class="btn-row" style="gap:6px;">
            ${
              provs.length
                ? `<select id="adhdProv" class="select" style="max-width:160px;">
                    ${provs.map((p) => `<option value="${esc(p.id)}" ${provider && p.id === provider.id ? "selected" : ""}>${esc(p.icon)} ${esc(p.name)}</option>`).join("")}
                  </select>
                  <button type="button" class="btn btn-primary btn-sm" id="adhdGenBtn">✨ ${esc(t("insightsGenerate"))}</button>`
                : `<button type="button" class="btn btn-primary btn-sm" id="adhdGoSet">⚙️ ${esc(t("navSettings"))}</button>`
            }
            ${report ? `<button type="button" class="btn btn-soft btn-sm" id="adhdCopyBtn">📋</button>` : ""}
          </div>
        </div>
        <div class="ai-feed" id="adhdFeed">
          ${
            report && report.content
              ? `<div class="ai-msg bot"><div class="ai-ava">🩺</div><div class="ai-bubble">
                  <div class="ai-meta">${esc(report.model || "")} · ${new Date(report.updatedAt || report.createdAt).toLocaleString()}</div>
                  <div class="ai-text">${AI.mdToHtml(report.content)}</div>
                </div></div>`
              : `<div class="empty-state"><div class="empty-emoji">🩺</div><div>${esc(t("adhdNoReport"))}</div><div class="card-sub">${esc(t("adhdNoReportSub"))}</div></div>`
          }
        </div>
      </section>
    `;

    container.querySelector("#adhdBackBtn").onclick = () => {
      ctx.state.tab = "insights";
      if (ASMR) ASMR.pop();
      ctx.renderChrome();
      ctx.render();
    };
    const goSet = container.querySelector("#adhdGoSet");
    if (goSet) goSet.onclick = () => { ctx.state.tab = "settings"; ctx.renderChrome(); ctx.render(); };

    const genBtn = container.querySelector("#adhdGenBtn");
    const feed = container.querySelector("#adhdFeed");
    const provSel = container.querySelector("#adhdProv");
    let currentProvider = provider;

    async function generate() {
      if (!currentProvider) return;
      const apiKey = AI.getKey(state.data, currentProvider.id);
      if (!apiKey) { showToast(t("insightsNoKey"), "error"); return; }
      const fresh = buildReportSnap(ctx);
      if (!fresh.sessions) { showToast(t("adhdNoData"), "error"); return; }
      const content = { content: "", createdAt: Date.now(), updatedAt: Date.now(), weekStart: state.weekStart, model: currentProvider.model, kid: fresh.kid };
      if (!state.data.adhdReports) state.data.adhdReports = {};
      state.data.adhdReports[state.weekStart] = content;
      if (feed) {
        feed.innerHTML = `<div class="ai-msg bot"><div class="ai-ava">🩺</div><div class="ai-bubble"><div class="ai-text"></div><div class="ai-typing"><span></span><span></span><span></span></div></div></div>`;
        feed.scrollTop = feed.scrollHeight;
      }
      if (genBtn) { genBtn.textContent = `⏹ ${t("insightsStop")}`; genBtn.onclick = () => AI.stopStream(); }
      const textEl = feed ? feed.querySelector(".ai-text") : null;
      try {
        await AI.streamChat({
          provider: currentProvider,
          apiKey,
          sys: trainerSystem("report", fresh.kid, state.prefs.lang) + (cfg.extraSystem ? `\n${cfg.extraSystem}` : ""),
          msgs: [{ role: "user", content: "JSON:\n```json\n" + JSON.stringify(fresh, null, 2) + "\n```\nWrite the parent ADHD situation report now." }],
          signal: AI.startAbort ? AI.startAbort() : undefined,
          onDelta: (c) => {
            content.content += c;
            if (textEl) {
              textEl.innerHTML = AI.mdToHtml(content.content);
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
        content.content = `⚠️ ${e.message || t("insightsFailed")}`;
        content.updatedAt = Date.now();
        commitData();
        showToast(e.message || t("insightsFailed"), "error");
      } finally {
        AI.stopStream();
        ctx.render();
      }
    }

    if (genBtn) genBtn.onclick = generate;
    if (provSel) provSel.onchange = () => { currentProvider = provs.find((p) => p.id === provSel.value) || currentProvider; };
    const copyBtn = container.querySelector("#adhdCopyBtn");
    if (copyBtn) {
      copyBtn.onclick = async () => {
        const r = (state.data.adhdReports || {})[state.weekStart];
        if (!r) return;
        try {
          await navigator.clipboard.writeText(r.content || "");
          showToast(t("insightsCopied"), "success");
        } catch {}
      };
    }
  }

  window.GoshaADHDTrainer = {
    id: "adhd-trainer",
    name: "ADHD Trainer",
    version: "1.0.0",
    TOOLS,
    activeLogs,
    logsThisWeek,
    renderTrainer,
    renderParentReport,
    buildReportSnap,
    trainerSystem
  };
})();
