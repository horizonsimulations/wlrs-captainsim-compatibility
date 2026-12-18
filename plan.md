# B77W development plan

**Start here for Codex, Claude and other contributors.** Codex directs integration and architecture. The pilot runs MSFS and decides when a build is ready for promotion. The goal is a predictable flight from cold start to shutdown, with responsive controls, smooth guidance and displays that agree with the aircraft.

## Current build

| Item | State |
| --- | --- |
| Testing branch | `Reworked-AP-Logic` |
| Last verified Community install | `2649870`, 366 files verified, awaiting pilot test |
| Known good qualities to preserve | Earlier runway starts, manual handling and in-flight displays |
| Recent changes | AP-11 and AP-12 through `7a89573`, PFD and EICAS through `ce6d25e`, linked cockpit FD controls in `af463d1` |
| Protected reference | `codex/b77w-pre-ap-backup` at `d5a36a8`. Compare with `git diff` or `git show`. Never advance it. |
| Local work | A local manifest version edit to `0.9` was left uncommitted. The installed commit uses `0.7.0`. Check again before packaging. |

Read [the flight-test handoff](B77W-NEXT-SESSION.md) and [research index](docs/b777-research-index.md). Run `git status -sb` and `git log -8 --oneline` before taking a task. Record the aircraft commit separately from later documentation commits.

## Work queue

Assignments below are proposed until a contributor acknowledges a task. The first three items take priority over new AP features. The display and test tracks can proceed independently.

| ID | Lead | Status | Next result |
| --- | --- | --- | --- |
| FD-01 | Codex and pilot | Installed, live test pending | Verify linked switch motion, FD bars, FMA and mode release on both sides. |
| FLCH-01 | Codex and pilot | Installed, live test pending | Verify runway start, MCP light, FMA, armed VNAV, FD-only climb and touchdown. |
| TOGA-01 | Codex and pilot | Installed, live test pending | Compare switch-to-THR REF delay, lever travel and engine spool. Also check SPD and approach for oscillations. |
| TEST-01 | Test contributor | Started | Run `node scripts/test-b77w-guidance.cjs` from the repository root. Add the earlier FD and altitude cases next. |
| DISP-01 | Claude or display contributor | Open for review | Verify the latest PFD, AIR, ELEC and INFO changes. Inventory STAT oxygen and status-message sources and ND position trend support. |
| PKG-01 | Codex | Before next package automation | Add a repeatable B77W-only layout and install check. Verify the source directory first. |

### Installed changes and rollback

- `8e303b6` inhibits ground FLCH before changing targets, modes or annunciations. A ground FLCH input previously cancelled armed VNAV. The TO/GA helper could command native FLC from vertical speed alone. The pilot's exact initial trigger remains unconfirmed. The airborne 900 fpm helper and 400 ft VNAV transition remain.
- `19b9927` processes native TO/GA changes without waiting for the 500 ms AP cycle. The installed Asobo engine template already sends the native toggle. Avoid adding a second one through the FMC. Test with A/T armed below 50 kt and verify HOLD at 80 kt. See LATAM FCOM 4.20.11.
- `2649870` changes only the autothrottle movement limit and package metadata. The old value was 0.10. The installed CS 1.4 B77W uses 0.15. This affects all A/T modes. Revert this commit first if speed control hunts or approach thrust becomes abrupt. Keep the timing fix for comparison.
- The new offline harness exercises actual FMC and selector logic with simulated feedback. It cannot measure cockpit animations, native throttle travel or engine spool. No live pass has been recorded for these changes.

### First live session

1. **FD-01** — With AP off and MCP altitude well above the runway, start with both FDs off. Click left on, right off, right on, left off. Each click should move both switches once. Check shared PFD bars and FLT DIR, then repeat with the AP engaged in flight. Switching off the FD indication should leave an engaged AP flying its modes. Test external FD 1 and FD 2 inputs if available.
2. **FLCH-01** — Capture a runway start before touching the MCP. Repeat cold and dark. Record AP, FD 1/2, A/T, IAS, vertical speed, ground flag, MCP altitude, native FLC, FLCH light and FMA after each FD, VNAV and TO/GA input. Separate spontaneous activation from an intentional FLCH press. Verify airborne FD-only FLCH remains usable.
3. **TOGA-01** — From a stabilized runway start, record switch animation, input time, A/T armed and active states, THR REF, both lever positions, target N1 and actual N1. Compare cockpit and hardware activation. Check HOLD at 80 kt separately. Check FLCH below and above 900 fpm, altitude capture and descent HOLD at idle.

Use a short recording showing MCP, PFD and engine indications when possible. For intermittent symptoms, record successful runs as well as failures. If an input fails, isolate it before combining modes.

### Where to look

All runtime paths below are relative to [the B77W package](all-in-one-pack/horizonsim-captainsim-b77w-ge90/).

