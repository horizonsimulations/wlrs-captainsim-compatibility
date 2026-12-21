const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../all-in-one-pack/horizonsim-captainsim-b77w-ge90/html_ui/Pages/VCockpit/Instruments/Airliners/B77W/FMC');
let left = 4500, right = 5500, distance = 0, speed = 400, rows;
const reads = [];
const ctx = vm.createContext({
    BaseAirliners: class {},
    LatLong: class { toDegreeString() { return ''; } },
    Avionics: { Utils: { computeGreatCircleDistance: () => distance } },
    Simplane: {
        getGroundSpeed: () => speed, getAutoPilotMachModeActive: () => false,
        getAutoPilotAirspeedHoldValue: () => 250
    },
    SimVar: {
        GetGlobalVarValue: () => 0,
        GetSimVarValue(name, unit) {
            if (name.includes('FLOW')) {
                reads.push(name);
                if (name === 'TURB ENG FUEL FLOW PPH:1') return left;
                if (name === 'TURB ENG FUEL FLOW PPH:2') return right;
                assert.fail(name);
            }
            if (name === 'FUEL TOTAL QUANTITY') return 10000;
            if (name === 'FUEL WEIGHT PER GALLON') return unit === 'pounds' ? 6.7 : 6.7 / 2.204623;
            return 0;
        }
    }
});
for (const file of ['B777_FMCMainDisplay', 'B777_FMC_ProgPage', 'B777_FMC_PosReport']) {
    vm.runInContext(fs.readFileSync(path.join(root, file + '.js'), 'utf8'), ctx, { filename: file });
}
const waypoint = { ident: 'TEST', infos: {}, cumulativeDistanceInFP: 0, distanceInFP: 0 };
const fmc = vm.runInContext('Object.create(FMCMainDisplay.prototype)', ctx);
Object.assign(fmc, {
    clearDisplay() {}, setTemplate(data) { rows = data; },
    blockFuel: 67 / 2.204623, onLeftInput: [], onRightInput: [],
    flightPlanManager: {
        getActiveWaypointIndex: () => 0, getActiveWaypoint: () => waypoint,
        getNextActiveWaypoint: () => waypoint, getDestination: () => waypoint,
        getApproachWaypoints: () => [], getDistanceToActiveWaypoint: () => distance,
        getWaypoint: () => undefined
    }
});
ctx.fmc = fmc;
function progress(expected) {
    reads.length = 0;
    vm.runInContext('B777_FMC_ProgPage.ShowPage1(fmc)', ctx, { timeout: 1000 });
    assert.equal(reads.length, 2);
    assert.deepEqual([rows[2][1], rows[4][1], rows[6][1]], expected);
}
for (const lbs of [true, false]) {
    fmc.useLbs = lbs;
    distance = 0;
    progress(Array(3).fill(lbs ? '67.0' : '30.4'));
    vm.runInContext('FMC_PosReport.ShowPage(fmc)', ctx, { timeout: 1000 });
    assert.equal(rows[10][1], lbs ? '67.0' : '30.4');
    distance = 400;
    progress(lbs ? ['57.0', '47.0', '57.0'] : ['25.9', '21.3', '25.9']);
}
assert.ok(Math.abs(fmc.computeFuelLeft(400) - 57 / 2.204623) < 1e-8);
fmc.useLbs = true;
left = 0;
progress(['61.5', '56.0', '61.5']);
for (left of [NaN, -1, Infinity]) progress(['', '', '']);
left = 4500;
speed = 0;
progress(['', '', '']);
console.log('PASS twin-engine FMC fuel estimates, units, zero distance, stopped engine, missing data and taxi');
