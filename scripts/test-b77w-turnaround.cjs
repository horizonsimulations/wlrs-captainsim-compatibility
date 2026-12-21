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
    const powered = apu || engines > 0 || primary === 2 || secondary === 2;
    for (const bus of [1, 4, 5]) vars['ELECTRICAL MAIN BUS VOLTAGE:' + bus] = powered ? 28 : 0;
    vars['L:XMLVAR_BusLeftToMain_Connected'] = vars['L:XMLVAR_BusRightToMain_Connected'] = 1;
    vars['L:B777_BUS_TIE_L_STATUS'] = vars['L:B777_BUS_TIE_R_STATUS'] = 1;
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
    for (const branch of ['leftMainToLeftUtils', 'rightMainToRightUtils']) {
        for (const segment of [1, 2]) assert.equal(element('#' + branch + segment).style.stroke, powered ? 'lime' : 'white');
    }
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

// ============================================================================
// TEST-04: Independent B77W electrical bus-tie, source matrix, display contract,
// 18-step flight lifecycle and APU_Battery_Charger XML regression suite.
// Normal mode exits 0 unless an unexpected regression throws.
// Strict mode (--strict) exits 1 when confirmed targeted defects reproduce.
// ============================================================================
const t04Strict = process.argv.includes('--strict');
const t04PkgRoot = path.resolve(__dirname, '../all-in-one-pack/horizonsim-captainsim-b77w-ge90');
const t04ElecDir = path.join(t04PkgRoot, 'html_ui/Pages/VCockpit/Instruments/Airliners/B77W/EICAS/Pages');
const t04Defects = [];
const t04Notes = [];
const t04Record = (id, category, passed, expected, actual, extra = {}) => {
    if (category === 'DEFECT') {
        t04Defects.push({ id, passed, expected, actual, ...extra });
    } else {
        t04Notes.push({ id, category, passed, expected, actual, ...extra });
    }
};

// Isolated fixture helper for the shipped B777_LowerEICAS_ELEC.Display handler.
// All pending runtime inputs for initialization validity and switch/fault state
// are isolated inside `control` so Codex can wire the final interface cleanly.
function createElecFixture() {
    const fVars = {};
    const fElements = {};
    const fPages = {};
    const makeEl = id => {
        const classes = new Set();
        return fElements[id] ||= {
            style: {},
            textContent: '',
            classList: {
                contains: name => classes.has(name),
                toggle: (name, on) => on ? classes.add(name) : classes.delete(name),
                list: () => [...classes].sort()
            }
        };
    };
    const fCtx = vm.createContext({
        Airliners: {
            EICASTemplateElement: class { querySelector(id) { return makeEl(id); } }
        },
        SimVar: {
            GetSimVarValue: name => fVars[name],
            SetSimVarValue: (name, unit, value) => { fVars[name] = value; }
        },
        customElements: { define: (name, type) => { fPages[name] = type; } }
    });
    vm.runInContext(
        fs.readFileSync(path.join(t04ElecDir, 'B777_LowerEICAS_ELEC.js'), 'utf8'),
        fCtx,
        { filename: 'Pages/B777_LowerEICAS_ELEC.js' }
    );
    const display = new fPages['b777-lower-eicas-elec']();
    display.init();

    // Pending REF-03/ELEC-02B interface inputs (isolated in one place).
    const control = {
        initValid: true,
        leftAuto: true,
        rightAuto: true,
        leftFault: false,
        rightFault: false
    };

    const setState = (state = {}) => {
        const s = {
            batt1: 0, batt2: 0, battLoad1: 0, battLoad2: 0,
            priAvail: false, priOn: false, secAvail: false, secOn: false,
            apuSw: false, apuActive: false, apuGenV: 0,
            gen1Sw: false, gen1Comb: false, gen1V: 0, n2_1: 0,
            gen2Sw: false, gen2Comb: false, gen2V: 0, n2_2: 0,
            bus1V: 0, bus4V: 0, bus5V: 0,
            connL: 0, connR: 0, connBatt: 0,
            initValid: true, leftAuto: true, rightAuto: true, leftFault: false, rightFault: false,
            ...state
        };
        fVars['ELECTRICAL BATTERY VOLTAGE:1'] = s.batt1;
        fVars['ELECTRICAL BATTERY VOLTAGE:2'] = s.batt2;
        fVars['ELECTRICAL BATTERY LOAD:1'] = s.battLoad1;
        fVars['ELECTRICAL BATTERY LOAD:2'] = s.battLoad2;
        fVars['EXTERNAL POWER AVAILABLE:1'] = s.priAvail;
        fVars['EXTERNAL POWER ON:1'] = s.priOn;
        fVars['EXTERNAL POWER AVAILABLE:2'] = s.secAvail;
        fVars['EXTERNAL POWER ON:2'] = s.secOn;
        fVars['APU GENERATOR SWITCH:1'] = s.apuSw;
        fVars['APU GENERATOR ACTIVE:1'] = s.apuActive;
        fVars['ELECTRICAL GENALT BUS VOLTAGE:3'] = s.apuGenV;
        fVars['GENERAL ENG MASTER ALTERNATOR:1'] = s.gen1Sw;
        fVars['GENERAL ENG COMBUSTION:1'] = s.gen1Comb;
        fVars['ELECTRICAL GENALT BUS VOLTAGE:1'] = s.gen1V;
        fVars['TURB ENG N2:1'] = s.n2_1;
        fVars['GENERAL ENG MASTER ALTERNATOR:2'] = s.gen2Sw;
        fVars['GENERAL ENG COMBUSTION:2'] = s.gen2Comb;
        fVars['ELECTRICAL GENALT BUS VOLTAGE:2'] = s.gen2V;
        fVars['TURB ENG N2:2'] = s.n2_2;
        fVars['ELECTRICAL MAIN BUS VOLTAGE:1'] = s.bus1V;
        fVars['ELECTRICAL MAIN BUS VOLTAGE:4'] = s.bus4V;
        fVars['ELECTRICAL MAIN BUS VOLTAGE:5'] = s.bus5V;
        fVars['L:XMLVAR_BusLeftToMain_Connected'] = s.connL;
        fVars['L:XMLVAR_BusRightToMain_Connected'] = s.connR;
        fVars['L:XMLVAR_BattToHotBatt_Connected'] = s.connBatt;
        control.initValid = s.initValid;
        control.leftAuto = s.leftAuto;
        control.rightAuto = s.rightAuto;
        control.leftFault = s.leftFault;
        control.rightFault = s.rightFault;
        const status = (auto, fault) => !control.initValid ? 0 : fault ? 3 : auto ? 1 : 2;
        fVars['L:B777_BUS_TIE_L_STATUS'] = status(control.leftAuto, control.leftFault);
        fVars['L:B777_BUS_TIE_R_STATUS'] = status(control.rightAuto, control.rightFault);
        display.update(250);
    };

    const has = (id, cls = 'On') => makeEl('#' + id).classList.contains(cls);
    const stroke = id => makeEl('#' + id).style.stroke;
    const text = id => makeEl('#' + id).textContent;
    const snap = () => ({
        tieBus: has('tieBus'),
        leftTieArm: has('leftTieArm'),
        rightTieArm: has('rightTieArm'),
        leftTieDrop: has('leftTieDrop'),
        rightTieDrop: has('rightTieDrop'),
        leftBTB: has('leftBTB'),
        rightBTB: has('rightBTB'),
        leftIsln: has('leftIsln', 'Isolated'),
        rightIsln: has('rightIsln', 'Isolated'),
        apuToTie: has('apuToTie'),
        priExt: has('priExt'), priAvail: has('priExt', 'Avail'), priToTie: has('priExtToTie'),
        secExt: has('secExt'), secAvail: has('secExt', 'Avail'), secToTie: has('secExtToTie'),
        lXfr: has('leftXfr'), rXfr: has('rightXfr'),
        lDc: has('leftDc'), rDc: has('rightDc'),
        hotBatt: has('hotBatt'),
        lMain: stroke('leftMain'), rMain: stroke('rightMain'),
        lGen: stroke('leftGen'), rGen: stroke('rightGen'), apuGen: stroke('apuGen')
    });

    return { vars: fVars, elements: fElements, display, control, setState, has, stroke, text, snap };
}

