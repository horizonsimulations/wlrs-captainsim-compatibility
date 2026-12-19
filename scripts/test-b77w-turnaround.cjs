// Exercise the shipped display handlers across a power cycle without starting MSFS.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '../all-in-one-pack/horizonsim-captainsim-b77w-ge90/html_ui/Pages/VCockpit/Instruments/Airliners/B77W/EICAS');
const vars = {}, pages = {}, elements = {};
function element(id) {
    const classes = new Set();
    return elements[id] ||= { style: {}, classList: {
        contains: name => classes.has(name),
        toggle: (name, on) => on ? classes.add(name) : classes.delete(name)
    }};
}
const context = vm.createContext({
    Airliners: {
        EICASTemplateElement: class { querySelector(id) { return element(id); } },
        BaseEICAS: class { onEvent() {} }
    },
    SimVar: {
        GetSimVarValue: name => vars[name],
        SetSimVarValue: (name, unit, value) => { vars[name] = value; }
    },
    customElements: { define: (name, type) => { pages[name] = type; } },
    registerInstrument: (name, type) => { pages[name] = type; }
});
for (const file of ['ELEC', 'INFO', 'Stat'].map(p => 'Pages/B777_LowerEICAS_' + p + '.js').concat('B777_EICAS.js')) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
}
const elec = new pages['b777-lower-eicas-elec']();
const info = new pages['b777-lower-eicas-info']();
const stat = new pages['b777-lower-eicas-stat']();
const panel = new pages['b777-eicas-element']();
const lit = (id, state = 'On') => element('#' + id).classList.contains(state);
elec.init();
info.init();
function power(battery, primary, secondary, apu, engines) {
    vars['ELECTRICAL BATTERY VOLTAGE:1'] = battery;
    for (const [i, status] of [[1, primary], [2, secondary]]) {
        vars['EXTERNAL POWER AVAILABLE:' + i] = status > 0;
        vars['EXTERNAL POWER ON:' + i] = status === 2;
        vars['GENERAL ENG MASTER ALTERNATOR:' + i] = 1;
        vars['GENERAL ENG COMBUSTION:' + i] = engines >= i;
        vars['ELECTRICAL GENALT BUS VOLTAGE:' + i] = engines >= i ? 28 : 0;
    }
    vars['APU GENERATOR SWITCH:1'] = vars['APU GENERATOR ACTIVE:1'] = 1;
    vars['ELECTRICAL GENALT BUS VOLTAGE:3'] = apu ? 28 : 0;
    elec.update(250);
    assert.equal(lit('apuToTie'), apu);
    assert.equal(lit('hotBatt'), battery >= 20);
    for (const [id, status] of [['priExt', primary], ['secExt', secondary]]) {
        assert.equal(lit(id, 'Avail'), status === 1);
        assert.equal(lit(id), status === 2);
        assert.equal(lit(id + 'ToTie'), status === 2);
    }
    assert.equal(element('#leftGen').style.stroke, engines >= 1 ? 'lime' : 'white');
    assert.equal(element('#rightGen').style.stroke, engines >= 2 ? 'lime' : 'white');
}
function hydraulics(left, center, right) {
    const values = [left, center, right];
    ['L','C','R'].forEach((side, i) => { vars['L:B777_HYD_PRESS_' + side] = values[i]; });
    info.update(300);
    values.forEach((psi, i) => {
        const id = 'HYD_' + (i + 1);
        assert.equal(element('#' + id).textContent, Number.isFinite(psi) ? String(Math.round(psi / 10) * 10) : '--');
        assert.equal(lit(id, 'Amber'), Number.isFinite(psi) && psi < 2600);
    });
}
for (let leg = 0; leg < 2; leg++) {
    power(null, 0, 0, false, 0);
    assert.equal(element('#mainBattVolts').textContent, '--');
    hydraulics(null, NaN, 0);
    power(24, 1, 1, false, 0);
    power(28, 2, 1, false, 0);
    power(28, 2, 2, false, 0);
    power(28, 0, 2, false, 0);
    power(28, 0, 0, true, 0);
    power(28, 0, 0, true, 1);
    hydraulics(3000, 2599, 0);
    power(28, 0, 0, false, 2);
    hydraulics(2990, 2600, 3010);
    power(28, 0, 0, true, 0);
    power(28, 2, 0, false, 0);
    hydraulics(0, 0, 0);
    power(0, 0, 0, false, 0);
}
console.log('PASS cold start, external/APU/generator transfers, hydraulic indications and shutdown twice');
stat.isInitialised = true;
stat.statusPage = 0;
stat.activeStatus = ['single'];
panel.querySelector = id => id === 'b777-lower-eicas-stat' ? stat : null;
panel.changePage = page => { panel.page = page; };
function press(name, expected) {
    panel.onEvent('EICAS_CHANGE_PAGE_' + name);
    assert.equal(panel.page, expected);
}
press('STAT', 'STAT');
press('STAT', 'BLANK');
stat.activeStatus = Array(7).fill('message');
press('STAT', 'STAT');
press('STAT', 'STAT');
assert.equal(stat.statusPage, 1);
press('STAT', 'BLANK');
press('STAT', 'STAT');
assert.equal(stat.statusPage, 0);
press('HYD', 'HYD');
press('HYD', 'BLANK');
console.log('PASS STAT paging, re-entry and HYD blanking');

