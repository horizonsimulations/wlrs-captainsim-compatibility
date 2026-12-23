# B77W development plan

**Version 0.9.15 beta · Reworked-AP-Logic · aircraft baseline `2f3b4b6`**

## P0 · Approach recovery · G/S capture first

**Beta verification.** APP-01 through APP-03 are in testing. Recheck RW22R divergence with green G/S and 5,000 ft selected using [the checklist](B77W-BETA-TEST.md). Verify sustained ILS G/S tracking before TOD-01, further climb tuning or autoland work. Keep the existing cockpit events, original comments and tested workarounds. Use separate rollback commits. Leave local throttle duration and VOR/ADF edits intact.

**Pilot evidence** — RW09L, MCP 2,000 ft. One capture shows LOC and VNAV SPD active with G/S white, about 1,780 ft RA and 7.4 DME. Another shows LOC and VNAV SPD with FLARE white at about 1,070 ft RA. Neither shows active G/S. The images do not establish the receiver in use, the intercept direction or the precise instant of crossing. The reported VNAV ALT overshoot needs a separate replay from VNAV SPD.

### APP-01 · G/S capture and tracking · first rollback commit

1. Reproduce the failure from actual APP/LOC button events through `Boeing777_FMC.js`, `LNavDirector.js`, `LocDirector.js`, `B777RSNavModeSelector.js`, `WT_VnavAutopilot.js` and `Boeing_FMA.js`. Record source index, ILS ident/frequency, localizer and glide-slope validity, angular error, GSI, approach arm, lateral/vertical states, native APR/GS feedback, pitch command and FMA on transitions. Replay the reported RW09L case with FMS selected.
2. Resolve one verified ILS source for tuning, LOC, G/S and the PFD. The localizer director forces receiver 3 and the selector reads its course. Vertical validity falls back to 1 in FMS, while capture and tracking can read index 0. The PFD independently uses the best ILS beacon. Verify the Captain Sim receiver-3 workaround before changing it. Invalidate stale data on retune. Never combine two receivers.
3. Separate APP intent, valid G/S arm, capture and tracking. LOC-only must stay lateral. Allow APP before LOC and after LOC capture. Require valid matching signals and captured LOC before G/S activation. `canGlideslopeActivate()` rejects exactly centered GSI. Accept valid zero, reject invalid or missing samples, and test skipped crossings with direction and closure checks. Compare angular errors in degrees, never raw needle counts against a degree threshold.
4. Remove the conflict in `WT_VnavAutopilot.update()` around lines 308–322 and 412–442. The early GS_ACTIVE return bypasses signal revalidation and `followGlideslope()`. It can keep requesting APR when native capture lags or skip the selector transition when native GS is already active. Pick one pitch controller per update. Preserve native APR where reliable, verify capture feedback, suppress competing VNAV PATH, FLC, V/S and altitude writes during valid tracking, and define a tested loss/reversion path. Retain A/T speed control and never force a descent to chase a missing beam.
5. Drive white G/S from actual armed state and green G/S from confirmed guidance. `Boeing_FMA.js` currently derives white G/S from APP and can replace it with FLARE from approach phase, A/P and height alone. Require valid approach guidance and applicable landing prerequisites. Keep autoland work separate.

**Release checks** — Intercept from below at a controlled approach speed, first level in ALT and then in VNAV. Repeat APP-first and LOC-first, FMS and each verified receiver, exact center, delayed feedback, loss, retune, no G/S, LOC-only, RNAV G/P and re-approach. Require one transition to green LOC and G/S, a stable descent following the signal with no competing pitch writes, and no FLARE while VNAV SPD is active. Check command direction and decreasing deviation across multiple updates. Retest the pilot's higher-speed case separately. A green label alone cannot pass.

### APP-02 · Escape LOC on go-around · second rollback commit

- Exercise TO/GA from LOC with G/S armed, during capture and while tracking. `cancelApproachMode()` requires RNAV and ILS simultaneously. `handleTogaChanged()` clears lamps but does not perform the native LOC/APR release used by the disconnect logic. Audit pending LOC/GS events and the director states as well as native holds.
- Give GA precedence in the same update. Clear incompatible approach commands once, reject late recapture until a new deliberate approach selection, retain valid FD/AP and missed-approach guidance, and test subsequent heading/LNAV selection at eligible heights. Verify single press, delayed native acknowledgement, new MCP clearance and a second approach.

### APP-03 · VNAV selected-altitude overshoot · third rollback commit