// ----------------------------------------------------------------------------
// PART 1 — Electrical source matrix (19 scenarios)
// ----------------------------------------------------------------------------
const sourceMatrix = [
    { id: 'ELEC-SRC-01-COLD-DARK', s: {},
      exp: { apuGen: 'white', lGen: 'white', rGen: 'white', pri: 'off', sec: 'off', lMain: 'white', rMain: 'white', tie: false, lBtb: false, rBtb: false, hotBatt: false } },
    { id: 'ELEC-SRC-02-BATT-ONLY', s: { batt1: 24, batt2: 24, battLoad1: 12, battLoad2: 0 },
      exp: { apuGen: 'white', lGen: 'white', rGen: 'white', pri: 'off', sec: 'off', lMain: 'white', rMain: 'white', tie: false, lBtb: false, rBtb: false, hotBatt: true } },
    { id: 'ELEC-SRC-03-PRI-AVAIL', s: { batt1: 24, priAvail: true },
      exp: { pri: 'avail', sec: 'off', lMain: 'white', rMain: 'white', tie: false, lBtb: false, rBtb: false } },
    { id: 'ELEC-SRC-04-SEC-AVAIL', s: { batt1: 24, secAvail: true },
      exp: { pri: 'off', sec: 'avail', lMain: 'white', rMain: 'white', tie: false, lBtb: false, rBtb: false } },
    { id: 'ELEC-SRC-05-BOTH-AVAIL', s: { batt1: 24, priAvail: true, secAvail: true },
      exp: { pri: 'avail', sec: 'avail', lMain: 'white', rMain: 'white', tie: false, lBtb: false, rBtb: false } },
    { id: 'ELEC-SRC-06-PRI-CONN', s: { batt1: 28, priAvail: true, priOn: true, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 },
      exp: { pri: 'on', sec: 'off', lMain: 'lime', rMain: 'lime', tie: true, lBtb: true, rBtb: true } },
    { id: 'ELEC-SRC-07-SEC-CONN', s: { batt1: 28, secAvail: true, secOn: true, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 },
      exp: { pri: 'off', sec: 'on', lMain: 'lime', rMain: 'lime', tie: true, lBtb: true, rBtb: true } },
    { id: 'ELEC-SRC-08-BOTH-CONN', s: { batt1: 28, priAvail: true, priOn: true, secAvail: true, secOn: true, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 },
      exp: { pri: 'on', sec: 'on', lMain: 'lime', rMain: 'lime', tie: true, lBtb: true, rBtb: true } },
    { id: 'ELEC-SRC-09-APU-ONLY', s: { batt1: 28, apuSw: true, apuActive: true, apuGenV: 28, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 },
      exp: { apuGen: 'lime', lMain: 'lime', rMain: 'lime', tie: true, lBtb: true, rBtb: true } },
    { id: 'ELEC-SRC-10-LGEN-ONLY', s: { batt1: 28, gen1Sw: true, gen1Comb: true, gen1V: 28, n2_1: 75, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 },
      exp: { lGen: 'lime', rGen: 'white', lMain: 'lime', rMain: 'lime', tie: true, lBtb: true, rBtb: true } },
    { id: 'ELEC-SRC-11-RGEN-ONLY', s: { batt1: 28, gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 75, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 },
      exp: { lGen: 'white', rGen: 'lime', lMain: 'lime', rMain: 'lime', tie: true, lBtb: true, rBtb: true } },
    { id: 'ELEC-SRC-12-BOTH-GENS', s: { batt1: 28, gen1Sw: true, gen1Comb: true, gen1V: 28, n2_1: 75, gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 75, bus1V: 0, bus4V: 28, bus5V: 28, connL: 0, connR: 0 },
      exp: { lGen: 'lime', rGen: 'lime', lMain: 'lime', rMain: 'lime', tie: false, lBtb: false, rBtb: false } },
    { id: 'ELEC-SRC-13-APU-PLUS-LGEN', s: { batt1: 28, apuSw: true, apuActive: true, apuGenV: 28, gen1Sw: true, gen1Comb: true, gen1V: 28, n2_1: 75, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 },
      exp: { apuGen: 'lime', lGen: 'lime', rGen: 'white', lMain: 'lime', rMain: 'lime', tie: true, lBtb: true, rBtb: true } },
    { id: 'ELEC-SRC-14-APU-PLUS-RGEN', s: { batt1: 28, apuSw: true, apuActive: true, apuGenV: 28, gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 75, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 },
      exp: { apuGen: 'lime', lGen: 'white', rGen: 'lime', lMain: 'lime', rMain: 'lime', tie: true, lBtb: true, rBtb: true } },
    { id: 'ELEC-SRC-15-EXT-PLUS-APU', s: { batt1: 28, priAvail: true, priOn: true, apuSw: true, apuActive: true, apuGenV: 28, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 },
      exp: { pri: 'on', apuGen: 'lime', lMain: 'lime', rMain: 'lime', tie: true, lBtb: true, rBtb: true } },
    { id: 'ELEC-SRC-16-GEN-SW-ON-LOW-V', s: { batt1: 24, gen1Sw: true, gen1Comb: true, gen1V: 24, n2_1: 75, bus4V: 24 },
      exp: { lGen: 'white', lMain: 'white', tie: false, lBtb: false, rBtb: false } },
    { id: 'ELEC-SRC-17-GEN-SW-OFF-RESID-V', s: { batt1: 28, gen1Sw: false, gen1Comb: true, gen1V: 28, n2_1: 75, bus4V: 28 },
      exp: { lGen: 'white', lMain: 'lime', tie: false, lBtb: false, rBtb: false } },
    { id: 'ELEC-SRC-18-EXT-SUDDEN-LOSS', s: { batt1: 24, priAvail: false, priOn: true, bus1V: 0, bus4V: 0, bus5V: 0, connL: 1, connR: 1 },
      exp: { pri: 'off', lMain: 'white', rMain: 'white', tie: false, lBtb: false, rBtb: false } },
    { id: 'ELEC-SRC-19-GEN-SUDDEN-FAIL', s: { batt1: 24, gen1Sw: true, gen1Comb: true, gen1V: 0, n2_1: 75, gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 75, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 },
      exp: { lGen: 'white', rGen: 'lime', lMain: 'lime', rMain: 'lime', tie: true, lBtb: true, rBtb: true } }
];