// Load the shipped WT flight plan and instrument methods. Keep the SDK's per-frame
// SimVar cache separate from the two instrument contexts.
class WayPoint {}
class AirportInfo {}
const wt = vm.createContext({ WayPoint, SimVar: {}, requestAnimationFrame() {} });
vm.runInContext(fs.readFileSync(path.resolve(root, '../../../../../B77W_HorizonSim/fpm/wtsdk.js'), 'utf8'), wt);
const plan = new wt.window.ManagedFlightPlan();
const details = plan.procedureDetails;
const source = 'L:B777_LANDING_REFERENCE_SOURCE';
const destination = 'L:777_FMC_DEST_ELEVATION';
let ground = true, altitude = 0;
Object.assign(context, {
    BaseAirliners: class {}, HTMLElement: class {}, AirportInfo,
    Aircraft: { B777: 1, AS01B: 2 },
    Simplane: {
        getIsGrounded: () => ground, getAltitude: () => altitude,
        getMinimumReferenceMode() {}, getPressureSelectedMode() {},
        getAutoPilotDisplayedAltitudeLockValue: () => 8000
    },
    LatLongAlt: class { constructor(lat, long) { Object.assign(this, {lat, long}); } },
    Avionics: { Utils: { computeGreatCircleDistance: (a, b) => Math.abs(b.lat - a.lat) * 60 } }
});
for (const file of ['FMC/B777_FMCMainDisplay.js', 'PFD/AltimeterIndicator.js']) {
    vm.runInContext(fs.readFileSync(path.resolve(root, '..', file), 'utf8'), context, {filename: file});
}
const fmc = vm.runInContext('Object.create(FMCMainDisplay.prototype)', context);
Object.defineProperty(fmc, 'flightPlanManager', {value: {
    getOrigin: () => plan.originAirfield, getDestination: () => plan.destinationAirfield,
    getFlightPlan: index => { assert.equal(index, 0); return plan; }
}});
function airport(icao, lat, elevations) {
    return Object.assign(new WayPoint(), { icao, type: 'A', infos: Object.assign(new AirportInfo(), {
        coordinates: {lat, long: 0}, approaches: [{runway: '09'}],
        oneWayRunways: elevations.map((elevation, i) => ({elevation, designation: ['09','27'][i]}))
    })});
}
const pfd = Object.create(pages['jet-pfd-altimeter-indicator'].prototype);
const shape = () => ({ setAttribute(name, value) { this[name] = value; } });
Object.assign(pfd, {
    _aircraft: context.Aircraft.B777,
    landingBarAmber: shape(), landingBarWhite: shape(), groundRibbonSVG: shape(),
    groundRibbonSVGShape: shape(), groundRibbonHasFixedHeight: true,
    refHeight: 300, borderSize: 0, graduationSpacing: 10,
    nbSecondaryGraduations: 0, graduationScroller: {increment: 100}
});
for (const method of ['GraduationScrolling','CursorScrolling','TargetAltitude','BaroPressure','Mtrs','MinimumReference','AltitudeAlerting']) {
    pfd['update' + method] = () => {};
}
vars['PLANE LATITUDE'] = vars['PLANE LONGITUDE'] = 0;
fmc.recalculateTHRRedAccTransAlt();
pfd.update(16);
assert.equal(pfd.landingBarWhite.visibility, 'hidden');
plan.destinationAirfield = airport('DEST', 10, [0, 100]);
fmc.recalculateTHRRedAccTransAlt();
assert.equal(vars[destination], 0);
assert.equal(vars[source], 2);
plan.originAirfield = airport('ORIG', 0, []);
fmc.recalculateTHRRedAccTransAlt();
assert.equal(vars[source], 0);
plan.originAirfield = airport('ORIG', 0, [1000]);
details.destinationRunwayIndex = 1;
fmc.recalculateTHRRedAccTransAlt();
assert.equal(vars[destination], 330);
assert.equal(vars[source], 1);
ground = false;
vars['PLANE LATITUDE'] = 4.9;
fmc.updateLandingReference();
assert.equal(vars[source], 1);
vars['PLANE LATITUDE'] = 5;
fmc.updateLandingReference();
assert.equal(vars[source], 2);
altitude = 830;
pfd.update(16);
assert.equal(pfd.landingBarWhite.y, '100.0');
assert.equal(pfd.landingBarAmber.y, '150.0');
assert.equal(pfd.groundRibbonSVG.y, '200');
details.approachIndex = 0;
fmc.updateLandingReference();
assert.equal(vars[destination], 0);
details.approachIndex = -1;
details.destinationRunwayExtension = 5;
plan.reflowDistances = () => {};
plan.addWaypoint(airport('DIV', 12, [-100, 240]));
assert.equal(details.destinationRunwayIndex, -1);
assert.equal(details.destinationRunwayExtension, -1);
fmc.updateLandingReference();
assert.equal(vars[destination], -330);
plan.destinationAirfield = undefined;
fmc.updateLandingReference();
pfd.update(16);
assert.equal(vars[source], 0);
assert.equal(pfd.groundRibbonSVG.visibility, 'hidden');
assert.equal(pfd.landingBarAmber.visibility, 'hidden');
plan.originAirfield = airport('NEW', 0, [0]);
plan.destinationAirfield = airport('LONG', 20, [400]);
vars['PLANE LATITUDE'] = 6.6;
fmc.updateLandingReference();
assert.equal(vars[source], 1);
vars['PLANE LATITUDE'] = 6.7;
fmc.updateLandingReference();
assert.equal(vars[source], 2);
console.log('PASS FMC/PFD runway selection, incomplete setup, halfway/400 NM, diversion and unavailable reference');
