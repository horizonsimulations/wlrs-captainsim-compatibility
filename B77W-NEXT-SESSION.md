# B77W next session — Autopilot first

## Claude and Codex handoff — FD, ground FLCH and TO/GA changes installed

**Read [plan.md](plan.md) first for current assignments, rollback points and architecture permissions.** The pilot runs MSFS. The table preserves the original reports. All three changes await live confirmation on aircraft build `2649870`.

| Priority | Pilot observation | First check on resume |
| --- | --- | --- |
| 1. Flight directors | FD switches do not animate and the FD does not respond. The pilot suspects the two sides may need to be linked. | Compare AP-08 (`ff06484`) with its parent `cca95de`. Trace each click from `m773_305_interior.xml` and `B777_Autopilot.xml` through the indexed FD events, native state, animation and both PFDs. Check whether Captain Sim supports independent switching before deciding to link the sides. |
| 2. Ground FLCH | FLCH activates on the ground with the AP disengaged. The exact trigger is unknown. | Record FD and A/T state, FMA, native FLC state and MCP light before and after each input. Trace `handleFLCPressed`, `ensureFlightLevelChange`, the VNAV path and the 900 fpm TO/GA workaround in `handleTogaMode`. Preserve valid airborne FD-only guidance. |
| 3. TO/GA response | After pressing the throttle-mounted TO/GA switch, the pilot reports that it takes too long to go up. | Separate switch animation, event delivery, thrust-lever motion and engine N1 response. Compare `handleTogaChanged` and `activateThrustRefMode` before and after AP-12. Check the order of A/T arming, TO/GA and thrust commands. Check the later 80 kt HOLD transition separately. |

### Build and coordination

- Codex installed `2649870` and verified 366 files. It includes the display changes through `ce6d25e`, linked FD controls from `af463d1`, ground FLCH inhibition and faster TO/GA handling. Run `node scripts/test-b77w-guidance.cjs` before changing guidance. Confirm the installed revision before each test.
- Pre-AP and the installed CS 1.4 interior both used FD 1 for both switches. The new cockpit click toggles FD 1 from off and clears whichever channels are active from on. Both animations follow the same combined state as the shared PFD. The indexed inputs remain available for hardware. Test both switches and external inputs separately.
- Preserve original comments, external mappings and tested workarounds. Architecture changes, moves and splits are authorized under the coordination rules in [plan.md](plan.md).
- Start with a read-only comparison. Use `docs/b777-research-index.md`, the pilot's LATAM FCOM (`25610915.pdf`, Automatic Flight, PDF pp. 597–605 and 627–630) and the MSFS SDK. Document observations separately from suspected causes.

## Flight-test handoff

The earlier baseline had a good runway start, normal manual flight, good in-flight handling and working displays. Preserve those results. The latest AP findings are listed above.

The runway screenshot shows center and right hydraulic pressures near 3,000 PSI. The left reading is obscured. EICAS shows FUEL IN CENTER with about 1,600 kg in the center tank. Check the pump switches and FCOM advisory conditions before treating this as a fault.

Cold-and-dark startup, electrical transfers, APU battery charging, ADIRU alignment, SimBrief import and fueling still need live testing. Offline checks passed before installation.

## 1. Trace and reproduce the autopilot problem

- [ ] Trace MCP inputs through cockpit bindings, FMC and flight director logic to MSFS autopilot commands. Follow the resulting mode indications back to the PFD flight mode annunciator (FMA).
- [ ] Identify which code writes each target and mode. Check for duplicate commands, repeated toggles, unit mismatches and native MSFS logic overriding custom commands.
- [ ] Compare expected mode transitions against the LATAM 777 FCOM and event behavior against the official MSFS SDK. Check why existing workarounds were added before changing them.
- [ ] Reproduce the first failure with one mode at a time. Record flight phase, altitude, airspeed, selected targets, active and armed FMA modes, pilot input, expected response and actual response. Capture the MCP and PFD together if possible.
- [ ] Check AP engagement and disconnect, flight directors, heading select and hold, bank limits, V/S, FLCH, altitude capture and hold. Watch for oscillation, unexpected turns or pitch changes.

Fix the first confirmed fault in place. Repeat the same test and verify that disconnect returns control cleanly to the pilot before moving to coupled modes.

## 2. Check autothrottle and navigation

- [ ] Test speed and Mach selection, thrust transitions and interaction with pitch modes.
- [ ] Test LNAV interception, turns and waypoint sequencing.
- [ ] Test VNAV climb, cruise and descent, including altitude and speed restrictions.
- [ ] Verify armed and active FMA indications against aircraft behavior at each transition.

## 3. Check approach and landing

- [ ] Test APP arming, localizer and glideslope capture, and ILS tracking.
- [ ] Check autoland where supported, then test TO/GA and go-around transitions separately.

## 4. Run regression tests

- [ ] Repeat the runway start and manual handling checks with AP disconnected.
- [ ] Start cold and dark. Check battery and external power, APU start and charging, generator transfers, ADIRU alignment, engine starts and hydraulic pump operation.
- [ ] Compare SimBrief route, payload and block fuel with the FMC. Test manual fuel entry, KG/LBS conversion, START/STOP and tank distribution.
- [ ] Fly gate to gate through shutdown. Record unexpected warnings, runtime errors, freezes or performance changes.

## Project constraints

- Edit only the B77W project under `all-in-one-pack/horizonsim-captainsim-b77w-ge90` for aircraft changes.
- Keep every original comment with its logic when moving or splitting files. Keep structural changes separate from behavior fixes.
- Prioritize logic and stability. Leave the Captain Sim base installation untouched.
- The pilot runs live MSFS tests. Keep offline results separate from pilot-confirmed results and identify which build was tested.
