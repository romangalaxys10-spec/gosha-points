(function () {
  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function toDateKey(d) {
    const dt = d instanceof Date ? d : new Date(d);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const day = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function getMonday(dateOrKey) {
    const d = typeof dateOrKey === "string" ? parseDateKey(dateOrKey) : new Date(dateOrKey);
    const day = d.getDay(); // 0=Sun..6=Sat
    const diff = day === 0 ? -6 : 1 - day;
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + diff);
    return d;
  }

  function getWeekDates(weekStartKey) {
    const mon = parseDateKey(weekStartKey);
    const list = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(mon);
      d.setDate(mon.getDate() + i);
      list.push(toDateKey(d));
    }
    return list;
  }

  function addDays(dateKey, n) {
    const d = parseDateKey(dateKey);
    d.setDate(d.getDate() + n);
    return toDateKey(d);
  }

  function defaultCategories() {
    const now = Date.now();
    return [
      { id: "behavior", icon: "😊", color: "#0F9D68", defaultPts: 5, name: { en: "Behavior", ru: "Поведение" }, updatedAt: now },
      { id: "home_help", icon: "🧹", color: "#F59E0B", defaultPts: 5, name: { en: "Home Assistance", ru: "Помощь по дому" }, updatedAt: now },
      { id: "attitude", icon: "💛", color: "#EC4899", defaultPts: 5, name: { en: "Attitude", ru: "Настрой" }, updatedAt: now },
      { id: "listening", icon: "👂", color: "#3B5BDB", defaultPts: 5, name: { en: "Listening & Orders", ru: "Слушается и выполняет" }, updatedAt: now },
      { id: "discipline", icon: "⏰", color: "#7C3AED", defaultPts: 5, name: { en: "Discipline", ru: "Дисциплина" }, updatedAt: now },
      { id: "homework", icon: "📚", color: "#0EA5E9", defaultPts: 10, name: { en: "Homework", ru: "Домашнее задание" }, updatedAt: now },
      { id: "tests", icon: "🏆", color: "#EAB308", defaultPts: 15, name: { en: "Tests & Quizzes", ru: "Тесты и оценки" }, updatedAt: now }
    ];
  }

  function defaultPresets() {
    const now = Date.now();
    return [
      { id: "p_listen_first", catId: "listening", pts: 5, label: { en: "Listened first time", ru: "Послушался с 1-го раза" }, updatedAt: now },
      { id: "p_room_clean", catId: "home_help", pts: 5, label: { en: "Cleaned room", ru: "Убрал комнату" }, updatedAt: now },
      { id: "p_hw_done", catId: "homework", pts: 10, label: { en: "Homework complete", ru: "ДЗ выполнено" }, updatedAt: now },
      { id: "p_great_test", catId: "tests", pts: 15, label: { en: "Great test score", ru: "Отличный тест" }, updatedAt: now },
      { id: "p_kind", catId: "attitude", pts: 5, label: { en: "Great attitude", ru: "Отличный настрой" }, updatedAt: now },
      { id: "p_bedtime", catId: "discipline", pts: 5, label: { en: "Bedtime on time", ru: "Спать вовремя" }, updatedAt: now },
      { id: "p_ignored", catId: "listening", pts: -5, label: { en: "Ignored instructions", ru: "Не послушался" }, updatedAt: now },
      { id: "p_bad_att", catId: "attitude", pts: -5, label: { en: "Bad attitude", ru: "Плохое отношение" }, updatedAt: now }
    ];
  }

  function defaultGoals() {
    const now = Date.now();
    return [
      { id: "g_weekly_100", icon: "🌟", type: "points", catId: "", target: 100, title: { en: "Reach 100 weekly points", ru: "Набрать 100 баллов за неделю" }, updatedAt: now },
      { id: "g_hw_5", icon: "📚", type: "cat_days", catId: "homework", target: 5, title: { en: "Homework 5 days a week", ru: "Домашка 5 дней в неделю" }, updatedAt: now },
      { id: "g_help_4", icon: "🧹", type: "cat_days", catId: "home_help", target: 4, title: { en: "Help at home 4 days", ru: "Помогать дома 4 дня" }, updatedAt: now },
      { id: "g_listen_30", icon: "👂", type: "cat_points", catId: "listening", target: 25, title: { en: "25 pts in Listening", ru: "25 баллов за послушание" }, updatedAt: now }
    ];
  }

  function defaultTasks() {
    const now = Date.now();
    return [
      { id: "t_make_bed", icon: "🛏️", catId: "home_help", pts: 5, freq: "daily", title: { en: "Make your bed & tidy desk", ru: "Заправить кровать и убрать стол" }, note: "", updatedAt: now },
      { id: "t_hw_check", icon: "📚", catId: "homework", pts: 10, freq: "daily", title: { en: "Finish homework before 6 PM", ru: "Сделать уроки до 18:00" }, note: "", updatedAt: now },
      { id: "t_read_20", icon: "📖", catId: "discipline", pts: 10, freq: "daily", title: { en: "Read for 20 minutes", ru: "Почитать книгу 20 минут" }, note: "", updatedAt: now }
    ];
  }

  function defaultRewards() {
    const now = Date.now();
    return [
      { id: "r_game30", icon: "🎮", cost: 40, title: { en: "Extra 30 min gaming", ru: "+30 мин игр" }, updatedAt: now },
      { id: "r_movie", icon: "🍿", cost: 60, title: { en: "Movie & popcorn night", ru: "Кино и попкорн" }, updatedAt: now },
      { id: "r_treat", icon: "🍦", cost: 80, title: { en: "Special dessert / outing", ru: "Вкусняшка / прогулка" }, updatedAt: now },
      { id: "r_toy", icon: "🎁", cost: 200, title: { en: "New book or small toy", ru: "Новая книга или игрушка" }, updatedAt: now }
    ];
  }

  function buildDemoEntries() {
    const now = Date.now();
    const today = toDateKey(new Date());
    const mon = toDateKey(getMonday(new Date()));
    const samples = [
      { off: 0, catId: "listening", pts: 5, note: "Got ready for school quickly" },
      { off: 0, catId: "homework", pts: 10, note: "Math & reading done neatly" },
      { off: 0, catId: "home_help", pts: 5, note: "Cleared the dinner table" },
      { off: 1, catId: "behavior", pts: 5, note: "Very polite all afternoon" },
      { off: 1, catId: "discipline", pts: 5, note: "Bedtime right on time" },
      { off: 2, catId: "tests", pts: 15, note: "Spelling quiz 10/10!" },
      { off: 2, catId: "attitude", pts: 5, note: "Kept smiling after soccer" },
      { off: -7, catId: "homework", pts: 10, note: "Finished early" },
      { off: -6, catId: "home_help", pts: 10, note: "Helped carry groceries" },
      { off: -5, catId: "behavior", pts: 10, note: "Great week overall" },
      { off: -4, catId: "tests", pts: 15, note: "Science quiz 95%" },
      { off: -3, catId: "listening", pts: 10, note: "Followed instructions right away" }
    ];
    return samples.map((s, idx) => {
      const date = addDays(mon, s.off);
      return {
        id: `demo_${idx}_${mon}`,
        date: date > today && s.off > 0 ? today : date,
        catId: s.catId,
        pts: s.pts,
        note: s.note,
        createdAt: now - (samples.length - idx) * 60000,
        updatedAt: now - (samples.length - idx) * 60000
      };
    });
  }

  function generatePairCode(prefix) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous 0/O/1/I
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return `${prefix || "G"}-${code}`;
  }

  function createInitialState(withDemo) {
    const now = Date.now();
    return {
      schemaVersion: 1,
      updatedAt: now,
      profile: {
        childName: { en: "Gosha", ru: "Гоша" },
        weeklyTarget: 100,
        updatedAt: now
      },
      pairing: {
        motherCode: "",
        motherName: "",
        fatherCode: "",
        fatherName: "",
        fatherCanManage: true,
        sonCode: "",
        sonName: "",
        motherUpdatedAt: 0,
        fatherUpdatedAt: 0,
        sonUpdatedAt: 0
      },
      categories: defaultCategories(),
      presets: defaultPresets(),
      goals: defaultGoals(),
      tasks: defaultTasks(),
      rewards: defaultRewards(),
      goalChecks: {}, // { "2026-12-21__g_id": { done: true, updatedAt } }
      taskCompletions: {}, // { "taskId__2026-12-21": { done: true, updatedAt } } (or "__weekStart" / "__once")
      weekPlans: {}, // { "2026-12-21": { target, focuses:[], days:{ "2026-12-21": { theme, missions:[{id,icon,title,pts,catId}] } }, updatedAt } }
      entries: withDemo ? buildDemoEntries() : [],
      redemptions: [], // { id, rewardId, title, icon, cost, date, createdAt, updatedAt, deletedAt? }
      messages: withDemo ? [
        {
          id: `msg_welcome_${toDateKey(new Date())}`,
          senderRole: "mom",
          senderName: "Mom",
          text: "Welcome to your new Goals & Quests app, Gosha! You've got this! ⭐",
          kind: "text",
          room: "",
          createdAt: now - 300000,
          updatedAt: now - 300000
        }
      ] : [],
      requests: withDemo ? [
        {
          id: `req_demo_${toDateKey(new Date())}`,
          kind: "points",
          catId: "homework",
          pts: 10,
          rewardId: "",
          title: { en: "Homework", ru: "Домашнее задание" },
          icon: "📚",
          date: toDateKey(new Date()),
          note: "Finished math exercises early!",
          status: "pending",
          createdAt: now - 120000,
          updatedAt: now - 120000
        }
      ] : [],
      aiConfig: {
        enabled: true,
        defaultProviderId: "",
        kidDailyLimit: 40,
        kidCanPickModel: true,
        kidCanNewSession: true,
        shareKeysViaRepo: false,
        extraSystem: "",
        modes: { homework: true, quiz: true, explain: true, language: true, story: true, free: true },
        updatedAt: now
      },
      aiProviders: [],
      aiSessions: [],
      aiUsage: {},
      aiKeyRing: {},
      aiInsights: {},
      adhdLogs: [],
      adhdReports: {},
      pipUsage: {}
    };
  }

  // Merge two arrays of versioned objects by id (newest updatedAt wins, preserving tombstones)
  function mergeById(localArr, remoteArr) {
    const map = new Map();
    const put = (item) => {
      if (!item || !item.id) return;
      const existing = map.get(item.id);
      const tNew = Number(item.updatedAt || item.createdAt || 0);
      const tOld = existing ? Number(existing.updatedAt || existing.createdAt || 0) : -1;
      if (!existing || tNew >= tOld) {
        map.set(item.id, item);
      }
    };
    (localArr || []).forEach(put);
    (remoteArr || []).forEach(put);
    return Array.from(map.values());
  }

  function mergeStates(local, remote) {
    if (!remote || typeof remote !== "object") return local;
    if (!local || typeof local !== "object") return remote;

    const lProfT = Number(local.profile?.updatedAt || 0);
    const rProfT = Number(remote.profile?.updatedAt || 0);
    const profile = rProfT > lProfT ? remote.profile : local.profile;

    const lp = local.pairing || {};
    const rp = remote.pairing || {};
    const remoteMomNewer = Number(rp.motherUpdatedAt || 0) > Number(lp.motherUpdatedAt || 0);
    const remoteDadNewer = Number(rp.fatherUpdatedAt || 0) > Number(lp.fatherUpdatedAt || 0);
    const remoteSonNewer = Number(rp.sonUpdatedAt || 0) > Number(lp.sonUpdatedAt || 0);
    const pairing = {
      motherCode: remoteMomNewer ? (rp.motherCode || "") : (lp.motherCode || rp.motherCode || ""),
      motherName: remoteMomNewer ? (rp.motherName || lp.motherName || "") : (lp.motherName || rp.motherName || ""),
      fatherCode: remoteDadNewer ? (rp.fatherCode || "") : (lp.fatherCode || rp.fatherCode || ""),
      fatherName: remoteDadNewer ? (rp.fatherName || lp.fatherName || "") : (lp.fatherName || rp.fatherName || ""),
      fatherCanManage: remoteDadNewer ? (rp.fatherCanManage !== false) : (lp.fatherCanManage !== false),
      sonCode: remoteSonNewer ? (rp.sonCode || "") : (lp.sonCode || rp.sonCode || ""),
      sonName: remoteSonNewer ? (rp.sonName || lp.sonName || "") : (lp.sonName || rp.sonName || ""),
      motherUpdatedAt: Math.max(Number(lp.motherUpdatedAt || 0), Number(rp.motherUpdatedAt || 0)),
      fatherUpdatedAt: Math.max(Number(lp.fatherUpdatedAt || 0), Number(rp.fatherUpdatedAt || 0)),
      sonUpdatedAt: Math.max(Number(lp.sonUpdatedAt || 0), Number(rp.sonUpdatedAt || 0))
    };

    const goalChecks = { ...(local.goalChecks || {}) };
    Object.entries(remote.goalChecks || {}).forEach(([k, v]) => {
      const prev = goalChecks[k];
      if (!prev || Number(v?.updatedAt || 0) >= Number(prev?.updatedAt || 0)) {
        goalChecks[k] = v;
      }
    });

    const taskCompletions = { ...(local.taskCompletions || {}) };
    Object.entries(remote.taskCompletions || {}).forEach(([k, v]) => {
      const prev = taskCompletions[k];
      if (!prev || Number(v?.updatedAt || 0) >= Number(prev?.updatedAt || 0)) {
        taskCompletions[k] = v;
      }
    });

    const weekPlans = { ...(local.weekPlans || {}) };
    Object.entries(remote.weekPlans || {}).forEach(([k, v]) => {
      const prev = weekPlans[k];
      if (!prev || Number(v?.updatedAt || 0) >= Number(prev?.updatedAt || 0)) {
        weekPlans[k] = v;
      }
    });

    const aiUsage = { ...(local.aiUsage || {}) };
    Object.entries(remote.aiUsage || {}).forEach(([k, v]) => {
      const prev = aiUsage[k];
      if (!prev || Number(v?.updatedAt || 0) >= Number(prev?.updatedAt || 0)) {
        aiUsage[k] = v;
      }
    });

    const aiInsights = { ...(local.aiInsights || {}) };
    Object.entries(remote.aiInsights || {}).forEach(([k, v]) => {
      const prev = aiInsights[k];
      if (!prev || Number(v?.updatedAt || 0) >= Number(prev?.updatedAt || 0)) {
        aiInsights[k] = v;
      }
    });

    const adhdReports = { ...(local.adhdReports || {}) };
    Object.entries(remote.adhdReports || {}).forEach(([k, v]) => {
      const prev = adhdReports[k];
      if (!prev || Number(v?.updatedAt || 0) >= Number(prev?.updatedAt || 0)) {
        adhdReports[k] = v;
      }
    });

    const pipUsage = { ...(local.pipUsage || {}) };
    Object.entries(remote.pipUsage || {}).forEach(([k, v]) => {
      const prev = pipUsage[k];
      if (!prev || Number(v?.updatedAt || 0) >= Number(prev?.updatedAt || 0)) {
        pipUsage[k] = v;
      }
    });

    const aiConfigL = local.aiConfig || {};
    const aiConfigR = remote.aiConfig || {};
    const aiConfig = Number(aiConfigR.updatedAt || 0) > Number(aiConfigL.updatedAt || 0) ? aiConfigR : aiConfigL;

    return {
      schemaVersion: 1,
      updatedAt: Math.max(Number(local.updatedAt || 0), Number(remote.updatedAt || 0)),
      profile: profile || { childName: { en: "Gosha", ru: "Гоша" }, weeklyTarget: 100, updatedAt: Date.now() },
      pairing,
      categories: mergeById(local.categories, remote.categories),
      presets: mergeById(local.presets, remote.presets),
      goals: mergeById(local.goals, remote.goals),
      tasks: mergeById(local.tasks, remote.tasks),
      rewards: mergeById(local.rewards, remote.rewards),
      goalChecks,
      taskCompletions,
      weekPlans,
      entries: mergeById(local.entries, remote.entries),
      redemptions: mergeById(local.redemptions, remote.redemptions),
      messages: mergeById(local.messages, remote.messages),
      requests: mergeById(local.requests, remote.requests),
      aiConfig: aiConfig && Object.keys(aiConfig).length ? aiConfig : local.aiConfig || remote.aiConfig,
      aiProviders: mergeById(local.aiProviders, remote.aiProviders),
      aiSessions: mergeById(local.aiSessions, remote.aiSessions),
      aiUsage,
      aiInsights,
      adhdLogs: mergeById(local.adhdLogs, remote.adhdLogs),
      adhdReports,
      pipUsage,
      aiKeyRing: { ...(local.aiKeyRing || {}), ...(remote.aiKeyRing || {}) }
    };
  }

  window.GoshaData = {
    uid,
    generatePairCode,
    toDateKey,
    parseDateKey,
    getMonday,
    getWeekDates,
    addDays,
    defaultCategories,
    defaultPresets,
    defaultGoals,
    defaultTasks,
    defaultRewards,
    buildDemoEntries,
    createInitialState,
    mergeStates
  };
})();
