# B77W next session — Autopilot first

The installed build is the working baseline. Start with a read-only audit of the autopilot before editing the aircraft. Preserve the handling and displays that worked in manual flight.

## Flight-test handoff

The pilot reported a good runway start, normal manual flight, good in-flight handling and working displays. Test 1 was broadly successful, with one major exception. **The autopilot needs serious work.** The failing modes and exact symptoms are still unknown.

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
- Keep every original comment and preserve the architecture. Do not split or remove files without approval.
- Prioritize logic and stability. Leave the Captain Sim base installation untouched.
- The pilot runs live MSFS tests. Keep offline results separate from pilot-confirmed results and identify which build was tested.
