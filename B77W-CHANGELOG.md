# Horizon Simulations B777-300ER GE90 | v0.9.15 beta

For MSFS 2020 with the Captain Sim 777-300ER 1.4.0 base aircraft. This is a test build. **Please test sustained G/S tracking first.** See the [flight test checklist](B77W-BETA-TEST.md).

## Changes since the 0.9.14 test build

- **Flight guidance** checks mode inputs more often and updates the flight mode annunciator in the same guidance pass. This build includes revised LNAV intercepts and VNAV constraint handling.
- **ILS** uses a single V/S engagement command and restores an overwritten descent target. During custom G/S tracking the autopilot clears stale altitude targets while preserving the missed-approach altitude in the MCP window.
- **Throttles** respond to deliberate lever movement during automatic operation. Both levers become available for manual control for about 10 simulation seconds. Disconnecting A/T keeps control manual. This build includes the three-second TO/GA lever sweep.
- **EFIS** uses the pilot-verified bearing selector mapping on both sides. The upper position selects VOR, center selects OFF and lower selects ADF.
- **Cockpit** updates include the electrical synoptic, EICAS alert cancellation and recall, fuel temperature calculations, flight deck window alerts and PFD presentation.

## Known issues

- Green G/S has been observed with increasing deviation and an unexpected climb on RW22R. The revised altitude handoff passed offline checks. Simulator confirmation is pending.
- Hard automatic touchdowns have been reported. Plan to disconnect and land manually. FLARE and ROLLOUT indications do not guarantee automatic flare or centerline steering.
- Report delayed opposite-side F/D indications, missed rapid F/D inputs or unexpected FLCH speed after interrupting altitude capture.

## Install and roll back

1. Close MSFS. Keep the Captain Sim base aircraft installed. Move the previous mod outside Community or disable its link. Avoid duplicate copies.
2. Extract only the `horizonsim-captainsim-b77w-ge90` folder into Community. Open that folder and confirm that `layout.json` and `manifest.json` are directly inside it. The manifest version should read `0.9.15`.
3. Restart MSFS. Keep the archive name with your test notes. To roll back, close MSFS, move this beta out of Community and restore the previous mod or link.
