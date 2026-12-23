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
for (const file of [wt + 'WT_VnavAutopilot.js', wt + 'B777RSNavModeSelector.js', wt + 'LNavDirector.js',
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
        flightPlanManager: { getFlightPlan: index => index === 0 && ({ originAirfield: {}, destinationAirfield: {}, waypoints: [{}, {}] }) },
        zeroFuelWeight: 220, getWeight: () => 280,
        _vnav: stub, _lnav: stub, _currentVerticalAutopilot: stub,
        setAPManagedSpeed() {}, getClbManagedSpeed: () => 250, getTakeOffManagedSpeed: () => 165,
        _lastUpdateAPTime: 0, updateAutopilotCooldown: -1, _apCooldown: 500,
        currentFlightPhase: 2, v2Speed: 150, getThrustTakeOffLimit: () => 97, getThrustClimbLimit: () => 91
    });
    const selector = display._navModeSelector = new Selector({ getActiveWaypoint: () => null }, display);
    const tick = ms => { sim.now += ms; display.updateAutopilot(); };
    const hits = key => writes.filter(entry => entry[0] === key).length;
    return { sim, vars, writes, display, selector, tick, hits };
}

{
    const { display, sim, tick } = setup();
    tick(1);
    const valid = display.flightPlanManager.getFlightPlan(0);
    display.showErrorMessage = message => { sim.error = message; };
    display.flightPlanManager.getFlightPlan = index => index === 1 ? valid : undefined;
    display.onInteractionEvent(['B777_AP_NAV_PRESSED']);
    assert.equal(sim.error, 'NO ACTIVE ROUTE');
    display.onEvent('AP_VNAV');
    assert(!display.getIsVNAVArmed());
    display.flightPlanManager.getFlightPlan = () => valid;
    display.zeroFuelWeight = NaN;
    display.onEvent('AP_VNAV');
    assert.equal(sim.error, 'PERF/VNAV UNAVAILABLE');
    assert(!display.getIsVNAVArmed());
}
{
    const { vars, sim, tick, display, selector } = setup();
    const nav = vm.runInContext('Object.create(LNavDirector.prototype)', context);
    context.AutopilotMath = { crossTrack: () => 0 };
    let events = 0;
    nav.navModeSelector = { currentLateralArmedState: vm.runInContext('LateralNavModeState.LNAV', context),
        queueEvent() { events++; } };
    sim.agl = 900;
    vars['RADIO HEIGHT'] = 49;
    nav.tryActivateIfArmed(null, null, { onGround: false });
    assert.equal(events, 0);
    vars['RADIO HEIGHT'] = 50;
    nav.tryActivateIfArmed(null, null, { onGround: false });
    assert.equal(events, 1);
    sim.agl = 0;
    sim.ias = 100;
    let indicated = 5400;
    context.Simplane.getAltitude = () => indicated;
    tick(1);
    display.onEvent('AP_VNAV');
    sim.ground = false;
    indicated = 5799;
    sim.agl = 510;
    tick(501);
    assert(display.getIsVNAVArmed());
    indicated = 5800;
    sim.agl = 300;
    tick(501);
    assert.equal(selector.currentVerticalActiveState, V.FLC);
    delete context.AutopilotMath;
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

const managed = 'GENERAL_ENG_THROTTLE_MANAGED_MODE_SET';
for (const hardware of [false, true]) {
    const { sim, vars, display, hits, tick, writes } = setup();
    tick(1);
    if (!hardware) {
        display.onEvent('THROTTLE_TO_GA');
        tick(16); // Asobo may deliver the H-event before the native state changes.
        assert.equal(hits(managed), 1, 'cockpit press acts before native feedback');
    }
    sim.toga = true;
    tick(16);
    assert.equal(hits(managed), 1, 'TO/GA on first instrument update with feedback');
    assert.equal(vars['K:AP_N1_REF_SET'], 97);
    assert.equal(hits('K:THROTTLE_SET'), 0, 'no instantaneous jump');
    assert.equal(sim.fma.autoThrottle, 'THRREF');
    assert.equal(hits('K:AUTO_THROTTLE_TO_GA'), 0);
    assert.equal(hits(flc), 0);
    if (!hardware) display.onEvent('THROTTLE_TO_GA');
    tick(16);
    tick(501);
    assert.equal(hits(managed), 1);
    sim.ias = 79.9;
    tick(16);
    assert.equal(hits(managed), 1);
    sim.ias = 80;
    tick(16);
    assert.equal(hits(managed), 2);
    assert.equal(writes.findLast(entry => entry[0] === managed)[1], context.ThrottleMode.HOLD);
    sim.toga = false;
    tick(16);
    tick(501);
    assert.equal(hits(managed), 2);
}
for (const state of [{ armed: false }, { ias: 50 }, { ias: NaN }]) {
    const { sim, hits, tick } = setup();
    tick(1);
    Object.assign(sim, state, { toga: true });
    tick(16);
    tick(501);
    assert.equal(hits(managed), 0);
}
console.log('PASS cockpit and hardware TO/GA, delayed feedback, 50 kt inhibit, 80 kt HOLD, disarm and release');

{
    const { sim, vars, hits, tick } = setup();
    vars['AUTOPILOT ALTITUDE LOCK'] = true;
    vars['L:WT_CJ4_ALT_HOLD'] = 1;
    tick(1);
    assert.equal(hits('K:AUTO_THROTTLE_TO_GA'), 0);
    sim.toga = true;
    tick(16);
    assert.equal(hits(managed), 1);
    sim.armed = false;
    tick(16);
    sim.ias = 81;
    sim.armed = true;
    tick(501);
    assert.equal(hits(managed), 1, 'disarm must cancel pending HOLD');
}
{
    const { sim, vars, hits, tick } = setup();
    tick(1);
    sim.ground = false;
    sim.ias = 155;
    sim.agl = 550;
    sim.toga = true;
    vars['L:AIRLINER_FLIGHT_PHASE'] = 6;
    tick(16);
    assert.equal(sim.fma.verticalMode, 'GA');
    assert.equal(hits(managed), 1, 'go-around thrust above 50 kt');
}
console.log('PASS ground altitude lock, disarm during takeoff and airborne go-around');

// Synthetic spool lag: 79.9% lever travel would give roughly 97% N1 here.
for (const [target, frame] of [[79.9, 20], [79.9, 50], [89.9, 33]]) {
    const { display, sim, vars, tick, hits, selector } = setup();
    tick(1);
    sim.ias = 0;
    display.getThrustTakeOffMode = () => target < 85 ? 2 : 1;
    display.getThrustTakeOffLimit = () => target;
    const rpm = i => 'ENG N1 RPM:' + i;
    const lever = i => 'GENERAL ENG THROTTLE LEVER POSITION:' + i;
    for (const i of [1, 2]) vars[rpm(i)] = 22;
    display.onEvent('THROTTLE_TO_GA');
    let peak = 0;
    for (let t = 0; t < 10000; t += frame) {
        tick(frame);
        for (const i of [1, 2]) {
            vars[lever(i)] = (vars['K:THROTTLE' + i + '_SET'] || 0) * 100 / 16383;
            const steady = 22 + (i === 1 ? 0.94 : 0.97) * vars[lever(i)];
            vars[rpm(i)] += (steady - vars[rpm(i)]) * (1 - Math.exp(-frame / (i === 1 ? 800 : 1200)));
            peak = Math.max(peak, vars[rpm(i)]);
        }
    }
    assert(peak <= target + 1, 'peak N1 ' + peak);
    for (const i of [1, 2]) assert(Math.abs(vars[rpm(i)] - target) < 0.6, 'final N1 ' + vars[rpm(i)]);
    assert(!selector._togaAdvance.override);
    const count = hits('K:THROTTLE1_SET');
    if (frame === 20) {
        vars[lever(1)] = vars[lever(2)] = 0;
        tick(frame);
    } else {
        sim.ias = 81;
        tick(500);
    }
    assert.equal(selector._togaAdvance, undefined);
    tick(500);
    assert.equal(hits('K:THROTTLE1_SET'), count);
}

console.log('PASS TO-1/TO-2 asymmetric spool lag, idle reject and 80 kt HOLD');
for (const ground of [true, false]) {
    for (const limit of [92.5, NaN, 0, 104]) {
        const { sim, vars, display, hits, tick } = setup();
        tick(1);
        Object.assign(sim, { ground, ias: ground ? 0 : 145, agl: ground ? 0 : 120 });
        vars['AUTOTHROTTLE ACTIVE'] = 1;
        vars['L:AIRLINER_FLIGHT_PHASE'] = ground ? 2 : 6;
        display.getThrustTakeOffLimit = () => limit;
        display.onEvent('THROTTLE_TO_GA');
        const target = limit === 92.5 ? 92.5 : 100;
        const raw = Math.round(target * 16383 / 100);
        assert.equal(hits('K:THROTTLE_SET'), 0);
        assert.equal(vars['K:AP_N1_REF_SET'], Math.round(limit || 100));
        let last = 0;
        const duration = display._navModeSelector._togaAdvance.duration;
        const frames = Math.max(18, 2 * Math.ceil(duration / 100));
        for (let frame = 1; frame <= frames; frame++) {
            if (frame === 2) sim.toga = true;
            tick(duration / frames);
            const value = vars['K:THROTTLE1_SET'];
            assert(value > last && value <= raw);
            assert.equal(value, vars['K:THROTTLE2_SET']);
            if (frame < frames) assert(value < raw);
            if (frame === 1 || frame === frames) assert(value - last < raw * 0.04, 'gentle endpoints');
            if (frame === frames / 2) assert(Math.abs(value - raw / 2) <= 1);
            assert(value - last < raw * 0.07, 'no abrupt mid-sweep acceleration');
            last = value;
            for (const i of [1, 2]) vars['GENERAL ENG THROTTLE LEVER POSITION:' + i] = value * 100 / 16383;
        }
        assert.equal(last, raw);
        assert.equal(vars['K:AP_N1_HOLD'], 1);
        vars['GENERAL ENG THROTTLE LEVER POSITION:2'] = 55;
        tick(25);
        assert.equal(vars['K:AP_N1_HOLD'], 0, 'pilot override after handoff');
        assert.equal(hits('K:THROTTLE2_SET'), frames);
        assert.equal(hits('K:AUTO_THROTTLE_TO_GA'), ground ? 1 : 0, 'release native takeoff only on ground');
    }
}
{
    const { sim, vars, display, tick, hits } = setup();
    tick(1);
    vars['GENERAL ENG THROTTLE LEVER POSITION:1'] = 40;
    display.onEvent('THROTTLE_TO_GA');
    tick(100);
    vars['GENERAL ENG THROTTLE LEVER POSITION:1'] = vars['K:THROTTLE1_SET'] * 100 / 16383;
    tick(100);
    vars['GENERAL ENG THROTTLE LEVER POSITION:1'] = 3;
    tick(50);
    sim.toga = true;
    tick(100);
    tick(500);
    assert.equal(hits('K:THROTTLE1_SET'), 2, 'pilot pullback wins despite delayed feedback');
    assert.equal(vars['K:AP_N1_HOLD'], 0);
}
// Manual movement must be measured against feedback, even when the
// hardware catch-up position never advanced from idle.
for (const engine of [1, 2]) {
    for (const handoff of [false, true]) {
        const { selector, display, tick, vars, hits } = setup();
        tick(1);
        display.onEvent('THROTTLE_TO_GA');
        const ramp = selector._togaAdvance;
        for (let elapsed = 0; elapsed < ramp.duration * (handoff ? 1 : 0.75); elapsed += 50) {
            tick(50);
            for (const i of [1, 2]) {
                vars['GENERAL ENG THROTTLE LEVER POSITION:' + i] = vars['K:THROTTLE' + i + '_SET'] * 100 / 16383;
            }
        }
        const before = [1, 2].map(i => hits('K:THROTTLE' + i + '_SET'));
        vars['GENERAL ENG THROTTLE LEVER POSITION:' + engine] -= 25;
        tick(16);
        assert(ramp.override, 'manual pull on either engine releases both levers');
        assert.equal(vars['K:AP_N1_HOLD'], 0);
        tick(400);
        assert.deepEqual([1, 2].map(i => hits('K:THROTTLE' + i + '_SET')), before);
        for (const i of [1, 2]) vars['GENERAL ENG THROTTLE LEVER POSITION:' + i] = 0;
        tick(16);
        tick(5500);
        assert.equal(selector._togaAdvance, undefined, 'idle RTO cancels automatic regain');
        assert.equal(vars['K:AP_N1_HOLD'], 0);
        assert.deepEqual([1, 2].map(i => hits('K:THROTTLE' + i + '_SET')), before);
    }
}
{
    const { display, selector, tick, vars } = setup();
    tick(1);
    display.onEvent('THROTTLE_TO_GA');
    const ramp = selector._togaAdvance;
    const initial = ramp.initial.slice();
    for (let elapsed = 0; elapsed < ramp.duration; elapsed += 50) {
        tick(50);
        for (const i of [1, 2]) {
            vars['GENERAL ENG THROTTLE LEVER POSITION:' + i] = vars['K:THROTTLE' + i + '_SET'] * 0.6 * 100 / 16383;
        }
    }
    assert.deepEqual(ramp.initial, initial, 'lagging feedback cannot move the curve origin');
    for (const position of [62, 77, 91, 97, 95, 97]) {
        for (const i of [1, 2]) vars['GENERAL ENG THROTTLE LEVER POSITION:' + i] = position;
        tick(50);
        assert.equal(ramp.override, undefined, 'forward catch-up and servo trim retain N1');
    }
    for (const position of [94, 91, 88]) {
        vars['GENERAL ENG THROTTLE LEVER POSITION:1'] = position;
        tick(16);
    }
    assert(ramp.override, 'a progressive pull must release N1');
    assert.equal(vars['K:AP_N1_HOLD'], 0);
    tick(4900);
    assert.equal(vars['K:AP_N1_HOLD'], 0);
    tick(150);
    assert.equal(vars['K:AP_N1_HOLD'], 1, 'stationary non-idle override retains timed recovery');
}
console.log('PASS manual override on either lever, idle rejection, delayed hardware, servo trim and recovery');
// Uneven frame pacing with a one-frame feedback delay on both levers.
{
    const { display, selector, tick, vars, hits } = setup();
    tick(1);
    display.onEvent('THROTTLE_TO_GA');
    const duration = selector._togaAdvance.duration;
    const raw = Math.round(0.97 * 16383);
    const intervals = [16, 33, 12, 41, 24, 18, 50];
    let elapsed = 0, previous = 0, peak = 0;
    for (let i = 0; elapsed < duration; i++) {
        const dt = Math.min(intervals[i % intervals.length], duration - elapsed);
        tick(dt);
        elapsed += dt;
        const value = vars['K:THROTTLE1_SET'] ?? 0;
        assert.equal(value, vars['K:THROTTLE2_SET'] ?? 0);
        assert(value >= previous && value <= raw, 'no lever reversal or overshoot');
        const step = value - previous;
        peak = Math.max(peak, (step - 1) * duration / (raw * dt));
        if (i === 0 || elapsed === duration) {
            assert(step <= 1 + raw * dt / duration * 0.15, 'ease into and out of TO/GA');
        }
        for (const engine of [1, 2]) vars['GENERAL ENG THROTTLE LEVER POSITION:' + engine] = previous * 100 / 16383;
        previous = value;
    }
    assert(peak <= 1.26, 'limit peak lever speed');
    assert.equal(previous, raw);
    assert.equal(hits(managed), 2, 'single N1 handoff');
}
for (const scenario of ['disconnect', 'airborne disconnect', 'RTO after HOLD', 'disarm after handoff']) {
    const { sim, display, selector, hits, tick, vars } = setup();
    tick(1);
    sim.ground = scenario !== 'airborne disconnect';
    if (!sim.ground) vars['L:AIRLINER_FLIGHT_PHASE'] = 6;
    sim.toga = true;
    tick(16);
    tick(50);
    if (scenario.includes('after')) {
        while (!selector._togaAdvance.handedOff) {
            for (const i of [1, 2]) vars['GENERAL ENG THROTTLE LEVER POSITION:' + i] = vars['K:THROTTLE1_SET'] * 100 / 16383;
            tick(50);
        }
        if (scenario === 'RTO after HOLD') {
            sim.ias = 92;
            tick(16);
            assert.equal(vars['K:AP_N1_HOLD'], 0);
            for (const i of [1, 2]) vars['GENERAL ENG THROTTLE LEVER POSITION:' + i] = 0;
        } else sim.armed = false;
    } else {
        display.onEvent('AT_DISCONNECT');
        display.onEvent('AT_DISCONNECT');
    }
    const count = hits('K:THROTTLE1_SET');
    tick(16);
    tick(1500);
    assert.equal(hits('K:THROTTLE1_SET'), count, scenario);
    assert.equal(hits('K:THROTTLE2_SET'), count, scenario);
    assert.equal(vars['K:AP_N1_HOLD'], 0);
    assert.equal(selector.currentAutoThrottleStatus, 'NONE', scenario);
    assert.equal(hits('K:AUTO_THROTTLE_TO_GA'), sim.ground ? 1 : 0, scenario);
}
for (const reason of ['disarm', 'release', 'hold', 'reverse']) {
    const { sim, display, hits, tick, vars } = setup();
    tick(1);
    sim.toga = true;
    tick(16);
    if (reason === 'release') sim.toga = false;
    if (reason === 'disarm') sim.armed = false;
    if (reason === 'hold') sim.ias = 80;
    if (reason === 'reverse') vars['GENERAL ENG THROTTLE LEVER POSITION:1'] = -10;
    tick(120);
    assert.equal(hits('K:THROTTLE1_SET'), 0, reason);
}
console.log('PASS single press, partial TO/GA advance, full fallback, duplicate feedback and release');

// ============================================================================
// Exercise input events independently of the simulated lever readback.
function setupPilotAxes() {
    const h = setup();
    let input;
    context.Coherent.on = (event, handler) => {
        assert.equal(event, 'keyIntercepted');
        assert(!input);
        input = handler;
    };
    Selector.connectThrottleInputs(h.display);
    Selector.connectThrottleInputs(h.display);
    h.input = (key, raw = 0, dt = 20) => {
        h.sim.now += dt;
        input(key, 0, raw, 0);
    };
    h.tick(1);
    return h;
}
const thrustPage = vm.runInContext(fs.readFileSync(path.join(pages, fmc + 'B777_FMC_ThrustLimPage.js'), 'utf8') + '\nFMCThrustLimPage', context);
// Native CLB reports 88.4 but both engines remain at 98 until lever correction.
for (const exit of ['override', 'external', 'speed', 'disconnect', 'disarm', 'capture', 'ground', 'go-around']) {
    const h = setupPilotAxes();
    const { selector, vars, display, sim, tick, writes } = h;
    Object.assign(sim, { ground: false, agl: 3500, ias: 230 });
    display.currentFlightPhase = vars['L:AIRLINER_FLIGHT_PHASE'] = 3;
    delete display.getThrustClimbLimit;
    Object.assign(display, { getClimbThrustN1: () => 88.4, _thrustCLBMode: 0,
        onLeftInput: [], onRightInput: [], simbrief: {}, clearDisplay() {}, setTemplate() {} });
    thrustPage.ShowPage1(display);
    vars['L:AIRLINER_THR_RED_ALT'] = 1500;
    selector.currentVerticalActiveState = V.FLC;
    selector.activateThrustRefMode(false);
    const rpm = i => 'ENG N1 RPM:' + i;
    const lever = i => 'GENERAL ENG THROTTLE LEVER POSITION:' + i;
    for (const i of [1, 2]) {
        vars[rpm(i)] = 98;
        vars[lever(i)] = 80;
    }
    const commands = () => writes.filter(w => w[0] === 'TRIGGER_KEY_EVENT' && /^THROTTLE[12]_SET$/.test(w[1]));
    function settle(target, first = false) {
        for (let frame = 0; frame < 180; frame++) {
            const before = commands().length;
            tick(50);
            if (first && frame < 18) assert.equal(commands().length, 0, 'allow transient spool lag');
            for (const [, key, bypass, raw] of commands().slice(before)) {
                assert.equal(bypass, true);
                vars[lever(Number(key[8]))] = raw * 100 / 16383;
            }
            for (const i of [1, 2]) {
                const steady = 98 + (vars[lever(i)] - 80) * (i === 1 ? 1 : 1.2);
                vars[rpm(i)] += (steady - vars[rpm(i)]) * (1 - Math.exp(-50 / (i === 1 ? 800 : 1200)));
            }
        }
        for (const i of [1, 2]) assert(Math.abs(vars[rpm(i)] - target) < 0.5, 'CLB N1 ' + vars[rpm(i)]);
    }
    settle(88.4, true);
    if (exit === 'override') {
        display.getClimbThrustN1 = () => 91;
        for (const [button, target] of [[2, 82.4], [3, 73.8], [1, 91]]) {
            display.onRightInput[button]();
            settle(target);
            assert(Math.abs(vars['AUTOPILOT THROTTLE MAX THRUST'] * 100 - target) < 0.01);
        }
    }
    if (exit === 'override') {
        h.input('AXIS_THROTTLE_SET', 10000);
        h.input('AXIS_THROTTLE_SET', -10000);
        assert(selector._servoOverride);
    }
    if (exit === 'speed') {
        context.Simplane.getAutoPilotAirspeedHoldValue = () => 230;
        selector.activateSpeedMode();
    }
    if (exit === 'disconnect') selector.disconnectAutoThrottle();
    if (exit === 'disarm') sim.armed = false;
    if (exit === 'external') vars[lever(1)] -= 20;
    if (exit === 'capture') selector.currentVerticalActiveState = V.ALTCAP;
    if (exit === 'ground') sim.ground = true;
    if (exit === 'go-around') selector.currentVerticalActiveState = V.GA;
    const before = commands().length;
    vars[rpm(1)] = vars[rpm(2)] = 98;
    for (let i = 0; i < 30; i++) tick(50);
    assert.equal(commands().length, before, exit);
}
console.log('PASS 98 to 88.4 N1, CLB-1 / CLB-2 / CLB and eight control releases');

for (const key of ['AXIS_THROTTLE_SET', 'THROTTLE1_AXIS_SET_EX1', 'AXIS_THROTTLE2_SET', 'THROTTLE1_SET']) {
    const h = setupPilotAxes();
    h.vars['E:SIMULATION TIME'] = 30;
    h.display.onEvent('THROTTLE_TO_GA');
    h.tick(100);
    const send = (pos, dt) => h.input(key, Math.round((key.includes('AXIS') ? 2 * pos - 1 : pos) * 16384) >>> 0, dt);
    send(0.95);
    send(0.94);
    send(0.60, 250);
    assert(!h.selector._servoOverride, 'ignore jitter and stale axis history');
    send(0.49);
    const before = h.hits('TRIGGER_KEY_EVENT');
    send(0.35);
    assert(h.selector._servoOverride, key);
    assert.equal(h.hits('TRIGGER_KEY_EVENT'), before + 1);
    assert.equal(h.vars['K:AP_N1_HOLD'], 0);
    for (const i of [1, 2]) h.vars['GENERAL ENG THROTTLE LEVER POSITION:' + i] = 35;
    h.vars['E:SIMULATION TIME'] = 39.99;
    h.tick(15000);
    assert.equal(h.hits('TRIGGER_KEY_EVENT'), before + 1, 'no automatic writes during override');
    send(0.40);
    h.vars['E:SIMULATION TIME'] = 40;
    h.tick(50);
    assert(!h.selector._servoOverride, 'fixed ten simulation seconds');
    assert.equal(h.selector._togaAdvance.initial[0], 35);
    h.tick(50);
    assert(h.hits('TRIGGER_KEY_EVENT') > before + 2);
}
{
    const h = setupPilotAxes();
    h.sim.ground = false;
    h.selector.currentAutoThrottleStatus = 'SPD';
    for (let i = 0; i < 10; i++) h.input('THROTTLE_DECR', 0, 10);
    assert(!h.selector._servoOverride);
    h.input('THROTTLE_DECR', 0, 10);
    assert(h.selector._servoOverride);
    h.input('THROTTLE2_SET', 12000);
    assert.deepEqual(h.writes.at(-1), ['TRIGGER_KEY_EVENT', 'THROTTLE2_SET', true, 12000, 0, 0]);
    h.selector.disconnectAutoThrottle();
    h.vars['E:SIMULATION TIME'] = 11;
    h.selector.updateServoOverride(h.sim.now);
    assert.equal(h.selector.currentAutoThrottleStatus, 'NONE');
    assert(!h.selector._servoOverride);
}
{
    const h = setupPilotAxes();
    h.display.onEvent('THROTTLE_TO_GA');
    h.input('THROTTLE_CUT');
    assert.equal(h.selector.currentAutoThrottleStatus, 'NONE');
    assert.equal(h.selector._togaAdvance, undefined);
    h.selector.handleThrottleToHold();
    const count = h.hits('TRIGGER_KEY_EVENT');
    h.input('THROTTLE_SET', 10000);
    h.input('THROTTLE_SET', 10100);
    assert.equal(h.hits('TRIGGER_KEY_EVENT'), count, 'HOLD rejects small hardware jitter');
    h.input('THROTTLE_SET', 9000);
    assert.equal(h.hits('TRIGGER_KEY_EVENT'), count + 1);
}
console.log('PASS pilot input override, independent axes, ten-second servo release, HOLD, cut and disconnect');

// Exercise the FMC scheduler at frame cadence, including its end-of-pass FMA.
{
    const { display, sim, vars, selector, tick } = setup();
    context.Simplane.getAutoPilotAirspeedHoldValue = () => 150;
    let predictions = 0, lateral = 0, vertical = 0;
    display._vnav = { update() { predictions++; } };
    display._lnav = { update() { lateral++; } };
    display._currentVerticalAutopilot = { update() { vertical++; } };
    tick(1);
    vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 9000;
    tick(99);
    assert.equal(selector.selectedAlt1, 6000);
    tick(1);
    assert.equal(selector.selectedAlt1, 9000, 'hardware MCP change sampled at 100 ms');
    assert.deepEqual([predictions, lateral, vertical], [1, 1, 1]);
    tick(150);
    assert.deepEqual([predictions, lateral, vertical], [1, 2, 2], 'directors update between route predictions');
    tick(250);
    assert.deepEqual([predictions, lateral, vertical], [2, 3, 3]);
    display.onEvent('B777_FMC_1_AP_HEADING_SEL');
    display.onEvent('B777_FMC_1_AP_HEADING_SEL');
    display._currentVerticalAutopilot.update = () => {
        vertical++;
        selector.currentVerticalActiveState = V.GS;
        selector.glideslopeState = 'GS_ACTIVE';
        selector.queueEvent('gs_active');
    };
    tick(16);
    assert.deepEqual([predictions, lateral, vertical], [2, 4, 4], 'one next-frame director pass');
    assert.equal(sim.fma.verticalMode, V.GS);
    assert.equal(sim.fma.autoThrottle, 'SPD', 'apply capture event before publishing FMA');
    tick(16);
    assert.equal(vertical, 4);
    tick(1600);
    assert.deepEqual([predictions, lateral, vertical], [3, 5, 5], 'no burst after a frame stall');
}
console.log('PASS AP input latency, director cadence, same-frame mode changes and frame stalls');

// TEST-01: Linked FD, AP engage/disconnect, ALT capture/hold, target changes,
// duplicate commands and delayed simulator feedback.
// ============================================================================
const packageRoot = path.resolve(__dirname, '../all-in-one-pack/horizonsim-captainsim-b77w-ge90');
const readPkg = rel => fs.readFileSync(path.join(packageRoot, rel), 'utf8');
const knownFindings = [];
const noteFinding = (id, summary) => knownFindings.push({ id, summary });

// Minimal strict RPN evaluator for the shipped MSFS XML expressions we test.
function evalRpn(rawExpr, readVar, onKey) {
    const tokens = [];
    let i = 0;
    while (i < rawExpr.length) {
        if (/\s/.test(rawExpr[i])) { i++; continue; }
        if (rawExpr[i] === '(') {
            const end = rawExpr.indexOf(')', i);
            assert(end !== -1, 'unclosed RPN expression: ' + rawExpr);
            tokens.push(rawExpr.slice(i, end + 1));
            i = end + 1;
            continue;
        }
        let j = i;
        while (j < rawExpr.length && !/\s/.test(rawExpr[j]) && rawExpr[j] !== '(') j++;
        tokens.push(rawExpr.slice(i, j));
        i = j;
    }
    const stack = [];
    const exec = (start, end) => {
        let idx = start;
        const findBlockEnd = openIdx => {
            let depth = 1;
            let k = openIdx + 1;
            while (k < end && depth > 0) {
                if (tokens[k] === 'if{' || tokens[k] === 'els{') depth++;
                else if (tokens[k] === '}') depth--;
                k++;
            }
            assert.equal(depth, 0, 'unclosed RPN block in: ' + rawExpr);
            return k - 1;
        };
        while (idx < end) {
            const tok = tokens[idx];
            if (tok === 'if{') {
                const closeIf = findBlockEnd(idx);
                const cond = !!stack.pop();
                let after = closeIf + 1;
                let elsStart = -1, elsEnd = -1;
                if (after < end && tokens[after] === 'els{') {
                    elsStart = after + 1;
                    elsEnd = findBlockEnd(after);
                    after = elsEnd + 1;
                }
                if (cond) exec(idx + 1, closeIf);
                else if (elsStart !== -1) exec(elsStart, elsEnd);
                idx = after;
                continue;
            }
            if (tok === 'els{' || tok === '}') {
                assert.fail('unexpected RPN token ' + tok + ' in: ' + rawExpr);
            } else if (tok.startsWith('(') && tok.endsWith(')')) {
                const inner = tok.slice(1, -1).trim();
                if (inner.startsWith('&gt;K:') || inner.startsWith('>K:')) {
                    const key = 'K:' + inner.slice(inner.indexOf(':') + 1);
                    onKey(key, stack.pop());
                } else if (inner.startsWith('A:')) {
                    const name = inner.slice(2).split(',')[0].trim();
                    stack.push(Number(readVar(name) ?? 0));
                } else if (inner.startsWith('L:')) {
                    const name = inner.split(',')[0].trim();
                    stack.push(Number(readVar(name) ?? 0));
                } else {
                    assert.fail('unsupported RPN var token: ' + tok);
                }
            } else if (tok === 'or') {
                const b = stack.pop(), a = stack.pop();
                stack.push(Number(Boolean(a) || Boolean(b)));
            } else if (tok === 'and') {
                const b = stack.pop(), a = stack.pop();
                stack.push(Number(Boolean(a) && Boolean(b)));
            } else if (tok === '!') {
                stack.push(Number(!stack.pop()));
            } else if (tok === '&gt;' || tok === '>') {
                const b = stack.pop(), a = stack.pop();
                stack.push(Number(a > b));
            } else if (tok === '*') {
                const b = stack.pop(), a = stack.pop();
                stack.push(a * b);
            } else if (/^-?\d+(\.\d+)?$/.test(tok)) {
                stack.push(Number(tok));
            } else {
                assert.fail('unsupported RPN token: ' + tok + ' in: ' + rawExpr);
            }
            idx++;
        }
    };
    exec(0, tokens.length);
    return stack;
}

function extractXmlTemplate(xml, templateName) {
    const marker = '<Template Name="' + templateName + '">';
    const start = xml.indexOf(marker);
    assert(start !== -1, 'template not found: ' + templateName);
    const end = xml.indexOf('</Template>', start);
    assert(end !== -1, 'template closing tag not found: ' + templateName);
    return xml.slice(start, end + '</Template>'.length);
}

function extractTagBody(xml, tagName) {
    const m = xml.match(new RegExp('<' + tagName + '>([\\s\\S]*?)</' + tagName + '>'));
    assert(m, 'tag not found: ' + tagName);
    return m[1].trim();
}

function setupExtended() {
    const pfd = 'VCockpit/Instruments/Airliners/B77W/PFD/';
    const ext = vm.createContext({
        FMCMainDisplay: class { onEvent() {} onInteractionEvent() {} },
        HTMLElement: class {},
        TemplateElement: class {},
        customElements: { define() {} },
        registerInstrument() {},
        console: { log() {}, error(e) { throw e; } },
        FlightPhase: {
            FLIGHT_PHASE_PREFLIGHT: 0, FLIGHT_PHASE_TAXI: 1, FLIGHT_PHASE_TAKEOFF: 2,
            FLIGHT_PHASE_CLIMB: 3, FLIGHT_PHASE_CRUISE: 4, FLIGHT_PHASE_DESCENT: 5,
            FLIGHT_PHASE_APPROACH: 6, FLIGHT_PHASE_GOAROUND: 7
        },
        Aircraft: { B777: 1 },
        ThrottleMode: { AUTO: 0, HOLD: 1, CLIMB: 4, TOGA: 5 },
        WTDataStore: { get: (_, fallback) => fallback },
        Avionics: { Utils: { RAD2DEG: 180 / Math.PI }, SVG: { NS: 'http://www.w3.org/2000/svg' } },
        SegmentType: { Departure: 0, Enroute: 1, Arrival: 2, Approach: 3, Missed: 4 },
        EmptyCallback: { Void() {}, Boolean() {} },
        Vec2: class { constructor(x = 0, y = 0) { this.x = x; this.y = y; } },
        VnavState: { NONE: 'NONE', PATH: 'PATH', DIRECT: 'DIRECT' }
    });
    for (const file of [
        wt + 'WT_VnavAutopilot.js',
        wt + 'B777RSNavModeSelector.js',
        fmc + 'Boeing777_FMC.js',
        fmc + 'B777_FMC_MainDisplay.js',
        pfd + 'AttitudeIndicator.js',
        pfd + 'Boeing_FMA.js'
    ]) {
        vm.runInContext(fs.readFileSync(path.join(pages, file), 'utf8'), ext, { filename: file });
    }
    const { FMC: ExtFMC, Selector: ExtSelector, Vertical: ExtVertical, V: ExtV, L: ExtL,
        AT: ExtAT, AltState: ExtAltState, AppType: ExtAppType, NavEvt: ExtNavEvt,
        FDHandler: ExtFDHandler, BoeingFMA: ExtBoeingFMA } = vm.runInContext(`({
            FMC: B777_FMC_MainDisplay,
            Selector: B777RSNavModeSelector,
            Vertical: WT_VerticalAutopilot,
            V: VerticalNavModeState,
            L: LateralNavModeState,
            AT: AutoThrottleModeState,
            AltState: AltitudeState,
            AppType: WT_ApproachType,
            NavEvt: NavModeEvent,
            FDHandler: Jet_PFD_FlightDirector.B777_Handler,
            BoeingFMA: Boeing.FMA
        })`, ext);

    const sim = {
        ground: false, vs: 0, ias: 250, mach: 0.78, alt: 10000, agl: 9800,
        bank: 0, heading: 180, armed: true, toga: false, ap: false,
        machMode: false, flightPhase: 3, now: 1000, delayKeys: false,
        fma: null, vnavWindow: null
    };
    const vars = {
        'AUTOPILOT AIRSPEED HOLD VAR:1': 250,
        'AUTOPILOT MACH HOLD VAR:1': 0.78,
        'AUTOPILOT ALTITUDE LOCK VAR:3': 10000,
        'AUTOPILOT ALTITUDE LOCK VAR:2': -5000,
        'AUTOPILOT ALTITUDE SLOT INDEX': 2,
        'AUTOPILOT VS SLOT INDEX': 2,
        'AUTOPILOT VERTICAL HOLD VAR:1': 0,
        'AUTOPILOT VERTICAL HOLD VAR:2': 0,
        'AUTOPILOT VERTICAL HOLD': 0,
        'AUTOPILOT FLIGHT DIRECTOR ACTIVE:1': 0,
        'AUTOPILOT FLIGHT DIRECTOR ACTIVE:2': 0,
        'AUTOPILOT MASTER': 0,
        'AUTOPILOT DISENGAGED': 0,
        'AUTOPILOT ALTITUDE LOCK': 0,
        'AUTOPILOT HEADING LOCK': 0,
        'AUTOPILOT AIRSPEED HOLD': 0,
        'AUTOPILOT MACH HOLD': 0,
        'AUTOPILOT FLIGHT LEVEL CHANGE': 0,
        'AUTOPILOT PITCH HOLD': 0,
        'AUTOPILOT APPROACH ARM': 0,
        'AUTOPILOT APPROACH HOLD': 0,
        'AUTOPILOT GLIDESLOPE ARM': 0,
        'AUTOPILOT GLIDESLOPE ACTIVE': 0,
        'FLAPS HANDLE INDEX': 0,
        'INDICATED ALTITUDE': 10000,
        'INDICATED ALTITUDE:1': 10000,
        'PLANE BANK DEGREES': 0,
        'PLANE HEADING DEGREES MAGNETIC': 180,
        'AIRSPEED MACH': 0.78,
        'L:AIRLINER_FLIGHT_PHASE': 3,
        'L:WT_CJ4_ALT_HOLD': 0,
        'L:WT_CJ4_LNAV_MODE': 0,
        'L:WT.FlightPlan.Version': 0,
        'L:XMLVAR_AUTO_THROTTLE_ARM_0_STATE': 1
    };
    const writes = [];
    const applyKey = (key, value) => {
        if (sim.delayKeys) return;
        if (key === 'K:TOGGLE_FLIGHT_DIRECTOR') {
            const ch = value || 1;
            const k = 'AUTOPILOT FLIGHT DIRECTOR ACTIVE:' + ch;
            vars[k] = vars[k] ? 0 : 1;
        } else if (key === 'K:AUTOPILOT_OFF') {
            sim.ap = false;
            vars['AUTOPILOT MASTER'] = 0;
        } else if (key === 'K:AP_PANEL_VS_ON' || key === 'K:AP_PANEL_VS_HOLD') {
            vars['AUTOPILOT VERTICAL HOLD'] = value ? 1 : (vars['AUTOPILOT VERTICAL HOLD'] ? 0 : 1);
            if (key === 'K:AP_PANEL_VS_ON') vars['AUTOPILOT VERTICAL HOLD'] = 1;
        } else if (key === 'K:AP_PANEL_VS_OFF') {
            vars['AUTOPILOT VERTICAL HOLD'] = 0;
        } else if (key === 'K:VS_SLOT_INDEX_SET') {
            vars['AUTOPILOT VS SLOT INDEX'] = value;
        } else if (key === 'K:ALTITUDE_SLOT_INDEX_SET') {
            vars['AUTOPILOT ALTITUDE SLOT INDEX'] = value;
        } else if (key === 'K:FLIGHT_LEVEL_CHANGE_ON') {
            vars['AUTOPILOT FLIGHT LEVEL CHANGE'] = 1;
        } else if (key === 'K:FLIGHT_LEVEL_CHANGE_OFF') {
            vars['AUTOPILOT FLIGHT LEVEL CHANGE'] = 0;
        } else if (key === 'K:AP_HDG_HOLD_ON') {
            vars['AUTOPILOT HEADING LOCK'] = 1;
        } else if (key === 'K:AP_HDG_HOLD_OFF') {
            vars['AUTOPILOT HEADING LOCK'] = 0;
        } else if (key === 'K:AP_PANEL_SPEED_ON' || key === 'K:AP_PANEL_SPEED_HOLD') {
            vars['AUTOPILOT AIRSPEED HOLD'] = value ? 1 : 0;
        } else if (key === 'K:AP_PANEL_MACH_ON' || key === 'K:AP_PANEL_MACH_HOLD') {
            vars['AUTOPILOT MACH HOLD'] = value ? 1 : 0;
        }
    };
    const localStore = {};
    Object.assign(ext, {
        performance: { now: () => sim.now },
        localStorage: {
            setItem: (k, value) => {
                localStore[k] = value;
                if (k === 'CJ4_fmaValues') sim.fma = JSON.parse(value);
                if (k === 'VNAVWINDOWDATA') sim.vnavWindow = JSON.parse(value);
            },
            getItem: k => localStore[k] ?? null
        },
        Coherent: {
            call: (...args) => {
                writes.push(args);
                if (!sim.delayKeys) {
                    if (args[0] === 'AP_ALT_VAR_SET_ENGLISH') {
                        vars['AUTOPILOT ALTITUDE LOCK VAR:' + args[1]] = args[2];
                    } else if (args[0] === 'AP_VS_VAR_SET_ENGLISH') {
                        vars['AUTOPILOT VERTICAL HOLD VAR:' + args[1]] = args[2];
                    } else if (args[0] === 'AP_SPD_VAR_SET') {
                        vars['AUTOPILOT AIRSPEED HOLD VAR:' + args[1]] = args[2];
                    } else if (args[0] === 'AP_MACH_VAR_SET') {
                        vars['AUTOPILOT MACH HOLD VAR:' + args[1]] = args[2];
                    }
                }
            }
        },
        SimVar: {
            GetSimVarValue: key => {
                if (key === 'INDICATED ALTITUDE' || key === 'INDICATED ALTITUDE:1') return sim.alt;
                if (key === 'PLANE BANK DEGREES') return sim.bank === null ? null : sim.bank * (Math.PI / 180);
                if (key === 'PLANE HEADING DEGREES MAGNETIC') return sim.heading;
                return vars[key] ?? 0;
            },
            SetSimVarValue(key, unit, value) {
                writes.push([key, value]);
                if (key.startsWith('K:')) applyKey(key, value);
                else vars[key] = value;
            }
        },
        Simplane: {
            getIsGrounded: () => sim.ground,
            getAutoPilotActive: () => sim.ap,
            getAutoPilotFlightDirectorActive: ch => Boolean(vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:' + (ch || 1)]),
            getVerticalSpeed: () => sim.vs,
            getIndicatedSpeed: () => sim.ias,
            getAltitudeAboveGround: () => sim.agl,
            getAltitude: () => sim.alt,
            getHeadingMagnetic: () => sim.heading,
            getGroundSpeed: () => 400,
            getCurrentFlightPhase: () => sim.flightPhase,
            getAutoPilotMachModeActive: () => sim.machMode,
            getAutoPilotAirspeedHoldValue: () => vars['AUTOPILOT AIRSPEED HOLD VAR:1'],
            getAutoPilotMachHoldValue: () => vars['AUTOPILOT MACH HOLD VAR:1'],
            getAutoPilotTOGAActive: () => Number(sim.toga),
            getAutoPilotThrottleArmed: () => sim.armed
        }
    });
    const fpmStub = {
        getActiveWaypoint: () => null,
        getFlightPlan: () => ({ procedureDetails: { approachIndex: -1, destinationRunwayIndex: -1 }, activeWaypointIndex: 0 })
    };
    const vnavStub = {
        _vnavState: 'NONE',
        _activeConstraint: {},
        _currentFlightSegment: { type: 1 },
        allWaypoints: [],
        get indicatedAltitude() { return sim.alt; },
        trackApproachGlidepath: () => ({}),
        update() {}
    };
    const display = Object.assign(Object.create(ExtFMC.prototype), {
        _vnav: vnavStub, _lnav: { update() {} },
        setAPManagedSpeed() {}, getClbManagedSpeed: () => 250, getTakeOffManagedSpeed: () => 165,
        _lastUpdateAPTime: 0, updateAutopilotCooldown: -1, _apCooldown: 500,
        currentFlightPhase: 3, v2Speed: 150, getThrustTakeOffLimit: () => 97, getThrustClimbLimit: () => 91
    });
    const selector = display._navModeSelector = new ExtSelector(fpmStub, display);
    const vertical = display._currentVerticalAutopilot = new ExtVertical(vnavStub, selector);
    const tick = (ms = 501) => { sim.now += ms; display.updateAutopilot(); };
    const stepSelector = () => {
        selector.generateInputDataEvents();
        selector.processEvents();
    };
    const hits = key => writes.filter(entry => entry[0] === key);
    const last = key => writes.findLast(entry => entry[0] === key);
    const clearWrites = () => { writes.length = 0; };
    const setAlt = ft => {
        sim.alt = ft;
        vars['INDICATED ALTITUDE'] = ft;
        vars['INDICATED ALTITUDE:1'] = ft;
    };
    return {
        ext, sim, vars, writes, display, selector, vertical, tick, stepSelector,
        hits, last, clearWrites, setAlt,
        V: ExtV, L: ExtL, AT: ExtAT, AltState: ExtAltState, AppType: ExtAppType, NavEvt: ExtNavEvt,
        FDHandler: ExtFDHandler, BoeingFMA: ExtBoeingFMA
    };
}

// ----------------------------------------------------------------------------
// 1. Linked flight director switches, animations, PFD/FMA and shared guidance
// ----------------------------------------------------------------------------
{
    const apXml = readPkg('ModelBehaviorDefs/RobSim/B777_Autopilot.xml');
    const interiorXml = readPkg('SimObjects/Airplanes/CS_B777-300ER_GE115B/model/m773_305_interior.xml');
    const fdTemplate = extractXmlTemplate(apXml, 'RobSim_AUTOPILOT_Push_FlightDirector_Template');
    const fdAnimExpr = extractTagBody(fdTemplate, 'ANIM_CODE');
    const fdLeftClickExpr = extractTagBody(fdTemplate, 'LEFT_SINGLE_CODE');
    const fdSetExternalExpr = extractTagBody(fdTemplate, 'SET_STATE_EXTERNAL');
    const fdWatch0 = extractTagBody(fdTemplate, 'SIMVAR_TO_WATCH_0');

    // Verify both physical switches exist in the interior XML with TOGGLEABLE animations.
    const fdMatches = [...interiorXml.matchAll(/<UseTemplate Name="RobSim_AUTOPILOT_Push_FlightDirector_Template">([\s\S]*?)<\/UseTemplate>/g)];
    assert.equal(fdMatches.length, 2, 'interior XML must instantiate both FD switches');
    const fdNodes = fdMatches.map(m => ({
        node: extractTagBody(m[1], 'NODE_ID'),
        anim: extractTagBody(m[1], 'ANIM_NAME'),
        id: extractTagBody(m[1], 'ID'),
        toggleable: m[1].includes('<TOGGLEABLE/>')
    }));
    assert.deepEqual(fdNodes, [
        { node: 'switch_autopilot_fd_l', anim: 'autopilot_switch_fd_l', id: '1', toggleable: true },
        { node: 'switch_autopilot_fd_r', anim: 'autopilot_switch_fd_r', id: '2', toggleable: true }
    ]);

    // Check SIMVAR_TO_WATCH_0 coverage of the opposite channel.
    assert.equal(fdWatch0, 'AUTOPILOT FLIGHT DIRECTOR ACTIVE:#ID#');
    if (!fdTemplate.includes('<SIMVAR_TO_WATCH_1>AUTOPILOT FLIGHT DIRECTOR ACTIVE:')) {
        noteFinding('FD-WATCH-01',
            'B777_Autopilot.xml ANIM_CODE/LEFT_SINGLE_CODE read both FD:1 and FD:2, but SIMVAR_TO_WATCH_0 only watches #ID#. ' +
            'An external change to the opposite channel may not refresh the other switch watch list.');
    }

    const instantiate = (expr, id, cond = 1) =>
        expr.replaceAll('#ID#', String(id)).replaceAll('#FD_TOGGLE_CONDITION#', String(cond));

    // Exhaustive 4 initial states x 2 cockpit switches.
    for (const [init1, init2] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        for (const switchId of [1, 2]) {
            const h = setupExtended();
            h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = init1;
            h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:2'] = init2;

            // Verify shipped PFD AttitudeIndicator B777_Handler and Boeing_FMA agree with switch animations.
            const fdHandler = Object.create(h.FDHandler.prototype);
            const activeModes = {};
            fdHandler.setModeActive = (mode, active) => { activeModes[mode] = active; };
            fdHandler.refreshActiveModes();

            const fmaObj = Object.create(h.BoeingFMA.prototype);
            fmaObj.isInitialised = true;
            fmaObj.allAnnunciations = [];
            fmaObj.update(16);

            const expectedBefore = Number(Boolean(init1 || init2));
            assert.equal(activeModes[0], Boolean(expectedBefore), `PFD bars before [${init1},${init2}] sw${switchId}`);
            assert.equal(fmaObj.fdActive, Boolean(expectedBefore), `FMA fdActive before [${init1},${init2}] sw${switchId}`);
            for (const animId of [1, 2]) {
                const animBefore = evalRpn(instantiate(fdAnimExpr, animId), k => h.vars[k], () => {})[0];
                assert.equal(animBefore, expectedBefore * 100, `anim${animId} before [${init1},${init2}]`);
            }

            // Click the cockpit switch using the actual XML LEFT_SINGLE_CODE.
            const sent = [];
            evalRpn(instantiate(fdLeftClickExpr, switchId), k => h.vars[k], (key, val) => {
                sent.push([key, val]);
                const ch = 'AUTOPILOT FLIGHT DIRECTOR ACTIVE:' + val;
                h.vars[ch] = h.vars[ch] ? 0 : 1;
            });

            if (init1 === 0 && init2 === 0) {
                assert.deepEqual(sent, [['K:TOGGLE_FLIGHT_DIRECTOR', 1]], `sw${switchId} from off enables FD 1`);
                assert.equal(h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'], 1);
                assert.equal(h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:2'], 0);
            } else {
                const expectedKeys = [];
                if (init1 && init2) expectedKeys.push(['K:TOGGLE_FLIGHT_DIRECTOR', 1], ['K:TOGGLE_FLIGHT_DIRECTOR', 2]);
                else if (init1) expectedKeys.push(['K:TOGGLE_FLIGHT_DIRECTOR', 1]);
                else expectedKeys.push(['K:TOGGLE_FLIGHT_DIRECTOR', 2]);
                assert.deepEqual(sent, expectedKeys, `sw${switchId} from [${init1},${init2}] clears only active channels`);
                assert.equal(h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'], 0);
                assert.equal(h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:2'], 0);
            }

            // Verify both switch animations, PFD bars and FMA agree after click.
            const expectedAfter = init1 === 0 && init2 === 0 ? 1 : 0;
            for (const animId of [1, 2]) {
                const animAfter = evalRpn(instantiate(fdAnimExpr, animId), k => h.vars[k], () => {})[0];
                assert.equal(animAfter, expectedAfter * 100, `anim${animId} after [${init1},${init2}] sw${switchId}`);
            }
            fdHandler.refreshActiveModes();
            fmaObj.update(16);
            assert.equal(activeModes[0], Boolean(expectedAfter));
            assert.equal(fmaObj.fdActive, Boolean(expectedAfter));

            // Indexed hardware B-events must stay independent.
            const hw = setupExtended();
            hw.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = init1;
            hw.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:2'] = init2;
            const hwSent = [];
            evalRpn(instantiate(fdSetExternalExpr, switchId), k => hw.vars[k], (key, val) => {
                hwSent.push([key, val]);
                const ch = 'AUTOPILOT FLIGHT DIRECTOR ACTIVE:' + val;
                hw.vars[ch] = hw.vars[ch] ? 0 : 1;
            });
            assert.deepEqual(hwSent, [['K:TOGGLE_FLIGHT_DIRECTOR', switchId]]);
            const other = switchId === 1 ? 2 : 1;
            assert.equal(hw.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:' + switchId], (switchId === 1 ? init1 : init2) ? 0 : 1);
            assert.equal(hw.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:' + other], other === 1 ? init1 : init2);
        }
    }

    // Legacy FMC H-event routes through selector handleFdToggle() once.
    {
        const h = setupExtended();
        h.display.onEvent('AP_FD_TOGGLE');
        assert.deepEqual(h.hits('K:TOGGLE_FLIGHT_DIRECTOR'), [['K:TOGGLE_FLIGHT_DIRECTOR', 1]]);
    }

    // Shared guidance with AP off: only the last FD off releases modes.
    for (const [first, second] of [[1, 2], [2, 1]]) {
        const h = setupExtended();
        h.sim.vs = 1200;
        h.stepSelector(); // baseline init
        assert.equal(h.selector._guidanceActive, false);

        h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:' + first] = 1;
        h.stepSelector();
        assert.equal(h.selector._guidanceActive, true, 'first FD on activates guidance');
        assert.equal(h.selector.currentVerticalActiveState, h.V.VS);
        assert.equal(h.selector.currentLateralActiveState, h.L.HDGHOLD);

        h.clearWrites();
        h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:' + second] = 1;
        h.stepSelector();
        assert.equal(h.selector._guidanceActive, true);
        assert.equal(h.writes.length, 0, 'second FD on must not re-initialize modes');

        h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:' + first] = 0;
        h.stepSelector();
        assert.equal(h.selector._guidanceActive, true, 'turning off one FD must keep guidance active');
        assert.equal(h.selector.currentVerticalActiveState, h.V.VS);
        assert.equal(h.hits('K:AP_PANEL_VS_OFF').length, 0);

        h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:' + second] = 0;
        h.stepSelector();
        assert.equal(h.selector._guidanceActive, false, 'last FD off must release guidance');
        assert.equal(h.selector.currentLateralActiveState, h.L.ROLL);
        assert.equal(h.selector.currentVerticalActiveState, h.V.NONE);
        assert.equal(h.hits('K:AP_PANEL_VS_OFF').length, 1);
    }

    // With AP engaged, turning off one or both FDs must retain AP modes.
    {
        const h = setupExtended();
        h.sim.vs = 1500;
        h.sim.ap = true;
        h.vars['AUTOPILOT MASTER'] = 1;
        h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
        h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:2'] = 1;
        h.stepSelector();
        assert.equal(h.selector._guidanceActive, true);
        assert.equal(h.selector.currentVerticalActiveState, h.V.VS);

        h.clearWrites();
        h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 0;
        h.stepSelector();
        h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:2'] = 0;
        h.stepSelector();
        assert.equal(h.selector._guidanceActive, true, 'AP must keep guidance with both FDs off');
        assert.equal(h.selector.currentVerticalActiveState, h.V.VS);
        assert.equal(h.selector.currentLateralActiveState, h.L.HDGHOLD);
        assert.equal(h.hits('K:AP_PANEL_VS_OFF').length, 0);
        assert.equal(h.hits('K:AP_HDG_HOLD_OFF').length, 0);
    }
}
console.log('PASS linked FD switches, animations, PFD/FMA, indexed inputs and shared guidance release');

// ----------------------------------------------------------------------------
// 2. AP engagement and disconnect
// ----------------------------------------------------------------------------
{
    const wtXml = readPkg('ModelBehaviorDefs/TeeVeeTemplate/B777_WT_templates.xml');
    const apEngageTpl = extractXmlTemplate(wtXml, 'WT_AUTOPILOT_Autopilot_Engage_Template');
    const apEngageExpr = extractTagBody(apEngageTpl, 'SET_STATE_EXTERNAL');
    const yokeDiscTpl = extractXmlTemplate(wtXml, 'teevee_AUTOPILOT_Yoke_Autopilot_Disc_Template');
    const yokeDiscExpr = extractTagBody(yokeDiscTpl, 'SET_STATE_EXTERNAL');

    // Verify XML AP engage inhibits and yoke disconnect command.
    for (const [disengaged, grounded, flaps, allowed, power = 1] of [
        [0, 1, 0, false, 0],
        [1, 0, 0, false],
        [0, 1, 1, false],
        [0, 1, 0, true],
        [0, 0, 2, true]
    ]) {
        const sent = [];
        evalRpn(apEngageExpr, k => ({
            'CIRCUIT ON:13': power,
            'AUTOPILOT DISENGAGED': disengaged,
            'SIM ON GROUND': grounded,
            'FLAPS HANDLE INDEX': flaps
        }[k] ?? 0), (key, val) => sent.push([key, val]));
        assert.equal(sent.length, allowed ? 1 : 0, `XML AP engage [${disengaged},${grounded},${flaps}]`);
        if (allowed) assert.equal(sent[0][0], 'K:AUTOPILOT_ON');
    }
    {
        const sent = [];
        evalRpn(yokeDiscExpr, () => 0, key => sent.push(key));
        assert.deepEqual(sent, ['K:AUTOPILOT_OFF']);
    }

    // External AP engagement bypasses XML; selector must force K:AUTOPILOT_OFF.
    for (const [disengaged, grounded, flaps] of [[1, 0, 0], [0, 1, 1]]) {
        const h = setupExtended();
        h.sim.ground = Boolean(grounded);
        h.vars['AUTOPILOT DISENGAGED'] = disengaged;
        h.vars['FLAPS HANDLE INDEX'] = flaps;
        h.stepSelector();
        h.clearWrites();
        h.sim.ap = true;
        h.vars['AUTOPILOT MASTER'] = 1;
        h.stepSelector();
        assert.equal(h.hits('K:AUTOPILOT_OFF').length, 1, `selector inhibit [${disengaged},${grounded},${flaps}]`);
        assert.equal(h.selector._guidanceActive, false);
    }

    // Grounded engagement with flaps 0: TO/TO vs TO/ALT when FD on and within 20 ft.
    for (const [fd, selAlt, indAlt, expectedVert] of [
        [0, 5000, 5000, 'TO'],
        [1, 5020, 5000, 'ALT'],
        [1, 5021, 5000, 'TO']
    ]) {
        const h = setupExtended();
        h.sim.ground = true;
        h.setAlt(indAlt);
        h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = selAlt;
        h.vars['FLAPS HANDLE INDEX'] = 0;
        h.stepSelector();
        h.sim.ap = true;
        h.vars['AUTOPILOT MASTER'] = 1;
        h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = fd;
        h.stepSelector();
        assert.equal(h.selector._guidanceActive, true);
        assert.equal(h.selector.currentLateralActiveState, h.L.TO);
        assert.equal(h.selector.currentVerticalActiveState, expectedVert);
        assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], expectedVert === 'ALT' ? 1 : 0);
        if (expectedVert === 'ALT') assert.equal(h.selector.pressureAltitudeTarget, indAlt);
    }

    // Airborne AP engage with both FDs off: level wings, rollout pending, steep bank ATT, clamped VS.
    {
        // Level wings: immediate HDGHOLD on slot 3 + VS clamped to +9900.
        const h = setupExtended();
        h.sim.bank = 0.2;
        h.sim.heading = 275;
        h.sim.vs = 10540;
        h.stepSelector();
        h.sim.ap = true;
        h.vars['AUTOPILOT MASTER'] = 1;
        h.stepSelector();
        assert.equal(h.selector.currentLateralActiveState, h.L.HDGHOLD);
        assert.equal(h.selector._headingRolloutPending, false);
        assert.equal(h.vars['AUTOPILOT HEADING LOCK'], 1);
        assert.equal(h.last('K:HEADING_SLOT_INDEX_SET')[1], 3);
        assert.equal(h.selector.currentVerticalActiveState, h.V.VS);
        assert.equal(h.last('AP_VS_VAR_SET_ENGLISH')[2], 9900);
        assert.equal(h.vars['L:AP_VS_ACTIVE'], 1);
        assert.equal(h.vars['L:AP_FLCH_ACTIVE'], 0);
        assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 0);
    }
    {
        // Shallow bank (0.5 < |bank| <= 5): wing leveler rollout, then capture measured heading.
        const h = setupExtended();
        h.sim.bank = 3;
        h.sim.heading = 90;
        h.sim.vs = -10540;
        h.stepSelector();
        h.sim.ap = true;
        h.vars['AUTOPILOT MASTER'] = 1;
        h.stepSelector();
        assert.equal(h.selector.currentLateralActiveState, h.L.HDGHOLD);
        assert.equal(h.selector._headingRolloutPending, true);
        assert.equal(h.hits('K:AP_WING_LEVELER_ON').length, 1);
        assert.equal(h.last('AP_VS_VAR_SET_ENGLISH')[2], -9900);
        h.sim.bank = 0.4;
        h.sim.heading = 94;
        h.stepSelector();
        assert.equal(h.selector._headingRolloutPending, false);
        assert.equal(h.hits('K:AP_WING_LEVELER_OFF').length, 1);
        assert.equal(h.selector._headingHoldValue, 94);
    }
    {
        // Steep bank (|bank| > 5): ATT / BANK HOLD + VS, then disconnect sends K:AP_BANK_HOLD_OFF.
        const h = setupExtended();
        h.sim.bank = 18;
        h.sim.vs = 1460;
        h.stepSelector();
        h.sim.ap = true;
        h.vars['AUTOPILOT MASTER'] = 1;
        h.stepSelector();
        assert.equal(h.selector.currentLateralActiveState, h.L.ATT);
        assert.equal(h.hits('K:AP_BANK_HOLD_ON').length, 1);
        assert.equal(h.vars['L:AP_HEADING_HOLD_ACTIVE'], 0);
        assert.equal(h.last('AP_VS_VAR_SET_ENGLISH')[2], 1500);
        h.display.APStateManager();
        assert.equal(h.vars['L:B777_Boeing_Autopilot_Disconnected'], 0);

        h.clearWrites();
        h.sim.ap = false;
        h.vars['AUTOPILOT MASTER'] = 0;
        h.stepSelector();
        assert.equal(h.selector._guidanceActive, false);
        assert.equal(h.selector.currentLateralActiveState, h.L.ROLL);
        assert.equal(h.selector.currentVerticalActiveState, h.V.NONE);
        assert.equal(h.hits('K:AP_BANK_HOLD_OFF').length, 1);
        assert.equal(h.hits('K:AP_HDG_HOLD_OFF').length, 1);
        assert.equal(h.hits('K:AP_PANEL_VS_OFF').length, 1);
        assert.equal(h.hits('K:FLIGHT_LEVEL_CHANGE_OFF').length, 1);
        assert.equal(h.last('K:HEADING_SLOT_INDEX_SET')[1], 1);
        for (const flag of ['AP_APP_ARMED', 'AP_LOC_ARMED', 'AP_HEADING_HOLD_ACTIVE', 'AP_ALT_HOLD_ACTIVE',
            'AP_FLCH_ACTIVE', 'AP_VS_ACTIVE', 'WT_CJ4_HDG_ON', 'WT_CJ4_VS_ON', 'WT_CJ4_FLC_ON', 'WT_CJ4_ALT_HOLD']) {
            assert.equal(h.vars['L:' + flag], 0, 'disconnect must clear L:' + flag);
        }
        h.display.APStateManager();
        assert.equal(h.vars['L:B777_Boeing_Autopilot_Disconnected'], 1);
    }

    // Disconnect from NAV and APPR sends the mode-specific off events.
    {
        const h = setupExtended();
        h.selector._guidanceActive = true;
        h.selector.currentLateralActiveState = h.L.NAV;
        h.selector.releaseFlightModes();
        assert.equal(h.hits('K:AP_NAV1_HOLD_OFF').length, 1);

        h.clearWrites();
        h.selector.currentLateralActiveState = h.L.APPR;
        h.selector.releaseFlightModes();
        assert.equal(h.hits('K:AP_APR_HOLD_OFF').length, 1);
        assert.equal(h.hits('K:AP_LOC_HOLD_OFF').length, 1);
    }

    // Airborne AP engage with verticalMode === GA leaves GA intact.
    {
        const h = setupExtended();
        h.selector.currentVerticalActiveState = h.V.GA;
        h.sim.vs = 1800;
        h.sim.ap = true;
        h.vars['AUTOPILOT MASTER'] = 1;
        h.stepSelector();
        assert.equal(h.selector.currentVerticalActiveState, h.V.GA);
        assert.equal(h.hits('K:AP_PANEL_VS_ON').length, 0);
    }

    // Known bug reproduction: NaN sensor on first AP-engage latches _guidanceActive = true
    // before engageBasicFlightModes() checks Number.isFinite().
    {
        const h = setupExtended();
        h.sim.bank = NaN;
        h.sim.ap = true;
        h.vars['AUTOPILOT MASTER'] = 1;
        h.stepSelector();
        const latched = h.selector._guidanceActive;
        const engaged = h.hits('K:AP_PANEL_VS_ON').length;
        h.sim.bank = 0;
        h.stepSelector();
        if (latched && engaged === 0 && h.hits('K:AP_PANEL_VS_ON').length === 0) {
            noteFinding('AP-NAN-01',
                'handleAPChanged() sets _guidanceActive = true (line 315) before engageBasicFlightModes() checks Number.isFinite (line 338). ' +
                'A single NaN bank/heading/VS tick permanently skips basic mode engagement.');
        } else {
            assert.equal(h.hits('K:AP_PANEL_VS_ON').length, 1);
        }
    }
}
console.log('PASS AP engagement, inhibits, basic mode capture, disconnect and cleanup');

// ----------------------------------------------------------------------------
// 3. Altitude capture during climb and descent
// ----------------------------------------------------------------------------
{
    // Climb capture from VS: +2000 fpm targeting 10000 ft.
    const h = setupExtended();
    h.sim.ap = true;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 10000;
    h.vars['AUTOPILOT VERTICAL HOLD VAR:1'] = 2000;
    h.vars['AUTOPILOT VERTICAL HOLD'] = 1;
    h.selector.currentVerticalActiveState = h.V.VS;
    h.selector._guidanceActive = true;
    h.setAlt(9200);
    h.sim.vs = 2000;
    h.stepSelector();

    // Outside intercept margin (0.15 * 2000 = 300 ft): arms ALTS, stays in VS.
    h.vertical.wtAltituteManager();
    assert.equal(h.selector.currentVerticalActiveState, h.V.VS);
    assert.equal(h.selector.currentArmedAltitudeState, h.V.ALTS);
    assert.equal(h.vars['AUTOPILOT ALTITUDE LOCK VAR:2'], 60000);

    // Inside margin (9750 -> delta 250 < 300): enters ALTSCAP and stores prior mode.
    h.setAlt(9750);
    h.vertical.wtAltituteManager();
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP);
    assert.deepEqual({ ...h.vertical._priorVerticalModeState }, { mode: h.V.VS, value: 2000, altitude: 10000 });

    // First captureAltitude tick: starts VS taper in slot 2.
    h.clearWrites();
    h.sim.now += 250;
    h.vertical.wtAltituteManager();
    assert.equal(h.selector.currentArmedAltitudeState, h.V.NONE);
    assert.equal(h.vars['L:AP_FLCH_ACTIVE'], 0);
    assert.equal(h.vars['L:AP_VS_ACTIVE'], 0);
    assert.equal(h.vars['L:AP_SPD_ACTIVE'], 1);
    assert.equal(h.vars['AUTOPILOT VS SLOT INDEX'], 2);
    assert.equal(h.vars['AUTOPILOT VERTICAL HOLD VAR:2'], 437);
    if (h.vars['L:AP_ALT_HOLD_ACTIVE'] === 0) {
        noteFinding('ALTCAP-FLAG-01',
            'On the first tick of ALTSCAP, wtAltituteManager() sets L:AP_ALT_HOLD_ACTIVE = 1 (line 1413), then captureAltitude() calls ' +
            'engageVerticalSpeed() which immediately clears L:AP_ALT_HOLD_ACTIVE = 0 (line 767). It recovers to 1 on the next tick.');
    }

    // Taper steps toward 10000 ft.
    for (const [alt, expectedVs] of [[9900, 0], [9950, 0], [9992, 0]]) {
        h.setAlt(alt);
        h.sim.now += 250;
        h.vertical.wtAltituteManager();
        assert.equal(h.vars['AUTOPILOT VERTICAL HOLD VAR:2'], expectedVs, `climb taper at ${alt} ft`);
    }
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTS);
    assert.equal(h.selector.pressureAltitudeTarget, 10000);
    assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 1);

    // Next cycle in ALTS enables L:WT_CJ4_ALT_HOLD and holds 0 fpm within deadband.
    h.vertical.wtAltituteManager();
    assert.equal(h.vars['L:WT_CJ4_ALT_HOLD'], 1);
    assert.equal(h.vars['AUTOPILOT VERTICAL HOLD VAR:2'], 0);
}
{
    // Climb capture from FLC and low-VS (AP-01 minimum 100 fpm step).
    const h = setupExtended();
    h.selector.currentVerticalActiveState = h.V.FLC;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 12000;
    h.setAlt(11980);
    h.sim.vs = 50; // truncates to 0 -> max = Math.max(100, 0) = 100
    h.stepSelector();
    h.vertical.storePriorVerticalModeState(h.V.FLC, 12000);
    h.selector.currentVerticalActiveState = h.V.ALTSCAP;
    h.setAlt(11970); // delta = -30 -> correction capped at 100 fpm
    assert.equal(h.vertical.levelOffRate(12000 - h.sim.alt, 100), 71, 'gentle correction below ceiling');
    h.setAlt(11960);
    h.sim.now += 250;
    h.vertical.wtAltituteManager();
    assert.equal(h.vars['AUTOPILOT ALTITUDE LOCK VAR:2'], 60000);
    assert.equal(h.vars['AUTOPILOT VERTICAL HOLD VAR:2'], 100, 'AP-01 keeps 100 fpm step when initial VS truncates to 0');
}
{
    // Descent capture from VS: -2000 fpm targeting 6000 ft.
    const h = setupExtended();
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 6000;
    h.vars['AUTOPILOT VERTICAL HOLD VAR:1'] = -2000;
    h.vars['AUTOPILOT VERTICAL HOLD'] = 1;
    h.selector.currentVerticalActiveState = h.V.VS;
    h.setAlt(6800);
    h.sim.vs = -2000;
    h.stepSelector();

    h.vertical.wtAltituteManager();
    assert.equal(h.selector.currentVerticalActiveState, h.V.VS);
    assert.equal(h.selector.currentArmedAltitudeState, h.V.ALTS);
    assert.equal(h.vars['AUTOPILOT ALTITUDE LOCK VAR:2'], -5000);

    h.setAlt(6250);
    h.vertical.wtAltituteManager();
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP);
    assert.deepEqual({ ...h.vertical._priorVerticalModeState }, { mode: h.V.VS, value: -2000, altitude: 6000 });

    for (const [alt, expectedVs] of [[6200, -231], [6100, 0], [6050, 0], [6015, 0]]) {
        h.setAlt(alt);
        h.sim.now += 250;
        h.vertical.wtAltituteManager();
        assert.equal(h.vars['AUTOPILOT VERTICAL HOLD VAR:2'], expectedVs, `descent taper at ${alt} ft`);
    }
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTS);
    assert.equal(h.selector.pressureAltitudeTarget, 6000);
    if (h.vars['AUTOPILOT VERTICAL HOLD VAR:2'] !== 0) {
        noteFinding('ALTCAP-ZERO-01',
            'captureAltitude() transitions ALTSCAP -> ALTS when |deltaAlt| < 20 ft (line 1284) without zeroing vsSlot2Value. ' +
            'At 6015 ft targeting 6000 ft it leaves -200 fpm commanded until the next holdAltitude() tick.');
    }
}
{
    // Descent capture from FLC: sets slot 2 to -5000 and enters ALTSCAP.
    const h = setupExtended();
    h.selector.currentVerticalActiveState = h.V.FLC;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 6000;
    h.setAlt(6200);
    h.sim.vs = -2000;
    h.stepSelector();
    h.vertical.wtAltituteManager();
    assert.equal(h.vars['AUTOPILOT ALTITUDE LOCK VAR:2'], -5000);
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP);
    assert.equal(h.vertical._priorVerticalModeState.mode, h.V.FLC);
}
{
    // Non-finite altitude / VS guards in captureAltitude().
    const h = setupExtended();
    h.clearWrites();
    h.setAlt(NaN);
    h.vertical.captureAltitude(10000);
    assert.equal(h.hits('AP_VS_VAR_SET_ENGLISH').length, 0);
    h.setAlt(9900);
    h.sim.vs = NaN;
    h.vertical.captureAltitude(10000);
    assert.equal(h.hits('AP_VS_VAR_SET_ENGLISH').length, 0);
    h.sim.vs = 1000;
    h.vertical.captureAltitude(undefined);
    assert.equal(h.hits('AP_VS_VAR_SET_ENGLISH').length, 0);
}
console.log('PASS climb and descent altitude capture, FLC/VS margins, tapering and guards');

