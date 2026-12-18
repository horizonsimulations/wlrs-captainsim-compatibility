// Run with node scripts/test-b77w-guidance.cjs. Tests the shipped handlers without launching MSFS.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const pages = path.resolve(__dirname, '../all-in-one-pack/horizonsim-captainsim-b77w-ge90/html_ui/Pages');
const wt = 'B77W_HorizonSim/WT/Autopilot/';
const fmc = 'VCockpit/Instruments/Airliners/B77W/FMC/';
const context = vm.createContext({
    FMCMainDisplay: class { onEvent() {} onInteractionEvent() {} },
    registerInstrument() {}, console: { log() {}, error(e) { throw e; } },
    FlightPhase: { FLIGHT_PHASE_TAKEOFF: 2, FLIGHT_PHASE_CLIMB: 3 }, Aircraft: { B777: 1 },
    ThrottleMode: { TOGA: 5, HOLD: 1, CLIMB: 4 },
    WTDataStore: { get: (_, fallback) => fallback }
});
for (const file of [wt + 'WT_VnavAutopilot.js', wt + 'B777RSNavModeSelector.js',
    fmc + 'Boeing777_FMC.js', fmc + 'B777_FMC_MainDisplay.js']) {
    vm.runInContext(fs.readFileSync(path.join(pages, file), 'utf8'), context, { filename: file });
}
const { FMC, Selector, Vertical, V } = vm.runInContext(
    '({ FMC: B777_FMC_MainDisplay, Selector: B777RSNavModeSelector, Vertical: WT_VerticalAutopilot, V: VerticalNavModeState })', context);

function setup() {
    const sim = { ground: true, vs: 0, ias: 20, agl: 0, armed: true, toga: false, now: 0 };
    const vars = { 'AUTOPILOT AIRSPEED HOLD VAR:1': 180, 'AUTOPILOT ALTITUDE LOCK VAR:3': 6000,
        'AUTOPILOT FLIGHT DIRECTOR ACTIVE:1': 1, 'L:AIRLINER_FLIGHT_PHASE': 2 };
    const writes = [];
    Object.assign(context, {
        performance: { now: () => sim.now },
        localStorage: { setItem: (_, value) => { sim.fma = JSON.parse(value); } },
        Coherent: { call: (...args) => writes.push(args) },
        SimVar: {
            GetSimVarValue: key => vars[key] ?? 0,
            SetSimVarValue(key, unit, value) { vars[key] = value; writes.push([key, value]); }
        },
        Simplane: {
            getIsGrounded: () => sim.ground, getAutoPilotActive: () => false,
            getVerticalSpeed: () => sim.vs, getIndicatedSpeed: () => sim.ias,
            getAltitudeAboveGround: () => sim.agl, getAltitude: () => 200 + sim.agl,
            getAutoPilotMachModeActive: () => false, getAutoPilotTOGAActive: () => Number(sim.toga),
            getAutoPilotThrottleArmed: () => sim.armed
        }
    });
    const stub = { update() {} };
    const display = Object.assign(Object.create(FMC.prototype), {
        _vnav: stub, _lnav: stub, _currentVerticalAutopilot: stub,
        setAPManagedSpeed() {}, getClbManagedSpeed: () => 250, getTakeOffManagedSpeed: () => 165,
        _lastUpdateAPTime: 0, updateAutopilotCooldown: -1, _apCooldown: 500,
        currentFlightPhase: 2, v2Speed: 150, getThrustTakeOffLimit: () => 97, getThrustClimbLimit: () => 91
    });
    const selector = display._navModeSelector = new Selector({}, display);
    const tick = ms => { sim.now += ms; display.updateAutopilot(); };
    const hits = key => writes.filter(entry => entry[0] === key).length;
    return { sim, vars, writes, display, selector, tick, hits };
}

const flc = 'K:FLIGHT_LEVEL_CHANGE_ON';
for (const vs of [0, 900, 901, 3200]) {
    const { sim, display, hits, selector, vars, tick } = setup();
    sim.vs = vs;
    tick(1);
    assert.equal(hits(flc), 0, 'runway initialization ' + vs);
    assert.equal(hits('AP_SPD_VAR_SET'), 0);
    display.onEvent('AP_VNAV');
    display.onEvent('AP_FLCH');
    assert(display.getIsVNAVArmed(), 'ground FLCH must leave VNAV armed');
    selector.handleFLCPressed();
    selector.engageFlightLevelChange();
    selector.ensureFlightLevelChange();
    const vertical = Object.assign(Object.create(Vertical.prototype), {
        _navModeSelector: selector, _priorVerticalModeState: { mode: V.FLC, value: 180 }
    });
    vertical.setPriorVerticalModeState();
    assert.equal(selector.currentVerticalActiveState, V.TO);
    assert.equal(hits(flc), 0);
    assert(!vars['L:AP_FLCH_ACTIVE']);
    assert.equal(sim.fma.verticalMode, 'TO');
    sim.ground = false;
    sim.agl = 100;
    tick(501);
    assert.equal(hits(flc), vs > 900 ? 1 : 0);
    display.onEvent('AP_FLCH');
    assert.equal(selector.currentVerticalActiveState, V.FLC);
    assert(!display.getIsVNAVArmed());
    assert.equal(vars['L:AP_FLCH_ACTIVE'], 1);
}
console.log('PASS ground inhibition, VNAV arming, WT recovery, airborne FD-only FLCH and 900 fpm helper');

{
    const { sim, vars, display, selector, hits, tick } = setup();
    vars['L:AP_FLCH_ACTIVE'] = 1;
    tick(1);
    assert.equal(vars['L:AP_FLCH_ACTIVE'], 0);
    display.onInteractionEvent(['B777_AP_VNAV_PRESSED']);
    display.onInteractionEvent(['B777_AP_FLC_PRESSED']);
    assert(display.getIsVNAVArmed());
    vars['AUTOPILOT FLIGHT LEVEL CHANGE'] = 1;
    tick(501);
    tick(501);
    assert.equal(hits('K:FLIGHT_LEVEL_CHANGE_OFF'), 1);
    vars['AUTOPILOT FLIGHT LEVEL CHANGE'] = 0;
    sim.ground = false;
    sim.agl = 399;
    tick(501);
    assert.equal(hits(flc), 0);
    sim.agl = 400;
    sim.armed = false;
    tick(501);
    assert.equal(selector.currentVerticalActiveState, V.FLC);
    assert.equal(hits(flc), 1);
    assert.equal(sim.fma.verticalMode, 'VFLC');
    sim.ground = true;
    tick(501);
    assert.equal(sim.fma.verticalMode, 'TO');
    assert.equal(vars['L:AP_FLCH_ACTIVE'], 0);
}
console.log('PASS native ground FLC, hardware events, 400 ft VNAV and touchdown');
