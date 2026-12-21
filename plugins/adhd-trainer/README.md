# 🧘 ADHD Trainer plugin

Kid-facing self-regulation tools + a parent situation report. **Not a diagnosis.**

## Files
- `web/js/adhd-trainer.js`
- Data: `adhdLogs` (mergeById), `adhdReports` (LWW per weekStart)
- Nav: kids get a **🧘 Trainer** tab; parents open it from **🧠 AI Insights → 🧘 Trainer**

## Kid tools (one at a time)
| Tool | AI? | What it does |
|---|---|---|
| 🌡️ Daily check-in | no | focus / body / mood in 30 sec |
| 🍰 Slice the task | yes | big task → 3–5 tiny JSON steps |
| 🌪️ Brain dump | yes | sorts into now / later / worry / idea |
| 🫁 Box breathing | no | 4-4-4-4 animated circle |
| 🖐️ 5-4-3-2-1 | no | grounding through senses |
| 🌩️ Big feelings | yes | co-regulation, no lectures; self-harm → get an adult |
| 🤝 Body double | yes | timer + gentle nudges every ~2 min |
| ⚡ Energy match | yes | low / ok / high → 5-min activity |
| 🏆 Win jar | yes | specific celebration of a tiny win |

Offline tools work without a provider. AI tools use the same BYOK as Learn with AI.

## Parent report
Weekly **ADHD situation report** from logs + weekly points:
Snapshot · What helped (before→after ratings) · What was hard · Patterns · 3 things to try · How to talk about it · Professional support (only on real red flags).

Stored in `adhdReports[weekStart]` and synced between parents.

## Safety
Baked into prompts: no lectures, no “just focus”, one instruction at a time, self-harm → trusted adult. The app never diagnoses.