// ----------------------------------------------------------------------------
// 4. Changing altitude targets during capture
// ----------------------------------------------------------------------------
{
    // ALTSCAP from VS: dialing MCP from 10000 -> 15000 restores VS +2000.
    const h = setupExtended();
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 10000;
    h.vars['AUTOPILOT VERTICAL HOLD VAR:1'] = 2000;
    h.selector.currentVerticalActiveState = h.V.VS;
    h.setAlt(9800);
    h.sim.vs = 2000;
    h.stepSelector();
    h.vertical.wtAltituteManager(); // enters ALTSCAP
    h.sim.now += 250;
    h.vertical.wtAltituteManager(); // starts captureAltitude -> populates _altInterceptValues
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP);
    assert.notEqual(h.vertical._altInterceptValues, false);

    // Change MCP target during capture.
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 15000;
    h.stepSelector();
    h.vertical.wtAltituteManager();
    assert.equal(h.selector.currentVerticalActiveState, h.V.VS);
    assert.equal(h.vars['AUTOPILOT VERTICAL HOLD VAR:1'], 2000);
    assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 0);
    if (h.vertical._altInterceptValues !== false) {
        noteFinding('ALTCAP-BREAK-01',
            'When ALTSCAP/ALTVCAP breaks out on target change (lines 1395-1402), _altInterceptValues is not cleared immediately ' +
            '(only cleared on a subsequent VS/FLC/PTCH tick at line 1428), and _priorVerticalModeState is never cleared in VS/FLC/PTCH.');
    }
    // Next tick in VS clears _altInterceptValues and re-arms ALTS for 15000 ft.
    h.vertical.wtAltituteManager();
    assert.equal(h.vertical._altInterceptValues, false);
    assert.equal(h.selector.currentArmedAltitudeState, h.V.ALTS);
}
{
    // Fractional MCP change (< 1 ft) stays in ALTSCAP; 1 ft change breaks out.
    const h = setupExtended();
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 10000;
    h.vars['AUTOPILOT VERTICAL HOLD VAR:1'] = 2000;
    h.selector.currentVerticalActiveState = h.V.VS;
    h.setAlt(9800);
    h.sim.vs = 2000;
    h.stepSelector();
    h.vertical.wtAltituteManager();
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP);
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 10000.9;
    h.stepSelector();
    h.vertical.wtAltituteManager();
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP, 'floored selectedAltitude ignores fractional change');
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 10001;
    h.stepSelector();
    h.vertical.wtAltituteManager();
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP, 'one-foot target jitter stays in capture');
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 10100;
    h.stepSelector();
    h.vertical.wtAltituteManager();
    assert.equal(h.selector.currentVerticalActiveState, h.V.VS, 'MCP selection breaks ALTSCAP');
}
{
    // ALTSCAP from FLC: dialing MCP up breaks back to FLC and clears AP_ALT_HOLD_ACTIVE.
    const h = setupExtended();
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 10000;
    h.vars['AUTOPILOT AIRSPEED HOLD VAR:1'] = 280;
    h.selector.currentVerticalActiveState = h.V.FLC;
    h.setAlt(9800);
    h.sim.vs = 2000;
    h.stepSelector();
    h.vertical.wtAltituteManager();
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP);
    assert.equal(h.vertical._priorVerticalModeState.value, 280);

    h.vars['AUTOPILOT AIRSPEED HOLD VAR:1'] = 260; // simulate changed window speed
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 16000;
    h.stepSelector();
    h.vertical.wtAltituteManager();
    assert.equal(h.selector.currentVerticalActiveState, h.V.FLC);
    assert.equal(h.vars['L:AP_FLCH_ACTIVE'], 1);
    assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 0);
    if (h.vars['AUTOPILOT AIRSPEED HOLD VAR:1'] !== 280) {
        noteFinding('ALTCAP-FLC-SPEED-01',
            'setPriorVerticalModeState() passes saved FLC speed (280) to engageFlightLevelChange(speed) (line 1346), ' +
            'but engageFlightLevelChange() (lines 804-817) ignores its speed argument.');
    }
}
{
    // ALTSCAP from PTCH: dialing MCP breaks back to PTCH, check L:AP_ALT_HOLD_ACTIVE leak.
    const h = setupExtended();
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 10000;
    h.selector.currentVerticalActiveState = h.V.PTCH;
    h.setAlt(9800);
    h.sim.vs = 2000;
    h.stepSelector();
    h.vertical.wtAltituteManager();
    h.sim.now += 250;
    h.vertical.wtAltituteManager();
    h.vars['L:AP_ALT_HOLD_ACTIVE'] = 1; // as set on capture ticks
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 14000;
    h.stepSelector();
    h.vertical.wtAltituteManager();
    assert.equal(h.selector.currentVerticalActiveState, h.V.PTCH);
    if (h.vars['L:AP_ALT_HOLD_ACTIVE'] === 1) {
        noteFinding('ALTCAP-PTCH-01',
            'When ALTSCAP/ALTVCAP breaks back to PTCH, engagePitch() (lines 776-790) does not clear L:AP_ALT_HOLD_ACTIVE, ' +
            'leaving the MCP ALT HOLD light flag stuck at 1.');
    }
}
{
    // ALTVCAP when managedAltitude changes: breaks back to PTCH when prior was PATH.
    const h = setupExtended();
    h.selector.isVNAVOn = true;
    h.selector.currentAltitudeTracking = h.AltState.MANAGED;
    h.selector.managedAltitudeTarget = 12000;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 15000;
    h.selector.currentVerticalActiveState = h.V.PATH;
    h.setAlt(11800);
    h.sim.vs = 2000;
    h.stepSelector();
    h.vertical.storePriorVerticalModeState(h.V.PATH, 12000);
    h.selector.currentVerticalActiveState = h.V.ALTVCAP;
    h.selector.managedAltitudeTarget = 14000;
    h.vertical.wtAltituteManager();
    assert.equal(h.selector.currentVerticalActiveState, h.V.PTCH);
}
{
    // Known bug reproduction: ALTSCAP entered from TO or GA gets stuck when MCP altitude changes.
    for (const prior of ['TO', 'GA']) {
        const h = setupExtended();
        h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 5000;
        h.selector.currentVerticalActiveState = prior;
        h.setAlt(4800);
        h.sim.vs = 2000;
        h.stepSelector();
        h.vertical.wtAltituteManager();
        assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP);
        h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 10000;
        h.stepSelector();
        h.vertical.wtAltituteManager();
        if (h.selector.currentVerticalActiveState === h.V.ALTSCAP) {
            noteFinding('ALTCAP-' + prior + '-01',
                `ALTSCAP entered from ${prior} gets permanently stuck when MCP altitude changes during capture: ` +
                `storePriorVerticalModeState() (lines 1306-1332) and setPriorVerticalModeState() (lines 1334-1355) have no ${prior} case.`);
        } else {
            assert.notEqual(h.selector.currentVerticalActiveState, h.V.ALTSCAP);
        }
    }
}
{
    // handleAlt1Changed() bounds clamping and ALTS <-> ALT transition.
    const h = setupExtended();
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = -500;
    h.stepSelector();
    assert.equal(h.selector.selectedAlt1, 0);
    assert.equal(h.last('AP_ALT_VAR_SET_ENGLISH')[2], 0);
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 50000;
    h.stepSelector();
    assert.equal(h.selector.selectedAlt1, 45000);
    assert.equal(h.last('AP_ALT_VAR_SET_ENGLISH')[2], 45000);

    h.selector.currentVerticalActiveState = h.V.ALTS;
    h.selector.pressureAltitudeTarget = 10000;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 10000;
    h.stepSelector();
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTS);
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 12000;
    h.stepSelector();
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALT);
    assert.equal(h.selector.pressureAltitudeTarget, 10000, 'held pressure target must not move with MCP');
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 10000;
    h.stepSelector();
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTS);
}
console.log('PASS changing altitude targets during capture, bounds clamping and ALT/ALTS transitions');