for (const sc of sourceMatrix) {
    const f = createElecFixture();
    f.setState(sc.s);
    const sn = f.snap();
    if (sc.exp.apuGen) assert.equal(sn.apuGen, sc.exp.apuGen, `${sc.id} apuGen`);
    if (sc.exp.lGen) assert.equal(sn.lGen, sc.exp.lGen, `${sc.id} lGen`);
    if (sc.exp.rGen) assert.equal(sn.rGen, sc.exp.rGen, `${sc.id} rGen`);
    if (sc.exp.lMain) assert.equal(sn.lMain, sc.exp.lMain, `${sc.id} lMain`);
    if (sc.exp.rMain) assert.equal(sn.rMain, sc.exp.rMain, `${sc.id} rMain`);
    if (sc.exp.pri) {
        assert.equal(sn.priExt, sc.exp.pri === 'on', `${sc.id} priExt On`);
        assert.equal(sn.priAvail, sc.exp.pri === 'avail', `${sc.id} priExt Avail`);
        assert.equal(sn.priToTie, sc.exp.pri === 'on', `${sc.id} priExtToTie`);
    }
    if (sc.exp.sec) {
        assert.equal(sn.secExt, sc.exp.sec === 'on', `${sc.id} secExt On`);
        assert.equal(sn.secAvail, sc.exp.sec === 'avail', `${sc.id} secExt Avail`);
        assert.equal(sn.secToTie, sc.exp.sec === 'on', `${sc.id} secExtToTie`);
    }
    if (sc.exp.hotBatt !== undefined) assert.equal(sn.hotBatt, sc.exp.hotBatt, `${sc.id} hotBatt`);
    assert.equal(sn.tieBus, sc.exp.tie, `${sc.id} tieBus`);
    assert.equal(sn.leftBTB, sc.exp.lBtb, `${sc.id} leftBTB`);
    assert.equal(sn.rightBTB, sc.exp.rBtb, `${sc.id} rightBTB`);
}
console.log('PASS TEST-04 Part 1 electrical source matrix (19 scenarios)');

// Additional source-edge defect probe: missing/NaN N2 paints DRIVE green and hides fault.
{
    const f = createElecFixture();
    f.setState({ n2_1: undefined, n2_2: NaN });
    assert.equal(f.stroke('rightDrive'), 'white');
    assert.equal(f.elements['#rightDriveFault'].style.visibility, 'visible');
    const lStroke = f.stroke('leftDrive');
    const lVis = f.elements['#leftDriveFault'].style.visibility;
    t04Record('ELEC-DRIVE-NAN-01', 'DEFECT', lStroke === 'white' && lVis === 'visible',
        'Missing/NaN TURB ENG N2 should show white DRIVE box and visible fault (not lime healthy)',
        `leftDrive.stroke=${lStroke}, leftDriveFault.visibility=${lVis} (undefined < 70 evaluates false)`);
}

