---
type: build-prompt
project: TYRUN Race Sim (PWA)
target: iPhone (Safari, installable)
author: Hermes (coach profile)
date: 2026-11-28
tags: [projects, tyrun, pwa, prompt]
---

# Build prompt — TYRUN Race Sim

> **Repo note.** This is the original build prompt, kept verbatim so later work has the source
> text. Three of its numbers contradict each other and are recorded in the README, not patched
> here:
>
> 1. The 20 published splits sum to **5,541 s (01:32:21)**, not the 5,537 s (01:32:17) its
>    acceptance test asserts.
> 2. `targetSeconds: 5532` in the data model is wrong; 01:32:13 is **5,533 s**.
> 3. It says "7 transitions"; the table lists **8** (4 runs + 8 workouts + 8 transitions = 20).
>
> The shipped app seeds **no splits** — it starts empty and the reference run is an opt-in action
> in Settings. `src/segments.js` is authoritative for segment ids and targets.

## How to use this note

Copy everything between the `--- PROMPT START ---` and `--- PROMPT END ---` markers into a
coding agent, then work in small steps: scaffold first, then data model, then entry/history,
then selection modes, then PWA install and offline. Ask it to run the acceptance tests at the
end before calling it done.

--- PROMPT START ---

You are building a production-quality **PWA called "TYRUN Race Sim"**, mobile-first for
**iPhone Safari** (design target: 390 × 844 pt, iOS 16+), installable to the home screen and
fully offline after first load. Single user, no backend, no accounts, no analytics. All data
lives on the device (IndexedDB preferred, localStorage acceptable). Ship it as static files.

## 1. The domain (do not invent values — use exactly these)

The race has **8 stations, 4 × 600 m runs and 7 transitions**, in this order:

| # | Segment | Kind | Standard (Open men) | Rate unit |
|---|---|---|---|---|
| 1 | 1st run | run | 600 m | min/km |
| 2 | To W1 | transition | — | seconds |
| 3 | ECHO BIKE | workout | 80 kcal | kcal/min |
| 4 | SEATED SLED PULL | workout | 90 m (6 × 15 m) | s per metre |
| 5 | To R2 | transition | — | seconds |
| 6 | 2nd run | run | 600 m | min/km |
| 7 | To W3 | transition | — | seconds |
| 8 | WEIGHTED STEP UPS | workout | 100 reps, 2 × 10 kg, 20" box | s per rep |
| 9 | MEDBALL AB MAT SIT UPS | workout | 100 reps, 6 kg | s per rep |
| 10 | To R3 | transition | — | seconds |
| 11 | 3rd run | run | 600 m | min/km |
| 12 | To W5 | transition | — | seconds |
| 13 | ROW | workout | 1,000 m | s per 500 m |
| 14 | DEVIL PRESS | workout | 100 m course, 25 reps assumed, 2 × 10 kg | s per rep |
| 15 | To R4 | transition | — | seconds |
| 16 | 4th run | run | 600 m | min/km |
| 17 | To W7 | transition | — | seconds |
| 18 | SKI | workout | 1,000 m | s per 500 m |
| 19 | SANDBAG CARRY OVER THE YOKE | workout | 100 m, 24 yokes, 50 kg | s per yoke |
| 20 | ToFinish | transition | — | seconds |

Seed the app with this reference run (an Open Men 60+ finisher, total 01:32:13) so the user
sees the tool working immediately. Store it as the first entry of each segment, dated
2026-11-08, comment "reference: TYRUN Den Bosch, bib 351":

1st run 240 s · To W1 29 · ECHO BIKE 448 · SEATED SLED PULL 523 · To R2 12 · 2nd run 224 ·
To W3 40 · WEIGHTED STEP UPS 561 · MEDBALL AB MAT SIT UPS 402 · To R3 12 · 3rd run 271 ·
To W5 21 · ROW 378 · DEVIL PRESS 896 · To R4 69 · 4th run 296 · To W7 10 · SKI 345 ·
SANDBAG 724 · ToFinish 40.

## 2. Screens and behaviour

**A. Simulator (home).** A vertical list of all 20 segments in race order. Each row shows the
segment name, the standard (e.g. "80 kcal"), the time currently in use (mm:ss) and, when rates
are toggled on, the implied rate with its unit ("5.6 s/rep", "10.7 kcal/min", "3:09/500m").
Sticky total bar at the bottom: total mm:ss, plus three sub-totals — Running, Workouts,
Transitions — and the delta against a user-set target time (default 01:32:13), coloured green
when faster. Tapping a row opens that segment's detail; there is no separate edit mode.

**B. Segment detail / entry.** Shows the standard, the currently selected value, the computed
rate, and the history. Entering a new time must work two ways, and both must update the other:
- **As a time** — `mm:ss` keypad entry, or `h:mm:ss` if the athlete wants it.
- **As a rate** — the unit appropriate to that segment (min/km, kcal/min, s/m, s/rep,
  s per 500 m, s per yoke), from which the time is computed.