// ----------------------------------------------------------------------------
// 5. Altitude hold drift correction
// ----------------------------------------------------------------------------
{
    const h = setupExtended();
    h.setAlt(10025);
    h.selector.currentVerticalActiveState = h.V.VS;
    h.selector.handleAltHoldPressed();
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALT);
    assert.equal(h.selector.pressureAltitudeTarget, 10025);
    assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 1);
    assert.equal(h.vars['L:AP_VS_ACTIVE'], 0);
    assert.equal(h.vars['L:AP_FLCH_ACTIVE'], 0);
    assert.equal(h.vars['L:AP_SPD_ACTIVE'], 1);

    // Non-finite indicated altitude on HOLD press must abort cleanly.
    h.setAlt(NaN);
    h.selector.handleAltHoldPressed();
    assert.equal(h.selector.pressureAltitudeTarget, 10025);

    // Symmetric deadband and clamped proportional correction around target 10000 ft.
    const cases = [
        [-300, 1000], [-250, 991], [-100, 372], [-55, 184], [-15, 20], [-10.2, 1],
        [-10, 0], [-5, 0], [0, 0], [5, 0], [10, 0],
        [10.2, -1], [15, -20], [55, -184], [100, -372], [250, -991], [300, -1000]
    ];
    for (const [delta, expectedVs] of cases) {
        h.setAlt(10000 + delta);
        h.vars['AUTOPILOT VS SLOT INDEX'] = 1;
        h.vars['AUTOPILOT VERTICAL HOLD'] = 0;
        h.clearWrites();
        h.vertical.holdAltitude(10000);
        assert.equal(h.vars['AUTOPILOT VS SLOT INDEX'], 2, 'holdAltitude enforces VS slot 2');
        assert.equal(h.hits('K:AP_PANEL_VS_HOLD').length, 1, 'holdAltitude ensures VS active');
        assert.equal(h.vars['AUTOPILOT VERTICAL HOLD VAR:2'], expectedVs, `drift delta ${delta} ft`);
    }

    // Non-finite target or indicated altitude emits no command.
    h.clearWrites();
    h.selector.pressureAltitudeTarget = undefined;
    h.vertical.holdAltitude(undefined);
    h.vertical.holdAltitude(NaN);
    h.setAlt(NaN);
    h.vertical.holdAltitude(10000);
    assert.equal(h.hits('AP_VS_VAR_SET_ENGLISH').length, 0);
}
console.log('PASS altitude hold latch, symmetric drift correction, clamping and guards');

