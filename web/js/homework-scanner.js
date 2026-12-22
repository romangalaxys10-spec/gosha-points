/**
 * Gosha Points — AI Homework Scanner
 * Mom photographs school assignments / calendars. Vision model extracts tasks.
 * Tasks land as custom tasks on kid + parent (existing claim / approve flow).
 */
(function () {
  function shrinkImage(dataUrl, maxSide) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, (maxSide || 1280) / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  function fileToDataUrl(input) {
    return new Promise((resolve) => {
      const f = input.files && input.files[0];
      input.value = "";
      if (!f) return resolve(null);
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => resolve(null);
      r.readAsDataURL(f);
    });
  }

  /**
   * Chooser: camera or gallery. Resolves with a dataURL or null.
   */
  function choosePhoto(ctx) {
    return new Promise((resolve) => {
      const { t, esc, openModal, closeModal } = ctx;
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; resolve(v); } };

      const cam = document.createElement("input");
      cam.type = "file";
      cam.accept = "image/*";
      cam.setAttribute("capture", "environment");
      cam.style.position = "fixed";
      cam.style.left = "-9999px";
      document.body.appendChild(cam);

      const gal = document.createElement("input");
      gal.type = "file";
      gal.accept = "image/*";
      gal.style.position = "fixed";
      gal.style.left = "-9999px";
      document.body.appendChild(gal);

      cam.onchange = async () => { const v = await fileToDataUrl(cam); cam.remove(); gal.remove(); done(v); };
      gal.onchange = async () => { const v = await fileToDataUrl(gal); cam.remove(); gal.remove(); done(v); };

      openModal(
        t("hwChooseTitle"),
        `
        <div style="display:flex;flex-direction:column;gap:10px;">
          <button type="button" class="focus-cta ai-cta" id="hwCamBtn">
            <div style="text-align:left;">
              <div>📷 ${esc(t("hwFromCamera"))}</div>
              <div class="focus-cta-sub">${esc(t("hwFromCameraSub"))}</div>
            </div>
            <span style="font-size:24px;">📸</span>
          </button>
          <button type="button" class="focus-cta ai-insights-cta" id="hwGalBtn">
            <div style="text-align:left;">
              <div>🖼 ${esc(t("hwFromGallery"))}</div>
              <div class="focus-cta-sub">${esc(t("hwFromGallerySub"))}</div>
            </div>
            <span style="font-size:24px;">🖼</span>
          </button>
          <button type="button" class="btn btn-soft" id="hwCancelPick" style="width:100%;">${esc(t("cancel"))}</button>
        </div>`,
        (card) => {
          card.querySelector("#hwCamBtn").onclick = () => cam.click();
          card.querySelector("#hwGalBtn").onclick = () => gal.click();
          card.querySelector("#hwCancelPick").onclick = () => {
            cam.remove(); gal.remove();
            closeModal();
            done(null);
          };
        }
      );
    });
  }

  function extractJson(text) {
    const m = String(text || "").match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { return JSON.parse(m[0]); } catch { return null; }
  }

  const SUBJECT_CAT = [
    ["math", "математ", "матем", "algebra", "geometry", "homework"],
    ["read", "literat", "литер", "чтени", "english", "англ"],
    ["scien", "наук", "биолог", "хими", "физик", "science"],
    ["hist", "истор", "общест", "history"],
    ["test", "контрол", "самостоят", "quiz", "тест"],
    ["home", "дом", "chore", "помощ"]
  ];

  function catFor(subject, fallback) {
    const s = String(subject || "").toLowerCase();
    for (const [key, cat] of SUBJECT_CAT) {
      if (s.includes(key)) return cat;
    }
    return fallback || "homework";
  }

  async function scan(ctx, dataUrl) {
    const AI = window.GoshaLearnAI;
    if (!AI) throw new Error("Learn with AI missing");
    const { state } = ctx;
    const cfg = state.data.aiConfig || {};
    const provs = AI.activeProviders(state.data);
    const provider = provs.find((p) => p.id === cfg.defaultProviderId) || provs.find((p) => p.vision) || provs[0];
    if (!provider) throw new Error(ctx.t("aiSetupNeededParent"));
    const apiKey = AI.getKey(state.data, provider.id);
    if (!apiKey) throw new Error(ctx.t("insightsNoKey"));
    const small = await shrinkImage(dataUrl, 1280);
    const b64 = small.includes(",") ? small.split(",")[1] : small;
    const sys = "You are a homework scanner for an 11-year-old. The photo is a school assignment, online portal, planner or calendar. "
      + "Return ONLY JSON, no markdown:\n"
      + '{"tasks":[{"title":"Short task","ru":"Короткое задание","subject":"math","when":"YYYY-MM-DD","pts":10,"daily":true,"note":"one line"}]}\n'
      + "Extract every distinct task, quiz, project, test and calendar item. Use the kid's language for title if the photo is Russian. "
      + "pts: 5 easy, 10 normal, 15 test/project. when: date on the photo or empty. If the photo is unreadable, return one task with title 'Photo too blurry' and note why.";
    let out = "";
    await AI.streamChat({
      provider,
      apiKey,
      sys,
      msgs: [{
        role: "user",
        content: [
          { type: "text", text: "Scan this school homework / calendar. Return only the JSON." },
          { type: "image_url", image_url: { url: small } }
        ]
      }],
      onDelta: (c) => { out += c; },
      onReasoning: () => {}
    });
    const json = extractJson(out);
    if (!json || !Array.isArray(json.tasks)) throw new Error(ctx.t("hwBadJson"));
    return json.tasks
      .filter((t) => t && (t.title || t.ru))
      .map((t) => ({
        title: String(t.title || t.ru || t.en || "Task").slice(0, 80),
        ru: String(t.ru || t.title || "").slice(0, 80),
        subject: String(t.subject || ""),
        when: String(t.when || "").slice(0, 10),
        pts: Math.max(1, Math.min(30, Number(t.pts) || 10)),
        daily: t.daily !== false,
        note: String(t.note || "").slice(0, 200)
      }));
  }

  async function openScanner(ctx) {
    const { t, esc, openModal, closeModal, showToast, commitData, ASMR, haptic, launchConfetti, state, D } = ctx;
    const dataUrl = await choosePhoto(ctx);
    {
      if (!dataUrl) return;
      let tasks = [];
      openModal(
        `📷 ${t("hwTitle")}`,
        `
        <div class="hw-preview">
          <img src="${esc(dataUrl)}" style="width:100%;max-height:32vh;object-fit:cover;border-radius:16px;" />
          <div class="ai-typing" style="padding:12px 0;"><span></span><span></span><span></span></div>
          <div class="card-sub">${esc(t("hwReading"))}</div>
          <div id="hwList"></div>
          <div class="modal-actions" id="hwAddWrap" style="display:none;">
            <button type="button" class="btn btn-soft" id="hwCancel">${esc(t("cancel"))}</button>
            <button type="button" class="btn btn-primary" id="hwAdd">✓ ${esc(t("hwAddAll"))}</button>
          </div>
        </div>`,
        (card) => {
          card.querySelector("#hwCancel").onclick = closeModal;
          try {
            scan(ctx, dataUrl).then((list) => {
              tasks = list;
              const box = card.querySelector("#hwList");
              if (!tasks.length) {
                box.innerHTML = `<div class="empty-state"><div class="empty-emoji">📷</div><div>${esc(t("hwNothing"))}</div></div>`;
                return;
              }
              box.innerHTML = tasks.map((tk, i) => `
                <label class="ai-mdl-row">
                  <input type="checkbox" data-hw="${i}" checked />
                  <span style="flex:1;min-width:0;">
                    <b>${esc(tk.title)}</b><br/>
                    <small>${esc(tk.ru || "")} · ${esc(tk.when || t("hwNoDate"))} · +${tk.pts} · ${tk.daily ? esc(t("freqDaily")) : esc(t("freqOnce"))}</small>
                  </span>
                </label>`
              ).join("");
              card.querySelector("#hwAddWrap").style.display = "flex";
              if (window.GoshaASMR) window.GoshaASMR.sparkle();
            }).catch((e) => {
              card.querySelector("#hwList").innerHTML = `⚠️ ${esc(e.message || t("hwFail"))}`;
            });
          } catch (e) {
            card.querySelector("#hwList").textContent = e.message || t("hwFail");
          }
          card.querySelector("#hwAdd").onclick = () => {
            const data = state.data;
            if (!Array.isArray(data.tasks)) data.tasks = [];
            const now = Date.now();
            let added = 0;
            card.querySelectorAll("[data-hw]").forEach((cb) => {
              if (!cb.checked) return;
              const tk = tasks[Number(cb.dataset.hw)];
              if (!tk) return;
              data.tasks.push({
                id: D.uid("t"),
                icon: "📷",
                catId: "homework",
                pts: tk.pts,
                freq: tk.daily ? "daily" : "once",
                title: { en: tk.title, ru: tk.ru || tk.title },
                note: [tk.when ? "Due " + tk.when : "", tk.note].filter(Boolean).join(" · "),
                updatedAt: now,
                deletedAt: 0
              });
              added++;
            });
            data.updatedAt = now;
            commitData();
            closeModal();
            if (added) {
              launchConfetti();
              showToast(t("hwAdded") + " (" + added + ")", "success");
              if (window.GoshaTelegramPlugin) window.GoshaTelegramPlugin.notify(`📷 ${added} homework tasks from photo`);
            } else showToast(t("hwNothing"));
            ctx.render();
          };
        }
      );
    }
  }

  window.GoshaHomeworkScanner = {
    id: "homework-scanner",
    name: "AI Homework Scanner",
    version: "1.1.0",
    openScanner,
    scan,
    choosePhoto
  };
})();
