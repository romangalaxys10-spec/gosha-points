# Telegram Core Plugin (`telegram-core-plugin`)

Modular plugin integrated into **Gosha Points & Goals** (`web/js/telegram-plugin.js`) providing Telegram-powered messaging, instant alerts, file/document transfers, and one-tap deep links to the official Telegram app (Desktop `tdesktop` / Android / iOS).

> **Note:** `telegramdesktop/tdesktop` itself is a native C++/Qt desktop binary that cannot execute inside an Android WebView. This plugin bridges **Gosha Points & Goals** to the Telegram ecosystem cleanly via the official **Telegram Bot API** + **`tg://` deep links**, with zero impact on app size (`~100 KB` APK).

## Features
- **Enable / Disable Toggle** inside **Settings → Telegram Core Plugin**.
- **Instant Family Alerts:** Sends notifications to your family Telegram chat when:
  - Gosha sends a claim (`I Did It!`)
  - Mom/Dad approves points or files a deduction
  - A Voice/Video Call is started
- **File & Photo Transfer:** Upload photos, homework PDFs, or documents directly from the **Chat** tab:
  - Stores a private copy in your family's **GitHub / GitLab repo** under `kids/<slug>/files/<name>`
  - Optionally forwards the file directly via your **Telegram Bot** (`sendDocument`)
- **One-Tap Telegram Deep Links:** Quick **`✈️ Telegram`** buttons in the Chat tab open direct chats/calls with Mom, Father/Partner, or Kid via `tg://resolve?domain=...`.

## Setup
1. Open Telegram and message **@BotFather** → `/newbot` → copy the **Bot Token**.
2. Add your bot to a private family group (or message it directly), then get the **Chat ID**.
3. Open **Gosha Points → Settings → Telegram Core Plugin**, toggle **ON**, paste your **Bot Token** + **Chat ID** (and optional family `@usernames`), and tap **Save & Test**.