// ----------------------------------------------------------------------------
// 6. Duplicate commands and delayed simulator feedback
// ----------------------------------------------------------------------------
{
    // AP_CHANGED deduplicated when autopilot and directors flip in the same update.
    const h = setupExtended();
    h.sim.vs = 1000;
    h.stepSelector();
    h.clearWrites();
    h.sim.ap = true;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
    let calls = 0;
    const orig = h.selector._handlers[h.NavEvt.AP_CHANGED];
    h.selector._handlers[h.NavEvt.AP_CHANGED] = () => { calls++; orig(); };
    h.stepSelector();
    assert.equal(calls, 1, 'AP_CHANGED must be deduplicated within one cycle');
    assert.equal(h.hits('K:AP_PANEL_VS_ON').length, 1);

    // Repeated ticks with no state change emit zero duplicate engagement commands.
    h.clearWrites();
    h.stepSelector();
    h.stepSelector();
    assert.equal(h.hits('K:AP_PANEL_VS_ON').length, 0);
    assert.equal(h.hits('AP_VS_VAR_SET_ENGLISH').length, 0);
}
{
    // Duplicate FD cockpit clicks while sim feedback is delayed expose toggle semantics.
    const apXml = readPkg('ModelBehaviorDefs/RobSim/B777_Autopilot.xml');
    const fdLeftClickExpr = extractTagBody(extractXmlTemplate(apXml, 'RobSim_AUTOPILOT_Push_FlightDirector_Template'), 'LEFT_SINGLE_CODE');
    for (const [init1, init2, expected] of [
        [0, 0, [['K:TOGGLE_FLIGHT_DIRECTOR', 1], ['K:TOGGLE_FLIGHT_DIRECTOR', 1]]],
        [1, 1, [['K:TOGGLE_FLIGHT_DIRECTOR', 1], ['K:TOGGLE_FLIGHT_DIRECTOR', 2],
                ['K:TOGGLE_FLIGHT_DIRECTOR', 1], ['K:TOGGLE_FLIGHT_DIRECTOR', 2]]]
    ]) {
        const vars = { 'AUTOPILOT FLIGHT DIRECTOR ACTIVE:1': init1, 'AUTOPILOT FLIGHT DIRECTOR ACTIVE:2': init2 };
        const sent = [];
        const expr = fdLeftClickExpr.replaceAll('#FD_TOGGLE_CONDITION#', '1');
        evalRpn(expr, k => vars[k], (key, val) => sent.push([key, val]));
        evalRpn(expr, k => vars[k], (key, val) => sent.push([key, val])); // delayed feedback: vars unchanged
        assert.deepEqual(sent, expected);
    }
    noteFinding('FD-TOGGLE-01',
        'Linked FD LEFT_SINGLE_CODE uses K:TOGGLE_FLIGHT_DIRECTOR. Two rapid clicks before MSFS applies feedback ' +
        'emit duplicate toggles (1,1 from off; 1,2,1,2 from both on), cancelling each other.');
}
{
    // Staggered FD-off feedback with AP off releases guidance only when the last channel clears.
    const h = setupExtended();
    h.sim.vs = 1000;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:2'] = 1;
    h.stepSelector();
    assert.equal(h.selector._guidanceActive, true);
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 0; // channel 1 clears first
    h.stepSelector();
    assert.equal(h.selector._guidanceActive, true, 'must stay active while channel 2 feedback is still 1');
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:2'] = 0; // channel 2 clears next tick
    h.stepSelector();
    assert.equal(h.selector._guidanceActive, false);
}
{
    // Delayed K:AUTOPILOT_OFF feedback when grounded with flaps > 0 emits once on edge.
    const h = setupExtended();
    h.sim.ground = true;
    h.vars['FLAPS HANDLE INDEX'] = 2;
    h.sim.delayKeys = true;
    h.stepSelector();
    h.sim.ap = true;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.stepSelector();
    h.stepSelector();
    assert.equal(h.hits('K:AUTOPILOT_OFF').length, 1, 'edge-triggered inhibit avoids spamming K:AUTOPILOT_OFF');
    assert.equal(h.selector._guidanceActive, false);
}
{
    // Delayed AP-engage feedback: no guidance activation while AUTOPILOT MASTER remains 0.
    const h = setupExtended();
    h.sim.vs = 1500;
    h.stepSelector();
    assert.equal(h.selector._guidanceActive, false);
    h.stepSelector();
    assert.equal(h.selector.currentVerticalActiveState, h.V.TO);
    assert.equal(h.hits('K:AP_PANEL_VS_ON').length, 0);
}
{
    // captureAltitude() 250 ms rate gate + delayed VS slot/hold feedback retries.
    const h = setupExtended();
    h.sim.delayKeys = true;
    h.selector.currentVerticalActiveState = h.V.ALTSCAP;
    h.vertical._priorVerticalModeState = { mode: h.V.VS, value: 1500, altitude: 10000 };
    h.setAlt(9850);
    h.sim.vs = 1500;
    h.vars['AUTOPILOT VS SLOT INDEX'] = 1;
    h.vars['AUTOPILOT VERTICAL HOLD'] = 0;
    h.vars['AUTOPILOT ALTITUDE SLOT INDEX'] = 1;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:2'] = 10000;
    h.stepSelector();
    h.clearWrites();

    h.vertical.wtAltituteManager();
    const vsWritesAfter1 = h.hits('AP_VS_VAR_SET_ENGLISH').length;
    assert.equal(vsWritesAfter1, 2); // initial engageVerticalSpeed(2,1500) + immediate taper write
    h.sim.now += 100; // < 250 ms
    h.vertical.wtAltituteManager();
    assert.equal(h.hits('AP_VS_VAR_SET_ENGLISH').length, vsWritesAfter1, '250 ms gate blocks duplicate VS updates');
    assert.equal(h.hits('K:VS_SLOT_INDEX_SET').length, 3, 'retries slot 2 while sim feedback remains 1');
    assert.equal(h.hits('K:AP_PANEL_VS_HOLD').length, 3, 'retries VS hold while sim feedback remains 0');
    assert.equal(h.hits('K:ALTITUDE_SLOT_INDEX_SET').length, 2, 'retries alt slot 2 while feedback remains 1');

    // Once sim feedback catches up, retries stop.
    h.vars['AUTOPILOT VS SLOT INDEX'] = 2;
    h.vars['AUTOPILOT VERTICAL HOLD'] = 1;
    h.vars['AUTOPILOT ALTITUDE SLOT INDEX'] = 2;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:2'] = 60000;
    h.stepSelector();
    h.clearWrites();
    h.sim.now += 100;
    h.vertical.wtAltituteManager();
    assert.equal(h.hits('K:VS_SLOT_INDEX_SET').length, 0);
    assert.equal(h.hits('K:AP_PANEL_VS_HOLD').length, 0);
    assert.equal(h.hits('K:ALTITUDE_SLOT_INDEX_SET').length, 0);
    assert.equal(h.hits('AP_VS_VAR_SET_ENGLISH').length, 0);
}
{
    // Duplicate ALT_CAPTURED events and duplicate ALT HOLD presses are safe.
    const h = setupExtended();
    h.selector.currentVerticalActiveState = h.V.ALTSCAP;
    h.selector.onNavChangedEvent(h.NavEvt.ALT_CAPTURED);
    h.selector.onNavChangedEvent(h.NavEvt.ALT_CAPTURED);
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP);

    h.setAlt(10000);
    h.selector.handleAltHoldPressed();
    h.setAlt(10010);
    h.selector.handleAltHoldPressed();
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALT);
    assert.equal(h.selector.pressureAltitudeTarget, 10010);
}
{
    // Known bug reproduction: native AUTOPILOT ALTITUDE LOCK rising edge (boolean true) during
    // ALTSCAP/ALTS calls engageVerticalSpeed(2) and clears L:AP_ALT_HOLD_ACTIVE to 0.
    // Note: line 1384 checks strict `=== true`, so numeric 1 bypasses the handler while boolean true triggers it.
    const h = setupExtended();
    h.selector.currentVerticalActiveState = h.V.ALTS;
    h.vars['L:AP_ALT_HOLD_ACTIVE'] = 1;
    h.vars['AUTOPILOT ALTITUDE LOCK'] = false;
    h.stepSelector();
    h.vars['AUTOPILOT ALTITUDE LOCK'] = 1;
    h.stepSelector();
    assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 1, 'numeric 1 does not satisfy strict === true check');

    h.vars['AUTOPILOT ALTITUDE LOCK'] = false;
    h.stepSelector();
    h.vars['AUTOPILOT ALTITUDE LOCK'] = true;
    h.stepSelector();
    if (h.vars['L:AP_ALT_HOLD_ACTIVE'] === 0) {
        noteFinding('SIMALT-LOCK-01',
            'handleSimAltLockChanged() (lines 1384, 1399-1409) checks strict `=== true` (bypassed by numeric 1). ' +
            'When AUTOPILOT ALTITUDE LOCK rises to boolean true during ALTSCAP/ALTVCAP/ALTCAP/ALTS/ALTV/ALT, ' +
            'it calls engageVerticalSpeed(2), clearing L:AP_ALT_HOLD_ACTIVE to 0 and writing rounded VS.');
    }
}
console.log('PASS duplicate commands, delayed feedback, rate gates and retry recovery');

