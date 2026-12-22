# 🐧 Pip Agent (Freedive companion)

Parent-gated launch of [Freedive Control](https://github.com/LarryWg/freedive) from Gosha Points.

## What this is NOT

This does **not** put the 103 MB Accessibility agent inside GoshaPoints.apk.
Freedive Control is a separate install. We detect it, launch it, copy the current task to the clipboard, and count minutes.

## Parent setup

1. Settings → 🐧 Pip Agent → **Download Freedive** (GitHub releases).
2. Install **Freedive Control**, enable it in Android Accessibility **only if you are sitting next to Gosha**.
3. Keep **Agent mode OFF** on the kid phone unless supervised.
4. Toggle Pip Agent ON (Parent PIN). Set daily minutes. Save.

## Kid side

Focus Quest and (if Pip is on) the ADHD Trainer show **🐧 Ask Pip**.
Tap → task copied to clipboard → Freedive Control opens.

## Hard limits we cannot enforce from the WebView

Once Pip is open, Accessibility Agent mode can tap any app. The allow-list in Settings is **advisory only**. Daily minutes count **launches as 5 min each** (we cannot see Pip in the background). **Turn Agent mode off** on the kid phone.

## Art

`web/img/pip/pip_*.webp` — MIT, from Freedive `src/assistant/res/drawable-nodpi/`.
