# Release Notes — Gosha Points & Goals

## v3.1.0 (2026-12-23) — Rust core (`gosha-core`)
The domain engine is now **Rust**, compiled to WebAssembly and embedded in the APK (`core/src/lib.rs` → `gosha_core.wasm`, ~140 KB):

- **Week math** (`getMonday` / `getWeekDates` / `addDays`) — Hinnant civil-date algorithms, byte-identical to the JS versions (including the `new Date(y,m,d)` overflow normalization).
- **`mergeStates`** — the whole CRDT merge (mergeById LWW with remote-wins-on-tie, keyed maps, per-side pairing timestamps, aiConfig/profile LWW, key-ring union) with **insertion-order-preserving JSON** (`serde_json/preserve_order`), so synced files stop churning on every merge.
- **New**: `corePairCode` (deterministic splitmix64) and `coreStats` (week totals) exposed for future use.
- **8 Rust unit tests** (`cargo test`) + **45 differential assertions** (`tools/test-gosha-core.js`) proving wasm output === JS output, including tombstones, ties, and swapped merge direction.
- **Safety:** if BigInt or WebAssembly is unavailable (very old WebView), the app silently keeps the pure-JS core. `window.GoshaCore.active` shows which engine is running.
- `versionCode` 29.

## v3.0.4 (2026-12-22) — camera + gallery photo picker
- **Homework Scanner now asks:** 📷 Take a photo / 🖼 Choose from gallery.
- Root cause of "can't pick photos": WebView file chooser was restricting MIME types to JSON/text. Now it builds the list from the web input's `accept=` — images offered properly.
- Same chooser for **Chat 📎** and **Repetitor 📎** (camera input piped into the existing handler).
- `versionCode` 28.

## v3.0.3 (2026-12-22) — RU polish pass 2
- Final 11 Russian strings: `Активных дней`, `Новичок / Исследователь`, `Журнал дня`, `Пауза`, `Заново`, `отметил(а)`, `Обновлено`, consistent scanner error voice, `Отмечать вручную`.
- `versionCode` 27.

## v3.0.2 (2026-12-22) — calls stay in the app
- Fixed **`intent://meet.jit.si` → ERR_UNKNOWN_URL_SCHEME** (Jitsi bouncing Android into its native app inside the WebView).
- Calls now mount via the **official Jitsi IFrame API** with `disableDeepLinking` on.
- **Open in Browser** always uses `https://meet.jit.si/…`, never `intent://`.
- WebView intercepts `intent://`, converts Jitsi to `https://` and hands it to the system browser.
- Copy-link button on the call modal.
- `versionCode` 26.

## v3.0.1 (2026-12-22) — native Russian UX
- Full pass over every Russian string: kid-facing **ты**, parent-facing **вы**, no calques (`код пары` → код связки, `аудит` → разбор недели, `контроль Гоши` → как дела у Гоши).
- Friendly buttons: **Я сделал!**, **Позвать Пипа**, **Домашка по фото**, **Как дела у Гоши**.
- Honest, non-scary Pip / Monitor wording. ADHD Trainer renamed to **Тренажёр фокуса**.
- `versionCode` 25.

## v3.0.0 (2026-12-22) — AI Homework Scanner
- **📷 Scan Homework** (parent Today): photograph school assignments, online portals or calendars.
- Vision model (same BYOK as Learn with AI) extracts every task → preview → **Add to Gosha**.
- Tasks appear as custom homework on kid + parent (claim → approve already works).
- Russian/English titles, dates, suggested points, daily vs one-time.
- `versionCode` 24.

## v2.9.0 (2026-12-22) — Parent Monitor
- **👁 Monitor** (parent Today CTA): live feed of app switches + Pip steps + points, synced from the kid phone via `gosha_activity.json`.
- Pip writes every action (tap / open / type / answer) and every app switch into the journal.
- Tiles: current app, points today, AI chats, trainer sessions, Pip minutes, app count.
- Honest kid banner: **👀 Parents can see Pip steps** — not a stealth keylogger.
- Filters: All / Apps / Pip. `versionCode` 23.

## v2.8.1 (2026-12-22) — Pip agent embedded
- **Pip Control Service** (`PipControlService.java`) is now **inside GoshaPoints.apk** (no 103 MB Freedive install).
  - Floating Pip handle (drag) → panel with text, 🎤 voice, Send, **Stop**.
  - Reads visible Accessibility text, asks the same BYOK model used in Learn with AI, and performs one JSON step: **tap / open / type / answer / back / home / stop**.
  - Hard kid blocklist: YouTube, Settings, messages, Play Store, wallet, socials. Parent allow-list is advisory.
  - Pip art (MIT, Freedive) used as the overlay mascot.
- Focus Quest **🐧 Ask Pip** starts the overlay and copies the task.
- Parent must enable **Pip Control** in Android Accessibility (we cannot flip that switch from the app).
- `versionCode` 22.