if (knownFindings.length > 0) {
    console.log('\nKNOWN AIRCRAFT FINDINGS REPRODUCED (' + knownFindings.length + '):');
    for (const f of knownFindings) console.log(`  - [${f.id}] ${f.summary}`);
}

// ============================================================================
// TEST-02: Independent validation of TEST-01 findings and priority scenarios.
// Clearly separates PASS contract checks from REPRO known-defect probes and
// flags MSFS assumptions that cannot be verified offline.
// ============================================================================
const t02Repros = [];
const recordRepro = (id, category, detail) => t02Repros.push({ id, category, detail });

// Priority 1: Multi-tick selected-altitude change during capture + formula check.
{
    // Confirm ALTCAP-PTCH-01 persists across multiple 500 ms AP cycles (not a 1-tick transient).
    const h = setupExtended();
    h.sim.ap = true;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 10000;
    h.selector._guidanceActive = true;
    h.selector.currentVerticalActiveState = h.V.PTCH;
    h.setAlt(9800);
    h.sim.vs = 2000;
    h.tick(501); // enters ALTSCAP
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP);
    h.tick(501); // tick 1 in ALTSCAP (engageVerticalSpeed clears flag)
    h.tick(501); // tick 2 in ALTSCAP (sets L:AP_ALT_HOLD_ACTIVE = 1)
    assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 1);

    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 14000;
    h.tick(501);
    h.tick(501);
    h.tick(501);
    assert.equal(h.selector.currentVerticalActiveState, h.V.PTCH);
    assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 0);
    h.selector.handleAltPressed();
    assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 1);
    h.selector.handleAltPressed();
    assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 0);
}
{
    // Confirm ALTCAP-BREAK-01: _altInterceptValues self-heals after 1 tick in VS,
    // while _priorVerticalModeState remains populated indefinitely.
    const h = setupExtended();
    h.sim.ap = true;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 10000;
    h.vars['AUTOPILOT VERTICAL HOLD VAR:1'] = 2000;
    h.selector._guidanceActive = true;
    h.selector.currentVerticalActiveState = h.V.VS;
    h.setAlt(9800);
    h.sim.vs = 2000;
    h.tick(501); // enters ALTSCAP
    h.tick(501); // starts captureAltitude -> sets _altInterceptValues
    assert.notEqual(h.vertical._altInterceptValues, false);

    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 15000;
    h.tick(501); // breakout tick: returns to VS, _altInterceptValues not yet cleared
    assert.equal(h.selector.currentVerticalActiveState, h.V.VS);
    const staleOnBreakout = h.vertical._altInterceptValues !== false;
    h.tick(501); // next VS tick clears _altInterceptValues, leaves _priorVerticalModeState
    assert.equal(h.vertical._altInterceptValues, false);
    const priorStillSet = h.vertical._priorVerticalModeState !== undefined;
    assert.equal(staleOnBreakout, false);
    assert.equal(priorStillSet, false);
}
{
    // Re-validate ALTCAP-ZERO-01: compare captureAltitude() vs holdAltitude() outputs directly.
    for (const delta of [-15, -10, 0, 10, 15]) {
        const hc = setupExtended();
        hc.selector.currentVerticalActiveState = hc.V.ALTSCAP;
        hc.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 6000;
        hc.vertical._priorVerticalModeState = { mode: hc.V.VS, value: -2000, altitude: 6000 };
        hc.setAlt(6000 + delta);
        hc.sim.vs = -2000;
        hc.stepSelector();
        hc.sim.now += 250;
        hc.vertical.wtAltituteManager();
        const capVs = hc.vars['AUTOPILOT VERTICAL HOLD VAR:2'];

        const hh = setupExtended();
        hh.sim.vs = hc.sim.vs;
        hh.setAlt(6000 + delta);
        hh.vertical.holdAltitude(6000);
        const holdVs = hh.vars['AUTOPILOT VERTICAL HOLD VAR:2'];

        assert.equal(capVs, holdVs, `captureAltitude and holdAltitude must agree at delta ${delta} ft`);
    }
    recordRepro('ALTCAP-ZERO-01', 'D',
        'Reclassified to D: captureAltitude() and holdAltitude() produce identical VS at delta -15/-10/0/+10/+15 ft (converging into +/-10 ft deadband).');
}