On save, store `{segmentId, seconds, savedAt (ISO), comment}`. `savedAt` defaults to now and is
shown as "28 Nov 2026, 11:20". Comments are optional free text, ≤200 chars.

**C. History.** Per segment, a reverse-chronological list: date, time, rate, comment, and a
delete action with confirmation. Show best and worst inline as quiet labels.

**D. Selection mode.** A global control (and per-segment override) choosing which stored entry
feeds the simulation:
- **Best** (fastest) — default
- **Worst** (slowest)
- **Average** (arithmetic mean, shown rounded to the nearest second)
- **Latest** (most recently saved)
- **Specific entry** — pick any row from the history
Show the mode in the sticky bar ("using: best") because the total depends on it. Per-segment
override must be visible on that row so the user can see the list is not uniform.

**E. Settings.** Target total time, race date (7 Feb 2027 — show a countdown in the header),
rate-visibility toggle, export/import all data as one JSON file, reset-to-seed.

## 3. Data model

```json
{
  "version": 1,
  "settings": { "targetSeconds": 5532, "raceDate": "2027-02-07", "showRates": true, "selectionMode": "best" },
  "segments": [{ "id": "bike", "name": "ECHO BIKE", "kind": "workout", "standard": "80 kcal",
                 "rateUnit": "kcal/min", "target": 80, "order": 3, "overrideMode": null }],
  "entries": [{ "id": "uuid", "segmentId": "bike", "seconds": 448,
                "savedAt": "2026-11-08T14:38:00+01:00", "comment": "reference" }]
}
```

Compute rates from `seconds` and the segment's `target`; never store a rate and a time that can
disagree.

## 4. Maths rules

- Parse and display time as `m:ss` under an hour, `h:mm:ss` above; store integer seconds.
- Rowing/ski: `split = seconds / (target / 500)` → display `m:ss/500m`.
- Bike: `kcalPerMin = target / (seconds / 60)` → one decimal.
- Reps / metres / yokes: `seconds / target` → one decimal, unit from the table.
- Runs: `pace = seconds / 60 / 0.6` → `m:ss/km` (one run is 600 m; the sim totals 4 runs).
- Average of entries is `round(sum / count)` on seconds, computed from the entries actually
  used by the current mode.
- The total is always the sum of the 20 selected values; the sub-totals partition that sum
  (Running / Workouts / Transitions) and must add back to it exactly.

## 5. iPhone specifics (non-negotiable)

- `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`,
  `safe-area-inset-*` padding on the sticky bar and header.
- Touch targets ≥ 44 × 44 pt; numeric inputs use `inputmode="numeric"` and a custom mm:ss pad,
  never the full alphanumeric keyboard.
- Dark and light theme via `prefers-color-scheme`; text ≥ 16 px so Safari does not zoom on focus.
- No horizontal scrolling at 320 px width; long segment names wrap, never truncate to nothing.
- `manifest.webmanifest` with `display: "standalone"`, theme colour, 192/512 px icons, plus
  `apple-mobile-web-app-capable` and `apple-mobile-web-app-status-bar-style`.
- Service worker precaches the shell so the app opens with no network; register it on load and
  show a small "offline ready" confirmation once.
- Total bundle ≤ 150 KB uncompressed, no frameworks required (vanilla JS + CSS is expected).

## 6. Acceptance tests (run them, report the output)

1. Fresh install shows the seeded reference run and a total of **01:32:17** (240+29+448+523+12+
   224+40+561+402+12+271+21+378+896+69+296+10+345+724+40 = 5,537 s). State the number you got.
2. Set selection mode to Average with a second entry added on one segment: the total changes by
   exactly the half-difference, and the sub-totals still add up.
3. Enter `189` as the row split for ROW → the time becomes 6:18 and the rate reads 3:09/500m.
   Enter `378` seconds → the rate reads the same. The two inputs stay in sync.
4. Reload the page: all entries, comments, modes and settings survive.
5. Airplane mode after one load: the app still opens and the simulator works.
6. "Add to Home Screen" on iOS shows the icon and name, and opens standalone without Safari
   chrome.
7. Delete an entry: totals recompute, and best/worst/average fall back correctly.

## 7. Deliverables

`index.html`, `app.js`, `styles.css`, `manifest.webmanifest`, `sw.js`, `icons/` (192/512/maskable),
`README.md` with: how to deploy as static files, how to install on the iPhone, the data model,
and the maths above. Include a `seed.json` so the reference run can be restored.

## 8. Out of scope

No login, no cloud sync, no Strava/Apple Health integration, no social sharing, no ads. If you
think something is missing from the spec, implement the smallest correct version and list the
assumption in the README rather than inventing UI.

--- PROMPT END ---

## Notes

- The seeded total (5,537 s) is the sum of the published segment times, rounded from the live
  result page: the page's own subtotals disagree with its segment list by a few seconds.
- Devil press rep count is not published by TYRUN; 25 lines is the stated assumption and the
  athlete can override the rate.