- **Cockpit** — `SimObjects/Airplanes/CS_B777-300ER_GE115B/model/m773_305_interior.xml`, `ModelBehaviorDefs/RobSim/B777_Autopilot.xml` and `ModelBehaviorDefs/TeeVeeTemplate/B777_WT_templates.xml`. The detailed Captain Sim model has two animated FD nodes. The package shares one PFD material. Preserve indexed hardware controls.
- **Guidance** — `html_ui/Pages/B77W_HorizonSim/WT/Autopilot/`. Trace events in `B777RSNavModeSelector.js` and altitude control in `WT_VnavAutopilot.js`. Watch which code writes each slot. MCP altitude is slot 3 and WT uses slot 2 for guidance.
- **FMC and displays** — `html_ui/Pages/VCockpit/Instruments/Airliners/B77W/`. Check `FMC/Boeing777_FMC.js` for input routing and `FMC/B777_FMC_MainDisplay.js` for update timing. The similarly named `B777_FMCMainDisplay.js` is a separate file. Review `PFD/Boeing_FMA.js`, `PFD/AttitudeIndicator.js`, `MFD/` and `EICAS/Pages/` with the display lead.
- **Systems** — Trace the existing `HorizonSimBase.js` update loop and the aircraft's configuration before adding another writer. Recheck payload, fuel, ADIRU, electrical and hydraulic interactions during cold starts and turnarounds.
- **Display notes** — The pilot shared a screenshot referring to `HANDOFF-displays.md` and `777-display-gap-list.md`. Neither file was found in this checkout. Confirm the reported gaps against the current code and obtain the notes if available. Avoid inventing live readings where data is missing.

## How multiple contributors work together

1. Codex assigns an ID, base commit, file list and acceptance test. Each contributor reports their actual scope before editing. Codex maintains this queue so concurrent threads do not overwrite each other's notes.
2. Give each writable file one owner at a time. Use isolated worktrees for concurrent edits or serialize writes in the shared checkout. A second contributor can inspect the same file read-only. Coordinate interface changes before either side depends on them.
3. Codex owns integration, shared guidance files, package metadata, deployment and rollback. Display work can proceed under PFD, MFD and EICAS after confirming ownership. Coordinate changes to shared FD/FMA files with Codex. Test contributors work outside the simulator package.
4. Return a focused diff or commit with the task ID, files touched, observed cause, tests, assumptions and remaining live checks. Keep unrelated local changes intact. Avoid broad staging, resets, force pushes and parallel installs.
5. Integrate one behavior change per rollback commit on `Reworked-AP-Logic`. Separate file moves and cleanup from behavior changes. If a regression appears, identify the smallest responsible change, revert it in a new commit, regenerate metadata and verify the installed files.

### Handoff format

```text
Task / owner / status
Base commit / result commit / installed aircraft commit
Files owned and shared interfaces affected
Observed behavior / reproduction / expected behavior / evidence
Changes and preserved workarounds
Offline checks passed or failed / live checks pending or confirmed
Remaining risk / next action / rollback commit
```

## Architecture direction

The owner authorizes refactoring, cleanup, moves and file splits. Preserve every original comment alongside its logic. Start with the smallest change that improves a pilot-visible behavior or makes a regression reproducible.

- **Before changing a workaround**, read its history and comments, document the symptom it prevents and capture a comparison case. Prefer keeping it until evidence supports a replacement. Watch the TO/GA pitch helper above 900 fpm, the shared FD display, WT altitude slots and the shallow VNAV descent schedule.
- **Trace before extracting.** Map each input from XML or hardware to FMC, selector, native command, simulator feedback and display. Record units, indices and who can write each target. Consolidate duplicate writes only after checking event order and delayed feedback.
- **Refactor in stages.** First add tests for current behavior. Then isolate calculations such as target selection and capture boundaries from simulator reads. Keep existing entry points and external mappings. After moves, verify HTML script order, XML includes, global names, package paths and startup with the simulator's JavaScript runtime.
- **Protect frame rate and handling.** Reuse readings within one update when safe. Preserve externally mapped SimVars and events. Compare light and heavy loads, slow and fast updates and noisy inputs. Keep flight-model tuning independent of guidance fixes.
- **Use references responsibly.** Check the pilot's LATAM FCOM, especially Automatic Flight pp. 597–605 and 623–630, the [MSFS SDK](https://docs.flightsimulator.com/html/Introduction/Introduction.htm), installed Asobo templates and [Working Title sources](https://github.com/microsoft/msfs-avionics-mirror). Record the version and evidence for each adopted behavior. Check licenses and attribution before reusing code. Keep private manuals and proprietary aircraft assets out of Git.

## Verification and release

- **Offline** — Parse changed JS, XML and JSON. Exercise actual handlers with simulated inputs, including stale feedback, duplicate events, invalid values, repeated flights and AP disconnect. Check the output command count, FMA and final state. Preserve comments and run `git diff --check`. Earlier mock tests were run in memory and need a durable harness.
- **Package** — The existing `scripts/build_b77w-ge90.js` points at a root-level package. Confirm the active `all-in-one-pack` source before using it. Regenerate file sizes, dates and total size for every integrated change. Review version edits independently. Verify simulator shutdown, compare the installed baseline, preserve local differences and verify file hashes after deployment. Leave the Captain Sim base package untouched.
- **Pilot** — Record results against the installed commit. After the three priority checks, fly heading select/hold through north, V/S, ALT capture, LNAV, VNAV, approach and go-around. Repeat with light and heavy loads. Check a cold start, SimBrief import, fuel and payload in both unit systems, and a full gate-to-gate flight.
- **Promotion** — After pilot acceptance, merge the tested revision into `CS-1.4-Compatibility`. Run further compatibility and regression flights there. Promote to `main` only after the pilot approves. Keep the pre-AP backup intact.