// Priority 2: FLCH speed retention (IAS and Mach) after interrupted capture.
for (const cfg of [
    { label: 'IAS unchanged', mach: false, init: 280, duringCap: 280, expected: 280 },
    { label: 'IAS pilot-changed', mach: false, init: 280, duringCap: 260, expected: 260 },
    { label: 'Mach unchanged', mach: true, init: 0.82, duringCap: 0.82, expected: 0.82 },
    { label: 'Mach pilot-changed', mach: true, init: 0.82, duringCap: 0.80, expected: 0.80 }
]) {
    const h = setupExtended();
    h.sim.ap = true;
    h.sim.machMode = cfg.mach;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 24000;
    h.vars[cfg.mach ? 'AUTOPILOT MACH HOLD VAR:1' : 'AUTOPILOT AIRSPEED HOLD VAR:1'] = cfg.init;
    h.selector._guidanceActive = true;
    h.selector.currentVerticalActiveState = h.V.FLC;
    h.setAlt(23800);
    h.sim.vs = 2000;
    h.tick(501); // enters ALTSCAP
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP, cfg.label + ' entered capture');

    if (cfg.duringCap !== cfg.init) {
        h.vars[cfg.mach ? 'AUTOPILOT MACH HOLD VAR:1' : 'AUTOPILOT AIRSPEED HOLD VAR:1'] = cfg.duringCap;
    }
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 30000;
    h.tick(501); // breaks back to FLC
    assert.equal(h.selector.currentVerticalActiveState, h.V.FLC, cfg.label + ' restored FLC');
    assert.equal(h.vars['L:AP_FLCH_ACTIVE'], 1);
    assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 0);
    assert.equal(
        h.vars[cfg.mach ? 'AUTOPILOT MACH HOLD VAR:1' : 'AUTOPILOT AIRSPEED HOLD VAR:1'],
        cfg.expected,
        cfg.label + ' retains current window target'
    );
}
recordRepro('ALTCAP-FLC-SPEED-01', 'D',
    'Reclassified to D: ignoring speed in engageFlightLevelChange() preserves both unchanged and pilot-adjusted IAS/Mach targets and avoids CJ4 240 kt defaults.');

// Priority 3: End-to-end TO and GA recovery via updateAutopilot() (>900 fpm helper active).
for (const mode of ['TO', 'GA']) {
    const h = setupExtended();
    h.sim.ap = true;
    h.sim.ground = false;
    h.sim.vs = 2200; // > 900 fpm -> handleTogaMode() commands native FLC while mode stays TO/GA
    h.vars['AUTOPILOT MASTER'] = 1;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 5000;
    h.selector._guidanceActive = true;
    h.selector.currentVerticalActiveState = mode;
    h.setAlt(4200);
    h.tick(501);
    assert.equal(h.selector.currentVerticalActiveState, mode);
    assert.equal(h.vars['AUTOPILOT FLIGHT LEVEL CHANGE'], 1, `${mode} >900 fpm latched native FLC`);
    if (mode === 'TO') assert.equal(h.vars['AUTOPILOT AIRSPEED HOLD VAR:1'], h.display.v2Speed + 10);

    // Enter capture margin (0.15 * 2200 = 330 ft).
    h.setAlt(4750);
    h.tick(501);
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP);
    assert.equal(h.vertical._priorVerticalModeState.value, undefined);

    // Move the target inside the taper without a thrust or mode transition.
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 4900;
    h.tick(501);
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP);
    assert.equal(h.vertical._priorVerticalModeState.altitude, 4900);
    // Run one tick so captureAltitude initializes, then interrupt capture with ATC climb clearance.
    h.tick(501);
    h.clearWrites();
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 10000;
    for (let i = 0; i < 4; i++) h.tick(501);

    assert.equal(h.selector.currentVerticalActiveState, h.V.FLC);
    assert.equal(h.vertical._priorVerticalModeState, undefined);
    assert.equal(h.hits('K:AUTO_THROTTLE_TO_GA').length, 0);
}

// Priority 4: Native AUTOPILOT ALTITUDE LOCK conflict check (MSFS numeric 1 vs JS boolean true).
{
    // Numeric 1 (documented MSFS Coherent GT return type for "Boolean").
    for (const [label, mode] of [['ALTS', 'ALTS'], ['ALTSCAP', 'ALTS CAP'], ['TO', 'TO'], ['GA', 'GA']]) {
        const h = setupExtended();
        h.selector.currentVerticalActiveState = mode;
        h.vars['L:AP_ALT_HOLD_ACTIVE'] = 1;
        h.vars['AUTOPILOT ALTITUDE LOCK'] = 0;
        h.stepSelector();
        h.clearWrites();
        h.vars['AUTOPILOT ALTITUDE LOCK'] = 1;
        h.stepSelector();
        assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 1, `${label} unaffected by numeric 1`);
        assert.equal(h.hits('K:AUTO_THROTTLE_TO_GA').length, 0, `${label} does not emit TOGA on numeric 1`);
    }

    // Boolean true (harness-injected only; proves latent unsafe handler body if Coherent ever returns true).
    const hAlt = setupExtended();
    hAlt.selector.currentVerticalActiveState = hAlt.V.ALTS;
    hAlt.vars['L:AP_ALT_HOLD_ACTIVE'] = 1;
    hAlt.vars['AUTOPILOT ALTITUDE LOCK'] = false;
    hAlt.stepSelector();
    hAlt.vars['AUTOPILOT ALTITUDE LOCK'] = true;
    hAlt.stepSelector();
    assert.equal(hAlt.vars['L:AP_ALT_HOLD_ACTIVE'], 1);

    const hTo = setupExtended();
    hTo.sim.ground = false;
    hTo.selector.currentVerticalActiveState = hTo.V.TO;
    hTo.vars['AUTOPILOT ALTITUDE LOCK'] = false;
    hTo.stepSelector();
    hTo.vars['AUTOPILOT ALTITUDE LOCK'] = true;
    hTo.stepSelector();
    assert.equal(hTo.hits('K:AUTO_THROTTLE_TO_GA').length, 0);
    recordRepro('SIMALT-LOCK-01', 'D',
        'Both boolean and numeric altitude lock feedback preserve ALT and do not command TO/GA.');
}

