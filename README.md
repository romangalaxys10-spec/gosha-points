# ⭐ Gosha Points & Goals

A **bilingual (English / Russian)**, **ADHD-friendly**, **ASMR-enhanced** weekly points, tasks, goals, and rewards system designed for families — packaged as an offline-first **HTML5 web app** and a tiny signed **Android APK** (`~94 KB`).

Both **parents** (Mother & Father/Partner) and **kids** (tailored for an 11-year-old!) use the **same single APK**, connected in real time through each family's **own private GitHub or GitLab repository**.

---

## ✨ Key Features

### 👨‍👩‍👦 One APK — Three Family Roles
- **👩 Mother (`M-XXXXXX`):** Full control — create the private repo, add/switch kids, invite her partner, award/deduct points, create custom tasks & goals, run the Magic Week Wizard, approve/decline kid claims, and preview Kid View anytime.
- **👨 Father / Partner (`D-XXXXXX`):** Added by Mother with either **Full Manage** (points, tasks, approvals) or **Monitor Only** (view progress, charts, and history). Every entry records who logged it (`by` / `от`).
- **👦 Kid / Gosha (`S-XXXXXX`, 11 y.o.):** Calm, gaming-inspired **Quest Mode** — view weekly XP, flame streak, Mom's tasks, Focus Quest timer, submit **`🚀 I Did It!`** claims, and request rewards. Cannot edit points, delete history, or access Settings/tokens.
- **One-Tap Kid View Preview:** Parents can tap **👀 Kid View** to see exactly what their child sees, then return via the sticky **`← Back to Mom / Parent`** banner.

### 🎯 Core Tracking Categories (Customizable, EN + RU)
1. **Behavior / Поведение**
2. **Home Assistance / Помощь по дому**
3. **Attitude / Настрой**
4. **Listening & Following Orders / Слушается и выполняет**
5. **Discipline / Дисциплина**
6. **Homework / Домашнее задание**
7. **Tests & Quizzes / Тесты и оценки**

### ⚖️ Positive & Calm Negative Accountability
- **Quick `+ / −` buttons** on every category tile + one-tap preset chips.
- **`− Deduct` (`Штраф`)** button for filing manual negative points with bilingual reason chips (`Ignored instructions`, `Bad attitude`, `Did not finish on time`, `Broke house rule`, `Forgot / skipped`).
- **`✕ Failed` (`Не вып.`)** button on custom tasks to mark a task missed and deduct adjustable points with an optional note.
- Calm, non-shaming visual and audio feedback (ADHD-safe).

### 🧠 ADHD-Friendly & TikTok-Smooth ASMR Experience
- **Offline Web Audio ASMR Engine (`web/js/asmr.js`):** Zero external audio downloads.
  - Bubble `pop()` on taps and tab switches.
  - Warm kalimba `sparkle()` when earning points.
  - Silky `whoosh()` when sending a claim to Mom.
  - Calm muted `softDown()` wood tap for deductions.
  - Celebratory arpeggio `celebrate()` for completed goals, rewards, and timer wins.
  - Topbar **`🎧 / 🔇`** instant mute toggle.
- **🎯 Focus Quest Mode (1 Task at a Time):** Distraction-free card showing only ONE next uncompleted task, a glowing **`5 / 10 / 15 / 25 min`** countdown ring, optional **`🌧 Rain Hum`** brown-noise ambience, and a giant **`🚀 I Did It!`** button.
- **🔥 Duolingo-Style Flame Streak:** Consecutive-days positive streak across all weeks.
- **❤️ TikTok-Style Praise Reactions:** One-tap `❤️` `🔥` `👏` `⭐` reactions synced live on activity entries.
- **Floating `+pts ⭐` pops**, confetti bursts, haptic micro-pulses, and frosted glass adaptive UI.

### 🪄 Magic Week Wizard (7-Day Planner)
A fun **4-step interactive wizard** for parents to plan the upcoming week (`Mon–Sun`) in under a minute:
1. Choose **Upcoming Week** or **This Week** & set weekly point target.
2. Pick focus categories to spotlight.
3. Use **`✨ Auto-Fill 7 Days`** or customize each day's **Theme** (`Study Power`, `Home Team`, `Listen First`, `Test Prep`, `Family Day`, `Chill & Earn`) and missions.
4. Review total missions & possible points → **`🪄 Launch Magic Week!`** (saves, syncs, and launches confetti).

