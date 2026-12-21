# B77W v0.9.6 pilot checklist

Community build `4682b45` on `Reworked-AP-Logic`. Live checks are pending. See [plan.md](plan.md) for ownership, known limitations and rollback.

## Cycle 06B.2 simulator checks

1. Record airport, outside temperature, aircraft weight, packs and anti-ice. Time each engine from fuel RUN to stable idle. Note N1, N2 and fuel flow with units.
2. During normal takeoff, record starting N1, selected thrust limit, time from TO/GA to target N1 and any overshoot. A short video showing the levers and EICAS helps separate command delay from spool time.
3. At steady cruise, record flight level, Mach, gross weight, temperature, both fuel flows and total fuel. Repeat after ten minutes at 1x with the APU off. Compare the total fuel decrease to one sixth of the average combined hourly flow in matching units.
4. Check PROGRESS and POS REPORT in KG and LB. POS FUEL should follow the selected units. PROGRESS uses current groundspeed and engine flow, so its estimate can change during climb and descent. Check the CDU still responds as distance reaches zero.
5. On descent or approach, note any surge near Mach 0.22 at low power. If practical, save a short clip showing Mach, IAS, N1 and thrust mode. The table uses corrected N1, so the displayed value can differ.

## Cycle 06B.1 simulator checks

1. From cold and dark, compare both engines' oil pressure through start, idle, takeoff thrust and shutdown. Record N1 and pressure for any jumps, frozen readings or unexpected alerts.
2. During a normal approach, select Flaps 20, 25 and 30 in sequence below the respective placard speeds. Check that the indication settles at 25 before moving on. Note IAS, pitch, thrust and any unexpected movement.
3. If comparing with v0.9.4, match aircraft weight, CG, weather and speed. Record any change in handling. No thrust or aerodynamic coefficients were adjusted.

## Cycle 06A pilot checks

1. On the ground, record gross weight, CG, flap setting and suggested trim. Shift payload forward or aft at the same total weight. Allow a refresh cycle and check that CG and trim update without clearing the V speeds. Set trim manually.
2. At rotation, note pitch response and any sustained control pressure. During flap retraction, watch the PFD low speed band for sudden jumps and compare the VNAV speed transition with the CDU. Record any speed restriction or intervention.
3. At 210 t gross weight, check APPROACH REF for flaps 20, 25 and 30. Expect 154, 144 and 137 kt respectively before any approach additive. For another weight, record the weight and all three values.
4. On approach, watch the low speed band through initial slat extension. Note any abrupt jump, the flap setting and indicated airspeed.

## Cold start and departure retest

1. Before power, check both AP lamps and press F/D. The linked switches should ignore input until PFD circuit power arrives. Check the AP master independently of the lamp.
2. On external power, check each utility feed and battery amps immediately and after one minute. Try NORMAL MENU, manual ticks, ITEM OVRD and CHKL RESET. Verify PREFLIGHT waits for six items.
3. Test VOR, OFF and ADF on both bearing selectors. Record the switch side and displayed source. Check the GEAR page for clean CLOSED boxes.
4. With F/D on, try LNAV and VNAV with no route and again with only MOD. Expect NO ACTIVE ROUTE. With EXEC and missing weight expect PERF/VNAV UNAVAILABLE for VNAV.
5. With performance entered, confirm arming, takeoff guidance and no ground FLCH. Check LNAV at 50 ft RA when eligible and VNAV at 400 ft above the 100 kt barometric reference. Check GEAR during retraction.

## Shared CDU and uplink

First test UTILS → SIMBRIEF → CHECK (3R). Verify ID VALID or USER VALID, then RTE → LOAD (4L), check MOD and EXEC. Check PERF INIT → ACCEPT and test both physical keypads. On failure record the message, elapsed time and whether LOAD appeared.

## Cycle 05A priority flight