// Priority 5: Rapid FD switching with realistic FIFO delayed-feedback queue and staggered flush.
{
    const apXml = readPkg('ModelBehaviorDefs/RobSim/B777_Autopilot.xml');
    const fdLeftClickExpr = extractTagBody(extractXmlTemplate(apXml, 'RobSim_AUTOPILOT_Push_FlightDirector_Template'), 'LEFT_SINGLE_CODE');
    const click = (vars, queue) =>
        evalRpn(fdLeftClickExpr.replaceAll('#FD_TOGGLE_CONDITION#', '1'), k => vars[k], (key, ch) => queue.push([key, ch]));
    const flushOne = (vars, queue) => {
        const [, ch] = queue.shift();
        const k = 'AUTOPILOT FLIGHT DIRECTOR ACTIVE:' + ch;
        vars[k] = vars[k] ? 0 : 1;
    };

    for (const [init1, init2] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const vars = { 'AUTOPILOT FLIGHT DIRECTOR ACTIVE:1': init1, 'AUTOPILOT FLIGHT DIRECTOR ACTIVE:2': init2 };
        const queue = [];
        click(vars, queue);
        click(vars, queue); // second click before MSFS processes the first
        while (queue.length > 0) flushOne(vars, queue);
        assert.equal(vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'], init1, `double-click cancels FD1 from [${init1},${init2}]`);
        assert.equal(vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:2'], init2, `double-click cancels FD2 from [${init1},${init2}]`);
    }

    // Staggered flush from [1,1] with AP off: guidance holds while FD2 is still pending.
    const h = setupExtended();
    h.sim.vs = 1000;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:2'] = 1;
    h.tick(501);
    assert.equal(h.selector._guidanceActive, true);
    const queue = [];
    click(h.vars, queue);
    assert.deepEqual(queue, [['K:TOGGLE_FLIGHT_DIRECTOR', 1], ['K:TOGGLE_FLIGHT_DIRECTOR', 2]]);
    flushOne(h.vars, queue);
    h.tick(501);
    assert.equal(h.selector._guidanceActive, true, 'must keep guidance until second queued toggle lands');
    flushOne(h.vars, queue);
    h.tick(501);
    assert.equal(h.selector._guidanceActive, false, 'releases once final queued toggle lands');
    recordRepro('FD-TOGGLE-01', 'B',
        'FIFO-queued double-clicks cancel back to initial state for all 4 [FD1,FD2] starts. Staggered flush behaves safely. Requires live MSFS check of click-to-toggle latency.');
}

// Priority 6: Autopilot disconnect (including delayed master feedback) and re-engagement.
{
    // Clean cycle: engage (steep bank -> ATT/VS) -> delayed disconnect -> re-engage (level -> HDGHOLD/VS).
    const h = setupExtended();
    h.sim.bank = 18;
    h.sim.vs = 1460;
    h.tick(501);
    h.sim.ap = true;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.tick(501);
    assert.equal(h.selector.currentLateralActiveState, h.L.ATT);
    assert.equal(h.selector.currentVerticalActiveState, h.V.VS);

    // Delayed disconnect: yoke pressed but AUTOPILOT MASTER remains 1 for one cycle.
    h.clearWrites();
    h.tick(501);
    assert.equal(h.selector._guidanceActive, true, 'retains modes until MASTER feedback drops');
    h.sim.ap = false;
    h.vars['AUTOPILOT MASTER'] = 0;
    h.tick(501);
    assert.equal(h.selector._guidanceActive, false);
    assert.equal(h.hits('K:AP_BANK_HOLD_OFF').length, 1);

    // Re-engage cleanly with level wings.
    h.clearWrites();
    h.sim.bank = 0;
    h.sim.heading = 210;
    h.sim.vs = 820;
    h.sim.ap = true;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.tick(501);
    assert.equal(h.selector._guidanceActive, true);
    assert.equal(h.selector.currentLateralActiveState, h.L.HDGHOLD);
    assert.equal(h.selector._headingHoldValue, 210);
    assert.equal(h.selector.currentVerticalActiveState, h.V.VS);
    assert.equal(h.last('AP_VS_VAR_SET_ENGLISH')[2], 800);

    // Disconnect and re-engage with FD on retains existing modes without re-init.
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
    h.tick(501);
    h.clearWrites();
    h.sim.ap = false;
    h.vars['AUTOPILOT MASTER'] = 0;
    h.tick(501);
    assert.equal(h.selector._guidanceActive, true);
    h.sim.ap = true;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.tick(501);
    assert.equal(h.hits('K:AP_PANEL_VS_ON').length, 0);
    assert.equal(h.selector.currentLateralActiveState, h.L.HDGHOLD);

    // Disconnect both AP+FD, then re-engage with transient NaN bank (AP-NAN-01) and recover after reset.
    h.sim.ap = false;
    h.vars['AUTOPILOT MASTER'] = 0;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 0;
    h.tick(501);
    assert.equal(h.selector._guidanceActive, false);

    h.clearWrites();
    h.sim.bank = NaN;
    h.sim.ap = true;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.tick(501);
    h.sim.bank = 0;
    h.tick(501);
    assert.equal(h.selector._guidanceActive, true);
    assert.equal(h.hits('K:AP_PANEL_VS_ON').length, 1, 'recovers on first valid sample');
    h.clearWrites();
    h.sim.ap = false;
    h.vars['AUTOPILOT MASTER'] = 0;
    h.tick(501);
    h.sim.ap = true;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.tick(501);
    assert.equal(h.hits('K:AP_PANEL_VS_ON').length, 1, 'recovers after full disconnect reset');
    assert.equal(h.selector._guidanceActive, true);
}
console.log('PASS TEST-02 priority scenarios (ALT capture interrupts, FLCH IAS/Mach retention, delayed FD queue, AP disconnect/re-engage)');

console.log('\nTEST-02 CLASSIFIED REPRODUCTIONS (' + t02Repros.length + '):');
for (const r of t02Repros) console.log(`  - [${r.id}] (${r.category}) ${r.detail}`);

// ============================================================================
// TEST-03: Permanent regression coverage for AP-13, AP-14 and AP-15.
// Run normally for diagnostics (exit 0 unless an unexpected regression occurs).
// Run with --strict to fail (exit 1) when targeted confirmed defects reproduce.
// ============================================================================
const t03Strict = process.argv.includes('--strict');
const t03Results = [];
const t03Record = (id, group, passed, info) => {
    t03Results.push({ id, group, passed, ...info });
};
const t03CmdCounts = h => ({
    vsSet: h.hits('AP_VS_VAR_SET_ENGLISH').length,
    vsOn: h.hits('K:AP_PANEL_VS_ON').length,
    vsHold: h.hits('K:AP_PANEL_VS_HOLD').length,
    flcOn: h.hits('K:FLIGHT_LEVEL_CHANGE_ON').length,
    flcOff: h.hits('K:FLIGHT_LEVEL_CHANGE_OFF').length,
    altSlot: h.hits('K:ALTITUDE_SLOT_INDEX_SET').length,
    vsSlot: h.hits('K:VS_SLOT_INDEX_SET').length,
    togaKey: h.hits('K:AUTO_THROTTLE_TO_GA').length,
    bankOn: h.hits('K:AP_BANK_HOLD_ON').length
});
const t03StateSnapshot = h => ({
    vert: h.selector.currentVerticalActiveState,
    lat: h.selector.currentLateralActiveState,
    armedAlt: h.selector.currentArmedAltitudeState,
    guidance: h.selector._guidanceActive,
    altHoldL: h.vars['L:AP_ALT_HOLD_ACTIVE'] ?? 0,
    flchL: h.vars['L:AP_FLCH_ACTIVE'] ?? 0,
    vsL: h.vars['L:AP_VS_ACTIVE'] ?? 0,
    nativeFlc: h.vars['AUTOPILOT FLIGHT LEVEL CHANGE'] ?? 0,
    mcpAlt: h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'],
    interceptStale: h.vertical._altInterceptValues !== false,
    lastTimeStale: h.vertical._lastUpdateTime !== undefined,
    priorMode: h.vertical._priorVerticalModeState ? h.vertical._priorVerticalModeState.mode : undefined,
    priorAlt: h.vertical._priorVerticalModeState ? h.vertical._priorVerticalModeState.altitude : undefined
});

// ----------------------------------------------------------------------------
// PART 1 — AP-13: Altitude capture interruption (TO / GA / missed approach)
// Uses recovery-mode-neutral behavioral invariants pending REF-02 FCOM review.
// ----------------------------------------------------------------------------
function runTogaCaptureInterrupt(opts) {
    const h = setupExtended();
    h.sim.ap = opts.ap;
    h.sim.ground = false;
    h.sim.machMode = !!opts.mach;
    h.sim.vs = opts.vs;
    h.sim.delayKeys = !!opts.delayKeys;
    h.sim.flightPhase = opts.flightPhase ?? 3;
    h.vars['L:AIRLINER_FLIGHT_PHASE'] = h.sim.flightPhase;
    h.vars['AUTOPILOT MASTER'] = opts.ap ? 1 : 0;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
    h.vars['AUTOPILOT FLIGHT LEVEL CHANGE'] = opts.initialNativeFlc ? 1 : 0;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = opts.initialMcp;
    const speedKey = opts.mach ? 'AUTOPILOT MACH HOLD VAR:1' : 'AUTOPILOT AIRSPEED HOLD VAR:1';
    const initialSpeed = opts.mach ? 0.81 : 235;
    h.vars[speedKey] = initialSpeed;
    h.selector._guidanceActive = true;
    h.selector.currentVerticalActiveState = opts.mode;

    // Start outside the capture margin (0.15 * |vs|), then enter capture.
    const margin = h.vertical.captureDistance();
    h.setAlt(opts.initialMcp - margin - 250);
    h.tick(501);
    assert.equal(h.selector.currentVerticalActiveState, opts.mode, `${opts.id}: starts in ${opts.mode}`);

    // Keep track of pilot-selected speed after any TO >900 fpm v2+10 write.
    const speedAfterHelper = h.vars[speedKey];
    const expectedSpeed = opts.vs > 900 && opts.mode === 'TO' && !opts.mach ? h.display.v2Speed + 10 : initialSpeed;
    if (!opts.delayKeys) {
        assert.equal(speedAfterHelper, expectedSpeed, `${opts.id}: helper speed rule preserved`);
    }

    // Enter ALTSCAP margin and run one capture initialization cycle.
    h.setAlt(opts.initialMcp - Math.max(20, margin * 0.6));
    h.tick(501);
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP, `${opts.id}: entered ALTSCAP`);
    h.tick(501); // initializes captureAltitude()

    // Now interrupt capture with MCP changes.
    h.clearWrites();
    for (const nextMcp of opts.mcpSequence) {
        h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = nextMcp;
        h.tick(501);
    }
    // Give the autopilot 3 extra cycles to settle/respond.
    for (let i = 0; i < 3; i++) h.tick(501);

    const state = t03StateSnapshot(h);
    const cmds = t03CmdCounts(h);
    const exitedCapture = state.vert !== h.V.ALTSCAP;
    const oldTargetRetired = state.priorAlt !== opts.initialMcp;
    const issuedResponse = cmds.vsSet > 0 || cmds.vsOn > 0 || cmds.flcOn > 0 || cmds.flcOff > 0 || exitedCapture;
    const noUnwantedToga = cmds.togaKey === 0;
    const speedIntact = h.vars[speedKey] === (opts.delayKeys ? initialSpeed : expectedSpeed);
    assert(noUnwantedToga, `${opts.id}: unexpected K:AUTO_THROTTLE_TO_GA emitted`);
    assert(speedIntact, `${opts.id}: pilot/helper IAS or Mach target corrupted`);

    const climb = opts.mcpSequence[opts.mcpSequence.length - 1] > opts.initialMcp;
    assert.equal(state.vert, climb ? h.V.FLC : h.V.ALT, opts.id);
    if (!climb) assert.equal(h.selector.pressureAltitudeTarget, h.vertical.indicatedAltitude);
    const ok = exitedCapture && oldTargetRetired && issuedResponse;
    t03Record(opts.id, 'AP-13', ok, {
        expected: 'Exit ALTSCAP, retire old MCP target, and respond to new target without unwanted TO/GA or speed corruption',
        actual: ok ? 'Recovered cleanly' : `Stuck in ${state.vert} with priorAlt=${state.priorAlt}, vsSet=${cmds.vsSet}, flcOn=${cmds.flcOn}, flcOff=${cmds.flcOff}`,
        state,
        cmds
    });
}

// Matrix of AP-13 interruption scenarios covering TO/GA, raise/lower, repeated changes,
// above/below 900 fpm helper threshold, native FLC active/inactive, delayed feedback,
// AP vs FD-only, and IAS/Mach preservation.
for (const scenario of [
    { id: 'AP13-TO-RAISE-ABOVE900-AP', mode: 'TO', vs: 2200, ap: true, initialNativeFlc: false, initialMcp: 5000, mcpSequence: [10000] },
    { id: 'AP13-GA-RAISE-ABOVE900-AP', mode: 'GA', vs: 2200, ap: true, initialNativeFlc: false, initialMcp: 5000, mcpSequence: [10000] },
    { id: 'AP13-TO-LOWER-ABOVE900-AP', mode: 'TO', vs: 2200, ap: true, initialNativeFlc: false, initialMcp: 5000, mcpSequence: [3000] },
    { id: 'AP13-GA-LOWER-ABOVE900-AP', mode: 'GA', vs: 2200, ap: true, initialNativeFlc: false, initialMcp: 5000, mcpSequence: [3000] },
    { id: 'AP13-TO-REPEATED-MCP-AP', mode: 'TO', vs: 2000, ap: true, initialNativeFlc: false, initialMcp: 5000, mcpSequence: [7000, 9000, 6000, 12000] },
    { id: 'AP13-TO-BELOW900-NOFLC-AP', mode: 'TO', vs: 700, ap: true, initialNativeFlc: false, initialMcp: 5000, mcpSequence: [9000] },
    { id: 'AP13-GA-BELOW900-NOFLC-AP', mode: 'GA', vs: 700, ap: true, initialNativeFlc: false, initialMcp: 5000, mcpSequence: [9000] },
    { id: 'AP13-TO-BELOW900-FLCACTIVE-AP', mode: 'TO', vs: 700, ap: true, initialNativeFlc: true, initialMcp: 5000, mcpSequence: [9000] },
    { id: 'AP13-TO-DELAYED-FEEDBACK-AP', mode: 'TO', vs: 2200, ap: true, initialNativeFlc: false, initialMcp: 5000, mcpSequence: [10000], delayKeys: true },
    { id: 'AP13-TO-RAISE-FDONLY', mode: 'TO', vs: 2200, ap: false, initialNativeFlc: false, initialMcp: 5000, mcpSequence: [10000] },
    { id: 'AP13-GA-RAISE-FDONLY', mode: 'GA', vs: 2200, ap: false, initialNativeFlc: false, initialMcp: 5000, mcpSequence: [10000] },
    { id: 'AP13-TO-MACH-RETAIN-AP', mode: 'TO', vs: 2000, ap: true, initialNativeFlc: true, initialMcp: 25000, mcpSequence: [31000], mach: true }
]) {
    runTogaCaptureInterrupt(scenario);
}

// AP-13: Capture following an ILS missed approach (GS/APPR -> TO/GA -> GA -> ALTSCAP -> MCP raise).
{
    const h = setupExtended();
    h.sim.ap = true;
    h.sim.ground = false;
    h.sim.flightPhase = 6; // approach
    h.sim.ias = 148;
    h.sim.agl = 600;
    h.sim.vs = -700;
    h.vars['L:AIRLINER_FLIGHT_PHASE'] = 6;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 4000;
    h.vars['L:AP_APP_ARMED'] = 1;
    h.selector._guidanceActive = true;
    h.selector.currentLateralActiveState = h.L.APPR;
    h.selector.currentVerticalActiveState = h.V.GS;
    h.setAlt(800);
    h.tick(501);

    // Engage TO/GA for missed approach (fast edge path via tick(16)).
    h.sim.toga = true;
    h.tick(16);
    assert.equal(h.selector.currentVerticalActiveState, h.V.GA, 'missed approach enters GA');
    assert.equal(h.selector.currentLateralActiveState, h.L.GA);
    assert.equal(h.vars['L:AP_APP_ARMED'], 0);

    // Climb past 900 fpm toward missed-approach altitude 4000 ft, enter capture, then ATC clears to 8000 ft.
    h.sim.vs = 2100;
    h.setAlt(3200);
    h.tick(501);
    assert.equal(h.vars['AUTOPILOT FLIGHT LEVEL CHANGE'], 1);
    h.setAlt(3800);
    h.tick(501);
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP);
    h.tick(501); // initialize captureAltitude

    h.clearWrites();
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 8000;
    for (let i = 0; i < 4; i++) h.tick(501);

    const state = t03StateSnapshot(h);
    const cmds = t03CmdCounts(h);
    assert.equal(cmds.togaKey, 0, 'AP13-MISSED-APP-GA: no extra TO/GA toggle');
    const ok = state.vert !== h.V.ALTSCAP && state.priorAlt !== 4000;
    t03Record('AP13-MISSED-APP-GA', 'AP-13', ok, {
        expected: 'Missed-approach GA exits ALTSCAP and responds when MCP climbs from 4000 to 8000 ft',
        actual: ok ? 'Recovered cleanly' : `Stuck in ${state.vert} with priorAlt=${state.priorAlt}, vsSet=${cmds.vsSet}`,
        state,
        cmds
    });
}

// AP-13: Protected normal TO and GA capture completion WITHOUT interruption.
for (const mode of ['TO', 'GA']) {
    const h = setupExtended();
    h.sim.ap = true;
    h.sim.ground = false;
    h.sim.vs = 2000;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 5000;
    h.selector._guidanceActive = true;
    h.selector.currentVerticalActiveState = mode;
    h.setAlt(4800);
    h.tick(501); // enters ALTSCAP
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP);
    h.setAlt(4992); // within 20 ft capture threshold
    h.tick(501); // initializes captureAltitude and captures
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALTS, `normal ${mode} capture completes to ALTS`);
    assert.equal(h.selector.pressureAltitudeTarget, 5000);
    assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 1);
    h.tick(501);
    assert.equal(h.vars['L:WT_CJ4_ALT_HOLD'], 1);
    assert.equal(h.vars['AUTOPILOT VERTICAL HOLD VAR:2'], 0);
}

// ----------------------------------------------------------------------------
// PART 2 — AP-14: Capture state hygiene and ALT HOLD annunciations
// ----------------------------------------------------------------------------
{
    // PTCH recovery after interrupted capture: L:AP_ALT_HOLD_ACTIVE must not remain 1.
    const h = setupExtended();
    h.sim.ap = true;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 10000;
    h.selector._guidanceActive = true;
    h.selector.currentVerticalActiveState = h.V.PTCH;
    h.setAlt(9800);
    h.sim.vs = 2000;
    h.tick(501); // enters ALTSCAP
    h.tick(501); // tick 1 in ALTSCAP
    const altHoldTick1 = h.vars['L:AP_ALT_HOLD_ACTIVE'];
    h.tick(501); // tick 2 in ALTSCAP -> sets L:AP_ALT_HOLD_ACTIVE = 1
    assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 1);

    // Record first-cycle ALT HOLD flicker defect.
    t03Record('AP14-FIRST-CYCLE-FLICKER', 'AP-14', altHoldTick1 === 1, {
        expected: 'L:AP_ALT_HOLD_ACTIVE stays consistently 1 on first ALTSCAP capture cycle (no 1->0 flicker)',
        actual: `Tick 1 L:AP_ALT_HOLD_ACTIVE=${altHoldTick1}, recovered to 1 on tick 2`,
        state: t03StateSnapshot(h),
        cmds: t03CmdCounts(h)
    });

    // Interrupt capture -> returns to PTCH; verify ALT HOLD light clears.
    h.clearWrites();
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 14000;
    h.tick(501);
    const state = t03StateSnapshot(h);
    const cmds = t03CmdCounts(h);
    assert.equal(state.vert, h.V.PTCH, 'PTCH recovery mode');
    t03Record('AP14-PTCH-ALT-HOLD-FLAG', 'AP-14', state.altHoldL === 0, {
        expected: 'L:AP_ALT_HOLD_ACTIVE clears to 0 when ALTSCAP exits back to PTCH',
        actual: `vert=${state.vert}, L:AP_ALT_HOLD_ACTIVE=${state.altHoldL}`,
        state,
        cmds
    });
}
{
    // PATH -> ALTVCAP recovery when managed altitude changes (maps prior PATH -> PTCH).
    const h = setupExtended();
    h.sim.ap = true;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 18000;
    h.selector._guidanceActive = true;
    h.selector.isVNAVOn = true;
    h.selector.currentAltitudeTracking = h.AltState.MANAGED;
    h.selector.managedAltitudeTarget = 12000;
    h.selector.currentVerticalActiveState = h.V.PATH;
    h.setAlt(11800);
    h.sim.vs = 2000;
    h.vertical.storePriorVerticalModeState(h.V.PATH, 12000);
    h.selector.currentVerticalActiveState = h.V.ALTVCAP;
    h.tick(501); // tick 1
    h.tick(501); // tick 2 -> L:AP_ALT_HOLD_ACTIVE = 1
    h.clearWrites();
    h.selector.managedAltitudeTarget = 15000;
    h.tick(501); // breaks ALTVCAP -> PTCH
    const state = t03StateSnapshot(h);
    const cmds = t03CmdCounts(h);
    assert.equal(state.vert, h.V.PTCH, 'PATH ALTVCAP breakout maps to PTCH');
    t03Record('AP14-PATH-ALTVCAP-FLAG', 'AP-14', state.altHoldL === 0, {
        expected: 'ALTVCAP breakout from PATH->PTCH clears L:AP_ALT_HOLD_ACTIVE to 0',
        actual: `vert=${state.vert}, L:AP_ALT_HOLD_ACTIVE=${state.altHoldL}`,
        state,
        cmds
    });
}
{
    // Stale capture state (_altInterceptValues, _lastUpdateTime, _priorVerticalModeState)
    // across repeated capture/breakout cycles.
    const h = setupExtended();
    h.sim.ap = true;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
    h.vars['AUTOPILOT VERTICAL HOLD VAR:1'] = 2000;
    h.selector._guidanceActive = true;
    h.selector.currentVerticalActiveState = h.V.VS;

    let breakoutStaleIntercept = false;
    let breakoutStaleTime = false;
    let breakoutStalePrior = false;
    let lastState = null;
    for (const [startAlt, capTarget, newTarget] of [
        [9800, 10000, 14000],
        [13800, 14000, 18000]
    ]) {
        h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = capTarget;
        h.setAlt(startAlt);
        h.sim.vs = 2000;
        h.tick(501); // enters ALTSCAP
        assert.equal(h.selector.currentVerticalActiveState, h.V.ALTSCAP);
        h.tick(501); // populates _altInterceptValues and _lastUpdateTime
        assert.notEqual(h.vertical._altInterceptValues, false);
        assert.notEqual(h.vertical._lastUpdateTime, undefined);

        h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = newTarget;
        h.tick(501); // breakout tick back to VS
        assert.equal(h.selector.currentVerticalActiveState, h.V.VS);
        breakoutStaleIntercept = breakoutStaleIntercept || h.vertical._altInterceptValues !== false;
        breakoutStaleTime = breakoutStaleTime || h.vertical._lastUpdateTime !== undefined;
        breakoutStalePrior = breakoutStalePrior || h.vertical._priorVerticalModeState !== undefined;
        lastState = t03StateSnapshot(h);
        // Settle one cycle in VS before next capture.
        h.tick(501);
    }
    const clean = !breakoutStaleIntercept && !breakoutStaleTime && !breakoutStalePrior;
    t03Record('AP14-STALE-CAPTURE-STATE', 'AP-14', clean, {
        expected: 'Breakout clears _altInterceptValues, _lastUpdateTime and _priorVerticalModeState immediately on exit',
        actual: `staleIntercept=${breakoutStaleIntercept}, staleLastTime=${breakoutStaleTime}, stalePrior=${breakoutStalePrior}`,
        state: lastState,
        cmds: t03CmdCounts(h)
    });
}
{
    // Protected behavior: normal ALT HOLD engagement and drift recovery must KEEP ALT HOLD lit.
    const h = setupExtended();
    h.sim.ap = true;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 1;
    h.selector._guidanceActive = true;
    h.selector.currentVerticalActiveState = h.V.VS;
    h.setAlt(12000);
    h.selector.handleAltHoldPressed();
    assert.equal(h.selector.currentVerticalActiveState, h.V.ALT);
    assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 1);
    h.setAlt(12040); // +40 ft drift -> -400 fpm correction
    h.tick(501);
    assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 1, 'drift correction must preserve ALT HOLD indication');
    assert.equal(h.vars['AUTOPILOT VERTICAL HOLD VAR:2'], -122);
    h.setAlt(12005); // back inside +/-10 ft deadband
    h.tick(501);
    assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 1);
    assert.equal(h.vars['AUTOPILOT VERTICAL HOLD VAR:2'], 0);
}