// ----------------------------------------------------------------------------
// PART 2 — Bus tie states (distinguishing energized, conducting, AUTO separation,
// intentional isolation, fault isolation, unknown init and delayed XML init)
// ----------------------------------------------------------------------------
{
    const isolated = createElecFixture();
    isolated.setState({ bus4V: 28, bus5V: 0, connL: 0, connR: 0 });
    for (const name of ['Xfr', 'Dc']) {
        assert(isolated.has('left' + name));
        assert(isolated.has('right' + name, 'Off'));
    }
    // AUTO/AUTO, tie fed, both breakers conducting.
    const f = createElecFixture();
    f.setState({ batt1: 28, apuSw: true, apuActive: true, apuGenV: 28, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 });
    assert.equal(f.has('leftBTB'), true);
    assert.equal(f.has('rightBTB'), true);
    assert.equal(f.has('leftIsln', 'Isolated'), false);
    assert.equal(f.has('rightIsln', 'Isolated'), false);
}
{
    const fixture = createElecFixture();
    for (const side of ['left', 'right']) {
        const powered = { bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 };
        for (const [inputs, on, closed, isolated] of [
            [powered, true, false, false],
            [{ ...powered, [side + 'Fault']: true }, false, false, true],
            [{ ...powered, [side + 'Auto']: false }, false, false, true],
            [{ ...powered, initValid: false }, false, false, false],
            [{ connL: 1, connR: 1 }, false, true, false],
            [powered, true, false, false]
        ]) {
            fixture.setState(inputs);
            for (const part of ['TieDrop', 'TieArm', 'BTB']) assert.equal(fixture.has(side + part), on);
            assert.equal(fixture.has(side + 'BTB', 'Closed'), closed);
            for (const part of ['BTB', 'Isln']) assert.equal(fixture.has(side + part, 'Isolated'), isolated);
        }
    }
}
{
    // Powered but isolated left main (PRI EXT feeding R_MAIN & tie; L_CONN=0; L_MAIN powered by L_GEN).
    const f = createElecFixture();
    f.setState({
        batt1: 28, priAvail: true, priOn: true,
        gen1Sw: true, gen1Comb: true, gen1V: 28, n2_1: 75,
        bus1V: 28, bus4V: 28, bus5V: 28, connL: 0, connR: 1,
        leftAuto: false, rightAuto: true
    });
    const sn = f.snap();
    t04Record('ELEC-TIE-L-ISLN-POWERED', 'DEFECT', !sn.leftBTB && !sn.leftTieDrop && sn.rightBTB,
        'Open left BTB (connL=0) must NOT show leftBTB/leftTieDrop On even when left main is 28 V',
        `leftBTB=${sn.leftBTB}, leftTieDrop=${sn.leftTieDrop}, rightBTB=${sn.rightBTB}, leftIsln=${sn.leftIsln}`);
}
{
    // Powered but isolated right main (SEC EXT feeding L_MAIN & tie; R_CONN=0; R_MAIN powered by R_GEN).
    const f = createElecFixture();
    f.setState({
        batt1: 28, secAvail: true, secOn: true,
        gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 75,
        bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 0,
        leftAuto: true, rightAuto: false
    });
    const sn = f.snap();
    t04Record('ELEC-TIE-R-ISLN-POWERED', 'DEFECT', !sn.rightBTB && !sn.rightTieDrop && sn.leftBTB,
        'Open right BTB (connR=0) must NOT show rightBTB/rightTieDrop On even when right main is 28 V',
        `leftBTB=${sn.leftBTB}, rightBTB=${sn.rightBTB}, rightTieDrop=${sn.rightTieDrop}, rightIsln=${sn.rightIsln}`);
}
{
    // Both isolated with APU online and both mains independently powered.
    const f = createElecFixture();
    f.setState({
        batt1: 28, apuSw: true, apuActive: true, apuGenV: 28,
        gen1Sw: true, gen1Comb: true, gen1V: 28, n2_1: 75,
        gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 75,
        bus1V: 28, bus4V: 28, bus5V: 28, connL: 0, connR: 0,
        leftAuto: false, rightAuto: false
    });
    const sn = f.snap();
    t04Record('ELEC-TIE-BOTH-ISLN', 'DEFECT', !sn.leftBTB && !sn.rightBTB && !sn.leftTieDrop && !sn.rightTieDrop,
        'With connL=0 and connR=0, both BTBs and tie drops must stay off (white) despite 28 V mains',
        `leftBTB=${sn.leftBTB}, rightBTB=${sn.rightBTB}, tieBus=${sn.tieBus}`);
}
{
    // Normal automatic separation: both engine gens ON, both AUTO, connL=0, connR=0.
    // Must show neither conducting BTB nor false amber ISLN.
    const f = createElecFixture();
    f.setState({
        batt1: 28, gen1Sw: true, gen1Comb: true, gen1V: 28, n2_1: 75,
        gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 75,
        bus1V: 0, bus4V: 28, bus5V: 28, connL: 0, connR: 0,
        leftAuto: true, rightAuto: true
    });
    assert.equal(f.has('leftBTB'), false);
    assert.equal(f.has('rightBTB'), false);
    assert.equal(f.has('leftIsln', 'Isolated'), false, 'normal AUTO separation must not show false amber ISLN');
    assert.equal(f.has('rightIsln', 'Isolated'), false, 'normal AUTO separation must not show false amber ISLN');
}
{
    // Both engine gens ON, yet both breakers actually CLOSED/CONDUCTING (connL=1, connR=1, bus1V=28).
    const f = createElecFixture();
    f.setState({
        batt1: 28, gen1Sw: true, gen1Comb: true, gen1V: 28, n2_1: 75,
        gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 75,
        bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1,
        leftAuto: true, rightAuto: true
    });
    const sn = f.snap();
    t04Record('ELEC-TIE-DUALGEN-CONN', 'DEFECT', sn.leftBTB && sn.rightBTB && sn.tieBus,
        'When both connL=1 and connR=1 with bus1V=28 V, tieBus and both BTBs reflect actual continuity',
        `tieBus=${sn.tieBus}, leftBTB=${sn.leftBTB}, rightBTB=${sn.rightBTB} (source-count rule ignores connL/connR and bus1V)`);
}
{
    // Unpowered left main bus with healthy right generator and isolated/open ties (R_MAIN=28, L_MAIN=0).
    const f = createElecFixture();
    f.setState({
        batt1: 28, gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 75,
        bus1V: 0, bus4V: 0, bus5V: 28, connL: 0, connR: 0,
        leftAuto: true, rightAuto: true, leftFault: true
    });
    const sn = f.snap();
    t04Record('ELEC-ISOLATED-MAIN-XFR-DC', 'DEFECT', !sn.lXfr && !sn.lDc && sn.rXfr && sn.rDc,
        'With L_MAIN dead (0 V) and tie open, L XFR and L DC must not illuminate from R_MAIN',
        `lXfr=${sn.lXfr}, lDc=${sn.lDc}, rXfr=${sn.rXfr}, rDc=${sn.rDc} (anyAc = lMain || rMain ignores side)`);
    t04Record('ELEC-TIE-R-OPEN-FEED', 'DEFECT', !sn.rightBTB && !sn.rightTieDrop,
        'With connR=0 and bus1V=0 V, rightBTB/rightTieDrop must stay off even when R_GEN is online',
        `tieBus=${sn.tieBus}, rightBTB=${sn.rightBTB}, rightTieDrop=${sn.rightTieDrop}`);
}
{
    // Unknown initial connection state and delayed 1 Hz XML initialization (undefined / default 0).
    const f = createElecFixture();
    f.setState({
        batt1: 28, priAvail: true, priOn: true,
        bus1V: 28, bus4V: 28, bus5V: 28, connL: undefined, connR: undefined, initValid: false
    });
    const snBefore = f.snap();
    t04Record('ELEC-INIT-UNKNOWN-CONN', 'DEFECT', !snBefore.leftBTB && !snBefore.rightBTB && !snBefore.leftIsln && !snBefore.rightIsln,
        'Before first valid 1 Hz connection sample, BTBs must not claim closed continuity and ISLN must stay hidden',
        `leftBTB=${snBefore.leftBTB}, rightBTB=${snBefore.rightBTB}, leftIsln=${snBefore.leftIsln}, rightIsln=${snBefore.rightIsln}`);

    // Delayed sample arrives with connL=1, connR=1.
    f.setState({
        batt1: 28, priAvail: true, priOn: true,
        bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1, initValid: true
    });
    assert.equal(f.has('leftBTB'), true);
    assert.equal(f.has('rightBTB'), true);
}
{
    // Verify note on external power ON with dead main bus (no voltage check on source box/drop).
    const f = createElecFixture();
    f.setState({ batt1: 24, priAvail: true, priOn: true, bus1V: 0, bus4V: 0, bus5V: 0, connL: 0, connR: 0 });
    assert.equal(f.has('priExt'), true);
    assert.equal(f.has('priExtToTie'), false);
    assert.equal(f.has('tieBus'), false);
    f.setState({ priAvail: true, priOn: true, bus5V: 28, rightAuto: false, connR: 0 });
    assert.equal(f.has('priExtToTie'), true, "primary feeds right main despite open tie");
    assert.equal(f.has('rightTieArm'), false);
    t04Record('ELEC-EXT-NO-VOLT-CHECK', 'INFO', true,
        'Record whether extPower() should require bus voltage >= 26 V or follow switch/AVAIL state alone',
        `priExt=${f.has('priExt')}, priExtToTie=${f.has('priExtToTie')}, tieBus=${f.has('tieBus')}, leftBTB=${f.has('leftBTB')}, rightBTB=${f.has('rightBTB')}`);
}
console.log('PASS TEST-04 Part 2 bus tie states evaluated');

