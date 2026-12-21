# 🤖 Learn with AI plugin

Kid-facing AI tutor for **Gosha Points & Goals**, ported from the chat / BYOK / session core of
[sorsama/deepseek-harness-mobile](https://github.com/sorsama/deepseek-harness-mobile) (DSH Mobile).

## Why not the native harness?

DSH Mobile can run the full DeepSeek Harness on the phone via **proot + Debian + Node**
(~155 MB download, ~1.1 GB on disk). That runtime cannot live inside this ~100 KB HTML5
WebView APK. This plugin therefore implements **Path A** from the DSH Mobile architecture:

> The WebView talks **directly** to the model provider (OpenAI-compatible `/chat/completions`
> SSE, Anthropic Messages SSE, Gemini `streamGenerateContent` SSE) with a parent-supplied
> API key. Sessions, mode prompts, usage limits and safety live in the app.

Path B (connecting to a real Harness at `POST /api/<ns>/<method>` + `/api/remote.mux`)
and Path C (proot on-device) are documented in DSH Mobile's `docs/PROTOCOL.md` and are
**not** enabled for an 11-year-old by default.

## Files

| File | Role |
|---|---|
| `web/js/learn-ai.js` | Entire plugin: provider catalog, SSE streaming, sessions, settings UI, Learn view |
| `web/js/i18n.js` | All `ai*` keys (EN + RU) |
| `web/js/data.js` | `aiConfig`, `aiProviders`, `aiSessions`, `aiUsage`, `aiKeyRing` + merge |
| `web/css/styles.css` | `.ai-*` styles (Ink-warm, Gosha-sweet, ADHD-safe) |

## Providers (presets)

| Kind | Style | Default base URL | Example model |
|---|---|---|---|
| `deepseek` | openai | `https://api.deepseek.com/v1` | `deepseek-chat` |
| `openai` | openai | `https://api.openai.com/v1` | `gpt-4o-mini` |
| `anthropic` | anthropic | `https://api.anthropic.com/v1` | `claude-3-5-haiku-20241022` |
| `gemini` | gemini | `https://generativelanguage.googleapis.com/v1beta` | `gemini-2.0-flash` |
| `openrouter` | openai | `https://openrouter.ai/api/v1` | `openrouter/auto` |
| `groq` | openai | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` |
| `zai` | openai | `https://api.z.ai/api/paas/v4` | `glm-4-flash` |
| `mistral` | openai | `https://api.mistral.ai/v1` | `mistral-small-latest` |
| `together` | openai | `https://api.together.xyz/v1` | `meta-llama/Llama-3.3-70B-Instruct-Turbo` |
| `custom` | openai | *(parent URL)* | any |

## Key storage

- Default: `localStorage["gosha_learn_ai_keys_v1"]` **on the device that will call the API**.
- Optional: `data.aiKeyRing` synced through the family private repo
  (**Settings → Share API keys via private repo**). Off by default.
- Keys are **never** written to this public app repository.

Move keys to the kid's phone:

1. **Copy AI setup** on Mom's phone (clipboard JSON).
2. **Import AI setup** on the kid's phone (Settings → 🤖 Learn with AI).
3. Or turn on sharing + **Sync Now** on both devices.

## Kid safety (added on top of DSH Mobile — DSH has none)

- Kid UI never displays API keys.
- Daily message limit (default **40**, `0` = unlimited).
- Mode whitelist.
- Baked-in bilingual system prompts: Socratic homework help, no shaming, short paragraphs,
  age-appropriate redirect on grown-up topics.
- Parent extra system prompt.
- All chats sync to `kids/<slug>/data.json` so parents can review them.

## Wiring (already done in `app.js`)

- Nav item `learn` (🤖 Learn AI).
- `renderLearn(container)` → `GoshaLearnAI.renderLearn(container, ctx)`.
- Settings card via `GoshaLearnAI.settingsSection(ctx)`.
- Kid Today-screen CTA `#openLearnBtn`.