### 💬 Built-in Family Messenger, Voice & Video Calls (`v2.1.0`)
- **Family Chat Tab:** Private, synced text messages and one-tap praise stickers (`❤️ Proud of you!`, `🔥 Great job!`, `📚 Time for homework`, `✅ Done!`, `🤗 Miss you!`) with live unread badge count and ASMR send sounds.
- **Voice & Video Calls:** Tap **`📞 Voice Call`** or **`📹 Video Call`** inside the Chat tab to post a live **Join Call** invite card and open an encrypted, family-only WebRTC room (derived from your private repo & pair codes) right inside the app — zero servers to host!
- **Android Media Support:** Includes runtime `CAMERA` and `RECORD_AUDIO` permission handling plus an **Open in Browser** fallback button.

### 🤖 Learn with AI — BYOK Tutor (`v2.3.0`)
Ported end-to-end from the chat / BYOK / session core of [sorsama/deepseek-harness-mobile](https://github.com/sorsama/deepseek-harness-mobile) (DSH Mobile). The native on-device harness (proot + Node, ~1.1 GB) cannot run inside this WebView APK, so the kid-facing parts were rebuilt as a self-contained JS plugin (`web/js/learn-ai.js` + `plugins/learn-ai/`).

- **Kid modes (one at a time, ADHD-friendly):** 📚 Homework (guides, never just answers), 🧠 Quiz Me, 💡 Explain Simply, 🌍 Language Lab, 📖 Story Time, 💬 Free Chat.
- **Streaming replies** (SSE), stop button, reasoning folding (DeepSeek R1 / Claude thinking), lite markdown, photo attachments (vision models).
- **Sessions drawer** with rename-by-first-message, delete, and full **family-repo sync** so parents can review every chat.
- **Parent BYOK (Settings → 🤖 Learn with AI):** DeepSeek, OpenAI, Anthropic Claude, Google Gemini, OpenRouter, Groq, Z.AI / GLM, Mistral, Together, or any OpenAI-compatible base URL.
- **Model auto-fetch (`v2.6.0`):** after the API key is in, tap **🧬 Fetch models** (or it runs automatically on edit). Tick the models the app may use — the same list is the picker on the parent and kid side. Default model + manual ID add included.
- **Safety by construction:** kid never sees API keys; daily message limit; mode whitelist; parent extra system prompt; kid-friendly system prompts baked in (EN + RU).
- **Key transport:** keys live in `localStorage` / native memory by default. Copy / Import setup JSON moves them to the kid's phone. Optional "Share keys via private repo" (off by default).
- **Nav:** new **🤖 Learn AI** tab + a glowing CTA on the kid's Today screen.

### 🧠 Parent AI Insights & Audit (`v2.4.0`)
A parent-only weekly **analytics + AI coach** for the active kid (switch kids in Settings → Kids & Folders):

- **Local tiles (no AI needed):** weekly score vs last week, flame streak, task completion %, balance, earned/deducted, top category, category that needs love.
- **AI audit** (uses the same BYOK provider as Learn with AI): snapshot of the real week → structured advise with **Strengths**, **Watch-outs**, **3 concrete actions**, **praise & correction scripts**, **Magic Week suggestion**, and a calm extra-support flag.
- ADHD-aware, non-shaming, EN/RU. Saved per week (`aiInsights`) and synced so both parents see the same audit.
- Entry: glowing **🧠 AI Insights & Audit** CTA on the parent Today screen.

### 🎨 Orion M3 Expressive motion (`v2.7.0`)
Look-and-feel pass inspired by [Orion-Store](https://github.com/RookieEnough/Orion-Store): spring squash on every tile, staggered reveal per tab, nav icon pop + pill dock, blob icon chips, wavy progress, hero float, drag-to-dismiss sheets, ⭐ pull-to-refresh, and **🧘 Calm mode** (disable animations) for sensitive ADHD days.

### 🧘 ADHD Trainer (`v2.5.0`)
Kid tools (one at a time) + parent situation report. **Not a diagnosis.**

- **Kid:** 🧘 Trainer tab — daily check-in, slice-the-task, brain dump, box breathing, 5-4-3-2-1, big feelings, body double, energy match, win jar.
- **Parent:** 🧠 Insights → 🧘 Trainer — tool usage, before→after ratings, AI weekly ADHD situation report (what helped, patterns, 3 things to try, how to talk about it).
- Offline tools work without a key; AI tools reuse Learn with AI BYOK. Sessions sync through the family repo.

### ☁️ Self-Service Private Repo Sync (GitHub & GitLab)
- **No central server, no third-party database, no hardcoded keys.**
- Each family owns its own **private GitHub or GitLab repo** using its own Personal Access Token (stored strictly **on-device**, never pushed to Git).
- **Automatic Repo & Per-Kid Folder Creation:**
  ```text
  your-private-repo/
  └── kids/
      ├── index.json        # List of kids in the family
      ├── gosha/
      │   └── data.json     # Gosha's points, tasks, goals, plans, requests
      └── katya/
          └── data.json     # Second kid (completely isolated!)
  ```
- **Conflict-Free Real-Time Sync:** Merges entries, requests, tasks, goals, redemptions, and pairing info by unique ID and `updatedAt` timestamp so Mom, Dad, and Gosha can edit simultaneously without overwriting each other.
- Supports **self-hosted GitLab** HTTPS URLs too.

---

## 📦 Installing the APK on Android

1. Download **`GoshaPoints.apk`** from the **Releases** page (or `dist/GoshaPoints.apk`).
2. On your Android phone or tablet, tap the APK file.
3. If prompted, allow **Install unknown apps** for your browser / file manager.
4. Tap **Install**, then **Open**.

> **Upgrading:** New versions increment `versionCode` and use the same signing key, so installing a newer APK updates in place while preserving your local data.

---

## 🚀 Step-by-Step Family Setup Tutorial

### Step 1 — Create a Personal Access Token (Takes ~1 Minute)

#### Option A: GitHub
1. Log in to [GitHub](https://github.com) → **Settings** → **Developer settings** → **Personal access tokens** → **Tokens (classic)**.
2. Click **Generate new token (classic)**.
3. Give it a name (e.g. `Gosha Points Family`) and check **`repo`** (full control of private repositories).
4. Click **Generate token** and copy the `ghp_...` string.

#### Option B: GitLab
1. Log in to [GitLab](https://gitlab.com) → **User Settings** → **Access Tokens**.
2. Create a token named `Gosha Points Family` with scope **`api`**.
3. Copy the `glpat-...` string.

---

### Step 2 — Set Up Mother's Phone (First!)
1. Open **Gosha Points**.
2. On first launch, choose **`👩 Mother / Мама`**.
3. Enter your name (e.g. `Elena` / `Елена`) and review/copy your pair code (`M-XXXXXX`).
4. Go to **`⚙️ Settings → Cloud Sync`**:
   - Select **GitHub** or **GitLab**.
   - Paste your **token**.
   - Keep or customize the **Private repo name** (default: `family-points-private`) and **Active kid** name (default: `Gosha`).
   - Tap **`⚡ Auto-Setup Private Repo`**.
   - The app automatically creates the **private repo**, creates **`kids/gosha/data.json`**, creates **`kids/index.json`**, and starts **real-time sync (`15s`)**!
5. *(Optional)* Set a **4-digit Parent PIN** under **Settings → Profile & Appearance** to protect parent controls.

### Adding a Second Kid
1. Go to **`⚙️ Settings → Cloud Sync → Kids & Folders`**.
2. Tap **`+ Add Kid`**, enter the kid's name (e.g. `Katya`).
3. The app creates `kids/katya/data.json` and updates `kids/index.json`. Tap any kid chip to switch between kids.

---

### Step 3 — Set Up the Kid's Phone / Tablet (Gosha, 11 y.o.)
1. Install **`GoshaPoints.apk`** on the kid's device and open it.
2. Choose **`👦 Kid / Gosha (11 y.o.)`**.
3. Tap **`☁️ Connect with Token`**.
4. Select **GitHub** or **GitLab**, paste the **same family token**, and tap **`🔍 Find Kids`**.
5. Tap the kid card (e.g. **`👦 Gosha`**).
6. The app pulls `kids/gosha/data.json` immediately and switches into **Quest Mode** with real-time sync!

---

### Step 4 — Add Life Partner / Father (Optional)
1. On **Mother's phone**, open **`⚙️ Settings → Life Partner / Father`**:
   - Enter his name (e.g. `Alex`).
   - Generate or enter his pair code (`D-XXXXXX`).
   - Choose **Full manage** or **Monitor only**.
   - Tap **Save**.
2. On **Father's phone**, install **`GoshaPoints.apk`**, choose **`👨 Father / Partner`**, enter his name + code, then open **`⚙️ Settings → Cloud Sync`**, select **GitHub/GitLab**, paste the family token, enter `owner/family-points-private`, and tap **`↻ Sync Now`**.

---

## 🏗️ Project Structure

```text
gosha-points/
├── web/                        # Standalone offline-first HTML5 app
│   ├── index.html              # Responsive shell (phone bottom nav + tablet side rail)
│   ├── css/styles.css          # Adaptive theme, glassmorphism, animations, dark mode
│   └── js/
│       ├── i18n.js             # Complete English & Russian dictionaries
│       ├── data.js             # Schema, defaults, week math, CRDT-like mergeStates()
│       ├── storage.js          # Native Android file memory + localStorage fallback
│       ├── sync.js             # GitHub/GitLab API, auto-create repo, kid folder discovery
│       ├── asmr.js             # Offline Web Audio ASMR synthesizer + Rain Hum ambience
│       ├── telegram-plugin.js  # Optional Telegram Bot alerts + deep links
│       ├── learn-ai.js         # Learn with AI (DSH Mobile core port, BYOK, streaming)
│       ├── adhd-trainer.js     # ADHD tools + parent situation report
│       └── app.js              # Full UI, roles, wizard, focus mode, reactions, PIN lock
├── plugins/
│   ├── telegram/               # Telegram Core Plugin docs
│   ├── learn-ai/               # Learn with AI plugin docs (providers, safety, setup)
│   └── adhd-trainer/           # ADHD Trainer docs (tools, parent report, safety)
├── android/                    # Lightweight native Android WebView shell
│   ├── AndroidManifest.xml     # Permissions, versionCode/versionName, launcher icon
│   ├── res/
│   │   ├── values/             # strings.xml, styles.xml (safe-area fitsSystemWindows)
│   │   └── mipmap-*/           # Custom generated launcher icons (mdpi–xxxhdpi)
│   ├── src/com/gosha/points/
│   │   └── MainActivity.java   # WebView + WindowInsets + GoshaNative JS bridge
│   └── build_apk.sh            # Fast aapt2 + javac + d8 + zipalign + apksigner script
├── dist/
│   └── GoshaPoints.apk         # Signed installable APK (v2 & v3 verified)
├── RELEASE_NOTES.md
├── .gitignore
└── README.md
```

---

## 🛠️ Building the APK From Source

### Requirements
- **OpenJDK 17+** (`java`, `javac`, `keytool`)
- **Android SDK** (`platforms/android-*`, `build-tools/*/lib/d8.jar`)
- **`aapt2`**, **`zipalign`**, **`apksigner`**, and **`zip`**

### Build Command
```bash
bash android/build_apk.sh
```
The script compiles resources, links assets, compiles Java sources, runs `d8`, aligns with `zipalign`, signs with `apksigner` (`~/.android/debug.keystore`, generated automatically if missing), verifies the signature, and outputs **`dist/GoshaPoints.apk`**.

### Running in a Desktop/Mobile Browser (No APK Needed)
You can also open `web/index.html` directly in any modern browser (or serve `web/` over HTTP). All features work identically using `localStorage` + JSON Export/Import backup + GitHub/GitLab real-time sync.

---

## 🔧 Troubleshooting

| Issue | Fix |
|---|---|
| **`GitHub repo error (404)` / `401`** | Ensure your token has the **`repo`** scope (classic) or **Contents: Read & write + Administration** (fine-grained) and hasn't expired. |
| **`GitLab project error (403/404)`** | Ensure your token has the **`api`** scope. For self-hosted GitLab, set the exact HTTPS **Server URL**. |
| **Kid's phone says "No family repo found"** | Make sure Mother tapped **`⚡ Auto-Setup Private Repo`** first, or enter `owner/family-points-private` manually before tapping **Find Kids**. |
| **Two devices show different points** | Tap the sync status pill in the top bar (or **`↻ Sync Now`** in Settings). Both sides merge automatically by ID and timestamp. |
| **No ASMR sound** | Tap the topbar **`🎧`** icon to ensure it isn't muted (`🔇`) and check your media volume. |
| **Learn with AI: `missing_key` / no reply** | Add the API key on Mom's phone (Settings → 🤖 Learn with AI → provider → ✎), then either **Copy AI setup** → **Import** on the kid's phone, or turn on **Share keys via private repo** and **Sync Now** on both devices. |
| **Learn with AI: CORS / Failed to fetch** | Some providers block browser/WebView origins. DeepSeek, OpenAI, OpenRouter, Groq and Gemini work out of the box. Anthropic needs the `anthropic-dangerous-direct-browser-access` header (already sent). Try OpenRouter as a fallback for any model. |
| **Learn with AI hits the daily limit** | Parents can raise or disable it in Settings → 🤖 Learn with AI → **Kid daily message limit** (`0` = unlimited). |

---

## 🔒 Security & Privacy
- Tokens are stored **strictly locally** on each device (`gosha_sync.json` / `localStorage`) and are **never** written into the Git repository.
- Android `usesCleartextTraffic="false"` enforces HTTPS for all API requests.
- Private repositories ensure only authorized family members with the token can read or write data.