1. **KDEN to KSFO** — Start cold and dark. Check gate power, then load SimBrief. Confirm MOD, try ERASE and reload. EXEC the route before setting performance. Verify the origin, runway and weight.
2. **TAKEOFF REF** — Set flaps and speeds. A blank calculated V1 with CHECK TAKEOFF DATA can indicate a calculated V1 above VR. Use independently sourced simulator performance data for manual entries. Do not treat the built-in tables as validated. Recheck speeds after changes to flap, runway, rating or assumed temperature.
3. **Departure** — Enter 1,500 ft reduction and 3,000 ft acceleration. Verify the heights survive a destination-only edit. Watch HOLD at 80 kt and speed selection above 900 fpm. With VNAV engaged, compare EICAS TO to CLB change with field elevation plus 1,500 ft. Record the MCP, FMA and N1 near the threshold.
4. **KSFO to KLAX without restarting MSFS** — After landing and parking, load the next route. Check that ERASE preserves the prior active plan and EXEC clears approach state and old speeds. Verify fuel and payload before loading the next leg. Set fresh performance and check the second TO/GA. Finish with shutdown.
5. **Separate checks** — Compare a non-VNAV departure, manual speed or Mach selection, and delayed thrust indications. Record any disagreement between the selected mode, the displayed limit and actual engine behavior.

Start with the electrical checks at the gate. Use a separate simulator flight for failure cases. Record the first unexpected indication, switch positions, source voltages if available, and whether it repeats after a power cycle.

## Electrical checks

1. Cold start and battery only. No spurious ISLN during initialization. Test loss and restoration of display power.
2. Secondary only, primary only, both, APU only and source transfers. Check source boxes separately from continuity and bus power. Verify the APU battery charger cannot bridge the two feeds.
3. Exercise AUTO/AUTO, left isolated, right isolated and both isolated. Include a powered but isolated main, a dead opposite main and normal AUTO separation with independent sources. No green connection across an open breaker. No false amber merely because both generators are running.
4. Repeat with one engine generator, both, one lost and then restored. Check measured main voltages and overhead lights against ELEC. Record any difference between the native wiring and FCOM source priority.
5. Return to gate power, shut down, then repeat on a second leg. Verify no stale indications or repeated toggle events. Live tests belong to the pilot.

**Cycle 04 focus** — With an engine supplying its own main, select that side’s BUS TIE off. Allow one second for feedback. Look for amber ISLN on that side, a gap at the breaker and no green path through it. Check the opposite side independently. Repeat with primary external power and the right tie off. The right main can remain powered. Confirm the APU battery charges from one feed at a time and both release during start.

## Gate-to-gate flight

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

The TO/GA breakout behavior is a simulator design choice pending pilot feedback. An upward target inside the capture range stays on the taper. A higher target outside it uses FLCH. A target at or below current altitude selects present altitude hold. The available manual text did not establish those exact transitions. Record external FD timing and verify the landing reference on both sides.

## Guidance checks

1. **FD-01** — With AP off and MCP altitude well above the runway, start with both FDs off. Click left on, right off, right on, left off. Each click should move both switches once. Check shared PFD bars and FLT DIR, then repeat with the AP engaged in flight. Switching off the FD indication should leave an engaged AP flying its modes. Test external FD 1 and FD 2 inputs if available.
2. **FLCH-01** — Capture a runway start before touching the MCP. Repeat cold and dark. Record AP, FD 1/2, A/T, IAS, vertical speed, ground flag, MCP altitude, native FLC, FLCH light and FMA after each FD, VNAV and TO/GA input. Separate spontaneous activation from an intentional FLCH press. Verify airborne FD-only FLCH remains usable.
3. **TOGA-01** — From a stabilized runway start, record switch animation, input time, A/T armed and active states, THR REF, both lever positions, target N1 and actual N1. Compare cockpit and hardware activation. Check HOLD at 80 kt separately. Check FLCH below and above 900 fpm, altitude capture and descent HOLD at idle.

Use a short recording showing MCP, PFD and engine indications when possible. For intermittent symptoms, record successful runs as well as failures. If an input fails, isolate it before combining modes.

## Evidence to bring back

Send the installed commit, start type, route, weight, exact sequence, expected result and observed result. A short clip showing the overhead and ELEC or the MCP and FMA is useful. Separate a switch that does not animate from a switch that does not change its system.

The earlier runway start, manual handling and in-flight displays were good. The old runway screenshot showed FUEL IN CENTER with about 1,600 kg in the center tank. Record pump positions before classifying it as a fault.
