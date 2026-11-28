# TYRUN Race Sim

A split simulator and race log for the **20-segment TYRUN course** — 4 × 600 m runs, 8 stations and
8 transitions. Enter a time or a rate for each segment, and it tells you what the race would add up
to, how that splits between running, workouts and transitions, and whether it beats your target.

No account, no backend, no analytics. Everything lives on the device. Built for iPhone Safari and
installable to the home screen; works fully offline after the first load.

**[Open it](https://cvanaalst.github.io/tyrun-race-sim/)** · on iPhone: Safari → Share → **Add to
Home Screen**.

The app starts **empty** — no demo splits. You fill it with your own sessions; the TYRUN Den Bosch
reference run is available as an optional one-tap import in Settings.

![The simulator with the reference run loaded](docs/screenshot.jpg)

---

## What it does

**Simulator (home).** All 20 segments in race order with the standard, the time in use and, when
rates are on, the implied rate (`6:40/km`, `10.7 reps/min`, `3:09/500m`). A sticky bar carries the
total, the three sub-totals and the delta against your target — hidden until all 20 segments have a
time, so it can never compare against a half-filled race.

**Segment detail.** Enter a time (`mm:ss` or `h:mm:ss`) *or* the rate for that segment (pace, split,
kcal/min, reps/min, m/min, yokes/min). The two fields stay in sync while you type: one source of truth is
the number of seconds, and the rate is always derived. Every save records a history entry with an
optional comment.

**History.** Reverse-chronological per segment, with the best and worst called out and a delete
with confirmation.

**Five selection modes.** Best, Worst, Average, Latest, and a Specific entry. Set globally, or
override per segment; overrides show as a badge on the row.

**Saved sets.** The **Save set** button in the totals bar snapshots the whole simulation — all 20
times, the sub-totals, the target delta, your category and a comment. Each one can be reopened in
the app to see every step, its rate and its comment, then printed as a one-page overview.

**Printing on iPhone.** iOS ignores `window.print()`, especially in an installed web app, so Print
builds a real one-page PDF and hands it to the iOS share sheet — tap **Print** there, or **Save to
Files** to keep it. On a desktop browser the normal print dialog opens with the same sheet.

**Settings.** Target total (default `1:32:13`) entered on the same numeric pad as the race entries,
a button straight to the official TYRUN leaderboard, your division / category / age group, race
date (default 7 Feb 2027) with a countdown, rate visibility, per-segment overrides, saved sets with
view and print, appearance (System / Light / Dark), JSON export/import, load-reference, reset, and
the app version and build.

**My category.** Division (Pro, Open, Scaled), category (Doubles Men, Doubles Mixed, Doubles Women,
Singles Men, Singles Women) and age group (U20, 20-29, 30-39, 40-49, 50-59, 60+). It is shown with
each saved set, carried into the printout, and exported with your data. Use **Best times → Open
leaderboard** to look up the winning time for your category and paste it into Target total.

## The race

| # | Segment | Kind | Standard | Rate unit |
|---|---|---|---|---|
| 1 | 1st run | run | 600 m | min/km |
| 2 | To W1 | transition | — | seconds |
| 3 | ECHO BIKE | workout | 80 kcal | kcal/min |
| 4 | SEATED SLED PULL | workout | 90 m (6 × 15 m) | m/min |
| 5 | To R2 | transition | — | seconds |
| 6 | 2nd run | run | 600 m | min/km |
| 7 | To W3 | transition | — | seconds |
| 8 | WEIGHTED STEP UPS | workout | 100 reps, 2 × 10 kg, 20" box | reps/min |
| 9 | MEDBALL AB MAT SIT UPS | workout | 100 reps, 6 kg | reps/min |
| 10 | To R3 | transition | — | seconds |
| 11 | 3rd run | run | 600 m | min/km |
| 12 | To W5 | transition | — | seconds |
| 13 | ROW | workout | 1,000 m | s/500m |
| 14 | DEVIL PRESS | workout | 100 m course, 25 reps, 2 × 10 kg | reps/min |
| 15 | To R4 | transition | — | seconds |
| 16 | 4th run | run | 600 m | min/km |
| 17 | To W7 | transition | — | seconds |
| 18 | SKI | workout | 1,000 m | s/500m |
| 19 | SANDBAG CARRY OVER THE YOKE | workout | 100 m, 24 yokes, 50 kg | yokes/min |
| 20 | ToFinish | transition | — | seconds |

`src/segments.js` is the authority for ids, names, targets and units.

## The maths

Times are integers in seconds. A rate is never stored — it is always computed from seconds and the
segment's target, so the two can never disagree.

| Segment | Rate | From seconds | Back to seconds |
|---|---|---|---|
| Runs | `m:ss/km` | `pace = seconds / 0.6` | `round(pace × 0.6)` |
| Row, ski | `m:ss/500m` | `split = seconds / (target / 500)` | `round(split × target / 500)` |
| Bike, sled, reps, yokes | the `/min` unit from the table | `target / (seconds / 60)`, 1 dp | `round(target × 60 / rate)` |

Average of a segment's entries is `round(sum / count)` seconds, and the total is always the sum of
the 20 selected values. Running + Workouts + Transitions add back to it exactly.

## Data model

```json
{
  "version": 2,
  "settings": {
    "targetSeconds": 5533,
    "raceDate": "2027-02-07",
    "showRates": true,
    "selectionMode": "best",
    "theme": "system",
    "division": "open",
    "category": "singles-men",
    "ageGroup": "60+"
  },
  "sets": [
    {
      "id": "…",
      "savedAt": "2026-11-28T13:20:00+01:00",
      "comment": "race plan A",
      "mode": "best",
      "targetSeconds": 5533,
      "total": 5541,
      "byKind": { "run": 1031, "workout": 4277, "transition": 233 },
      "segments": [{ "segmentId": "row", "seconds": 378, "rateText": "3:09/500m", "comment": "reference" }]
    }
  ],
  "overrides": { "bike": "average", "row": { "mode": "specific", "entryId": "…" } },
  "entries": [
    {
      "id": "…",
      "segmentId": "bike",
      "seconds": 448,
      "savedAt": "2026-11-28T11:20:00+01:00",
      "comment": ""
    }
  ]
}
```

- Stored in IndexedDB (`tyrun` → `state` → `current`), with a `localStorage` fallback.
- Import is validated: unknown segments, non-integer times outside 1 s–6 h, comments over 200
  characters, bad modes, bad dates and sets without exactly 20 steps are all rejected with a reason.
  Nothing is partially applied. A set's totals are recomputed from its own steps, never trusted.
- Entries are valid from 1 second to 6 hours. A zero-second split is refused — it would break every
  rate and quietly win "best".

## Spec notes

The original build prompt (kept in [SPEC.md](SPEC.md)) contradicts itself in three places. The code
follows the data, not the prose:

1. The 20 published TYRUN Den Bosch splits sum to **5,541 s (1:32:21)**, not the 5,537 s (1:32:17)
   the prompt's acceptance test asserts. The reference preset therefore simulates 1:32:21.
2. The prompt's `targetSeconds: 5532` is wrong; the official chip time 01:32:13 is **5,533 s**, and
   that is the default target.
3. The prompt says "7 transitions"; its own table lists **8** — 4 runs + 8 workouts + 8 transitions.

Because the reference splits sum 8 seconds above the chip time, loading the reference run shows a
`+0:08` delta against the default target. That is the data, not a bug.

## Running it locally

Node 18+ for the tooling; the app itself is static files with no dependencies.

```bash
npm run dev      # serve on http://127.0.0.1:8124 and open a browser
npm test         # 41 tests, node --test, no dependencies
npm run build    # dist/site (deployed) and dist/tyrun.html (single file)
npm run icons    # regenerate the PNG icons (python3, no Pillow)
```

To use it on the phone over Wi-Fi: `HOST=0.0.0.0 npm run dev`, then open the printed
`http://<your-ip>:8124/` on the iPhone. Both devices must be on the same network.

`npm run build` writes a single self-contained `dist/tyrun.html` as well as `dist/site`. The
single-file version opens from the Files app or `file://`, but service workers and Add to Home
Screen need the hosted or served version.

## Deploying

Pushing to `main` runs the tests, builds `dist/site` and publishes it with GitHub Pages
(`.github/workflows/pages.yml`). The Pages source must be set to **GitHub Actions**.

Everything uses relative URLs so it works under `/tyrun-race-sim/`. The app is currently
**1.03, build 4**, shown in Settings → About. Release a change by bumping `build` in `package.json`
(and `version` for a feature release); the build stamps both into the page and names the
service-worker cache from a hash of the assets, so clients pick the new shell up on the next launch.

## Backup

iOS can clear website data for installed web apps. **Export JSON is the only backup** and the only
way to move data between devices. Import replaces everything after a confirmation.

## Layout

```
src/segments.js       the 20 segments: ids, targets, units
src/format.js         time and date parsing/formatting
src/maths.js          rate ↔ seconds conversions
src/select.js         best/worst/average/latest/specific resolution
src/state.js          state shape, validation, import/export, overrides
src/persist.js        IndexedDB with localStorage fallback
src/pdf.js            one-page PDF writer for the printable set (no dependencies)
src/views/            list, totals, detail, settings, set detail, keypad, timepad, print, DOM helpers
tests/                maths, selection, state, segments, acceptance
tools/build.mjs       single-file build + dist/site + cache stamping
tools/dev-server.mjs  local server, LAN hint for the phone
data/seed.json        the optional reference run
```

No frameworks, no build step required to run, roughly 118 KB of HTML/CSS/JS.

Designed by CvA · Nov 2026.
