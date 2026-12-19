# B77W development plan

**Start here for Codex, Claude, AntiGravity, Grok Build 4.7 in Cursor and Copilot in VS Code.** Codex directs integration and architecture. The pilot runs MSFS and decides when a build is ready for promotion. The goal is a predictable flight from cold start to shutdown, with responsive controls, smooth guidance and displays that agree with the aircraft.

## Current build

| Item | State |
| --- | --- |
| Testing branch | `Reworked-AP-Logic` |
| Last verified Community install | Version `0.9` at `3126575`, 366 files verified, awaiting pilot test |
| Known good qualities to preserve | Earlier runway starts, manual handling and in-flight displays |
| Recent changes | AP-15 `52e7d2a`, AP-13 `c0525c5`, AP-14 `7ef92c8`, ELEC/INFO/STAT through `2aa701b`, landing guards `6da569e` |
| Protected reference | `codex/b77w-pre-ap-backup` at `d5a36a8`. Compare with `git diff` or `git show`. Never advance it. |
| Previous verified build | `b74f922` backed up under MSFS LocalCache in `B77W-Backups/Cycle03-20261219-011514/b74f922` |

Read [the flight-test handoff](B77W-NEXT-SESSION.md) and [research index](docs/b777-research-index.md). Run `git status -sb` and `git log -8 --oneline` before taking a task. Record the aircraft commit separately from later documentation commits.

## Cycle 04 — Electrical bus ties

**Team review open.** Start at `baeca34` plus this plan. The installed aircraft stays at `3126575` until integration. The pilot pastes the assignments into the apps and forwards their reports. Codex waits for Claude, AntiGravity and Copilot before implementing the shared logic. Grok is optional and never blocks the review. Do not repeat Cycle 03 assignments.

### Scope and evidence

Follow the electrical path through cold start, external power, APU, engine start, loss of a source, approach, gate transfer and shutdown. Distinguish an AUTO selection, an actual connection, an energized bus and an isolation warning. A powered main bus alone cannot establish tie continuity. A normal open breaker in AUTO alone does not establish a fault.