- Trace selected slot 3, managed constraints, native guard, target changes, and every pitch/VS writer through `altCapArm()`, `observeConstraints()` and `wtAltituteManager()`. Check stale managed targets and the continuous PATH capture bypass. Establish which altitude legally limits the current VNAV segment before further tuning the curve.
- Test climbs and descents in VNAV SPD, PATH and ALT, both constraint orders, a moved MCP target, delayed feedback and altitude crossing between samples. Require stable capture of the limiting level with no repeated mode switching. With G/S tracking, setting a higher missed-approach altitude must not pull the aircraft off the beam. Repeat GA level-off separately.

### References and review

- LATAM B777 FCOM `25610915.pdf`, 4.20.14–4.20.19, PDF pp. 632–637. Follow Boeing LOC-before-G/S capture and GA mode rules. Use WT for software design.
- [Working Title legacy packages](https://github.com/Working-Title-MSFS-Mods/fspackages) were archived in 2024. Compare [current APGSDirector](https://github.com/microsoft/msfs-avionics-mirror/blob/main/src/sdk/autopilot/directors/APGSDirector.ts), [Autopilot](https://github.com/microsoft/msfs-avionics-mirror/blob/main/src/sdk/autopilot/Autopilot.ts), [Garmin approach state handling](https://github.com/microsoft/msfs-avionics-mirror/blob/main/src/garminsdk/autopilot/GarminAutopilot.ts) and [APAltCapDirector](https://github.com/microsoft/msfs-avionics-mirror/blob/main/src/sdk/autopilot/directors/APAltCapDirector.ts). WT validates the signal separately, defaults to active LOC and absolute angular error at most 0.1° for activation, and deactivates PATH on G/S capture. Treat this threshold as a comparison point pending B77W testing.
- [MSFS 2020 radio SimVars](https://docs.flightsimulator.com/html/Programming_Tools/SimVars/Aircraft_SimVars/Aircraft_RadioNavigation_Variables.htm) distinguish NAV GLIDE SLOPE ERROR in degrees from NAV GSI in needle units.
- Codex owns integration. Copilot can trace receivers and native events. AntiGravity can build the capture replay and failure cases. Pilot verifies in MSFS. Require the GA escape and altitude regression checks before declaring the approach stable.

## P1 · TOD-01 · Reliable pause before top of descent

**Next feature priority, ahead of Auto Cruise. Research complete, implementation pending.** Keep the existing MISC switch and the pilot's saved preference. A pause must leave the flight plan, MCP, A/T, VNAV and flight phase alone.

### What runs today

- `B777_FMC_Misc.js` uses 2L for `PAUSE_AT_TD` and 2R for UNPAUSE. The restart message belongs to FP SYNC. Check that it clears when changing the pause option.
- `B777_FMC_MainDisplay.js` updates `SaltyModules`. In `fpm/wtsdk.js`, `PauseAtTD` fires only when airborne and strictly between 2 and 5 NM remaining. A sample jump from 5.2 to 1.9 NM misses it. The package sets `L:B777_ALREADY_PAUSED` but has no reset writer for a second flight.
- `WT_BaseVnav.js` publishes `L:WT_CJ4_TOD_REMAINING` in NM for both computed and advisory descent. Zero can mean missing or passed. The FMC also uses this value for its descent transition below 1 NM. Keep the pause controller read-only on these signals.

### Developer references

- Horizon 787-9 local source, `MFD789.GE.js` lines 188026–188155, `HsPauseAtTodSystem`. It polls once per second, converts WT metres to NM, persists a 5/10/15/20 NM selection and suppresses repeats by T/D leg index. The B77W already supplies NM. A route edit can renumber legs, so keep the fired state for the entire flight.
- [FlyByWire flyPadOS](https://docs.flybywiresim.com/aircraft/common/flypados3/) defaults to 10 NM, shows standby and armed states, and provides a resume prompt. Leave its separate A/P disconnect protection out of this task.
- [MSFS 2020 event reference](https://docs.flightsimulator.com/html/Programming_Tools/Event_IDs/Miscellaneous_Events.htm) documents explicit `PAUSE_ON` and `PAUSE_OFF`. Retain those commands and avoid a toggle that could resume a manual pause.

### Proposed implementation and acceptance

1. **Codex** — Extend the existing controller. Default OFF for new users. Propose 10 NM lead with 5, 10, 15 and 20 NM choices. Show the lead and OFF, STANDBY, ARMED or PAUSED on MISC. Apply changes immediately. Keep a manual resume option accessible during pause.
2. **Copilot** — Trace the active plan, cruise phase, advisory validity, pause feedback and turnaround hooks. Require airborne cruise, an active destination and a fresh positive finite distance. Invalidate stale samples during route changes. Confirm advisory T/D against PROG and ND before allowing it to arm.
3. **Codex** — Once armed, fire once at or inside the threshold, including skipped samples. Handle enabling inside the lead explicitly with a confirmation. Record the pause before sending the command, handle command failure and suppress repeats after resume, route edits or a CDU reload. Never auto-resume. Reset the fired state on a confirmed new ground departure via `commitGroundDeparture()`. Preserve the preference across flights.
4. **AntiGravity** — Test exact boundaries, accelerated cruise, invalid and stale distances, voluntary early descent, route edits, manual pause, duplicate updates, reload, resume and a second flight without restarting MSFS. Assert no extra pause or flight-control commands.
5. **Pilot** — At normal and accelerated sim rates compare the pause point against PROG/ND. Verify an accessible resume method, uninterrupted guidance after resume and one fresh pause on the return flight. Record any difference between the predicted and observed trigger distance.

## Cycle 06B.2 GE90 and FMC

- ecd0025 replaces the local thrust multiplier dip at 23% corrected N1 and Mach 0.22 with 0.04228, interpolated between the original 20% and 25% rows. This is a simulator estimate pending flight tests.
- 01fe75b sets the required legacy fuel_flow_gain to zero per the [MSFS 2020 SDK](https://docs.flightsimulator.com/html/Content_Configuration/SimObjects/Aircraft_SimO/engines_cfg.htm). It has no documented spool effect. Retain starter_N1_rate 16, normal spool settings, PID and fuel_flow_scalar 0.633 pending measured starts, TO/GA and cruise burn.
- da879f3 uses two engine flows for FMC predictions, corrects POS FUEL units and prevents the zero-distance padding loop. f6f7e13 checks GE90 table interpolation and response. AntiGravity found a pre-existing Mach table crossover at throttle 0.35 and inverse pressure ratio 7.572. The test tracks those exact values separately from new crossings.
- All ten offline suites passed. The response checks use bounded interpolation and cannot establish actual simulator timing or burn. Verified all 366 files in Community and the v0.9.5 backup under MSFS LocalCache at `B77W-Backups/Cycle06B2-20261221-102656/c631ac8`. See the [pilot checks](B77W-NEXT-SESSION.md).

## Cycle 06B.1 configuration fixes

- b427dfc removes an empty Flaps 25 speed-factor entry. All five speed and factor pairs are unchanged.
- b4a5d6e restores the 90% N1 oil-pressure breakpoint using the [MSFS SDK table example](https://docs.flightsimulator.com/html/Content_Configuration/SimObjects/Aircraft_SimO/engines_cfg.htm). This point still needs an in-sim check.
- 06b2871 adds AntiGravity checks. The two defects triggered four failures on v0.9.4. All seven offline suites now pass. The 17 configuration observations need review before tuning.
- Verified all 366 files for Community and the v0.9.4 rollback copy in MSFS LocalCache under `B77W-Backups/Cycle06B1-20261221-101023/02d6c18`. See the [pilot checklist](B77W-NEXT-SESSION.md).

After pilot feedback, review engine calibration before investigating inertia, flap aerodynamics and handling in 06B.3. Keep tested workarounds and compare one change at a time.

## Cycle 06A performance checks

The v0.9.4 installation and its rollback copy both passed verification against Git, 366 files each. The v0.9.3 backup is in MSFS LocalCache under `B77W-Backups/Cycle06A-20261221-094835/23babc1`. All six offline suites passed, including the AntiGravity performance tests. Live checks are pending in [the pilot checklist](B77W-NEXT-SESSION.md).

- cbb220b and c07ec31 correct trim interpolation and refresh CG after payload shifts. Retain the tested +6 offset until flight data supports a change.
- 1f31853 derives VREF from LATAM PI.10.20 examples (PDF page 354) by subtracting the 10 kt additive. The 160 to 360 t table also supplies maneuver speeds. Its upper end does not change landing weight limits.
- c1e09c9 smooths the PFD low speed estimate during slat travel. 8dbb9bb aligns the CDU and managed climb transition with clean maneuver speed and flap limits.
- c6af9e4 adds offline coverage. Keep the flight model and engine tables unchanged until the pilot reports rotation, retraction and approach behavior.

## Cockpit retest for 0.9.3

Verified Community against 23babc1. Rollback copy under MSFS LocalCache in B77W-Backups/Cycle05-20261221-000616/18d0a9d. All five offline suites passed. No live flight yet.

- Ground validation and takeoff references are in 0db7de9 and 68bc5e7. VNAV uses AGL if the 100 kt barometric reference is missing.
- MCP power and bearing switches are in 8c81ee4. The shared F/D uses circuit 21. PFD self-test completion is separate.
- GEAR 305330c approximates door transit from leg positions. Brake temperatures and tire pressures remain placeholders.
- CHKL c0fc150 covers normal checklists. Verify screen hit testing in the CS model. Non-normal procedures and global resets remain unavailable.
- ELEC 67e294f shows utility feed availability via main buses. Independent load shedding and backup generation remain unmodeled. Capture the duration of any high charging transient.

## Live testing after Cycle 05A

The pilot reported a stuck SimBrief request and unresponsive second keypad. SB-01 and CDU-01 are installed for retest. Both keypads feed the same gauge. The verified 0.9.1 backup is in MSFS LocalCache under `B77W-Backups/CDUHotfix-20261220-230219/92c5a32`.

- Verify the cold-and-dark A/P legend separately from AP master state. Check mechanical F/D switch movement, electrical availability and PFD indications independently.
- Check ground TO/GA roll and pitch, ALT within 20 ft, LNAV without an active route and VNAV with incomplete performance. LATAM FCOM PDF pp. 597–605, 629–630. Keep shared FD behavior until tested.
- Trace VOR/OFF/ADF selector positions against ND indications. Inspect GEAR hatching and clipping, ELEC backup paths and current readings, and CHKL click routing through the model and gauge.

Cycle 05A is installed. All 366 Community files verified. Await the [pilot flight](B77W-NEXT-SESSION.md) before promotion. Keep the pre-AP backup `codex/b77w-pre-ap-backup` at `d5a36a8` unchanged.

## Team and review workflow

The pilot distributes prompts in chat and returns all reviews. Codex directs the work and owns shared logic. Claude reviews aircraft behavior and displays. AntiGravity owns independent offline tests. Copilot in VS Code traces dependencies read-only.

Use [the research index](docs/b777-research-index.md) and [electrical signal notes](docs/b777-simvars.md). Local-only contributor reports are archived in `docs/local-handoffs/`. Superseded plans and original pilot reports remain in Git at `ea07a37`.

## Cycle 05 — FMC reliability from departure through turnaround

**Cycle 05A installed. Pilot validation pending.** Codex handled PERF-01 while Claude was on standby. The pilot returned AntiGravity TEST-05 and Copilot REF-04. The shared review baseline was `c4f7ae9`. The verified v0.9 backup is in MSFS LocalCache under `B77W-Backups/Cycle05A-20261220-213924/bcf4732`.

| Commit | Scope |
| --- | --- |
| a648534 | TEST-05A departure tests and 432-case speed sweep |
| 460f134 | FMC-11 finite thrust limits and late V2 recovery |
| 2d7065e | FMC-12 missing departure inputs |
| 84803f2 | FMC-13 takeoff speed ordering and manual selection |
| 389d3af | FMC-14 managed thrust reduction and EICAS threshold |
| 8bf564f | FMC-15 departure heights and TAKEOFF REF redraw |
| f319fe2 | FMC-16 new ground departure and SimBrief MOD/EXEC |
| 276baba | FMC-17 step climb and VNAV page flags |
| 610b017 | FMC-18 position reports, transition altitude and destination |
| 8a376f9 | FMC-19 invalidate obsolete ground speeds and protect active data |
| accc457 | FMC-20 active-plan compatibility |
| 92c5a32 | PKG-04 aircraft v0.9.1 |

**Offline results** — 47 departure controls passed, three live observations remain, 25 guidance and nine electrical checks passed. Package tests and Community verification passed. The performance sweep returned 314 complete sets and withheld V1 in 118 combinations where the inherited curve exceeded VR. These checks establish ordering only. The speed and thrust tables remain uncalibrated.

**Cycle 05B after pilot feedback** — Check non-VNAV thrust reduction, selected speed and Mach behavior through the 900 fpm helper and delayed altitude feedback. Review performance data, derate restoration, assumed temperature, the departure reference at 100 kt and the relationship between N1 and throttle position. Preserve linked FD, 80 kt HOLD, native FLCH recovery and external controls.

## Cycle 04 electrical integration and rollback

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
node scripts/test-b77w-departure.cjs --strict
node scripts/test-b77w-guidance.cjs --strict
node scripts/test-b77w-turnaround.cjs --strict
node scripts/test-b77w-package.cjs
node scripts/verify-b77w-package.cjs
node scripts/verify-b77w-package.cjs --installed "<installed B77W folder>" --revision 92c5a32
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
