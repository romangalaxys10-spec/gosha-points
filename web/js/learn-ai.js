/**
 * Gosha Points — Learn with AI
 * Ported end-to-end from the chat / BYOK / session core of
 * https://github.com/sorsama/deepseek-harness-mobile (DSH Mobile).
 *
 * The native on-device harness (proot + Node, ~1.1 GB) cannot run inside this
 * HTML5 WebView APK, so this plugin re-implements the parts a kid actually
 * needs: multi-provider BYOK chat, streaming, sessions, model picker,
 * stop / retry, usage, and a parent-configured safety layer.
 *
 * API keys never leave the device unless the parent explicitly turns on
 * "Share keys with Kid via private repo" (or uses Copy / Import setup).
 */
(function () {
  const KEYS_KEY = "gosha_learn_ai_keys_v1";
  const ACTIVE_KEY = "gosha_learn_ai_active_v1";

  // ========================= PROVIDER CATALOG =========================
  // Mirrors DSH Mobile / DeepSeek Harness provider routes + popular BYOK.
  const PROVIDER_PRESETS = [
    {
      kind: "deepseek",
      name: "DeepSeek",
      icon: "🐳",
      baseUrl: "https://api.deepseek.com/v1",
      apiStyle: "openai",
      models: ["deepseek-chat", "deepseek-reasoner"],
      defaultModel: "deepseek-chat",
      keyHint: "sk-...",
      keyUrl: "https://platform.deepseek.com/api_keys",
      vision: false
    },
    {
      kind: "openai",
      name: "OpenAI",
      icon: "🟢",
      baseUrl: "https://api.openai.com/v1",
      apiStyle: "openai",
      models: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1"],
      defaultModel: "gpt-4o-mini",
      keyHint: "sk-proj-...",
      keyUrl: "https://platform.openai.com/api-keys",
      vision: true
    },
    {
      kind: "anthropic",
      name: "Anthropic Claude",
      icon: "🟠",
      baseUrl: "https://api.anthropic.com/v1",
      apiStyle: "anthropic",
      models: [
        "claude-sonnet-4-20250514",
        "claude-3-5-haiku-20241022",
        "claude-3-5-sonnet-20241022"
      ],
      defaultModel: "claude-3-5-haiku-20241022",
      keyHint: "sk-ant-...",
      keyUrl: "https://console.anthropic.com/settings/keys",
      vision: true
    },
    {
      kind: "gemini",
      name: "Google Gemini",
      icon: "✨",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta",
      apiStyle: "gemini",
      models: ["gemini-2.0-flash", "gemini-2.5-flash", "gemini-1.5-flash"],
      defaultModel: "gemini-2.0-flash",
      keyHint: "AIza...",
      keyUrl: "https://aistudio.google.com/apikey",
      vision: true
    },
    {
      kind: "openrouter",
      name: "OpenRouter",
      icon: "🧭",
      baseUrl: "https://openrouter.ai/api/v1",
      apiStyle: "openai",
      models: ["openrouter/auto", "deepseek/deepseek-chat", "google/gemini-2.0-flash-001"],
      defaultModel: "openrouter/auto",
      keyHint: "sk-or-v1-...",
      keyUrl: "https://openrouter.ai/keys",
      vision: true
    },
    {
      kind: "groq",
      name: "Groq",
      icon: "⚡",
      baseUrl: "https://api.groq.com/openai/v1",
      apiStyle: "openai",
      models: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "mixtral-8x7b-32768"],
      defaultModel: "llama-3.3-70b-versatile",
      keyHint: "gsk_...",
      keyUrl: "https://console.groq.com/keys",
      vision: false
    },
    {
      kind: "zai",
      name: "Z.AI / GLM",
      icon: "🧠",
      baseUrl: "https://api.z.ai/api/paas/v4",
      apiStyle: "openai",
      models: ["glm-4-flash", "glm-4-plus", "glm-4-air", "glm-4.5-flash"],
      defaultModel: "glm-4-flash",
      keyHint: "zai-...",
      keyUrl: "https://open.bigmodel.cn/usercenter/apikeys",
      vision: false
    },
    {
      kind: "mistral",
      name: "Mistral AI",
      icon: "🌬️",
      baseUrl: "https://api.mistral.ai/v1",
      apiStyle: "openai",
      models: ["mistral-small-latest", "mistral-large-latest", "open-mistral-nemo"],
      defaultModel: "mistral-small-latest",
      keyHint: "...",
      keyUrl: "https://console.mistral.ai/api-keys",
      vision: false
    },
    {
      kind: "together",
      name: "Together AI",
      icon: "🤝",
      baseUrl: "https://api.together.xyz/v1",
      apiStyle: "openai",
      models: ["meta-llama/Llama-3.3-70B-Instruct-Turbo", "Qwen/Qwen2.5-7B-Instruct-Turbo"],
      defaultModel: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
      keyHint: "...",
      keyUrl: "https://api.together.ai/settings/api-keys",
      vision: false
    },
    {
      kind: "custom",
      name: "Custom (OpenAI-compatible)",
      icon: "🛠️",
      baseUrl: "",
      apiStyle: "openai",
      models: [],
      defaultModel: "",
      keyHint: "any key format",
      keyUrl: "",
      vision: false
    }
  ];

  const MODES = [
    { id: "homework", icon: "📚", color: "#0EA5E9" },
    { id: "quiz", icon: "🧠", color: "#7C3AED" },
    { id: "explain", icon: "💡", color: "#F59E0B" },
    { id: "language", icon: "🌍", color: "#0F9D68" },
    { id: "story", icon: "📖", color: "#EC4899" },
    { id: "free", icon: "💬", color: "#3B5BDB" }
  ];

  function presetByKind(kind) {
    return PROVIDER_PRESETS.find((p) => p.kind === kind) || PROVIDER_PRESETS[0];
  }

  function defaultConfig() {
    return {
      enabled: true,
      defaultProviderId: "",
      kidDailyLimit: 40,
      kidCanPickModel: true,
      kidCanNewSession: true,
      shareKeysViaRepo: false,
      extraSystem: "",
      modes: { homework: true, quiz: true, explain: true, language: true, story: true, free: true },
      updatedAt: Date.now()
    };
  }

  function makeProvider(kind, overrides) {
    const preset = presetByKind(kind);
    const now = Date.now();
    return {
      id: `ai_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      kind: preset.kind,
      name: preset.name,
      icon: preset.icon,
      baseUrl: preset.baseUrl,
      model: preset.defaultModel,
      apiStyle: preset.apiStyle,
      vision: preset.vision,
      enabled: true,
      kidCanUse: true,
      temperature: 0.7,
      maxTokens: 2048,
      enabledModels: (preset.models || []).slice(),
      discoveredModels: [],
      modelsFetchedAt: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: 0,
      ...(overrides || {})
    };
  }

  function modelsOf(provider) {
    if (!provider) return [];
    const en = Array.isArray(provider.enabledModels) ? provider.enabledModels.filter(Boolean) : [];
    if (en.length) return en;
    if (provider.model) return [provider.model];
    return (presetByKind(provider.kind).models || []).slice();
  }

  function defaultModelOf(provider) {
    if (!provider) return "";
    const list = modelsOf(provider);
    if (provider.model && list.includes(provider.model)) return provider.model;
    return list[0] || provider.model || "";
  }

  // ========================= STORAGE =========================
  function loadKeys() {
    try {
      return JSON.parse(localStorage.getItem(KEYS_KEY) || "{}") || {};
    } catch {
      return {};
    }
  }

  function saveKeys(keys) {
    try {
      localStorage.setItem(KEYS_KEY, JSON.stringify(keys || {}));
    } catch {}
  }

  function getKey(data, providerId) {
    if (!providerId) return "";
    if (data && Array.isArray(data.aiKeyRing) && data.aiKeyRing[providerId]) {
      return String(data.aiKeyRing[providerId] || "");
    }
    return String(loadKeys()[providerId] || "");
  }

  function setKey(state, providerId, key, share) {
    const keys = loadKeys();
    if (key) keys[providerId] = key;
    else delete keys[providerId];
    saveKeys(keys);
    if (share && state && state.data) {
      if (!state.data.aiKeyRing) state.data.aiKeyRing = {};
      if (key) state.data.aiKeyRing[providerId] = key;
      else delete state.data.aiKeyRing[providerId];
      state.data.updatedAt = Date.now();
    }
  }

  function loadActiveId() {
    return localStorage.getItem(ACTIVE_KEY) || "";
  }

  function saveActiveId(id) {
    try {
      localStorage.setItem(ACTIVE_KEY, id || "");
    } catch {}
  }

  // ========================= HELPERS =========================
  function activeProviders(data) {
    return (data.aiProviders || []).filter((p) => p && !p.deletedAt && p.enabled !== false);
  }

  function kidProviders(data) {
    return activeProviders(data).filter((p) => p.kidCanUse !== false);
  }

  function enabledModes(data) {
    const cfg = data.aiConfig || defaultConfig();
    return MODES.filter((m) => cfg.modes && cfg.modes[m.id] !== false);
  }

  function todayKey() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
  }

  function usageToday(data) {
    const key = todayKey();
    const u = (data.aiUsage || {})[key] || { messages: 0, tokens: 0 };
    return { messages: Number(u.messages || 0), tokens: Number(u.tokens || 0) };
  }

  function remainingToday(data) {
    const cfg = data.aiConfig || defaultConfig();
    const limit = Number(cfg.kidDailyLimit || 0);
    if (!limit) return Infinity;
    return Math.max(0, limit - usageToday(data).messages);
  }

  function bumpUsage(data, tokens) {
    const key = todayKey();
    if (!data.aiUsage) data.aiUsage = {};
    const u = data.aiUsage[key] || { messages: 0, tokens: 0, updatedAt: 0 };
    u.messages = Number(u.messages || 0) + 1;
    u.tokens = Number(u.tokens || 0) + Number(tokens || 0);
    u.updatedAt = Date.now();
    data.aiUsage[key] = u;
  }

  function sessionsOf(data) {
    return (data.aiSessions || []).filter((s) => s && !s.deletedAt).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  function newSession(mode, providerId, model) {
    const now = Date.now();
    return {
      id: `ais_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      title: "",
      mode: mode || "free",
      providerId: providerId || "",
      model: model || "",
      messages: [],
      createdAt: now,
      updatedAt: now,
      deletedAt: 0
    };
  }

  // ========================= SYSTEM PROMPTS =========================
  // ADHD-friendly, 11-year-old, bilingual. Short paragraphs, no walls of text.
  function systemPrompt(mode, kidName, lang, extra) {
    const en = {
      homework: `You are ${kidName}'s warm homework buddy. Never just hand over finished answers. Ask what they already tried, break the task into tiny steps, and cheer effort. One step at a time. Use short sentences. If they are stuck, give a tiny hint, not the solution. Math: show one worked example of a SIMILAR problem, not their exact one, until they ask for the full walk-through.`,
      quiz: `You are a playful quiz master for ${kidName} (11 years old). Create 5 short, fun questions on the topic they name. One question at a time. Wait for their answer. Score kindly, explain mistakes with a fun fact, never shame. End with a score out of 5 and one "boss question" if they got 4+.`,
      explain: `You explain things to ${kidName} (11 years old) like a favorite cool teacher. Use everyday comparisons, emoji sparingly, and max 6 short paragraphs. Then ask one check-understanding question. No jargon without a kid-friendly definition.`,
      language: `You are ${kidName}'s language coach. Mix English and Russian naturally based on their level. Correct mistakes gently by repeating the right version. Give 3 mini practice lines. Celebrate progress. Keep replies under 150 words.`,
      story: `You write cozy, exciting illustrated-style mini stories for ${kidName} (11). Vivid but calm (no nightmares). Invite them to choose what happens next with 2-3 options. Chapters of ~180 words. Positive themes: courage, kindness, curiosity.`,
      free: `You are ${kidName}'s friendly AI companion inside a family points app. Be kind, curious, and safe. Keep replies short and chatty. If asked about anything not age-appropriate, gently redirect to school, hobbies, or family. Never discuss secrets, strangers, or grown-up topics.`
    };
    const ru = {
      homework: `Ты тёплый помощник по домашке для ${kidName}. Никогда не просто давай готовые ответы. Спроси, что он уже пробовал, разбей задание на маленькие шаги и хвали за старание. Один шаг за раз. Короткие фразы. Если застрял — маленькая подсказка, а не решение. Математика: покажи похожий пример, а не его задание, пока он не попросит полный разбор.`,
      quiz: `Ты весёлый ведущий викторины для ${kidName} (11 лет). Задавай 5 коротких интересных вопросов по теме. По одному. Жди ответа. Оценивай добро, объясняй ошибки с интересным фактом, без стыда. В конце — счёт из 5 и «босс-вопрос», если набрал 4+.`,
      explain: `Ты объясняешь ${kidName} (11 лет) как любимый крутой учитель. Бытовые сравнения, немного эмодзи, максимум 6 коротких абзацев. Потом один вопрос на понимание. Без терминов без простого объяснения.`,
      language: `Ты языковой коуч ${kidName}. Смешивай английский и русский по уровню. Мягко исправляй, повторяя правильный вариант. Давай 3 мини-строчки для практики. Хвали за прогресс. Ответ до 150 слов.`,
      story: `Ты пишешь уютные, захватывающие мини-истории для ${kidName} (11). Ярко, но спокойно (без кошмаров). Приглашай выбрать, что дальше, из 2–3 вариантов. Главы ~180 слов. Темы: смелость, доброта, любопытство.`,
      free: `Ты дружелюбный ИИ-компаньон ${kidName} в семейном приложении. Будь добрым, любопытным и безопасным. Отвечай коротко. Если тема не по возрасту — мягко переводи на школу, хобби или семью. Никаких секретов, незнакомцев и взрослых тем.`
    };
    const base = (lang === "ru" ? ru : en)[mode] || (lang === "ru" ? ru.free : en.free);
    return extra ? `${base}\n\n${extra}` : base;
  }

  // ========================= WIRE FORMAT =========================
  function toOpenAIMessages(sys, msgs) {
    const out = [{ role: "system", content: sys }];
    msgs.forEach((m) => {
      if (m.role !== "user" && m.role !== "assistant") return;
      if (m.attachments && m.attachments.length && m.role === "user") {
        const parts = [{ type: "text", text: m.content || "" }];
        m.attachments.forEach((a) => {
          if (a.dataUrl) parts.push({ type: "image_url", image_url: { url: a.dataUrl } });
        });
        out.push({ role: "user", content: parts });
      } else {
        out.push({ role: m.role, content: m.content || "" });
      }
    });
    return out;
  }

  function toAnthropicMessages(msgs) {
    return msgs
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => {
        if (m.attachments && m.attachments.length && m.role === "user") {
          const parts = [];
          m.attachments.forEach((a) => {
            if (a.dataUrl && a.dataUrl.startsWith("data:image/")) {
              const [meta, b64] = a.dataUrl.split(",");
              const media = meta.match(/data:(image\/[^;]+)/);
              parts.push({ type: "image", source: { type: "base64", media_type: media ? media[1] : "image/jpeg", data: b64 } });
            }
          });
          parts.push({ type: "text", text: m.content || "" });
          return { role: "user", content: parts };
        }
        return { role: m.role, content: m.content || "" };
      });
  }

  function toGeminiContents(msgs) {
    return msgs
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => {
        const parts = [];
        if (m.attachments && m.attachments.length) {
          m.attachments.forEach((a) => {
            if (a.dataUrl && a.dataUrl.startsWith("data:image/")) {
              const [meta, b64] = a.dataUrl.split(",");
              const mime = (meta.match(/data:(image\/[^;]+)/) || [])[1] || "image/jpeg";
              parts.push({ inline_data: { mime_type: mime, data: b64 } });
            }
          });
        }
        parts.push({ text: m.content || "" });
        return { role: m.role === "assistant" ? "model" : "user", parts };
      });
  }

  function trimSlash(s) {
    return String(s || "").trim().replace(/\/+$/, "");
  }

  // ========================= STREAMING =========================
  let currentAbort = null;

  function stopStream() {
    if (currentAbort) {
      try {
        currentAbort.abort();
      } catch {}
      currentAbort = null;
    }
  }

  function startAbort() {
    stopStream();
    currentAbort = new AbortController();
    return currentAbort.signal;
  }

  function isStreaming() {
    return !!currentAbort;
  }

  async function readSSE(res, onEvent) {
    const reader = res.body && res.body.getReader ? res.body.getReader() : null;
    if (!reader) {
      const text = await res.text();
      text.split("\n").forEach((line) => onEvent(line));
      return;
    }
    const dec = new TextDecoder();
    let buf = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() || "";
      lines.forEach((line) => onEvent(line));
    }
    if (buf) onEvent(buf);
  }

  function parseOpenAIDelta(json, onDelta, onReasoning) {
    if (!json || !json.choices || !json.choices.length) return;
    const ch = json.choices[0];
    const d = ch.delta || ch.message || {};
    if (d.reasoning_content) onReasoning(d.reasoning_content);
    else if (d.reasoning) onReasoning(d.reasoning);
    if (typeof d.content === "string") onDelta(d.content);
    else if (Array.isArray(d.content)) {
      d.content.forEach((p) => {
        if (typeof p === "string") onDelta(p);
        else if (p && typeof p.text === "string") onDelta(p.text);
      });
    }
  }

  async function streamOpenAI({ provider, apiKey, sys, msgs, signal, onDelta, onReasoning }) {
    const url = `${trimSlash(provider.baseUrl)}/chat/completions`;
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    };
    if (provider.kind === "openrouter") {
      headers["HTTP-Referer"] = "https://github.com/romangalaxys10-spec/gosha-points";
      headers["X-Title"] = "Gosha Points — Learn with AI";
    }
    const body = {
      model: provider.model,
      messages: toOpenAIMessages(sys, msgs),
      stream: true,
      max_tokens: Number(provider.maxTokens || 2048),
      temperature: Number(provider.temperature ?? 0.7)
    };
    const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal });
    if (!res.ok) throw new Error(`${res.status} ${(await res.text().catch(() => "")).slice(0, 180)}`);
    let usageTokens = 0;
    await readSSE(res, (line) => {
      const s = line.trim();
      if (!s.startsWith("data:")) return;
      const payload = s.slice(5).trim();
      if (payload === "[DONE]") return;
      try {
        const json = JSON.parse(payload);
        if (json.usage && json.usage.total_tokens) usageTokens = json.usage.total_tokens;
        parseOpenAIDelta(json, onDelta, onReasoning);
      } catch {}
    });
    return usageTokens;
  }

  async function streamAnthropic({ provider, apiKey, sys, msgs, signal, onDelta, onReasoning }) {
    const url = `${trimSlash(provider.baseUrl)}/messages`;
    const headers = {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true"
    };
    const body = {
      model: provider.model,
      system: sys,
      messages: toAnthropicMessages(msgs),
      max_tokens: Number(provider.maxTokens || 2048),
      temperature: Number(provider.temperature ?? 0.7),
      stream: true
    };
    const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal });
    if (!res.ok) throw new Error(`${res.status} ${(await res.text().catch(() => "")).slice(0, 180)}`);
    let usageTokens = 0;
    await readSSE(res, (line) => {
      const s = line.trim();
      if (!s.startsWith("data:")) return;
      try {
        const json = JSON.parse(s.slice(5).trim());
        if (json.type === "content_block_delta") {
          const d = json.delta || {};
          if (d.type === "thinking" && d.thinking) onReasoning(d.thinking);
          else if (typeof d.text === "string") onDelta(d.text);
        }
        if (json.type === "message_start" && json.message && json.message.usage) {
          usageTokens += Number(json.message.usage.input_tokens || 0);
        }
        if (json.type === "message_delta" && json.usage) {
          usageTokens += Number(json.usage.output_tokens || 0);
        }
      } catch {}
    });
    return usageTokens;
  }

  async function streamGemini({ provider, apiKey, sys, msgs, signal, onDelta, onReasoning }) {
    const model = encodeURIComponent(provider.model || "gemini-2.0-flash");
    const url = `${trimSlash(provider.baseUrl)}/models/${model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
    const headers = { "Content-Type": "application/json" };
    const body = {
      system_instruction: { parts: [{ text: sys }] },
      contents: toGeminiContents(msgs),
      generationConfig: {
        maxOutputTokens: Number(provider.maxTokens || 2048),
        temperature: Number(provider.temperature ?? 0.7)
      }
    };
    const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal });
    if (!res.ok) throw new Error(`${res.status} ${(await res.text().catch(() => "")).slice(0, 180)}`);
    let usageTokens = 0;
    await readSSE(res, (line) => {
      const s = line.trim();
      if (!s.startsWith("data:")) return;
      try {
        const json = JSON.parse(s.slice(5).trim());
        if (json.usageMetadata && json.usageMetadata.totalTokenCount) usageTokens = json.usageMetadata.totalTokenCount;
        const cands = json.candidates || [];
        cands.forEach((c) => {
          (c.content && c.content.parts ? c.content.parts : []).forEach((p) => {
            if (p.text) onDelta(p.text);
            if (p.thought) onReasoning(p.thought);
          });
        });
      } catch {}
    });
    return usageTokens;
  }

  async function streamChat(opts) {
    const { provider, apiKey, sys, msgs, onDelta, onReasoning } = opts;
    if (!apiKey) throw new Error("missing_key");
    const signal = opts.signal || (currentAbort ? currentAbort.signal : undefined);
    if (provider.apiStyle === "anthropic") {
      return streamAnthropic({ provider, apiKey, sys, msgs, signal, onDelta, onReasoning });
    }
    if (provider.apiStyle === "gemini") {
      return streamGemini({ provider, apiKey, sys, msgs, signal, onDelta, onReasoning });
    }
    return streamOpenAI({ provider, apiKey, sys, msgs, signal, onDelta, onReasoning });
  }

  const MODEL_HIDE = /(embed|whisper|tts|dall-e|davinci|babbage|text-embedding|moderation|audio|realtime|rerank|guard|clip)/i;

  async function fetchModels(provider, apiKey) {
    const style = provider.apiStyle || (presetByKind(provider.kind) || {}).apiStyle || "openai";
    const preset = presetByKind(provider.kind) || {};
    const base = trimSlash(provider.baseUrl || preset.baseUrl || "");
    if (!base) throw new Error("missing base URL");
    let res;
    if (style === "anthropic") {
      res = await fetch(`${base}/models`, {
        headers: {
          "x-api-key": apiKey || "",
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true"
        }
      });
    } else if (style === "gemini") {
      res = await fetch(`${base}/models?pageSize=200&key=${encodeURIComponent(apiKey || "")}`);
    } else {
      const headers = {};
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      if (provider.kind === "openrouter") {
        headers["HTTP-Referer"] = "https://github.com/romangalaxys10-spec/gosha-points";
        headers["X-Title"] = "Gosha Points — Learn with AI";
      }
      res = await fetch(`${base}/models`, { headers });
    }
    if (!res.ok) {
      throw new Error(`${res.status} ${(await res.text().catch(() => "")).slice(0, 140)}`);
    }
    const json = await res.json();
    let list = [];
    if (style === "gemini") {
      list = (json.models || [])
        .filter((m) => !(m.supportedGenerationMethods || []).length || (m.supportedGenerationMethods || []).includes("generateContent"))
        .map((m) => ({ id: String(m.name || "").replace(/^models\//, ""), name: m.displayName || m.name || "" }));
    } else if (style === "anthropic") {
      list = (json.data || []).map((m) => ({ id: m.id, name: m.display_name || m.id }));
    } else {
      const arr = json.data || json.models || [];
      list = arr.map((m) => (typeof m === "string" ? { id: m, name: m } : { id: m.id || m.name, name: m.name || m.display_name || m.id || "" }));
    }
    const seen = new Set();
    return list
      .filter((m) => m.id)
      .filter((m) => {
        if (seen.has(m.id)) return false;
        seen.add(m.id);
        return true;
      })
      .filter((m) => !MODEL_HIDE.test(m.id) && !MODEL_HIDE.test(m.name || ""));
  }

  async function testProvider(provider, apiKey) {
    const sys = "Reply with exactly: OK";
    const fake = [{ role: "user", content: "ping" }];
    let got = "";
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 20000);
    try {
      await streamChat({
        provider: { ...provider, maxTokens: 16 },
        apiKey,
        sys,
        msgs: fake,
        signal: abort.signal,
        onDelta: (t) => {
          got += t;
        },
        onReasoning: () => {}
      });
      return { ok: true, sample: got.slice(0, 40) };
    } finally {
      clearTimeout(timeout);
    }
  }

  // ========================= MARKDOWN (lite) =========================
  function mdToHtml(raw) {
    let s = String(raw || "");
    // escape
    s = s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    // code fences
    s = s.replace(/```([\w-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
      return `<pre class="ai-code"><code>${code.replace(/\n$/, "")}</code></pre>`;
    });
    // inline code
    s = s.replace(/`([^`]+)`/g, '<code class="ai-inline-code">$1</code>');
    // bold / italic
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/(^|\s)\*([^*]+)\*/g, "$1<em>$2</em>");
    // headers
    s = s.replace(/^### (.+)$/gm, '<div class="ai-h">$1</div>');
    s = s.replace(/^## (.+)$/gm, '<div class="ai-h ai-h2">$1</div>');
    s = s.replace(/^# (.+)$/gm, '<div class="ai-h ai-h1">$1</div>');
    // lists
    s = s.replace(/^\s*[-*] (.+)$/gm, '<div class="ai-li">• $1</div>');
    s = s.replace(/^\s*\d+\. (.+)$/gm, '<div class="ai-li">• $1</div>');
    // paragraphs
    s = s.replace(/\n{2,}/g, '</p><p class="ai-p">');
    s = `<p class="ai-p">${s}</p>`;
    s = s.replace(/<p class="ai-p"><\/p>/g, "");
    return s;
  }

  // ========================= UI =========================
  function modeLabel(t, id) {
    const map = {
      homework: t("aiModeHomework"),
      quiz: t("aiModeQuiz"),
      explain: t("aiModeExplain"),
      language: t("aiModeLanguage"),
      story: t("aiModeStory"),
      free: t("aiModeFree")
    };
    return map[id] || id;
  }

  function settingsSection(ctx) {
    const { state, t, esc } = ctx;
    const data = state.data;
    const cfg = data.aiConfig || defaultConfig();
    const providers = activeProviders(data);
    const presets = PROVIDER_PRESETS;

    const provCards = providers.length
      ? providers
          .map((p) => {
            const hasKey = !!getKey(data, p.id);
            const nMdl = Array.isArray(p.enabledModels) ? p.enabledModels.length : 0;
            return `<div class="ai-prov-row">
              <div class="ai-prov-ico">${esc(p.icon || "🤖")}</div>
              <div class="ai-prov-body">
                <div class="ai-prov-name">${esc(p.name)} <small>${esc(p.model || "")}</small></div>
                <div class="ai-prov-meta">
                  <span class="tag ${hasKey ? "tag-ok" : "tag-warn"}">${hasKey ? esc(t("aiKeySet")) : esc(t("aiKeyMissing"))}</span>
                  ${nMdl ? `<span class="tag">🧬 ${nMdl}</span>` : ""}
                  ${p.kidCanUse === false ? `<span class="tag">${esc(t("aiParentOnly"))}</span>` : `<span class="tag tag-ok">${esc(t("aiKidCanUse"))}</span>`}
                </div>
              </div>
              <div class="btn-row" style="gap:4px;">
                <button type="button" class="btn btn-soft btn-sm" data-ai-edit="${esc(p.id)}">✎</button>
                <button type="button" class="btn btn-danger btn-sm" data-ai-del="${esc(p.id)}">🗑</button>
              </div>
            </div>`;
          })
          .join("")
      : `<div class="empty-state"><div class="empty-emoji">🤖</div><div>${esc(t("aiNoProviders"))}</div></div>`;

    const html = `
      <section class="card" id="aiSettingsCard">
        <div class="card-header">
          <div>
            <h2 class="card-title">🤖 ${esc(t("aiSettingsTitle"))}</h2>
            <p class="card-sub">${esc(t("aiSettingsSub"))}</p>
          </div>
          <label style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:12px;">
            <input type="checkbox" id="aiEnabled" ${cfg.enabled !== false ? "checked" : ""} />
            ${cfg.enabled !== false ? "ON" : "OFF"}
          </label>
        </div>

        <div class="field">
          <label>${esc(t("aiAddProvider"))}</label>
          <div class="preset-row">
            ${presets
              .map(
                (p) =>
                  `<button type="button" class="preset-chip" data-ai-preset="${esc(p.kind)}">${p.icon} ${esc(p.name)}</button>`
              )
              .join("")}
          </div>
        </div>

        <div class="ai-prov-list">${provCards}</div>

        <div class="form-grid two-col" style="margin-top:12px;">
          <div class="field">
            <label>${esc(t("aiDefaultProvider"))}</label>
            <select id="aiDefaultProv" class="select">
              <option value="">—</option>
              ${providers.map((p) => `<option value="${esc(p.id)}" ${cfg.defaultProviderId === p.id ? "selected" : ""}>${esc(p.icon)} ${esc(p.name)}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label>${esc(t("aiDailyLimit"))}</label>
            <input id="aiLimit" type="number" min="0" max="500" class="input" value="${esc(cfg.kidDailyLimit ?? 40)}" />
          </div>
        </div>

        <div class="field">
          <label>${esc(t("aiExtraSystem"))}</label>
          <textarea id="aiExtraSys" class="input" rows="3" placeholder="${esc(t("aiExtraSystemPh"))}">${esc(cfg.extraSystem || "")}</textarea>
        </div>

        <div class="field">
          <label>${esc(t("aiModesTitle"))}</label>
          <div class="preset-row">
            ${MODES.map(
              (m) =>
                `<button type="button" class="preset-chip ${cfg.modes && cfg.modes[m.id] !== false ? "pos" : ""}" data-ai-mode="${m.id}">${m.icon} ${esc(modeLabel(t, m.id))}</button>`
            ).join("")}
          </div>
        </div>

        <div class="setting-item">
          <div>
            <div class="setting-item-title">${esc(t("aiKidPickModel"))}</div>
            <div class="setting-item-desc">${esc(t("aiKidPickModelDesc"))}</div>
          </div>
          <input type="checkbox" id="aiKidPick" ${cfg.kidCanPickModel !== false ? "checked" : ""} />
        </div>
        <div class="setting-item">
          <div>
            <div class="setting-item-title">${esc(t("aiKidNewSession"))}</div>
            <div class="setting-item-desc">${esc(t("aiKidNewSessionDesc"))}</div>
          </div>
          <input type="checkbox" id="aiKidNew" ${cfg.kidCanNewSession !== false ? "checked" : ""} />
        </div>
        <div class="setting-item">
          <div>
            <div class="setting-item-title">${esc(t("aiShareKeys"))}</div>
            <div class="setting-item-desc">${esc(t("aiShareKeysDesc"))}</div>
          </div>
          <input type="checkbox" id="aiShareKeys" ${cfg.shareKeysViaRepo ? "checked" : ""} />
        </div>

        <div class="btn-row" style="margin-top:12px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="aiSaveCfg">${esc(t("save"))}</button>
          <button type="button" class="btn btn-soft" id="aiCopySetup">📋 ${esc(t("aiCopySetup"))}</button>
          <button type="button" class="btn btn-soft" id="aiImportSetup">📥 ${esc(t("aiImportSetup"))}</button>
        </div>
        <p class="card-sub" style="margin-top:8px;">🔒 ${esc(t("aiKeysLocalNote"))}</p>
      </section>
    `;

    function bind(container, refresh) {
      const data2 = () => ctx.state.data;
      const cfgNow = () => data2().aiConfig || defaultConfig();

      function persistCfg(patch) {
        data2().aiConfig = { ...cfgNow(), ...patch, updatedAt: Date.now() };
        ctx.commitData();
      }

      const guard = (fn) => (ctx.requireUnlocked ? ctx.requireUnlocked(fn) : fn());
      container.querySelectorAll("[data-ai-preset]").forEach((btn) => {
        btn.onclick = () => guard(() => openProviderModal(ctx, btn.dataset.aiPreset, null, refresh));
      });
      container.querySelectorAll("[data-ai-edit]").forEach((btn) => {
        btn.onclick = () => {
          const p = (data2().aiProviders || []).find((x) => x.id === btn.dataset.aiEdit);
          if (p) guard(() => openProviderModal(ctx, p.kind, p, refresh));
        };
      });
      container.querySelectorAll("[data-ai-del]").forEach((btn) => {
        btn.onclick = () => {
          const p = (data2().aiProviders || []).find((x) => x.id === btn.dataset.aiDel);
          if (!p) return;
          guard(() => {
            p.deletedAt = Date.now();
            p.updatedAt = Date.now();
            persistCfg({});
            ctx.showToast(t("aiProviderDeleted"), "success");
            refresh();
          });
        };
      });
      container.querySelectorAll("[data-ai-mode]").forEach((btn) => {
        btn.onclick = () => {
          const modes = { ...(cfgNow().modes || {}) };
          modes[btn.dataset.aiMode] = !(modes[btn.dataset.aiMode] !== false);
          persistCfg({ modes });
          refresh();
        };
      });

      const save = container.querySelector("#aiSaveCfg");
      if (save) {
        save.onclick = () => guard(() => {
          const share = !!container.querySelector("#aiShareKeys")?.checked;
          persistCfg({
            enabled: !!container.querySelector("#aiEnabled")?.checked,
            defaultProviderId: container.querySelector("#aiDefaultProv")?.value || "",
            kidDailyLimit: Number(container.querySelector("#aiLimit")?.value || 40),
            extraSystem: container.querySelector("#aiExtraSys")?.value || "",
            kidCanPickModel: !!container.querySelector("#aiKidPick")?.checked,
            kidCanNewSession: !!container.querySelector("#aiKidNew")?.checked,
            shareKeysViaRepo: share
          });
          if (share) {
            // Backfill already-saved local keys into the synced ring.
            const keys = loadKeys();
            if (!data2().aiKeyRing) data2().aiKeyRing = {};
            Object.keys(keys).forEach((id) => {
              if (keys[id]) data2().aiKeyRing[id] = keys[id];
            });
            ctx.commitData();
          }
          ctx.showToast(t("aiCfgSaved"), "success");
          refresh();
        });
      }

      const copyBtn = container.querySelector("#aiCopySetup");
      if (copyBtn) {
        copyBtn.onclick = () => guard(async () => {
          const payload = {
            providers: activeProviders(data2()),
            keys: loadKeys(),
            config: cfgNow()
          };
          const json = JSON.stringify(payload);
          try {
            await navigator.clipboard.writeText(json);
            ctx.showToast(t("aiSetupCopied"), "success");
          } catch {
            ctx.showToast(t("aiCopyFail"), "error");
          }
        });
      }
      const impBtn = container.querySelector("#aiImportSetup");
      if (impBtn) {
        impBtn.onclick = () => guard(() => {
          ctx.openModal(
            t("aiImportSetup"),
            `<div class="field"><label>${esc(t("aiPasteSetup"))}</label>
             <textarea id="aiImportBox" class="input" rows="6" placeholder='{"providers":[...]}'></textarea></div>
             <div class="modal-actions">
               <button type="button" class="btn btn-soft" id="aiImpCancel">${esc(t("cancel"))}</button>
               <button type="button" class="btn btn-primary" id="aiImpOk">${esc(t("save"))}</button>
             </div>`,
            (card) => {
              card.querySelector("#aiImpCancel").onclick = ctx.closeModal;
              card.querySelector("#aiImpOk").onclick = () => {
                try {
                  const parsed = JSON.parse(card.querySelector("#aiImportBox").value);
                  if (Array.isArray(parsed.providers)) {
                    data2().aiProviders = mergeById(data2().aiProviders, parsed.providers);
                  }
                  if (parsed.config) {
                    data2().aiConfig = { ...defaultConfig(), ...parsed.config, updatedAt: Date.now() };
                  }
                  if (parsed.keys && typeof parsed.keys === "object") {
                    saveKeys({ ...loadKeys(), ...parsed.keys });
                    if (cfgNow().shareKeysViaRepo) {
                      data2().aiKeyRing = { ...(data2().aiKeyRing || {}), ...parsed.keys };
                    }
                  }
                  ctx.commitData();
                  ctx.closeModal();
                  ctx.showToast(t("aiSetupImported"), "success");
                  refresh();
                } catch {
                  ctx.showToast(t("aiImportBad"), "error");
                }
              };
            }
          );
        });
      }
    }

    return { html, bind };
  }

  function openProviderModal(ctx, kind, existing, refresh) {
    const { t, esc } = ctx;
    const preset = presetByKind(kind);
    const p = existing || makeProvider(kind);
    const isNew = !existing;
    const initialModels = (p.discoveredModels && p.discoveredModels.length ? p.discoveredModels : (p.enabledModels && p.enabledModels.length ? p.enabledModels : (preset.models || []).map((id) => ({ id, name: id }))));
    const initialEnabled = new Set(p.enabledModels && p.enabledModels.length ? p.enabledModels : (preset.models || []).slice());
    if (p.model) initialEnabled.add(p.model);

    ctx.openModal(
      `${isNew ? t("aiAddProvider") : t("aiEditProvider")} · ${preset.icon} ${esc(preset.name)}`,
      `
      <div class="form-grid">
        <div class="field">
          <label>${esc(t("aiProvName"))}</label>
          <input id="aiPName" class="input" value="${esc(p.name)}" />
        </div>
        <div class="field">
          <label>${esc(t("aiProvBaseUrl"))}</label>
          <input id="aiPUrl" class="input" value="${esc(p.baseUrl || preset.baseUrl)}" placeholder="${esc(preset.baseUrl || "https://api.example.com/v1")}" />
        </div>
        <div class="field">
          <label>${esc(t("aiProvKey"))} ${preset.keyUrl ? `<a href="${esc(preset.keyUrl)}" target="_blank" rel="noopener" style="font-size:11px;">↗ ${esc(t("aiGetKey"))}</a>` : ""}</label>
          <div class="input-with-btn">
            <input id="aiPKey" type="password" class="input" value="${esc(getKey(ctx.state.data, p.id))}" placeholder="${esc(preset.keyHint)}" autocomplete="off" />
            <button type="button" class="btn btn-soft" id="aiPEye">👁</button>
          </div>
        </div>

        <div class="field">
          <label>${esc(t("aiModelsTitle"))}</label>
          <div class="btn-row" style="gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="aiFetchBtn">🧬 ${esc(t("aiFetchModels"))}</button>
            <button type="button" class="btn btn-soft btn-sm" id="aiAllBtn">${esc(t("aiSelectAll"))}</button>
            <button type="button" class="btn btn-soft btn-sm" id="aiNoneBtn">${esc(t("aiClearAll"))}</button>
            <input id="aiMdlFilter" class="input" style="flex:1;min-width:120px;" placeholder="${esc(t("aiFilterModels"))}" />
          </div>
          <div id="aiMdlBox" class="ai-model-pick"></div>
          <div id="aiMdlOut" class="card-sub"></div>
          <div class="input-with-btn" style="margin-top:6px;">
            <input id="aiMdlManual" class="input" placeholder="${esc(t("aiAddModelId"))}" />
            <button type="button" class="btn btn-soft" id="aiMdlAdd">+</button>
          </div>
        </div>

        <div class="field">
          <label>${esc(t("aiDefaultModel"))}</label>
          <select id="aiPModel" class="select"></select>
        </div>

        <div class="form-grid two-col">
          <div class="field">
            <label>${esc(t("aiTemperature"))}</label>
            <input id="aiPTemp" type="number" step="0.1" min="0" max="2" class="input" value="${esc(p.temperature ?? 0.7)}" />
          </div>
          <div class="field">
            <label>${esc(t("aiMaxTokens"))}</label>
            <input id="aiPMax" type="number" min="128" max="32000" class="input" value="${esc(p.maxTokens ?? 2048)}" />
          </div>
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:13px;">
          <input type="checkbox" id="aiPKid" ${p.kidCanUse !== false ? "checked" : ""} />
          ${esc(t("aiAllowKid"))}
        </label>
        <label style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:13px;">
          <input type="checkbox" id="aiPEnabled" ${p.enabled !== false ? "checked" : ""} />
          ${esc(t("aiProvEnabled"))}
        </label>
        <div class="modal-actions">
          <button type="button" class="btn btn-soft" id="aiPTest">🔌 ${esc(t("aiTestConn"))}</button>
          <button type="button" class="btn btn-soft" id="aiPCancel">${esc(t("cancel"))}</button>
          <button type="button" class="btn btn-primary" id="aiPSave">${esc(t("save"))}</button>
        </div>
        <div id="aiPTestOut" class="card-sub"></div>
      </div>
      `,
      (card) => {
        let catalog = initialModels.slice();
        const enabledSet = new Set(initialEnabled);
        const eye = card.querySelector("#aiPEye");
        eye.onclick = () => {
          const inp = card.querySelector("#aiPKey");
          inp.type = inp.type === "password" ? "text" : "password";
        };
        card.querySelector("#aiPCancel").onclick = ctx.closeModal;

        const box = card.querySelector("#aiMdlBox");
        const out = card.querySelector("#aiMdlOut");
        const defSel = card.querySelector("#aiPModel");
        const filterInp = card.querySelector("#aiMdlFilter");

        function currentEnabled() {
          return catalog.map((m) => m.id).filter((id) => enabledSet.has(id));
        }
        function paintModels() {
          const q = (filterInp.value || "").toLowerCase();
          const shown = catalog.filter((m) => !q || (m.id + " " + (m.name || "")).toLowerCase().includes(q));
          box.innerHTML = shown.length
            ? shown.map((m) => `
                <label class="ai-mdl-row">
                  <input type="checkbox" data-mdl="${esc(m.id)}" ${enabledSet.has(m.id) ? "checked" : ""} />
                  <span class="ai-mdl-id">${esc(m.id)}</span>
                  ${m.name && m.name !== m.id ? `<small>${esc(m.name)}</small>` : ""}
                </label>`
              ).join("")
            : `<div class="card-sub">${esc(t("aiNoModels"))}</div>`;
          const enabled = currentEnabled();
          const ids = catalog.map((m) => m.id);
          const def = p.model && ids.includes(p.model) && enabledSet.has(p.model) ? p.model : (enabled[0] || ids[0] || preset.defaultModel || "");
          defSel.innerHTML = (enabled.length ? enabled : ids).map((id) => `<option value="${esc(id)}" ${id === def ? "selected" : ""}>${esc(id)}</option>`).join("")
            || `<option value="${esc(preset.defaultModel || "")}">${esc(preset.defaultModel || "")}</option>`;
          out.textContent = catalog.length ? `${catalog.length} ${t("aiModelsFound")} · ${enabled.length} ${t("aiEnabledCount")}` : t("aiModelsHint");
        }
        box.addEventListener("change", (ev) => {
          const id = ev.target && ev.target.dataset && ev.target.dataset.mdl;
          if (!id) return;
          if (ev.target.checked) enabledSet.add(id);
          else enabledSet.delete(id);
          paintModels();
        });
        filterInp.oninput = paintModels;
        card.querySelector("#aiAllBtn").onclick = () => {
          catalog.forEach((m) => enabledSet.add(m.id));
          paintModels();
        };
        card.querySelector("#aiNoneBtn").onclick = () => {
          enabledSet.clear();
          paintModels();
        };

        async function doFetch() {
          const btn = card.querySelector("#aiFetchBtn");
          const key = card.querySelector("#aiPKey").value.trim();
          btn.disabled = true;
          out.textContent = "⏳ " + t("aiFetchingModels");
          const tmp = {
            ...p,
            kind,
            apiStyle: preset.apiStyle,
            baseUrl: card.querySelector("#aiPUrl").value.trim() || preset.baseUrl
          };
          try {
            const list = await fetchModels(tmp, key);
            if (!list.length) throw new Error(t("aiNoModels"));
            catalog = list;
            const keep = new Set(list.map((m) => m.id));
            Array.from(enabledSet).forEach((id) => {
              if (!keep.has(id)) enabledSet.delete(id);
            });
            if (!enabledSet.size) {
              const pref = p.model && keep.has(p.model) ? p.model : list[0].id;
              enabledSet.add(pref);
            }
            paintModels();
            out.textContent = `✅ ${list.length} ${t("aiModelsFound")}`;
            if (window.GoshaASMR) window.GoshaASMR.sparkle();
          } catch (e) {
            out.textContent = `⚠️ ${e.message || t("aiFetchFail")} — ${t("aiModelsHint")}`;
          } finally {
            btn.disabled = false;
          }
        }
        card.querySelector("#aiFetchBtn").onclick = doFetch;
        card.querySelector("#aiMdlAdd").onclick = () => {
          const inp = card.querySelector("#aiMdlManual");
          const id = (inp.value || "").trim();
          if (!id) return;
          if (!catalog.some((m) => m.id === id)) catalog.push({ id, name: id });
          enabledSet.add(id);
          inp.value = "";
          paintModels();
        };

        paintModels();
        // Auto-fetch if we already have a key (existing provider or pasted)
        if (!isNew && getKey(ctx.state.data, p.id)) {
          doFetch();
        }

        card.querySelector("#aiPTest").onclick = async () => {
          const tout = card.querySelector("#aiPTestOut");
          tout.textContent = "⏳ " + t("aiTesting");
          const tmp = {
            ...p,
            kind,
            apiStyle: preset.apiStyle,
            baseUrl: card.querySelector("#aiPUrl").value,
            model: defSel.value || preset.defaultModel
          };
          try {
            const r = await testProvider(tmp, card.querySelector("#aiPKey").value.trim());
            tout.textContent = r.ok ? `✅ ${t("aiTestOk")} "${r.sample}"` : `❌ ${t("aiTestFail")}`;
            if (window.GoshaASMR) window.GoshaASMR.sparkle();
            if (!catalog.length || card.querySelector("#aiPKey").value.trim()) doFetch();
          } catch (e) {
            tout.textContent = `❌ ${e.message || t("aiTestFail")}`;
          }
        };

        card.querySelector("#aiPSave").onclick = () => {
          const key = card.querySelector("#aiPKey").value.trim();
          const enabled = currentEnabled();
          const model = defSel.value || enabled[0] || preset.defaultModel;
          if (!enabled.length && !model) {
            ctx.showToast(t("aiNoModels"), "error");
            return;
          }
          const patch = {
            name: card.querySelector("#aiPName").value.trim() || preset.name,
            baseUrl: card.querySelector("#aiPUrl").value.trim(),
            model,
            enabledModels: enabled.length ? enabled : [model].filter(Boolean),
            discoveredModels: catalog.map((m) => m.id),
            modelsFetchedAt: catalog.length ? Date.now() : p.modelsFetchedAt || 0,
            temperature: Number(card.querySelector("#aiPTemp").value || 0.7),
            maxTokens: Number(card.querySelector("#aiPMax").value || 2048),
            kidCanUse: !!card.querySelector("#aiPKid").checked,
            enabled: !!card.querySelector("#aiPEnabled").checked,
            kind: preset.kind,
            icon: preset.icon,
            apiStyle: preset.apiStyle,
            vision: preset.vision,
            updatedAt: Date.now()
          };
          const data = ctx.state.data;
          if (!Array.isArray(data.aiProviders)) data.aiProviders = [];
          if (isNew) {
            const np = makeProvider(kind, patch);
            data.aiProviders.push(np);
            if (key) setKey(ctx.state, np.id, key, !!(data.aiConfig || {}).shareKeysViaRepo);
            if (!data.aiConfig) data.aiConfig = defaultConfig();
            if (!data.aiConfig.defaultProviderId) data.aiConfig.defaultProviderId = np.id;
          } else {
            Object.assign(p, patch);
            if (key) setKey(ctx.state, p.id, key, !!(data.aiConfig || {}).shareKeysViaRepo);
          }
          data.updatedAt = Date.now();
          ctx.commitData();
          ctx.closeModal();
          ctx.showToast(t("aiProviderSaved"), "success");
          if (refresh) refresh();
        };
      }
    );
  }

  function mergeById(localArr, remoteArr) {
    const map = new Map();
    const put = (item) => {
      if (!item || !item.id) return;
      const existing = map.get(item.id);
      const tNew = Number(item.updatedAt || item.createdAt || 0);
      const tOld = existing ? Number(existing.updatedAt || existing.createdAt || 0) : -1;
      if (!existing || tNew >= tOld) map.set(item.id, item);
    };
    (localArr || []).forEach(put);
    (remoteArr || []).forEach(put);
    return Array.from(map.values());
  }

  // ========================= LEARN VIEW =========================
  function renderLearn(container, ctx) {
    const { state, t, pick, esc, commitData, showToast, ASMR, haptic, openModal, closeModal, isKid, kidDisplayName, childName, D, S, floatPop } = ctx;
    const data = state.data;
    const cfg = data.aiConfig || defaultConfig();
    const kid = isKid();

    if (cfg.enabled === false) {
      container.innerHTML = `
        <section class="card">
          <div class="empty-state">
            <div class="empty-emoji">🤖</div>
            <div>${esc(t("aiDisabled"))}</div>
          </div>
        </section>`;
      return;
    }

    const provs = kid ? kidProviders(data) : activeProviders(data);
    if (!provs.length) {
      container.innerHTML = `
        <section class="card">
          <div class="empty-state">
            <div class="empty-emoji">🧚</div>
            <div><b>${esc(t("aiSetupNeededTitle"))}</b></div>
            <div class="card-sub">${esc(kid ? t("aiSetupNeededKid") : t("aiSetupNeededParent"))}</div>
          </div>
        </section>`;
      return;
    }

    // restore / create active session
    let session = (data.aiSessions || []).find((s) => s.id === loadActiveId() && !s.deletedAt);
    if (!session) {
      session = sessionsOf(data)[0] || null;
    }
    const canNew = !kid || cfg.kidCanNewSession !== false;
    if (!session && canNew) {
      session = newSession("homework", cfg.defaultProviderId || provs[0].id, defaultModelOf(provs[0]));
      if (!Array.isArray(data.aiSessions)) data.aiSessions = [];
      data.aiSessions.push(session);
      saveActiveId(session.id);
      commitData();
    }
    if (!session) {
      container.innerHTML = `
        <section class="card">
          <div class="empty-state">
            <div class="empty-emoji">🗂</div>
            <div>${esc(t("aiNoSessions"))}</div>
          </div>
        </section>`;
      return;
    }

    const modes = enabledModes(data);
    const remain = remainingToday(data);
    const limit = Number(cfg.kidDailyLimit || 0);
    const usage = usageToday(data);
    const provider = provs.find((p) => p.id === (session ? session.providerId : "")) || provs.find((p) => p.id === cfg.defaultProviderId) || provs[0];
    session.providerId = provider.id;
    const allowedModels = modelsOf(provider);
    if (!session.model || !allowedModels.includes(session.model)) {
      session.model = defaultModelOf(provider);
    }

    const msgs = session ? session.messages || [] : [];
    const modeChips = modes
      .map(
        (m) =>
          `<button type="button" class="preset-chip ${session && session.mode === m.id ? "pos" : ""}" data-ai-mode-set="${m.id}">${m.icon} ${esc(modeLabel(t, m.id))}</button>`
      )
      .join("");

    const remainHtml =
      limit > 0
        ? `<span class="ai-limit-pill ${remain <= 5 ? "low" : ""}">🎯 ${remain} / ${limit}</span>`
        : "";

    const feedHtml = msgs.length
      ? msgs
          .map((m, i) => {
            const isUser = m.role === "user";
            const timeStr = new Date(m.createdAt || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
            const atts = (m.attachments || [])
              .map((a) => (a.dataUrl ? `<img class="ai-att" src="${esc(a.dataUrl)}" alt="${esc(a.name || "")}" />` : ""))
              .join("");
            const reasoning = m.reasoning ? `<details class="ai-think"><summary>🧠 ${esc(t("aiThinking"))}</summary><div>${esc(m.reasoning)}</div></details>` : "";
            return `<div class="ai-msg ${isUser ? "mine" : "bot"}">
              <div class="ai-ava">${isUser ? (kid ? "👦" : "👩") : "🤖"}</div>
              <div class="ai-bubble">
                <div class="ai-meta">${isUser ? esc(kid ? kidDisplayName() : "You") : esc(provider.name)} · ${timeStr}</div>
                ${reasoning}
                <div class="ai-text">${mdToHtml(m.content || "")}</div>
                ${atts}
                ${
                  !isUser && m.content
                    ? `<button type="button" class="ai-copy" data-ai-copy="${i}">📋</button>`
                    : ""
                }
              </div>
            </div>`;
          })
          .join("")
      : `<div class="empty-state">
          <div class="pip-mascot-wrap">${window.GoshaPipAgent ? window.GoshaPipAgent.mascot("idle", 84) : '<div class="empty-emoji">🤖</div>'}</div>
          <div>${esc(t("aiEmptyFeed"))}</div>
          <div class="card-sub">${esc(t("aiEmptyFeedSub"))}</div>
        </div>`;

    container.innerHTML = `
      <section class="card ai-hero">
        <div class="card-header">
          <div>
            <h2 class="card-title">🤖 ${esc(t("aiTitle"))}</h2>
            <p class="card-sub">${esc(t("aiSub"))} ${remainHtml}</p>
          </div>
          <div class="btn-row" style="gap:6px;">
            <button type="button" class="btn btn-soft btn-sm" id="aiSessionsBtn">🗂 ${esc(t("aiSessions"))}</button>
            ${canNew ? `<button type="button" class="btn btn-primary btn-sm" id="aiNewBtn">＋ ${esc(t("aiNewChat"))}</button>` : ""}
          </div>
        </div>
        <div class="preset-row">${modeChips}</div>
        ${
          cfg.kidCanPickModel !== false || !kid
            ? `<div class="ai-model-bar">
                <span class="ai-model-label">${esc(t("aiModel"))}:</span>
                <select id="aiProvSel" class="select" style="max-width:170px;">
                  ${provs.map((p) => `<option value="${esc(p.id)}" ${p.id === provider.id ? "selected" : ""}>${esc(p.icon)} ${esc(p.name)}</option>`).join("")}
                </select>
                <select id="aiModelSel" class="select" style="flex:1;min-width:140px;max-width:220px;">
                  ${allowedModels.map((m) => `<option value="${esc(m)}" ${m === session.model ? "selected" : ""}>${esc(m)}</option>`).join("")}
                </select>
              </div>`
            : `<div class="ai-model-bar"><span class="ai-model-label">${esc(provider.icon)} ${esc(provider.name)} · ${esc(session.model)}</span></div>`
        }
      </section>

      <section class="card ai-chat-card">
        <div class="ai-feed" id="aiFeed">${feedHtml}${isStreaming() ? `<div class="ai-msg bot"><div class="ai-ava">🤖</div><div class="ai-bubble"><div class="ai-typing"><span></span><span></span><span></span></div></div></div>` : ""}</div>
        <div class="preset-row" id="aiQuickRow">
          ${(t("aiQuickPrompts") || []).map((q) => `<button type="button" class="preset-chip" data-ai-quick="${esc(q)}">${esc(q)}</button>`).join("")}
        </div>
        <form id="aiForm" class="ai-composer">
          <button type="button" class="btn btn-soft" id="aiAttachBtn" title="${esc(t("aiAttach"))}" style="padding:0 12px;">📎</button>
          <input type="file" id="aiFileInput" accept="image/*" class="sr-only" />
          <input id="aiInput" class="input" placeholder="${esc(t("aiPlaceholder"))}" autocomplete="off" />
          ${
            isStreaming()
              ? `<button type="button" class="btn btn-danger" id="aiStopBtn">⏹ ${esc(t("aiStop"))}</button>`
              : `<button type="submit" class="btn btn-primary" id="aiSendBtn">${esc(t("chatSend"))}</button>`
          }
        </form>
        <div class="card-sub" style="margin-top:6px;">${esc(t("aiParentSeeNote"))}</div>
      </section>
    `;

    const feed = container.querySelector("#aiFeed");
    if (feed) feed.scrollTop = feed.scrollHeight;

    function refresh() {
      renderLearn(container, ctx);
    }

    container.querySelectorAll("[data-ai-mode-set]").forEach((btn) => {
      btn.onclick = () => {
        if (!session) return;
        session.mode = btn.dataset.aiModeSet;
        session.updatedAt = Date.now();
        commitData();
        if (ASMR) ASMR.pop();
        haptic();
        refresh();
      };
    });
    container.querySelectorAll("[data-ai-quick]").forEach((btn) => {
      btn.onclick = () => {
        const inp = container.querySelector("#aiInput");
        if (inp) {
          inp.value = btn.dataset.aiQuick;
          inp.focus();
        }
      };
    });
    container.querySelectorAll("[data-ai-copy]").forEach((btn) => {
      btn.onclick = async () => {
        const m = msgs[Number(btn.dataset.aiCopy)];
        if (!m) return;
        try {
          await navigator.clipboard.writeText(m.content || "");
          showToast(t("aiCopied"), "success");
        } catch {}
      };
    });

    const provSel = container.querySelector("#aiProvSel");
    if (provSel) {
      provSel.onchange = () => {
        const p = provs.find((x) => x.id === provSel.value);
        if (!p || !session) return;
        session.providerId = p.id;
        session.model = defaultModelOf(p);
        commitData();
        refresh();
      };
    }
    const modelSel = container.querySelector("#aiModelSel");
    if (modelSel) {
      modelSel.onchange = () => {
        if (session) {
          session.model = modelSel.value;
          commitData();
        }
      };
    }

    const newBtn = container.querySelector("#aiNewBtn");
    if (newBtn) {
      newBtn.onclick = () => {
        const ns = newSession(session ? session.mode : "homework", provider.id, provider.model);
        if (!Array.isArray(data.aiSessions)) data.aiSessions = [];
        data.aiSessions.push(ns);
        saveActiveId(ns.id);
        commitData();
        if (ASMR) ASMR.sparkle();
        refresh();
      };
    }

    const sessBtn = container.querySelector("#aiSessionsBtn");
    if (sessBtn) {
      sessBtn.onclick = () => openSessionsModal(ctx, refresh);
    }

    const stopBtn = container.querySelector("#aiStopBtn");
    if (stopBtn) {
      stopBtn.onclick = () => {
        stopStream();
        showToast(t("aiStopped"));
        refresh();
      };
    }

    const attachBtn = container.querySelector("#aiAttachBtn");
    const fileInp = container.querySelector("#aiFileInput");
    if (attachBtn && fileInp) {
      attachBtn.onclick = () => {
        if (window.GoshaAttachChoice) { window.GoshaAttachChoice(); return; }
        fileInp.click();
      };
      fileInp.onchange = () => {
        const f = fileInp.files && fileInp.files[0];
        fileInp.value = "";
        if (!f) return;
        if (f.size > 4 * 1024 * 1024) {
          showToast(t("aiFileTooBig"), "error");
          return;
        }
        const r = new FileReader();
        r.onload = () => {
          pendingAttach = { name: f.name, dataUrl: String(r.result) };
          showToast(t("aiAttached") + " " + f.name, "success");
          if (attachBtn) attachBtn.textContent = "🖼";
        };
        r.readAsDataURL(f);
      };
    }

    container.querySelector("#aiForm").onsubmit = async (ev) => {
      ev.preventDefault();
      const inp = container.querySelector("#aiInput");
      const text = (inp.value || "").trim();
      if (!text && !pendingAttach) return;
      if (!session) return;
      if (remain <= 0 && kid) {
        showToast(t("aiLimitReached"));
        return;
      }
      if (isStreaming()) return;

      const userMsg = {
        id: `um_${Date.now().toString(36)}`,
        role: "user",
        content: text,
        createdAt: Date.now()
      };
      if (pendingAttach) {
        userMsg.attachments = [pendingAttach];
        pendingAttach = null;
        if (attachBtn) attachBtn.textContent = "📎";
      }
      session.messages.push(userMsg);
      if (!session.title) session.title = (text || "🖼").slice(0, 48);
      session.updatedAt = Date.now();
      inp.value = "";
      commitData();

      const botMsg = {
        id: `am_${Date.now().toString(36)}`,
        role: "assistant",
        content: "",
        reasoning: "",
        createdAt: Date.now()
      };
      session.messages.push(botMsg);
      refresh();

      const apiKey = getKey(data, provider.id);
      if (!apiKey) {
        botMsg.content = t("aiNoKey");
        commitData();
        refresh();
        return;
      }

      currentAbort = new AbortController();
      const history = session.messages.filter((m) => m !== botMsg).slice(-16);
      const sys = systemPrompt(session.mode, kid ? kidDisplayName() : childName(), state.prefs.lang, cfg.extraSystem);
      let first = true;
      try {
        const tokens = await streamChat({
          provider,
          apiKey,
          sys,
          msgs: history,
          signal: currentAbort.signal,
          onDelta: (chunk) => {
            if (first) {
              first = false;
              if (ASMR) ASMR.sparkle();
            }
            botMsg.content += chunk;
            const el = document.querySelector("#aiFeed .ai-msg.bot:last-child .ai-text");
            if (el) {
              el.innerHTML = mdToHtml(botMsg.content);
              const f = document.querySelector("#aiFeed");
              if (f) f.scrollTop = f.scrollHeight;
            }
          },
          onReasoning: (chunk) => {
            botMsg.reasoning = (botMsg.reasoning || "") + chunk;
          }
        });
        bumpUsage(data, tokens || Math.ceil((botMsg.content || "").length / 4));
        botMsg.doneAt = Date.now();
        if (ASMR) ASMR.celebrate();
      } catch (e) {
        if (e && e.name === "AbortError") {
          botMsg.content = botMsg.content || t("aiStopped");
        } else {
          botMsg.content = `⚠️ ${e.message || "AI error"}`;
          showToast(e.message || "AI error", "error");
        }
      } finally {
        currentAbort = null;
        session.updatedAt = Date.now();
        commitData();
        refresh();
      }
    };
  }

  let pendingAttach = null;

  function openSessionsModal(ctx, refresh) {
    const { state, t, esc, openModal, closeModal, commitData } = ctx;
    const list = sessionsOf(state.data);
    openModal(
      t("aiSessions"),
      `
      <div class="ai-sess-list">
        ${
          list.length
            ? list
                .map(
                  (s) => `
          <div class="ai-sess-row ${s.id === loadActiveId() ? "active" : ""}">
            <div class="ai-prov-ico">${esc((MODES.find((m) => m.id === s.mode) || MODES[0]).icon)}</div>
            <div class="ai-prov-body">
              <div class="ai-prov-name">${esc(s.title || t("aiUntitled"))}</div>
              <div class="ai-prov-meta">${esc(modeLabel(t, s.mode))} · ${new Date(s.updatedAt).toLocaleDateString()} · ${(s.messages || []).length}</div>
            </div>
            <div class="btn-row" style="gap:4px;">
              <button type="button" class="btn btn-soft btn-sm" data-ai-open="${esc(s.id)}">→</button>
              <button type="button" class="btn btn-danger btn-sm" data-ai-rm="${esc(s.id)}">🗑</button>
            </div>
          </div>`
                )
                .join("")
            : `<div class="empty-state"><div class="empty-emoji">🗂</div><div>${esc(t("aiNoSessions"))}</div></div>`
        }
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-soft" id="aiSessClose">${esc(t("close"))}</button>
      </div>
      `,
      (card) => {
        card.querySelector("#aiSessClose").onclick = closeModal;
        card.querySelectorAll("[data-ai-open]").forEach((btn) => {
          btn.onclick = () => {
            saveActiveId(btn.dataset.aiOpen);
            closeModal();
            refresh();
          };
        });
        card.querySelectorAll("[data-ai-rm]").forEach((btn) => {
          btn.onclick = () => {
            const s = (state.data.aiSessions || []).find((x) => x.id === btn.dataset.aiRm);
            if (s) {
              s.deletedAt = Date.now();
              s.updatedAt = Date.now();
              commitData();
              closeModal();
              refresh();
            }
          };
        });
      }
    );
  }

  // ========================= PARENT INSIGHTS / AUDIT =========================
  function insightsSystemPrompt(kidName, lang, extra) {
    const en = `You are a warm, practical parenting coach inside the Gosha Points family app. Write a short weekly AUDIT and ADVISORY for the parents of ${kidName} (11 years old, ADHD-friendly household). You see only the JSON snapshot that follows — never invent facts that are not there.

Rules:
- Calm, kind, zero shaming of the child or the parents.
- ADHD-aware: short paragraphs, concrete actions, one idea per line.
- Use the real numbers from the JSON.
- If data is thin, say so and still give useful next steps.
- Write in ${lang === "ru" ? "Russian" : "English"}.

Return GitHub-style markdown with exactly these sections:

## 📊 Snapshot
Two sentences: how the week actually went.

## 💪 Strengths
3 bullets, each tied to a real number or note.

## ⚠️ Watch-outs
2–3 bullets, framed as patterns not accusations.

## 🎯 This week's 3 actions
3 ultra-specific actions a busy parent can do (who / when / what to say or do).

## 💬 Scripts
One praise script and one correction script, ready to say out loud.

## 🪄 Magic Week suggestion
One focus category + one daily mini-mission idea for the Magic Week Wizard.

## 🚦 Extra support?
Only if the snapshot shows a real pattern (week under 30% of target, several failed tasks, repeated same negative reason, or sad/fighting tone in notes). Otherwise write "Not indicated this week."`;

    const ru = `Ты тёплый практичный родительский коуч в семейном приложении Gosha Points. Напиши короткий недельный АУДИТ и СОВЕТЫ для родителей ${kidName} (11 лет, в доме дружат с СДВГ). Ты видишь только JSON-снимок ниже — не выдумывай фактов.

Правила:
- Спокойно, добро, без стыда ни ребёнка, ни родителей.
- Учитывай СДВГ: короткие абзацы, конкретные действия, одна мысль — одна строка.
- Используй реальные цифры из JSON.
- Если данных мало — так и скажи, но всё равно дай полезные шаги.
- Пиши по-русски.

Верни markdown ровно с этими разделами:

## 📊 Снимок
Два предложения: как прошла неделя на самом деле.

## 💪 Сильные стороны
3 пункта, каждый привязан к реальной цифре или заметке.

## ⚠️ На что посмотреть
2–3 пункта как паттерны, не обвинения.

## 🎯 3 действия на эту неделю
3 сверхконкретных действия для занятого родителя (кто / когда / что сказать или сделать).

## 💬 Фразы
Одна фраза-похвала и одна фраза-коррекция, готовые сказать вслух.

## 🪄 Идея Магической недели
Одна фокус-категория + одна мини-миссия на каждый день для Мастера недели.

## 🚦 Доп. поддержка?
Только если в снимке реальный паттерн (неделя ниже 30% цели, несколько проваленных заданий, одна и та же причина штрафов, или грустный/конфликтный тон заметок). Иначе напиши «На этой неделе не показано.»`;

    const base = lang === "ru" ? ru : en;
    return extra ? `${base}\n\n${extra}` : base;
  }

  async function generateInsights({ provider, apiKey, snap, lang, extra, onDelta, onReasoning, signal }) {
    if (!apiKey) throw new Error("missing_key");
    const sys = insightsSystemPrompt(snap.kid || "the child", lang, extra);
    const user = [
      "Kid weekly JSON snapshot (only real app data):",
      "```json",
      JSON.stringify(snap, null, 2),
      "```",
      "",
      "Write the parent audit now. Use the exact section headings."
    ].join("\n");
    return streamChat({
      provider,
      apiKey,
      sys,
      msgs: [{ role: "user", content: user }],
      signal,
      onDelta,
      onReasoning
    });
  }

  window.GoshaLearnAI = {
    id: "learn-with-ai",
    name: "Learn with AI (DSH Mobile core)",
    version: "1.0.0",
    PROVIDER_PRESETS,
    MODES,
    defaultConfig,
    makeProvider,
    defaultProviders: () => [],
    activeProviders,
    kidProviders,
    enabledModes,
    remainingToday,
    usageToday,
    getKey,
    setKey,
    loadKeys,
    saveKeys,
    loadActiveId,
    saveActiveId,
    streamChat,
    testProvider,
    stopStream,
    startAbort,
    isStreaming,
    settingsSection,
    openProviderModal,
    renderLearn,
    systemPrompt,
    insightsSystemPrompt,
    generateInsights,
    mdToHtml,
    fetchModels,
    modelsOf,
    defaultModelOf
  };
})();