// ----------------------------------------------------------------------------
// PART 3 — Display contract check (HTML SVG IDs and CSS classes)
// ----------------------------------------------------------------------------
{
    const elecHtml = fs.readFileSync(path.join(t04ElecDir, 'B777_LowerEICAS_ELEC.html'), 'utf8');
    const elecCss = fs.readFileSync(path.join(t04ElecDir, 'B777_LowerEICAS_ELEC.css'), 'utf8');

    for (const id of ['tieBus', 'leftTieDrop', 'rightTieDrop', 'leftBTB', 'rightBTB']) {
        assert(elecHtml.includes(`id="${id}"`), `existing SVG element #${id} must remain present`);
    }
    const pendingIds = ['leftTieArm', 'rightTieArm', 'leftIsln', 'rightIsln'].filter(id => !elecHtml.includes(`id="${id}"`));
    const hasIsolatedCss = elecCss.includes('.Isolated');
    t04Record('ELEC-02A-CONTRACT-SVG', pendingIds.length === 0 && hasIsolatedCss ? 'INFO' : 'NOTE',
        pendingIds.length === 0 && hasIsolatedCss,
        'ELEC-02A adds leftTieArm, rightTieArm, leftIsln, rightIsln and .Isolated CSS (expected pending until Claude integrates)',
        `missingIds=[${pendingIds.join(',')}], hasIsolatedCss=${hasIsolatedCss}`);

    // Verify whether the current tieBus line spans continuously behind both BTBs (x=85..540).
    const tieLineMatch = elecHtml.match(/id="tieBus"[^>]*x1="(\d+)"[^>]*x2="(\d+)"/);
    const spansBothBtbs = Boolean(tieLineMatch && Number(tieLineMatch[1]) < 140 && Number(tieLineMatch[2]) > 485);
    t04Record('ELEC-TIE-SINGLE-STROKE', 'DEFECT', !spansBothBtbs,
        'Center tieBus must terminate between leftBTB and rightBTB (not span continuously across both open breakers)',
        tieLineMatch ? `tieBus spans x1=${tieLineMatch[1]}..x2=${tieLineMatch[2]} across leftBTB(140..160) and rightBTB(465..485)` : 'tieBus line missing');
}
console.log('PASS TEST-04 Part 3 display contract checked');

