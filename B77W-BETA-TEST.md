# B77W 0.9.15 beta | Flight test checklist

MSFS testing only. Record the commit or archive name with each report. Use the same package for every tester. Restart MSFS before the first run so the throttle input listener loads.

**Scope** — Test coupled ILS through final approach. Plan a manual landing and manual rollout. FLARE and ROLLOUT can appear on the PFD without the corresponding automatic control. Hard automatic touchdowns have been reported.

## Priority test — G/S divergence

- [ ] Start at 1× in calm weather with a known ILS. Record the runway, ILS identifier and frequency. Use RW22R if you can reproduce the original report. Capture from below in ALT with APP selected.
- [ ] Once LOC and G/S turn green, record the PFD and MCP while setting 5,000 ft in the altitude window. The diamond should stay near center and the aircraft should keep descending. Repeat with the original altitude unchanged for comparison.
- [ ] Watch closely near 2 DME. The reported failure showed 1.9 DME, 960 ft radio altitude, 135 kt groundspeed, a low diamond and a climb with G/S still green. Stop the test and take manual control if the error grows. Save the preceding 20 seconds of video if available.

## Gate and departure

- [ ] Start cold and dark. Check the PFD and ELEC page as power transfers from external power to APU to engine generators. Record missing indications or unexpected alerts. Check CANC and RECALL.
- [ ] Move each bearing selector through VOR, OFF and ADF independently. Verify the matching ND label, no label at OFF and no changes on the other side. Use tuned stations to check pointers.
- [ ] In flight, change HDG SEL to LNAV and V/S to FLCH when eligible. Check for a prompt FMA change, smooth response and no duplicate presses. Capture a selected altitude from both directions and record any overshoot or repeated mode changes.

## First run — Controls

- [ ] At the gate or on the runway with A/T off, check idle to full travel, engine 1 and 2, reverse and return to idle. Check that one binding moves only its intended lever.
- [ ] Repeat with your normal throttle hardware. Record whether you use one combined axis, separate axes, keyboard, mouse or an external utility. Include the exact binding names.
- [ ] From a fresh runway start, press TO/GA once. Confirm both levers advance smoothly. Pull back decisively during the sweep, then move both to idle. Check that the levers stay at idle for at least 12 simulation seconds.
- [ ] Repeat after the levers reach takeoff thrust. Check both A/T disconnect buttons independently. Verify HOLD near 80 kt on a normal takeoff and manual control during HOLD.
- [ ] In level flight with SPD active, move one axis continuously through about one third of travel in under half a second. Both levers should be available for manual control. Verify automatic control returns after about 10 simulation seconds. Repeat with A/T disconnected during the override. It should stay disconnected.

Stop and report lost control, unexpected reverse, a lever moving on its own after disconnect, or thrust returning during a rejected takeoff.

## Second run — Approach

- [ ] In calm weather, intercept a known ILS from below in ALT. Repeat from VNAV. Try APP first and LOC followed by APP.
- [ ] Confirm green LOC and G/S, then watch the diamond for at least 30 seconds. Record groundspeed, vertical speed and whether the error shrinks. Select a higher missed-approach altitude and check that tracking continues.
- [ ] On one approach press TO/GA. Check that LOC and G/S release, heading selection works, and the next approach can capture again.
- [ ] On the next approach disconnect A/P and A/T before the flare and land manually. Check reverse, braking and steering.

- [ ] Taxi in, park, shut down and remove power. Record any alert or display that remains latched.

## Report

Include build, simulator version, airport/runway, ILS frequency, weather, weight, flaps, VREF, sim rate and hardware. Give the shortest steps that reproduce the issue, expected result, observed result and how often it occurs. A short clip showing both the FMA and levers is especially useful for override reports. For approach reports include the PFD, radio altitude and vertical speed.
