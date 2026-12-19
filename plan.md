# B77W development plan

**Version 0.9 · Reworked-AP-Logic · installed aircraft `bcf4732`**

Cycle 04 is installed. All 366 Community files verified. Await the [pilot flight](B77W-NEXT-SESSION.md) before promotion. Keep the pre-AP backup `codex/b77w-pre-ap-backup` at `d5a36a8` unchanged.

## Team and review workflow

The pilot distributes prompts and returns all reviews. Codex directs the work, owns shared logic, and integrates only after all assigned reviews arrive. Claude owns assigned cockpit display work. AntiGravity owns independent offline tests. Copilot in VS Code traces dependencies and references read-only. No active contributor assignments remain for Cycle 04.

Use [the research index](docs/b777-research-index.md) and [electrical signal notes](docs/b777-simvars.md). Local-only contributor reports are archived in `docs/local-handoffs/`. Superseded plans and original pilot reports remain in Git at `ea07a37`.

## Electrical integration and rollback

| Commit | Change |
| --- | --- |
| `0e7acfb` | Segmented tie and breaker symbols |
| `66f7259` | Electrical scenario matrix |
| `e45b349` | Bus continuity and isolation rendering |
| `f3ff86e` | Native switch and breaker samples |
| `417cd81` | Delayed charger feedback protection |
| `be7301a` | Per-side XFR/DC and invalid DRIVE readings |
| `03087da` | Primary feed routing and label spacing |
| `8409909` | Shared voltage samples |
| `bcf4732` | Package metadata |

The previous complete v0.9 build `3126575` is verified in MSFS LocalCache under `B77W-Backups/Cycle04-20261219-014534/3126575`. Keep the display, XML interface and package metadata together when deploying. Rebuild metadata after any selective revert.

## Next decisions

- Confirm left and right isolation, ground transfers, dual generators, charger response and the two-leg shutdown sequence in MSFS. Do not infer manual versus automatic isolation beyond the simulator signals.
- Review external FD timing, altitude-lock feedback type and TO/GA capture recovery against pilot evidence before tuning. Preserve the linked FD, IAS/Mach speed window, 900 fpm helper and throttle-rate changes.
- Remaining display work includes the ND trend vector, AIR landing altitude, pack and isolation valve inputs, backup power and load shedding. Defer broader modeling until the current wiring is flight-tested.

## Offline commands

```sh
node scripts/test-b77w-guidance.cjs --strict
node scripts/test-b77w-turnaround.cjs --strict
node scripts/test-b77w-package.cjs
node scripts/verify-b77w-package.cjs
node scripts/verify-b77w-package.cjs --installed "<installed B77W folder>" --revision bcf4732
```

## Where to look

All runtime paths below are relative to [the B77W package](all-in-one-pack/horizonsim-captainsim-b77w-ge90/).

- **Cockpit** — `SimObjects/Airplanes/CS_B777-300ER_GE115B/model/m773_305_interior.xml`, `ModelBehaviorDefs/RobSim/B777_Autopilot.xml` and `ModelBehaviorDefs/TeeVeeTemplate/B777_WT_templates.xml`. The detailed Captain Sim model has two animated FD nodes. The package shares one PFD material. Preserve indexed hardware controls.
- **Guidance** — `html_ui/Pages/B77W_HorizonSim/WT/Autopilot/`. Trace events in `B777RSNavModeSelector.js` and altitude control in `WT_VnavAutopilot.js`. Watch which code writes each slot. MCP altitude is slot 3 and WT uses slot 2 for guidance.
- **FMC and displays** — `html_ui/Pages/VCockpit/Instruments/Airliners/B77W/`. Check `FMC/Boeing777_FMC.js` for input routing and `FMC/B777_FMC_MainDisplay.js` for update timing. The similarly named `B777_FMCMainDisplay.js` is a separate file. Review `PFD/Boeing_FMA.js`, `PFD/AttitudeIndicator.js`, `MFD/` and `EICAS/Pages/` with the display lead.
- **Systems** — Trace the existing `HorizonSimBase.js` update loop and the aircraft's configuration before adding another writer. Recheck payload, fuel, ADIRU, electrical and hydraulic interactions during cold starts and turnarounds.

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

## Future features

**Auto Cruise — early draft, deferred until after fixes.** Explore optional automatic climb, cruise management and automatic descent. Scope, activation, pilot override and coordination with MCP and VNAV remain open. Revisit after the existing guidance and gate-to-gate issues are resolved and flight-tested. No implementation in version 0.9.

## Architecture direction

The owner authorizes refactoring, cleanup, moves and file splits. Preserve every original comment alongside its logic. Start with the smallest change that improves a pilot-visible behavior or makes a regression reproducible.

- **Before changing a workaround**, read its history and comments, document the symptom it prevents and capture a comparison case. Prefer keeping it until evidence supports a replacement. Watch the TO/GA pitch helper above 900 fpm, the shared FD display, WT altitude slots and the shallow VNAV descent schedule.
- **Trace before extracting.** Map each input from XML or hardware to FMC, selector, native command, simulator feedback and display. Record units, indices and who can write each target. Consolidate duplicate writes only after checking event order and delayed feedback.
- **Refactor in stages.** First add tests for current behavior. Then isolate calculations such as target selection and capture boundaries from simulator reads. Keep existing entry points and external mappings. After moves, verify HTML script order, XML includes, global names, package paths and startup with the simulator's JavaScript runtime.
- **Protect frame rate and handling.** Reuse readings within one update when safe. Preserve externally mapped SimVars and events. Compare light and heavy loads, slow and fast updates and noisy inputs. Keep flight-model tuning independent of guidance fixes.
- **Use references responsibly.** Check the pilot's LATAM FCOM, especially Automatic Flight pp. 597–605 and 623–630, the [MSFS SDK](https://docs.flightsimulator.com/html/Introduction/Introduction.htm), installed Asobo templates and [Working Title sources](https://github.com/microsoft/msfs-avionics-mirror). Record the version and evidence for each adopted behavior. Check licenses and attribution before reusing code. Keep private manuals and proprietary aircraft assets out of Git.

## Verification and release

- **Offline** — Parse changed JS, XML and JSON. Exercise actual handlers with simulated inputs, including stale feedback, duplicate events, invalid values, repeated flights and AP disconnect. Check the output command count, FMA and final state. Preserve comments and run `git diff --check`.
- **Package** — The existing `scripts/build_b77w-ge90.js` points at a root-level package. Confirm the active `all-in-one-pack` source before using it. Regenerate file sizes, dates and total size for every integrated change. Review version edits independently. Verify simulator shutdown, compare the installed baseline, preserve local differences and verify file hashes after deployment. Leave the Captain Sim base package untouched.
- **Pilot** — Record results against the installed commit. After the three priority checks, fly heading select/hold through north, V/S, ALT capture, LNAV, VNAV, approach and go-around. Repeat with light and heavy loads. Check a cold start, SimBrief import, fuel and payload in both unit systems, and a full gate-to-gate flight.
- **Promotion** — After pilot acceptance, merge the tested revision into `CS-1.4-Compatibility`. Run further compatibility and regression flights there. Promote to `main` only after the pilot approves. Keep the pre-AP backup intact.