// ----------------------------------------------------------------------------
// PART 4 — Complete 18-step flight lifecycle on a single ELEC display instance
// ----------------------------------------------------------------------------
{
    const f = createElecFixture();
    const steps = [
        ['01 Cold & dark', {}],
        ['02 Battery on', { batt1: 24, batt2: 24, battLoad1: 12 }],
        ['03 Ground power connected (PRI)', { batt1: 28, batt2: 28, priAvail: true, priOn: true, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 }],
        ['04 APU start', { batt1: 28, batt2: 28, priAvail: true, priOn: true, apuSw: true, apuActive: false, apuGenV: 0, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 }],
        ['05 APU gen transfer', { batt1: 28, batt2: 28, priAvail: true, priOn: true, apuSw: true, apuActive: true, apuGenV: 28, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 }],
        ['06 Engine 2 start', { batt1: 28, batt2: 28, apuSw: true, apuActive: true, apuGenV: 28, gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 75, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 }],
        ['07 Engine 1 start', { batt1: 28, batt2: 28, apuSw: true, apuActive: true, apuGenV: 28, gen1Sw: true, gen1Comb: true, gen1V: 28, n2_1: 75, gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 75, bus1V: 28, bus4V: 28, bus5V: 28, connL: 0, connR: 0 }],
        ['08 Ext pwr disconnected', { batt1: 28, batt2: 28, apuSw: true, apuActive: true, apuGenV: 28, gen1Sw: true, gen1Comb: true, gen1V: 28, n2_1: 75, gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 75, bus1V: 28, bus4V: 28, bus5V: 28, connL: 0, connR: 0 }],
        ['09 APU shutdown', { batt1: 28, batt2: 28, gen1Sw: true, gen1Comb: true, gen1V: 28, n2_1: 75, gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 75, bus1V: 0, bus4V: 28, bus5V: 28, connL: 0, connR: 0 }],
        ['10 Normal cruise', { batt1: 28, batt2: 28, gen1Sw: true, gen1Comb: true, gen1V: 28, n2_1: 92, gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 92, bus1V: 0, bus4V: 28, bus5V: 28, connL: 0, connR: 0 }],
        ['11 Single gen failure (L)', { batt1: 28, batt2: 28, gen1Sw: true, gen1Comb: true, gen1V: 0, n2_1: 92, gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 92, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 }],
        ['12 Gen restoration (L)', { batt1: 28, batt2: 28, gen1Sw: true, gen1Comb: true, gen1V: 28, n2_1: 92, gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 92, bus1V: 0, bus4V: 28, bus5V: 28, connL: 0, connR: 0 }],
        ['13 Approach & landing', { batt1: 28, batt2: 28, gen1Sw: true, gen1Comb: true, gen1V: 28, n2_1: 72, gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 72, bus1V: 0, bus4V: 28, bus5V: 28, connL: 0, connR: 0 }],
        ['14 APU restart', { batt1: 28, batt2: 28, apuSw: true, apuActive: true, apuGenV: 28, gen1Sw: true, gen1Comb: true, gen1V: 28, n2_1: 70, gen2Sw: true, gen2Comb: true, gen2V: 28, n2_2: 70, bus1V: 28, bus4V: 28, bus5V: 28, connL: 0, connR: 0 }],
        ['15 Gate power transfer (SEC)', { batt1: 28, batt2: 28, secAvail: true, secOn: true, apuSw: true, apuActive: true, apuGenV: 28, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 }],
        ['16 Engine shutdown', { batt1: 28, batt2: 28, secAvail: true, secOn: true, bus1V: 28, bus4V: 28, bus5V: 28, connL: 1, connR: 1 }],
        ['17 Battery shutdown', { batt1: 0, batt2: 0 }],
        ['18 Second cold start', {}]
    ];
    let firstColdSnap = null;
    for (const [label, state] of steps) {
        f.setState(state);
        const sn = f.snap();
        if (label === '01 Cold & dark') firstColdSnap = sn;
        if (label === '08 Ext pwr disconnected') {
            assert.equal(sn.priExt, false, 'no stale PRI EXT after disconnect');
            assert.equal(sn.priToTie, false);
        }
        if (label === '10 Normal cruise') {
            assert.equal(sn.apuGen, 'white', 'no stale APU GEN in cruise');
            assert.equal(sn.tieBus, false);
        }
        if (label === '11 Single gen failure (L)') {
            assert.equal(sn.lGen, 'white');
            assert.equal(sn.rGen, 'lime');
            assert.equal(sn.tieBus, true);
        }
        if (label === '12 Gen restoration (L)') {
            assert.equal(sn.lGen, 'lime');
            assert.equal(sn.tieBus, false);
        }
        if (label === '16 Engine shutdown') {
            assert.equal(sn.lGen, 'white');
            assert.equal(sn.rGen, 'white');
            assert.equal(sn.secExt, true);
        }
        if (label === '18 Second cold start') {
            assert.deepEqual(sn, firstColdSnap, 'second cold start must match first cold start with zero stale state');
        }
    }
}
console.log('PASS TEST-04 Part 4 18-step flight lifecycle (no stale state between legs)');