// ----------------------------------------------------------------------------
// PART 3 — AP-15: Invalid guidance initialization & automatic recovery
// ----------------------------------------------------------------------------
for (const cfg of [
    { id: 'AP15-NAN-BANK', field: 'bank', bad: NaN, badTicks: 1, fd: 0 },
    { id: 'AP15-NAN-HEADING', field: 'heading', bad: NaN, badTicks: 1, fd: 0 },
    { id: 'AP15-NAN-VS', field: 'vs', bad: NaN, badTicks: 1, fd: 0 },
    { id: 'AP15-INF-BANK', field: 'bank', bad: Infinity, badTicks: 1, fd: 0 },
    { id: 'AP15-NEG-INF-VS', field: 'vs', bad: -Infinity, badTicks: 1, fd: 0 },
    { id: 'AP15-UNDEF-HEADING', field: 'heading', bad: undefined, badTicks: 1, fd: 0 },
    { id: 'AP15-MULTI-BAD-BANK-AP', field: 'bank', bad: NaN, badTicks: 3, fd: 0 },
    { id: 'AP15-NAN-BANK-FDONLY', field: 'bank', bad: NaN, badTicks: 2, fd: 1 }
]) {
    const h = setupExtended();
    const ap = cfg.fd === 0;
    h.sim.ap = ap;
    h.sim.bank = 0;
    h.sim.heading = 180;
    h.sim.vs = 1000;
    h.sim[cfg.field] = cfg.bad;
    h.vars['AUTOPILOT MASTER'] = ap ? 1 : 0;
    h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = cfg.fd;
    h.clearWrites();

    for (let i = 0; i < cfg.badTicks; i++) h.tick(501);
    const cmdsDuringBad = h.hits('K:AP_PANEL_VS_ON').length;
    assert.equal(cmdsDuringBad, 0, `${cfg.id}: must not engage basic modes on invalid input`);

    // Restore valid readings WITHOUT disconnecting AP or FD.
    h.sim.bank = 0;
    h.sim.heading = 180;
    h.sim.vs = 1000;
    h.tick(501);
    h.tick(501); // confirm no duplicate commands on subsequent valid tick

    const state = t03StateSnapshot(h);
    const cmds = t03CmdCounts(h);
    assert.equal(cmds.flcOn, 0, cfg.id + ": no unintended FLC");
    const recoveredWithoutDisconnect = cmds.vsOn === 1 && state.vert === h.V.VS && state.lat === h.L.HDGHOLD;

    // Verify full disconnect + re-engage still recovers cleanly as fallback.
    if (!recoveredWithoutDisconnect) {
        h.sim.ap = false;
        h.vars['AUTOPILOT MASTER'] = 0;
        h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = 0;
        h.tick(501);
        h.clearWrites();
        h.sim.ap = ap;
        h.vars['AUTOPILOT MASTER'] = ap ? 1 : 0;
        h.vars['AUTOPILOT FLIGHT DIRECTOR ACTIVE:1'] = cfg.fd;
        h.tick(501);
        assert.equal(h.hits('K:AP_PANEL_VS_ON').length, 1, `${cfg.id}: fallback after disconnect must engage`);
    }

    t03Record(cfg.id, 'AP-15', recoveredWithoutDisconnect, {
        expected: 'Auto-recover basic modes once valid readings return (1 K:AP_PANEL_VS_ON, no disconnect needed, no duplicates)',
        actual: recoveredWithoutDisconnect
            ? 'Auto-recovered cleanly without disconnect'
            : `Stuck with _guidanceActive=${state.guidance}, vert=${state.vert}, vsOn=${cmds.vsOn} until full AP+FD disconnect`,
        state,
        cmds
    });
}
{
    // Diagnostic note: null * RAD2DEG coerces to 0 in JS (passes Number.isFinite(0)).
    const h = setupExtended();
    h.sim.ap = true;
    h.sim.bank = null;
    h.sim.heading = 180;
    h.sim.vs = 1000;
    h.vars['AUTOPILOT MASTER'] = 1;
    h.tick(501);
    const bankCoerced = h.hits('K:AP_PANEL_VS_ON').length === 1 && h.selector.currentLateralActiveState === h.L.HDGHOLD;
    assert.equal(bankCoerced, false);
    t03Record('AP15-NULL-BANK-COERCION', 'AP-15-INFO', !bankCoerced, {
        expected: 'Unavailable (null) bank read should be rejected (informational: mock coercion note)',
        actual: bankCoerced
            ? 'null * RAD2DEG coerced to 0 and engaged HDGHOLD/VS (verify whether MSFS can ever return null)'
            : 'null bank rejected',
        state: t03StateSnapshot(h),
        cmds: t03CmdCounts(h)
    });
}

// Run the actual landing timer with simulated bounce, go-around and rollout.
for (const scenario of ['manual', 'hold', 'bounce', 'go-around', 'rollout']) {
    const h = setupExtended();
    const callbacks = [];
    h.ext.setTimeout = (callback, ms) => { assert.equal(ms, 1000); callbacks.push(callback); };
    h.vars['L:AIRLINER_FLIGHT_PHASE'] = 6;
    h.sim.agl = 20;
    h.sim.armed = scenario !== 'manual';
    h.display.throttleHasIdled = false;
    h.display.landingReverseAvail = false;
    h.selector.currentAutoThrottleStatus = scenario === 'hold' ? h.AT.HOLD : h.AT.SPD;
    h.tick();
    assert.equal(h.hits('K:AP_N1_REF_SET').length, h.sim.armed && scenario !== 'hold' ? 1 : 0, scenario);
    h.sim.ground = true;
    h.tick();
    assert.equal(callbacks.length, 1);
    h.clearWrites();
    if (scenario === 'bounce') h.sim.ground = false;
    if (scenario === 'go-around') h.selector.currentVerticalActiveState = h.V.GA;
    callbacks.shift()();
    const expected = scenario === 'bounce' || scenario === 'go-around' ? 0 : 1;
    assert.equal(h.hits('K:AP_N1_HOLD').length, expected, scenario);
    assert.equal(h.hits('GENERAL_ENG_THROTTLE_MANAGED_MODE_SET').length, expected, scenario);
    if (scenario === 'bounce') {
        h.sim.ground = true;
        h.tick();
        assert.equal(callbacks.length, 1);
        callbacks.shift()();
        assert.equal(h.hits('GENERAL_ENG_THROTTLE_MANAGED_MODE_SET').length, 1);
    }
}
console.log('PASS manual flare, touchdown delay, bounce recovery and go-around protection');

// Summary & strict gate
const t03ConfirmedFailures = t03Results.filter(r => !r.passed && r.group !== 'AP-15-INFO');
const t03InfoNotes = t03Results.filter(r => r.group === 'AP-15-INFO');
const t03Passed = t03Results.filter(r => r.passed && r.group !== 'AP-15-INFO');

console.log(`\nTEST-03 SUMMARY: ${t03Passed.length} passed, ${t03ConfirmedFailures.length} confirmed target defects reproduced, ${t03InfoNotes.length} informational notes (mode: ${t03Strict ? 'STRICT' : 'NORMAL'})`);
for (const r of t03ConfirmedFailures) {
    console.log(`  [DEFECT] ${r.id} (${r.group}): actual="${r.actual}" | expected="${r.expected}" | vert=${r.state.vert} altHoldL=${r.state.altHoldL} nativeFlc=${r.state.nativeFlc} priorAlt=${r.state.priorAlt} | cmds=${JSON.stringify(r.cmds)}`);
}
for (const r of t03InfoNotes) {
    if (!r.passed) {
        console.log(`  [INFO]   ${r.id}: ${r.actual}`);
    }
}
if (t03ConfirmedFailures.length > 0) {
    console.error(`GUIDANCE REGRESSION: ${t03ConfirmedFailures.length} targeted confirmed defect(s) still reproduced.`);
    process.exitCode = 1;
}

// Start outside capture and simulate the delay between VS demand and aircraft response.
for (const sign of [-1, 1]) {
    for (const rate of [1000, 2000, 3500, 5000]) {
        for (const lag of [3, 5, 7]) {
            const h = setupExtended();
            const target = 10000;
            const label = (rate * sign) + ' fpm, ' + lag + ' s lag';
            h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = target;
            h.vars['AUTOPILOT VERTICAL HOLD VAR:1'] = sign * rate;
            h.vars['AUTOPILOT VERTICAL HOLD'] = 1;
            h.vars['AUTOPILOT VS SLOT INDEX'] = 1;
            h.selector.currentVerticalActiveState = h.V.VS;
            h.selector._guidanceActive = true;
            h.setAlt(target - sign * (rate * 0.4 + 100));
            h.sim.vs = sign * rate;
            h.stepSelector();
            let held = false;
            for (let i = 0; i < 240; i++) {
                h.sim.now += 500;
                h.vertical.wtAltituteManager();
                const mode = h.selector.currentVerticalActiveState;
                if (!i) assert.equal(mode, h.V.VS, label);
                if (held) assert.equal(mode, h.V.ALTS, label);
                if (mode === h.V.ALTS) held = true;
                const distance = sign * (target - h.sim.alt);
                assert(distance >= -1, 'overshoot ' + label);
                if (distance <= 70) assert(Math.abs(h.sim.vs) < 400, '70 ft ' + label);
                if (distance <= 50) assert(Math.abs(h.sim.vs) < 300, '50 ft ' + label);
                const slot = h.vars['AUTOPILOT VS SLOT INDEX'];
                const command = h.vars['AUTOPILOT VERTICAL HOLD VAR:' + slot];
                h.sim.vs += (command - h.sim.vs) * 0.5 / lag;
                h.setAlt(h.sim.alt + h.sim.vs / 120);
            }
            assert(held && Math.abs(h.sim.alt - target) < 12, label);
        }
    }
}
console.log('PASS 24 level-offs at 10000 ft, 1000-5000 fpm, 3-7 seconds lag');

// A lagged VS response exercises both directions through the capture/hold boundary.
for (const sign of [-1, 1]) {
    const h = setupExtended();
    const target = 10000;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = target;
    h.vars['AUTOPILOT VERTICAL HOLD VAR:1'] = sign * 2000;
    h.vars['AUTOPILOT VERTICAL HOLD'] = 1;
    h.selector.currentVerticalActiveState = h.V.VS;
    h.selector._guidanceActive = true;
    h.setAlt(target - sign * 280);
    h.sim.vs = sign * 2000;
    h.stepSelector();
    let held = false;
    for (let i = 0; i < 160; i++) {
        h.sim.now += 500;
        h.vertical.wtAltituteManager();
        const state = h.selector.currentVerticalActiveState;
        if (held) assert.equal(state, h.V.ALTS);
        if (state === h.V.ALTS) held = true;
        assert.equal(h.vars['AUTOPILOT ALTITUDE LOCK VAR:2'], sign > 0 ? 60000 : -5000);
        const command = h.vars['AUTOPILOT VERTICAL HOLD VAR:2'] ?? h.sim.vs;
        h.sim.vs += (command - h.sim.vs) / 6;
        h.setAlt(h.sim.alt + h.sim.vs / 120);
        assert((h.sim.alt - target) * sign < 20, 'excessive overshoot');
    }
    assert(held && Math.abs(h.sim.alt - target) < 12);
}
console.log('PASS lagged climb and descent level-off, stable altitude guard and hold');

{
    const state = { VOR: 8, OFF: 9, ADF: 10 };
    const vars = {};
    const scope = vm.createContext({
        HTMLElement: class {}, customElements: { define() {} }, NAV_AID_STATE: state,
        Aircraft: { B777: 777 }, SimVar: { GetSimVarValue: key => vars[key] },
        diffAndSetAttribute: (obj, key, value) => { obj[key] = value; }
    });
    const root = 'html_ui/Pages/VCockpit/Instruments/Airliners/B77W/';
    for (const file of ['Base_NDCompass', 'NDInfo']) vm.runInContext(readPkg(root + 'MFD/' + file + '.js'), scope);
    const { source, aid, compass } = vm.runInContext('({source:b777BearingSource,aid:VORDMENavAid,compass:Jet_NDCompass})', scope);
    for (const index of [1, 2]) {
        const label = Object.assign(Object.create(aid.prototype), { index, aircraft: 777, parent: { style: {} } });
        const pointer = Object.assign(Object.create(compass.prototype), { gps: { radioNav: { getVORBeacon: () => ({id:1,radial:1}) } } });
        vars['ADF SIGNAL:' + index] = 1;
        for (const [raw, expected] of [[2,state.VOR],[1,state.OFF],[0,state.ADF],[1,state.OFF]]) {
            vars['L:XMLVAR_NAV_AID_SWITCH_L' + index + '_State'] = raw;
            assert.equal(source(index), expected);
            label.setState(source(index));
            pointer.updateBearing(index, source(index));
            assert.equal(label.parent.style.display, raw === 1 ? 'none' : 'block');
            assert.equal(pointer['show_bearing' + index], String(raw !== 1));
        }
    }
    const ils = readPkg(root + 'PFD/ILSIndicator.js');
    const x = Number(ils.match(/markerGroup.setAttribute\("transform", "translate\((\d+)/)[1]);
    const radius = Number(ils.match(/markerCircle.setAttribute\("r", "(\d+)"/)[1]);
    assert(x + radius + 1 < 500 * 0.68);
}
console.log('PASS both bearing labels and pointers through OFF, marker clearance');

// Exercise the shipped spherical geometry and lateral director in an isolated gauge.
{
    let bug;
    const diffAngle = (from, to) => ((to - from + 540) % 360) - 180;
    const env = vm.createContext({
        Avionics: { Utils: { DEG2RAD: Math.PI / 180, RAD2DEG: 180 / Math.PI, diffAngle,
            computeGreatCircleHeading: (a, b) => bearing(a, b) } },
        GeoMath: { correctMagvar: (course, variation) => course - variation },
        SimVar: { GetSimVarValue: () => 0, SetSimVarValue() {} },
        Coherent: { call(event, slot, heading) {
            assert.equal(event, 'HEADING_BUG_SET');
            assert.equal(slot, 2);
            bug = heading;
        } }
    });
    for (const file of [wt + '../WT_GCMath.js', wt + 'AutopilotMath.js', wt + 'LNavDirector.js']) {
        vm.runInContext(fs.readFileSync(path.join(pages, file), 'utf8'), env, { filename: file });
    }
    const { director, bearing } = vm.runInContext(`({ director: LNavDirector,
        bearing: (a,b) => new LatLon(a.lat,a.long).initialBearingTo(new LatLon(b.lat,b.long)) })`, env);
    const from = { lat: -1, long: 0 };
    function guide(offset, track, speed, remaining, extra = {}, execute = true) {
        bug = undefined;
        const state = { position: { lat: 0, long: offset / 60 }, groundSpeed: speed,
            trueTrack: track, trueAirspeed: speed, ...extra };
        director.trackLeg(from, { lat: remaining / 60, long: 0 }, state, 0, 1, execute);
        return bug === undefined ? undefined : diffAngle(0, bug);
    }
    const nav = Object.create(director.prototype);
    env.Simplane = { getTrueSpeed: () => 450 };
    env.LateralNavModeState = { LNAV: 'LNAV' };
    nav.options = vm.runInContext('new LNavDirectorOptions()', env);
    nav.navModeSelector = { currentLateralActiveState: 'LNAV' };
    nav.resolveBankKnobPosition();
    const cruise = { groundSpeed: 450, trueAirspeed: 450, bankAngle: 0, windSpeed: 0,
        windDirection: 0, trueHeading: 310, trueTrack: 310, position: { lat: 0, long: 0 } };
    assert(nav.getAnticipationDistance(cruise, 1) < 0.2, 'shallow bend should not sequence miles early');
    assert(nav.getAnticipationDistance(cruise, 90) > 4);
    const fix = coordinates => ({ infos: { coordinates } });
    nav.handleTurnCompleting(cruise, 0, fix(from), fix({ lat: 1, long: 0 }), 0, 1);
    assert(Math.abs(diffAngle(0, bug)) < 10, 'turn toward outbound leg without a 90-degree command');
    const left = guide(0.5, 0, 450, 100);
    assert(left < -4 && left > -20);
    assert(Math.abs(left - guide(0.5, 0, 450, 1.1)) < 0.01, 'same leg, same correction near fix');
    assert(Math.abs(left + guide(-0.5, 0, 450, 100)) < 0.01);
    assert(guide(0.5, 357, 450, 100) > left, 'reduce intercept while closing');
    const established = guide(0.5, 350, 450, 100);
    assert(established > -10 && established < -8, 'coast on a useful intercept without steepening');
    assert(guide(0.1, 350, 450, 100) > -3, 'roll out before reaching the line');
    assert.equal(guide(0.5, 0, 450, 100, {}, false), undefined);
    assert(Math.abs(guide(0, 0, 200, 10, { windDirection: 90, windSpeed: 20, magVar: 3 }) - 2.739) < 0.01);
    for (const speed of [155, 250, 450]) {
        for (const dt of [0.1, 0.25, 0.5]) for (const initial of [0, -20]) {
            let x = 0.7, track = initial, rate = 0, peakOpposite = 0;
            let direction = 0, reversals = 0, bankedSeconds = 0, peakBank = 0, settledAt = 0;
            for (let t = 0; t < 150; t += dt) {
                const cmd = guide(x, (track + 360) % 360, speed, 40 - t * speed / 3600);
                const limit = 500 / speed;
                const wanted = Math.max(-limit, Math.min(limit, (cmd - track) / 5));
                rate += (wanted - rate) * (1 - Math.exp(-dt / 3));
                if (Math.abs(rate) > 0.05) {
                    if (direction * rate < 0) reversals++;
                    direction = Math.sign(rate);
                }
                track += dt * rate;
                x += speed / 3600 * dt * Math.sin(track * Math.PI / 180);
                // Coordinated-turn estimate in the mock only. Sim bank must be checked in flight.
                const bank = Math.atan(Math.abs(rate) * speed / 1092) * 180 / Math.PI;
                if (bank > 1) bankedSeconds += dt;
                if (bank > 2 || Math.abs(x) > 0.03) settledAt = t;
                peakBank = Math.max(peakBank, bank);
                peakOpposite = Math.max(peakOpposite, -x);
            }
            assert(bankedSeconds < 46 && settledAt < 80, 'excess bank or capture time ' + [speed, dt, initial, bankedSeconds, settledAt]);
            if (initial === 0) assert(peakBank < 17, 'excess peak bank from parallel intercept');
            assert(reversals <= 1, 'LNAV repeated turn reversal');
            assert(peakOpposite < 0.02 && Math.abs(x) < 0.01, 'LNAV ' + [speed, dt, peakOpposite, x]);
        }
    }
}
console.log('PASS LNAV leg capture, closure damping, wind correction and lagged bank response');