- The B77W `systems.cfg` names bus 1 AC_BUS_TIE, 4 L_MAIN_BUS and 5 R_MAIN_BUS. Secondary external power connects to 4 and primary to 5. The APU generator feeds 1. Preserve the bus 7 charger interlock and the 26 V qualification.
- In `m773_305_interior.xml` inspect the two Asobo switch instances near 1807 and the 1 Hz connection samples near 1870. Preserve both existing `XMLVAR_BusLeftToMain_Connected` and `XMLVAR_BusRightToMain_Connected` mappings. A default zero before the first update is ambiguous.
- Compare LATAM FCOM 6.10.6–7 and 6.20 with the installed Asobo template and [MSFS 2020 electrical variables](https://docs.flightsimulator.com/html/Programming_Tools/SimVars/Aircraft_SimVars/Aircraft_Electrics_Variables.htm). Confirm each pair of bus indices. Avoid shared lookup-index writes from display code.
- The current ELEC page combines a source-count rule with main voltage. Its single horizontal stroke also spans both breakers. Check both logic and geometry before calling the indication fixed.

### Parallel assignments

Only edit the assigned paths. Claude and AntiGravity may work concurrently on disjoint files with no Git writes. Read other inputs from the baseline if another contributor is editing them. Preserve comments, tested workarounds, original control mappings and all unrelated local changes. No staging, commits, pushes, package generation, installs or simulator launches by contributors. No CLI delegation. Return the full report in chat with task ID, actual HEAD, evidence, paths, changes, tests, uncertainties and live checks. Flag scope conflicts instead of editing another owner's file.

| ID | Owner | Deliverable |
| --- | --- | --- |
| ELEC-02A | Claude Pro | Only B77W EICAS/Pages/`B777_LowerEICAS_ELEC.html` and matching `.css`. Split the tie line at the two breakers and add independent amber ISLN indications. Keep existing IDs, colors and page layout. Check clipping, overlap and CSS overrides. |
| TEST-04 | AntiGravity | Only `scripts/test-b77w-turnaround.cjs`. Exercise the shipped ELEC handlers using independent input states, including an isolated powered main. Keep existing tests. Provide a strict invocation and baseline failures. |
| REF-03 | Copilot in VS Code | Read-only. Trace both switches through installed templates, aircraft configuration, XML sampling, cockpit lights and charger. Compare normal automatic separation and genuine isolation. Provide a source and switch matrix with evidence and unknowns. |
| MAP-03 | Grok Build 4.7 | Optional read-only lookup of bus assignments in B77W systems.cfg. Four lines maximum. Skip if rate-limited. |
| ELEC-02B | Codex | After reports, reconcile the evidence. Own `B777_LowerEICAS_ELEC.js`, XML sampling if required, and any justified system correction. Keep display rendering passive. Separate simulation changes from display changes. |
| INT-04 | Codex | Review comments and diffs, run all tests, regenerate metadata, commit by behavior, push only Reworked-AP-Logic, back up and verify Community with MSFS closed. Record the installed hash and pilot checks. |

### Interface for parallel work

Keep `tieBus` for the center section. Use `leftTieArm` and `rightTieArm` for the outer horizontal segments. Preserve `leftTieDrop`, `rightTieDrop`, `leftBTB` and `rightBTB`. Use class `On` for an energized segment or conducting breaker, never for an open path across a breaker. Add `leftIsln` and `rightIsln` with class `Isolated` to reveal amber text, hidden by default. Do not change the external source IDs. New indications stay inert until Codex connects the logic.

TEST-04 should supply existing bus connection LVars and native voltages, with fixture inputs for first-sample validity and faults isolated in one helper until REF-03 settles their representation. Assert independent observable outputs. Do not replicate the intended controller in tests. Keep unresolved automatic source-priority cases diagnostic until reviewed.

### Acceptance flight and offline cases

1. Cold start and battery only. No spurious ISLN during initialization. Test loss and restoration of display power.
2. Secondary only, primary only, both, APU only and source transfers. Check source boxes separately from continuity and bus power. Verify the APU battery charger cannot bridge the two feeds.
3. Exercise AUTO/AUTO, left isolated, right isolated and both isolated. Include a powered but isolated main, a dead opposite main and normal AUTO separation with independent sources. No green connection across an open breaker. No false amber merely because both generators are running.
4. Repeat with one engine generator, both, one lost and then restored. Check measured main voltages and overhead lights against ELEC. Record any difference between the native wiring and FCOM source priority.
5. Return to gate power, shut down, then repeat on a second leg. Verify no stale indications or repeated toggle events. Live tests belong to the pilot.

## Cycle 03 — Guidance stability and display consistency

**Reviews received. Implementation complete through `a9cc14d`. Live acceptance pending.** Claude, AntiGravity and Copilot returned their findings. Grok was skipped. The reviewed baseline was `9378899`. The assignments below are historical. Keep changes on `Reworked-AP-Logic` until the pilot approves promotion.

### Cycle 03 pilot flight

**DISP-04 follow-up** — Choose airports at different elevations. Check that partial route entry does not freeze the CDU. The PFD bar and crosshatching should use the departure reference first and the active arrival runway on final, steady over uneven terrain. Verify MOD changes do not affect the tape before EXEC and a diversion clears the previous runway selection. Check that radio altitude and minimums still respond to terrain.

The FMC approximates the changeover using direct distance from departure and half the direct airport distance, capped at 400 NM. It selects the destination on approach. Without a selected runway it uses the first valid runway elevation as an airport estimate. Without elevation data it hides both markings. The AIR pressurization target remains separate. The shared source selector `L:B777_LANDING_REFERENCE_SOURCE` uses 0 for unavailable, 1 for origin and 2 for destination.

Use a familiar short route with a runway departure, a level-off, an arrival and an ILS. Start at a gate with the engines off. Record the installed revision, airport, weight and input hardware. For unexpected behavior save about ten seconds either side of the event showing MCP, PFD, FMA and engines.

1. **Power up** — Battery, primary and secondary external power separately if available, then APU. Check SEC on the left and PRI on the right. Match AVAIL and ON to overhead switches. Check STAT, AIR, ELEC and HYD after source transfers.
2. **Prepare** — Align the ADIRU, import SimBrief, cross-check route, departure, payload, fuel, performance and takeoff speeds. Check linked FD switches and bars. Confirm arming LNAV/VNAV survives a ground FLCH press.
3. **Start and taxi** — Start each engine and remove ground/APU power as applicable. Compare left, center and right pressures on INFO, HYD and STAT. Check generator lines and the absence of spurious active FLCH.
4. **Take off** — Observe TO/GA response, HOLD near 80 kt and FD guidance after rotation. Engage AP when appropriate. Verify handoff to climb guidance and preserve the pilot's speed window.
5. **Level off** — Test normal capture first. On a separate departure with TO still active, raise the selected altitude from 5,000 to 10,000 ft during capture. Check for renewed climb, correct FMA and no repeated TO/GA. Test PTCH breakout and ALT HOLD selection. Repeat a capture in descent.
6. **Cruise and arrival** — Check IAS/Mach changes, LNAV turns, VNAV constraints, FLCH descent, localizer and glide slope capture. On a separate go-around repeat the raised-altitude test. Confirm thrust remains available and no old touchdown command fires.
7. **Land and secure** — Compare an A/T approach with manual thrust on a second run. Verify no forced idle with A/T disarmed, reverse available after touchdown, normal taxi thrust and no FLCH reactivation. Transfer to gate power, shut down engines, check pressure decay and source changes, then secure the aircraft. Re-power briefly to check for stale modes and page state.

Exercise `node scripts/test-b77w-guidance.cjs --strict` and `node scripts/test-b77w-turnaround.cjs` offline. The latter drives display handlers with simulated inputs. It cannot validate aircraft physics, power wiring or the rendered cockpit.

The TO/GA breakout behavior is a simulator design choice pending pilot feedback. An upward target inside the capture range stays on the taper. A higher target outside it uses FLCH. A target at or below current altitude selects present altitude hold. The available manual text did not establish those exact transitions. Keep physical bus-tie isolation, the PFD landing elevation source and external FD timing open for further review.

### Review checkpoint

- Required reports in chat via the pilot — Claude (ELEC-01 and HYD-01), AntiGravity (TEST-03), Copilot (REF-02 and DISP-04). Grok (MAP-02) is optional. If unavailable, the pilot can mark it skipped. Return full findings in chat, including failed checks and unresolved items. No report files.
- In the shared checkout, run Claude and AntiGravity one at a time. Copilot and Grok can review concurrently against the baseline. Only the two assigned writers may edit their listed files. Leave changes unstaged for review. No Git writes, package generation, Community updates or simulator launches this round.
- Preserve every original comment, tested workaround, hardware mapping and the local manifest override. No flight model, wiring, XML, shared guidance, styling or unrelated cleanup edits. If a fix needs wider scope, report the evidence and defer that part.
- Codex waits for the pilot to send all participating reviews before starting its assignments. Reconcile the reports and actual diffs together before any integration. No partial deployment. The pilot handles live testing.

### Team assignments

**Claude — ELEC-01 and HYD-01**

- Edit only `B777_LowerEICAS_ELEC.js` and `B777_LowerEICAS_INFO.js` under the B77W EICAS/Pages directory. Keep the two diffs independent. For ELEC, trace the switch template and systems.cfg first. Interior nodes ending 01 and 02 pass IDs 2 and 1 respectively. Check both external sources independently for AVAIL, ON and bus feeds. Align generator and distribution indications with actual power and breaker evidence. Preserve unsupported tie behavior pending evidence.
- For INFO MAINT, match HYD and STAT pressure sources, side order and units. Distinguish zero from unavailable. Check thresholds against each indication's purpose before changing colors. Exercise each external source alone, both, neither, disconnected and unpowered generators, transitions, asymmetric pressures, invalid inputs and page re-entry. Run syntax checks and focused offline tests of shipped code. Report actual results and live gaps for each task.

**AntiGravity — TEST-03**

- Edit only [scripts/test-b77w-guidance.cjs](scripts/test-b77w-guidance.cjs). Run it before and after. Retain existing suites and classifications. Exercise actual update loops for interrupted TO/GA capture above and below the helper threshold, repeated MCP changes, PTCH return, first-cycle ALT HOLD indication, stale capture data and transient non-finite inputs followed by valid feedback without disconnect. Include delayed feedback, AP and FD-only cases and IAS/Mach retention.
- Separate known baseline failures from passing assertions. Provide an opt-in strict run that fails on reproduced defects and reports each ID, state and command count. Keep unexpected regressions fatal in normal runs. Avoid requiring a specific TO/GA fallback until REF-02 is reviewed. Codex will promote corrected cases to mandatory regressions.

**Copilot in VS Code — REF-02 and DISP-04, read-only**

- Trace interrupted TO and GA capture from the LATAM FCOM and current code. Separate MCP changes from VNAV constraint changes. Identify supported pitch, thrust, FMA and speed behavior, native FLC interaction and unanswered questions. Cite manual pages, file lines and confidence. Explicitly flag inaccessible references.
- Trace available destination and selected runway elevations to the PFD landing bar and AIR LDG ALT. Check units, datum, stale data, diversions, missed approaches and missing runway cases. Recommend a source and fallback for each consumer. Return both reports directly in chat.

**Grok Build 4.7 in Cursor — MAP-02, optional**

- Skip onboarding, Git and tests. Read only lines 1751–1761 of `m773_305_interior.xml`. Report each external power switch label, node suffix and template ID with line numbers. Limit to four chat lines. No inference about wiring.

### Codex after the review checkpoint

1. **AP-13** — Review REF-02 before selecting TO/GA recovery. Resolve interrupted capture and retire stale capture state after using it. Preserve the airborne helper, ground guards, linked FD, WT slots and pilot IAS/Mach edits.
2. **AP-14** — Correct ALT HOLD indications during capture entry and PTCH recovery. Verify normal ALT selection and capture completion. **AP-15** — Retry basic guidance after transient invalid input without duplicate commands. Keep altitude-lock coercion and external FD timing changes pending live evidence.
3. **DISP-03** — Wire `showNextStatusPage()` in `B777_EICAS.js`. Test one page, seven synthetic messages, blank after last page, re-entry and unchanged behavior on other pages. Review ELEC and INFO diffs separately. Defer ND trend vector, broader pneumatic changes and landing-bar implementation.
4. Run guidance and package checks, review comments and preserve rollback boundaries with one local commit per behavior on `Reworked-AP-Logic`. Keep packaging, push and installation behind the review checkpoint. Verify the local version override independently. The pilot tests the installed build.

### Cycle 02 baseline and package verification

- TEST-01/02 (`2ea1bd9`, `8e48f30`) reproduced six code defects, three live-check items and two behaviors to preserve. Keep the FLCH speed workaround and altitude convergence taper.
- STAT, AIR, display cleanup and amber changes (`9a668d2`, `6cb7a2a`, `bc20472`, `9378899`) await integration. MAP-01 confirmed source 2 is ignored on ELEC. REF-01 found a valid FMC load order. Preserve inherited dependencies pending runtime evidence.
- At `9378899`, PKG-01 reported 19 size mismatches and a manifest total mismatch. Refresh metadata only after integration. FD-01, FLCH-01 and TOGA-01 remain installed at `2649870` awaiting pilot tests.

- Run the [read-only verifier](scripts/verify-b77w-package.cjs) from the repository root with Node.js 18 or newer. The second command takes the installed mod folder itself. Replace the example path and use the aircraft commit actually deployed.

```sh
node scripts/verify-b77w-package.cjs
node scripts/verify-b77w-package.cjs --installed "C:/path/to/Community/horizonsim-captainsim-b77w-ge90" --revision 2649870
node scripts/test-b77w-package.cjs
```

- Workspace mode checks the all-in-one package against its layout and manifest. The local version override is informational. Installed mode checks the installation independently against the named Git tree, including both metadata files. Text may match after CRLF normalization. Binary content and layout byte sizes must match exactly. Dates are checked for positive integer values, not compared with checkout timestamps.
- Exit 0 means verified, 1 means discrepancies and 2 means invalid arguments or unreadable input. The [fixture tests](scripts/test-b77w-package.cjs) use an isolated temporary repository.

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

- **Offline** — Parse changed JS, XML and JSON. Exercise actual handlers with simulated inputs, including stale feedback, duplicate events, invalid values, repeated flights and AP disconnect. Check the output command count, FMA and final state. Preserve comments and run `git diff --check`. Earlier mock tests were run in memory and need a durable harness.
- **Package** — The existing `scripts/build_b77w-ge90.js` points at a root-level package. Confirm the active `all-in-one-pack` source before using it. Regenerate file sizes, dates and total size for every integrated change. Review version edits independently. Verify simulator shutdown, compare the installed baseline, preserve local differences and verify file hashes after deployment. Leave the Captain Sim base package untouched.
- **Pilot** — Record results against the installed commit. After the three priority checks, fly heading select/hold through north, V/S, ALT capture, LNAV, VNAV, approach and go-around. Repeat with light and heavy loads. Check a cold start, SimBrief import, fuel and payload in both unit systems, and a full gate-to-gate flight.
- **Promotion** — After pilot acceptance, merge the tested revision into `CS-1.4-Compatibility`. Run further compatibility and regression flights there. Promote to `main` only after the pilot approves. Keep the pre-AP backup intact.