// ----------------------------------------------------------------------------
// PART 5 — APU_Battery_Charger XML logic & bus-tie bridge investigation
// Executes the shipped UPDATE_CODE from m773_305_interior.xml lines 1835–1862.
// ----------------------------------------------------------------------------
{
    const interiorXml = fs.readFileSync(
        path.join(t04PkgRoot, 'SimObjects/Airplanes/CS_B777-300ER_GE115B/model/m773_305_interior.xml'),
        'utf8'
    );
    const systemsCfg = fs.readFileSync(
        path.join(t04PkgRoot, 'SimObjects/Airplanes/CS_B777-300ER_GE115B/systems.cfg'),
        'utf8'
    );
    const chargerStart = interiorXml.indexOf('<Component ID="APU_Battery_Charger">');
    assert(chargerStart !== -1, 'APU_Battery_Charger component must exist');
    const chargerXml = interiorXml.slice(chargerStart, interiorXml.indexOf('</Component>', chargerStart));
    const updateCode = chargerXml.match(/<UPDATE_CODE>([\s\S]*?)<\/UPDATE_CODE>/)[1];

    // Minimal RPN evaluator supporting the exact tokens used by APU_Battery_Charger.
    function runChargerRpn(code, readVar, onToggle, local = {}, lookup = 7) {
        const clean = code.replace(/<!--[\s\S]*?-->/g, ' ');
        const tokens = [];
        let i = 0;
        while (i < clean.length) {
            if (/\s/.test(clean[i])) { i++; continue; }
            if (clean[i] === '(') {
                const end = clean.indexOf(')', i);
                assert(end !== -1);
                tokens.push(clean.slice(i, end + 1));
                i = end + 1;
                continue;
            }
            let j = i;
            while (j < clean.length && !/\s/.test(clean[j]) && clean[j] !== '(') j++;
            tokens.push(clean.slice(i, j));
            i = j;
        }
        const stack = [];
        const regs = {};
        const exec = (start, end) => {
            let idx = start;
            const findEnd = openIdx => {
                let d = 1, k = openIdx + 1;
                while (k < end && d > 0) {
                    if (tokens[k] === 'if{' || tokens[k] === 'els{') d++;
                    else if (tokens[k] === '}') d--;
                    k++;
                }
                assert.equal(d, 0);
                return k - 1;
            };
            while (idx < end) {
                const tok = tokens[idx];
                if (tok === 'if{') {
                    const closeIf = findEnd(idx);
                    const cond = !!stack.pop();
                    let after = closeIf + 1;
                    let es = -1, ee = -1;
                    if (after < end && tokens[after] === 'els{') {
                        es = after + 1; ee = findEnd(after); after = ee + 1;
                    }
                    if (cond) exec(idx + 1, closeIf);
                    else if (es !== -1) exec(es, ee);
                    idx = after;
                    continue;
                }
                if (tok.startsWith('(') && tok.endsWith(')')) {
                    const inner = tok.slice(1, -1).trim();
                    if (inner === '&gt;K:2:ELECTRICAL_BUS_TO_BUS_CONNECTION_TOGGLE') {
                        const b = stack.pop(), a = stack.pop();
                        onToggle(a, b);
                    } else if (inner.startsWith('&gt;L:') || inner.startsWith('&gt;O:')) {
                        local[inner.slice(4).split(',')[0]] = stack.pop();
                    } else if (inner.startsWith('O:')) {
                        stack.push(local[inner.split(',')[0]] ?? 0);
                    } else if (inner.startsWith('A:1:')) {
                        const b = stack.pop();
                        const name = inner.slice(4).split(',')[0].trim();
                        assert.equal(b, name === "BUS CONNECTION ON:6" ? 2 : lookup, "incorrect bus lookup index");
                        stack.push(Number(readVar(name) ?? 0));
                    } else if (inner.startsWith('A:')) {
                        const name = inner.slice(2).split(',')[0].trim();
                        stack.push(Number(readVar(name) ?? 0));
                    } else {
                        assert.fail('unsupported charger token: ' + tok);
                    }
                } else if (/^sp\d+$/.test(tok)) {
                    regs[tok.slice(2)] = stack.pop();
                } else if (/^l\d+$/.test(tok)) {
                    stack.push(regs[tok.slice(1)] ?? 0);
                } else if (tok === '-') {
                    const b = stack.pop(), a = stack.pop(); stack.push(a - b);
                } else if (tok === 'and') {
                    const b = stack.pop(), a = stack.pop(); stack.push(Number(Boolean(a) && Boolean(b)));
                } else if (tok === 'or') {
                    const b = stack.pop(), a = stack.pop(); stack.push(Number(Boolean(a) || Boolean(b)));
                } else if (tok === '!') {
                    stack.push(Number(!stack.pop()));
                } else if (tok === '&lt;=') {
                    const b = stack.pop(), a = stack.pop(); stack.push(Number(a <= b));
                } else if (tok === '&gt;=') {
                    const b = stack.pop(), a = stack.pop(); stack.push(Number(a >= b));
                } else if (tok === '!=') {
                    const b = stack.pop(), a = stack.pop(); stack.push(Number(a !== b));
                } else if (tok === '==') {
                    const b = stack.pop(), a = stack.pop(); stack.push(Number(a === b));
                } else if (/^-?\d+(\.\d+)?$/.test(tok)) {
                    stack.push(Number(tok));
                } else {
                    assert.fail('unsupported charger token: ' + tok);
                }
                idx++;
            }
        };
        exec(0, tokens.length);
    }

    const samples = [...interiorXml.matchAll(/<UPDATE_CODE>([\s\S]*?)<\/UPDATE_CODE>/g)]
        .find(match => match[1].includes('L:B777_BUS_TIE_L_STATUS'))[1];
    for (const left of [0, 1]) for (const right of [0, 1]) for (const fault of [0, 4, 5]) {
        const output = {};
        const inputs = { 'BUS CONNECTION ON:4': left, 'BUS CONNECTION ON:5': right };
        inputs['BUS BREAKER PULLED:' + fault] = 1;
        runChargerRpn(samples, name => inputs[name], () => assert.fail('sampling must be passive'), output, 1);
        assert.equal(output['L:XMLVAR_BusLeftToMain_Connected'], left);
        assert.equal(output['L:XMLVAR_BusRightToMain_Connected'], right);
        assert.equal(output['L:B777_BUS_TIE_L_STATUS'], fault === 4 ? 3 : left ? 1 : 2);
        assert.equal(output['L:B777_BUS_TIE_R_STATUS'], fault === 5 ? 3 : right ? 1 : 2);
    }

    const stepCharger = (cv, delay = false) => {
        const toggles = [];
        runChargerRpn(updateCode, k => cv[k] ?? 0, (a, b) => {
            toggles.push([a, b]);
            if (!delay) {
                const key = `BUS CONNECTION ON:${b}`;
                cv[key] = cv[key] ? 0 : 1;
            }
        }, cv);
        return toggles;
    };

    // Normal break-before-make transfer from bus 5 to bus 1 (must never have both closed).
    {
        const cv = {
            'BUS CONNECTION ON:5': 1, 'BUS CONNECTION ON:1': 0,
            'APU PCT STARTER': 0, 'ELECTRICAL MAIN BUS VOLTAGE:5': 0,
            'APU GENERATOR ACTIVE:1': 1, 'APU GENERATOR SWITCH:1': 1,
            'ELECTRICAL MAIN BUS VOLTAGE:1': 28
        };
        assert.deepEqual(stepCharger(cv), [[7, 5]], 'tick 1 opens bus 5 only');
        assert.equal(cv['BUS CONNECTION ON:5'], 0);
        assert.equal(cv['BUS CONNECTION ON:1'], 0);
        assert.deepEqual(stepCharger(cv), [[7, 1]], 'tick 2 closes bus 1 after break');
        assert.equal(cv['BUS CONNECTION ON:1'], 1);
    }
    // Starter interlock opens both feeds.
    {
        const cv = { 'BUS CONNECTION ON:5': 1, 'BUS CONNECTION ON:1': 0, 'APU PCT STARTER': 10, 'ELECTRICAL MAIN BUS VOLTAGE:5': 28 };
        assert.deepEqual(stepCharger(cv), [[7, 5]]);
        assert.equal(cv['BUS CONNECTION ON:5'], 0);
    }
    // Check systems.cfg bus.7 initial dual connection (Connections:bus.5,bus.1).
    const dualBus7Init = /bus\.7\s*=\s*Connections:bus\.5,bus\.1/.test(systemsCfg);
    {
        const cv = {
            'BUS CONNECTION ON:5': 1, 'BUS CONNECTION ON:1': 1,
            'APU PCT STARTER': 0, 'ELECTRICAL MAIN BUS VOLTAGE:5': 28,
            'APU GENERATOR ACTIVE:1': 1, 'APU GENERATOR SWITCH:1': 1,
            'ELECTRICAL MAIN BUS VOLTAGE:1': 28
        };
        const toggles = stepCharger(cv);
        assert.deepEqual(toggles, [[7, 1]]);
        const folder = path.join(t04PkgRoot, 'SimObjects/Airplanes/CS_B777-300ER_GE115B');
        const presets = fs.readdirSync(folder).filter(name => /\.flt$/i.test(name));
        assert(presets.length >= 8);
        for (const preset of presets) {
            const text = fs.readFileSync(path.join(folder, preset), 'utf8');
            assert.match(text, /^bus\.7\s*=\s*bus\.5:0,\s*bus\.1:0\s*$/im, preset);
        }
        t04Record('APU-CHG-DUAL-INIT-BRIDGE', 'INFO', true,
            'Verify whether systems.cfg bus.7 initial dual connection (bus.5,bus.1) briefly bridges R_MAIN and AC_BUS_TIE before first 10 Hz update',
            `Both paths configured=${dualBus7Init}; ${presets.length} presets start open. Forced dual feed cleared on first tick.`);
    }
    // Delayed toggle feedback causes repeated cancelling toggles at 10 Hz.
    {
        const cv = {
            'BUS CONNECTION ON:5': 0, 'BUS CONNECTION ON:1': 0,
            'APU PCT STARTER': 0, 'ELECTRICAL MAIN BUS VOLTAGE:5': 28
        };
        const t1 = stepCharger(cv, true);
        const t2 = stepCharger(cv, true);
        assert.deepEqual(t1, [[7, 5]]);
        assert.deepEqual(t2, [], 'do not cancel pending close');
        for (let tick = 2; tick < 10; tick++) assert.deepEqual(stepCharger(cv, true), []);
        assert.deepEqual(stepCharger(cv, true), [[7, 5]], 'retry lost event after a second');
        cv['ELECTRICAL MAIN BUS VOLTAGE:5'] = 0;
        cv['APU GENERATOR ACTIVE:1'] = cv['APU GENERATOR SWITCH:1'] = 1;
        cv['ELECTRICAL MAIN BUS VOLTAGE:1'] = 28;
        assert.deepEqual(stepCharger(cv, true), [], 'alternate waits for unresolved close');
        cv['BUS CONNECTION ON:5'] = 1;
        assert.deepEqual(stepCharger(cv, true), [[7, 5]], 'open late right feed first');
        assert.deepEqual(stepCharger(cv, true), [], 'no duplicate open');
        cv['BUS CONNECTION ON:5'] = 0;
        assert.deepEqual(stepCharger(cv), [[7, 1]], 'alternate closes after verified break');
        cv['APU PCT STARTER'] = 10;
        assert.deepEqual(stepCharger(cv), [[7, 1]], 'starter disconnects newly confirmed feed');
    }
}
console.log('PASS TEST-04 Part 5 APU_Battery_Charger XML verified');

// ----------------------------------------------------------------------------
// PART 6 — Summary & strict mode gate
// ----------------------------------------------------------------------------
const t04FailedDefects = t04Defects.filter(d => !d.passed);
const t04PassedDefects = t04Defects.filter(d => d.passed);
console.log(`\nTEST-04 SUMMARY: ${t04PassedDefects.length} target defect(s) resolved, ${t04FailedDefects.length} confirmed target defect(s) reproduced, ${t04Notes.length} informational/live note(s) (mode: ${t04Strict ? 'STRICT' : 'NORMAL'})`);
for (const d of t04FailedDefects) {
    console.log(`  [DEFECT] ${d.id}: actual="${d.actual}" | expected="${d.expected}"`);
}
for (const n of t04Notes) {
    console.log(`  [${n.category}]   ${n.id}: ${n.actual}`);
}
if (t04Strict && t04FailedDefects.length > 0) {
    console.error(`STRICT MODE FAILED: ${t04FailedDefects.length} confirmed TEST-04 defect(s) still reproduced.`);
    process.exitCode = 1;
}