## v2.7.0 (2026-12-22) — Orion M3 Expressive motion
UX / look-and-feel pass inspired by [RookieEnough/Orion-Store](https://github.com/RookieEnough/Orion-Store) (Material 3 Expressive):

- **springClick squash** on buttons, tiles, chips, nav (scale 0.94, expressive spring).
- **Staggered reveal** on the first screenful of every tab (45 ms × index, max 8, 22 px rise).
- **Nav icon pop** + M3 pill indicator on the active dock item.
- **Blob / cookie icon chips** that round out and tilt on press.
- **Wavy progress bars** (Orion LinearWavyProgressIndicator energy).
- **Hero float** (slow, calm — not TikTok).
- **Drag-to-dismiss** sheets (M3 bottom sheet).
- **Pull-to-refresh** with a ⭐ character (syncs when online).
- **🧘 Calm mode** in Settings → Profile (Orion Disable Animations / Reduce Motion) — snaps every spring, reveal and wave. `prefers-reduced-motion` respected.
- Tertiary **acid-lime** accent on flame / success moments (Orion brand tertiary).

`versionCode` 20.

## v2.6.1 (2026-12-22) — full UX audit pass
- **Kid → Parent role switch now always asks the Parent PIN** (including Kid → Father). No more double-PIN when coming from the role picker.
- **Monitor-only Father without a PIN** no longer gets an unwinnable PIN modal on write actions — calm “monitor only” toast. Token field masked while locked.
- Settings write-actions (sync test/now/pull/push, auto-setup repo, add/switch kid, Telegram save, set PIN, export, AI providers/models/keys) are gated behind the Parent PIN / manage permission.
- Clear-all now resets entries/tasks/goals/requests/AI chats while keeping profile, pairing, and BYOK providers.
- Kid preview no longer lands on Insights/Trainer/Settings.
- **Insights & ADHD-report Stop actually aborts the stream.**
- **Body Double timer no longer zombifies** after Cancel / X / back.
- **Focus Quest rain hum stops** on backdrop tap and Android back.
- **Dad Settings pairing save** writes `fatherCode`, not `motherCode`.
- **Kid “Connect with Token”** now writes `pairing.sonCode` so Mom’s pairing card sees the kid.
- **Add Kid** pulls the remote file instead of wiping local data when the kid already exists.
- **Chat attach** still posts the file to family chat if Telegram or repo upload fails.
- **Kid model picker** changes only that session’s model, not the family default.
- **Focus Quest** now has a task picker when more than one task is waiting.
- First-launch kid-connect modal cannot be closed until a kid is picked (or the app is left).

## v2.6.0 (2026-12-22)
- **Model auto-fetch for BYOK:** after the key is saved/pasted, **🧬 Fetch models** hits the provider's `/models` (OpenAI-compatible, Anthropic, Gemini), filters embeddings/audio/image junk, and shows a tick-list.
- Parents choose which models are **enabled for the app** — the same list is the model picker on parent and kid Learn screens (no free-text model on the kid side).
- Default model, select all / none, filter, and manual model-ID add for custom providers.
- Provider row shows `🧬 N` enabled models. `versionCode` 18.

## v2.5.0 (2026-12-22)
- **🧘 ADHD Trainer:** 9 kid tools (check-in, task slicer, brain dump, box breathing, 5-4-3-2-1, big feelings, body double, energy match, win jar). AI tools use the existing BYOK. Offline tools always work.
- **Parent ADHD situation report:** tool usage, before→after, AI weekly snapshot / what helped / patterns / 3 actions / how to talk / professional-support flag. Synced between parents. Not a diagnosis.
- Kid nav: new **🧘 Trainer** tab + Today CTA. Parent entry: Insights → Trainer. `versionCode` 17.

## v2.4.0 (2026-12-22)
- **🧠 Parent AI Insights & Audit:** parent-only weekly analytics tiles (score vs last week, streak, task %, top / hard category, balance, earned/deducted) plus an AI coach that turns the real week JSON into strengths, watch-outs, 3 actions, praise/correction scripts, a Magic Week idea, and an extra-support flag.
- Uses the same BYOK providers as Learn with AI. Audits are stored per week in `aiInsights` and synced between parents.
- New **🧠 AI Insights** CTA on the parent Today screen. `versionCode` 16.

## v2.3.0 (2026-12-22)
- **🤖 Learn with AI** — kid-facing AI tutor ported from the chat / BYOK / session core of [deepseek-harness-mobile](https://github.com/sorsama/deepseek-harness-mobile):
  - Six ADHD-friendly modes: Homework (Socratic, no ready answers), Quiz Me, Explain Simply, Language Lab, Story Time, Free Chat.
  - Streaming SSE replies, stop, reasoning fold, lite markdown, photo attachments (vision).
  - Sessions drawer, family-repo sync of every chat so parents can review.
  - Parent BYOK presets: DeepSeek, OpenAI, Anthropic, Gemini, OpenRouter, Groq, Z.AI/GLM, Mistral, Together, custom OpenAI-compatible.
  - Kid safety: hidden API keys, daily message limit, mode whitelist, extra system prompt, EN/RU kid-safe prompts.
  - Keys stay on-device by default; Copy/Import setup or optional private-repo sharing.
- New **🤖 Learn AI** nav tab + Today-screen CTA on the kid side.
- `versionCode` 15, `versionName` 2.3.0.

## v2.2.0 (2026-12-21)
- **Modular Telegram Core Plugin (`web/js/telegram-plugin.js` & `plugins/telegram/`):**
  - Clean ON/OFF plugin card inside **Settings → Telegram Core Plugin** (Bot Token, Family Chat ID, optional Mom/Dad/Kid `@usernames`, **Save & Send Test**).
  - Real-time **Telegram Bot alerts** for family messages and call invites.
  - One-tap **`✈️ Telegram`** deep links (`tg://resolve?domain=...`) directly in the Chat header to open native Telegram chats/calls (`tdesktop` / Android / iOS).
- **Photo & File Transfer (`📎` Attach in Chat):**
  - Uploads photos/homework/PDFs straight into the family's private GitHub/GitLab repo under **`kids/<slug>/files/<name>`**.
  - Optionally forwards files simultaneously to your family Telegram group via `sendDocument`.

## v2.1.0 (2026-12-21)
- **Built-in Family Messenger (`💬 Chat` tab):** Real-time synced private messages between Mother, Father/Partner, and Kids stored inside `data.json` on the family's private GitHub/GitLab repo. Includes quick praise stickers, unread badge counts, and ASMR send chimes.
- **In-App Voice & Video Calls (`📞 Call` / `📹 Video`):** Encrypted WebRTC family rooms (deterministic private room ID derived from family repo + pair codes) embedded directly inside the APK via Jitsi WebRTC with **Open in Browser** fallback.
- **Android Runtime Camera/Mic Permissions:** Added `CAMERA`, `RECORD_AUDIO`, and `MODIFY_AUDIO_SETTINGS` in `AndroidManifest.xml` (with `required="false"` hardware features so camera-less tablets still install) plus `WebChromeClient.onPermissionRequest()` and `openExternalUrl()` in `MainActivity.java`.

## v2.0.0 (2026-12-21)
- **Self-service private repo auto-setup:** Mother enters her GitHub or GitLab Personal Access Token, and the app automatically creates (or reuses) a private repository, creates `kids/<kid-slug>/data.json`, updates `kids/index.json`, and turns on real-time sync (`15s` default).
- **Multi-kid folders:** Add multiple kids from **Settings → Kids & Folders → `+ Add Kid`**; each kid gets an isolated JSON file inside the family's private repo.
- **One-tap kid phone setup:** On the kid's phone, paste the family token, tap **Find Kids**, select the kid, and start syncing immediately.
- **Removed creator admin / built-in repo mode** for maximum simplicity and privacy (each family owns its own token and private repo).

## v1.9.0
- **Duolingo-style consecutive flame streak** calculated across all weeks.
- **TikTok-style one-tap praise reactions** (`❤️` `🔥` `👏` `⭐`) synced live on positive entries.
- **Personalized time-of-day greetings** and rotating encouraging daily quotes (separate sets for Kid and Parent views).
- Score bounce animation and smooth snap-scrolling quick chips.

## v1.8.0
- **Dedicated negative points system:** **`− Deduct`** button on Parent Today screen with bilingual quick reason chips and custom stepper.
- **Failed task penalty (`✕ Failed`):** Mark any custom task as Missed/Failed, deduct calm ADHD-safe negative points, and sync across devices.

## v1.6.0–v1.7.0
- **Offline ASMR sound engine (`web/js/asmr.js`)** via Web Audio API: bubble `pop()`, kalimba `sparkle()`, silky `whoosh()`, calm `softDown()`, celebratory arpeggios, and optional **Rain Hum** brown noise.
- **ADHD-friendly Focus Quest Mode:** Single-task distraction-free timer (`5 / 10 / 15 / 25 min`) with glowing countdown ring and one-tap **I Did It!** claim.
- Floating `+pts ⭐` dopamine pops and topbar `🎧 / 🔇` sound toggle.
- Fixed Father pairing check & modal preview button; removed duplicate task binding.

## v1.0.0–v1.5.0
- Full bilingual **English & Russian** UI (`i18n.js`).
- Single APK supporting **Mother (`M-`)**, **Father / Partner (`D-`)** with `Full manage` or `Monitor only` permissions, and **Kid (`S-`, 11 y.o.)**.
- **Magic Week Wizard:** 4-step interactive 7-day planner with 1-click Auto-Fill, daily themes, and custom missions.
- Custom Tasks (`Daily` / `Weekly` / `One-time`), Goals (auto-tracked & manual), Rewards Shop, Week Matrix, SVG Charts, History Archive, and Parent PIN lock.
- Android WebView shell (`MainActivity.java`) with `WindowInsets` safe-area support, native `gosha_data.json` atomic file persistence, and APK Signature Scheme v2/v3 signing.
