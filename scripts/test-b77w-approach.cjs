// APP-01 independent offline regression suite for B77W ILS glideslope capture,
// tracking, receiver alignment, FMA annunciations, and safety guards.
// Loads the REAL shipped aircraft JS files with Node.js built-ins only.
//
// Usage:
//   node scripts/test-b77w-approach.cjs

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PAGES = path.resolve(__dirname, '../all-in-one-pack/horizonsim-captainsim-b77w-ge90/html_ui/Pages');
const WT_AP = 'B77W_HorizonSim/WT/Autopilot/';
const FMC_DIR = 'VCockpit/Instruments/Airliners/B77W/FMC/';
const PFD_DIR = 'VCockpit/Instruments/Airliners/B77W/PFD/';

const passed = [];
const failed = [];
function test(id, fn) {
    try {
        fn();
        passed.push(id);
    } catch (err) {
        failed.push({ id, err });
    }
}

function createMockElement() {
    const attrs = {};
    return {
        textContent: '',
        innerHTML: '',
        className: '',
        style: {},
        attrs,
        setAttribute(k, v) { attrs[k] = String(v); },
        getAttribute(k) { return attrs[k]; },
        removeAttribute(k) { delete attrs[k]; },
        appendChild() {},
        classList: { add() {}, remove() {}, toggle() {} }
    };
}

function createApproachHarness() {
    const writes = [];
    const storage = {};
    const vars = {
        'L:WT_CJ4_LNAV_MODE': 0, // 0=FMS, 1=NAV1, 2=NAV2
        'L:AP_APP_ARMED': 0,
        'L:AP_LOC_ARMED': 0,
        'L:AP_VNAV_ARMED': 0,
        'L:WT_CJ4_VNAV_ON': 0,
        'L:AP_FLCH_ACTIVE': 0,
        'L:AP_VS_ACTIVE': 0,
        'L:AP_ALT_HOLD_ACTIVE': 0,
        'L:WT_CJ4_ALT_HOLD': 0,
        'L:AIRLINER_FLIGHT_PHASE': 6,
        'AUTOPILOT MASTER': 1,
        'AUTOPILOT FLIGHT DIRECTOR ACTIVE:1': 1,
        'AUTOPILOT FLIGHT DIRECTOR ACTIVE:2': 1,
        'AUTOPILOT APPROACH HOLD': 0,
        'AUTOPILOT APPROACH ACTIVE': 0,
        'AUTOPILOT GLIDESLOPE ACTIVE': 0,
        'AUTOPILOT GLIDESLOPE ARM': 0,
        'AUTOPILOT VERTICAL HOLD': 0,
        'AUTOPILOT VERTICAL HOLD VAR:1': 0,
        'AUTOPILOT VERTICAL HOLD VAR:2': 0,
        'AUTOPILOT VERTICAL HOLD VAR:3': 0,
        'AUTOPILOT VS SLOT INDEX': 1,
        'AUTOPILOT ALTITUDE SLOT INDEX': 3,
        'AUTOPILOT ALTITUDE LOCK VAR:2': -5000,
        'AUTOPILOT ALTITUDE LOCK VAR:3': 2000,
        'AUTOPILOT SPEED SLOT INDEX': 1,
        'AUTOPILOT AIRSPEED HOLD VAR:1': 150,
        'AUTOPILOT MACH HOLD VAR:1': 0.40,
        'AUTOPILOT AIRSPEED HOLD': 0,
        'AUTOPILOT HEADING LOCK': 1,
        'MAGVAR': 0,
        'GPS POSITION LAT': 0,
        'GPS POSITION LON': 0,
        'GPS GROUND SPEED': 150,
        'AIRSPEED TRUE': 150,
        'SIM ON GROUND': 0,
        'AMBIENT WIND DIRECTION': 0,
        'AMBIENT WIND VELOCITY': 0,
        'PLANE HEADING DEGREES TRUE': Math.PI / 2,
        'PLANE HEADING DEGREES MAGNETIC': 90,
        'GPS GROUND TRUE TRACK': Math.PI / 2,
        'PLANE BANK DEGREES': 0,
        'INDICATED ALTITUDE': 2000,
        'INDICATED ALTITUDE:1': 2000,
        'L:XMLVAR_AUTO_THROTTLE_ARM_0_STATE': 1,
        'GENERAL ENG THROTTLE LEVER POSITION:1': 45,
        'GENERAL ENG THROTTLE LEVER POSITION:2': 45
    };

    const sim = {
        now: 1000,
        ground: false,
        ap: true,
        fd1: true,
        fd2: true,
        alt: 2000,
        agl: 1780,
        vs: 0,
        gs: 150,
        ias: 150,
        machMode: false,
        toga: false,
        armed: true,
        phase: 6,
        delayWrites: false,
        pendingWrites: []
    };

    const applyWrite = (type, key, unit, value) => {
        if (type === 'SimVar') {
            if (key === 'K:SPEED_SLOT_INDEX_SET') vars['AUTOPILOT SPEED SLOT INDEX'] = value;
            else if (key === 'K:VS_SLOT_INDEX_SET') vars['AUTOPILOT VS SLOT INDEX'] = value;
            else if (key === 'K:ALTITUDE_SLOT_INDEX_SET') vars['AUTOPILOT ALTITUDE SLOT INDEX'] = value;
            else if (key === 'K:AP_PANEL_VS_HOLD') vars['AUTOPILOT VERTICAL HOLD'] = 1 - vars['AUTOPILOT VERTICAL HOLD'];
            else if (key === 'K:AP_PANEL_VS_ON') vars['AUTOPILOT VERTICAL HOLD'] = 1;
            else if (key === 'K:AP_PANEL_VS_OFF') vars['AUTOPILOT VERTICAL HOLD'] = 0;
            else if (key === 'K:AP_LOC_HOLD_ON') vars['AUTOPILOT APPROACH HOLD'] = 1;
            else if (key === 'K:AP_APR_HOLD_ON') { vars['AUTOPILOT APPROACH HOLD'] = 1; vars['AUTOPILOT GLIDESLOPE ARM'] = 1; }
            else if (key === 'K:AP_PANEL_SPEED_ON') vars['AUTOPILOT AIRSPEED HOLD'] = 1;
            else if (key === 'K:AP_HDG_HOLD_ON') vars['AUTOPILOT HEADING LOCK'] = 1;
            else if (key === 'K:AP_HDG_HOLD_OFF') vars['AUTOPILOT HEADING LOCK'] = 0;
            else vars[key] = value;
        } else if (type === 'Coherent') {
            if (key === 'AP_VS_VAR_SET_ENGLISH') vars[`AUTOPILOT VERTICAL HOLD VAR:${unit}`] = value;
            else if (key === 'AP_ALT_VAR_SET_ENGLISH') vars[`AUTOPILOT ALTITUDE LOCK VAR:${unit}`] = value;
            else if (key === 'AP_SPD_VAR_SET') vars[`AUTOPILOT AIRSPEED HOLD VAR:${unit}`] = value;
            else if (key === 'AP_MACH_VAR_SET') vars[`AUTOPILOT MACH HOLD VAR:${unit}`] = value;
        }
    };

    const recordWrite = (type, key, unit, value) => {
        writes.push({ type, key, unit, value, t: sim.now });
        if (sim.delayWrites) {
            sim.pendingWrites.push([type, key, unit, value]);
        } else {
            applyWrite(type, key, unit, value);
        }
    };
    const flushDelayedWrites = () => {
        while (sim.pendingWrites.length) {
            const [t, k, u, v] = sim.pendingWrites.shift();
            applyWrite(t, k, u, v);
        }
    };

    const setIls = (idx, opts = {}) => {
        const {
            freq = 110.30,
            ident = 'ISFO',
            hasNav = true,
            hasLoc = true,
            hasGs = true,
            course = 90,
            cdi = 0,
            rawGs = 3.0,
            gsi = 0,
            gsErrorDeg = (gsi / 119) * 0.7,
            dme = 5.0
        } = opts;
        vars[`NAV ACTIVE FREQUENCY:${idx}`] = freq;
        vars[`NAV IDENT:${idx}`] = ident;
        vars[`NAV HAS NAV:${idx}`] = hasNav ? 1 : 0;
        vars[`NAV HAS LOCALIZER:${idx}`] = hasLoc ? 1 : 0;
        vars[`NAV HAS GLIDE SLOPE:${idx}`] = hasGs ? 1 : 0;
        vars[`NAV LOCALIZER:${idx}`] = course;
        vars[`NAV CDI:${idx}`] = cdi;
        vars[`NAV RAW GLIDE SLOPE:${idx}`] = rawGs;
        vars[`NAV GSI:${idx}`] = gsi;
        vars[`NAV GLIDE SLOPE ERROR:${idx}`] = gsErrorDeg;
        vars[`NAV DME:${idx}`] = dme;
        vars[`NAV HAS DME:${idx}`] = hasLoc ? 1 : 0;
        vars[`NAV GS LATLONALT:${idx}`] = { lat: 0, long: dme / 60, alt: 0 };
    };

    const clearIls = idx => {
        setIls(idx, { freq: 0, ident: '', hasNav: false, hasLoc: false, hasGs: false, cdi: 0, gsi: 0, gsErrorDeg: NaN, dme: 0 });
    };
    for (let i = 1; i <= 4; i++) clearIls(i);

    const ctx = vm.createContext({
        console: { log() {}, warn() {}, error() {} },
        performance: { now: () => sim.now },
        Date: { now: () => sim.now },
        localStorage: {
            setItem: (k, v) => { storage[k] = v; },
            getItem: k => storage[k] ?? null
        },
        customElements: { define() {} },
        HTMLElement: class {},
        TemplateElement: class {},
        BaseAirliners: class { onEvent() {} },
        FMCMainDisplay: class { onEvent() {} },
        Utils: { Clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)), RemoveAllChildren() {} },
        document: { createElementNS: () => createMockElement() },
        Avionics: {
            SVG: { NS: 'http://www.w3.org/2000/svg' },
            Utils: {
                RAD2DEG: 180 / Math.PI,
                DEG2RAD: Math.PI / 180,
                Clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
                computeDistance: (a, b) => Math.hypot((b.lat - a.lat) * 60, (b.long - a.long) * 60)
            }
        },
        LatLongAlt: class { constructor(lat, long, alt = 0) { this.lat = lat; this.long = long; this.alt = alt; } },
        GeoMath: {
            removeMagvar: (hdg, mag) => hdg - mag,
            correctMagvar: (hdg, mag) => hdg + mag
        },
        FlightPhase: {
            FLIGHT_PHASE_PREFLIGHT: 0,
            FLIGHT_PHASE_TAXI: 1,
            FLIGHT_PHASE_TAKEOFF: 2,
            FLIGHT_PHASE_CLIMB: 3,
            FLIGHT_PHASE_CRUISE: 4,
            FLIGHT_PHASE_DESCENT: 5,
            FLIGHT_PHASE_APPROACH: 6,
            FLIGHT_PHASE_GOAROUND: 7
        },
        Aircraft: { B777: 1, AS01B: 2, A320_NEO: 0 },
        ThrottleMode: { AUTO: 0, HOLD: 1, CLIMB: 4, TOGA: 5 },
        WTDataStore: { get: (_, fb) => fb },
        SegmentType: { Departure: 0, Enroute: 1, Arrival: 2, Approach: 3, Missed: 4 },
        EmptyCallback: { Void() {}, Boolean() {} },
        MessageService: { getInstance: () => ({ post() {} }) },
        VnavState: { NONE: 'NONE', PATH: 'PATH', DIRECT: 'DIRECT' },
        VnavPathStatus: { NONE: 'NONE', PATH_EXISTS: 'PATH_EXISTS', PATH_ARMED: 'PATH_ARMED', PATH_ACTIVE: 'PATH_ACTIVE' },
        PathInterceptStatus: { NONE: 'NONE', INTERCEPTING: 'INTERCEPTING', INTERCEPTED: 'INTERCEPTED', CONTINUOUS: 'CONTINUOUS', LEVELING: 'LEVELING', LEVELED: 'LEVELED' },
        LNavState: { TRACKING: 'TRACKING', TURN_COMPLETING: 'TURN_COMPLETING', IN_DISCONTINUITY: 'IN_DISCONTINUITY' },
        NavSensitivity: { NORMAL: 0, TERMINAL: 1, TERMINALLPV: 2, APPROACH: 3, APPROACHLPV: 4 },
        HoldsDirector: class { isHoldExited() { return true; } },
        Coherent: { call: (k, a, b) => recordWrite('Coherent', k, a, b) },
        SimVar: {
            GetSimVarValue(key) {
                if (key === 'INDICATED ALTITUDE' || key === 'INDICATED ALTITUDE:1') return sim.alt;
                if (key === 'SIM ON GROUND') return sim.ground ? 1 : 0;
                if (key === 'AUTOPILOT MASTER') return sim.ap ? 1 : 0;
                if (key === 'AUTOPILOT FLIGHT DIRECTOR ACTIVE:1') return sim.fd1 ? 1 : 0;
                if (key === 'AUTOPILOT FLIGHT DIRECTOR ACTIVE:2') return sim.fd2 ? 1 : 0;
                if (key === 'GPS GROUND SPEED') return sim.gs;
                if (key === 'AIRSPEED TRUE') return sim.gs;
                return vars[key] ?? 0;
            },
            SetSimVarValue: (k, u, v) => recordWrite('SimVar', k, u, v)
        },
        Simplane: {
            getIsGrounded: () => sim.ground,
            getAltitude: () => sim.alt,
            getAltitudeAboveGround: () => sim.agl,
            getVerticalSpeed: () => sim.vs,
            getGroundSpeed: () => sim.gs,
            getIndicatedSpeed: () => sim.ias,
            getTrueSpeed: () => sim.gs,
            getHeadingMagnetic: () => 90,
            getAutoPilotActive: () => sim.ap,
            getAutoPilotFlightDirectorActive: i => (i === 1 ? sim.fd1 : sim.fd2),
            getAutoPilotMachModeActive: () => sim.machMode,
            getAutoPilotAirspeedHoldValue: () => vars['AUTOPILOT AIRSPEED HOLD VAR:' + vars['AUTOPILOT SPEED SLOT INDEX']],
            getAutoPilotMachHoldValue: () => vars['AUTOPILOT MACH HOLD VAR:' + vars['AUTOPILOT SPEED SLOT INDEX']],
            getAutoPilotTOGAActive: () => Number(sim.toga),
            getAutoPilotThrottleArmed: () => sim.armed,
            getCurrentFlightPhase: () => sim.phase,
            getAutoPilotApproachLoaded: () => false,
            getAutoPilotApproachType: () => 0
        }
    });

    for (const file of [
        WT_AP + 'AutopilotMath.js',
        WT_AP + 'B777RSNavModeSelector.js',
        WT_AP + 'LocDirector.js',
        WT_AP + 'LNavDirector.js',
        WT_AP + 'WT_VnavAutopilot.js',
        FMC_DIR + 'Boeing777_FMC.js',
        PFD_DIR + 'Boeing_FMA.js',
        PFD_DIR + 'ILSIndicator.js'
    ]) {
        vm.runInContext(fs.readFileSync(path.join(PAGES, file), 'utf8'), ctx, { filename: file });
    }

    const exp = vm.runInContext(`({
        Selector: B777RSNavModeSelector,
        LocDirector,
        LocDirectorState,
        VnavAP: WT_VerticalAutopilot,
        BoeingFMC: Boeing_FMC,
        FMA: Boeing.FMA,
        ApproachStatus: Boeing_FMA.ApproachStatus,
        Col3Top: Boeing_FMA.Column3Top,
        Col3Mid: Boeing_FMA.Column3Middle,
        ILSIndicator: Jet_PFD_ILSIndicator,
        V: VerticalNavModeState,
        L: LateralNavModeState,
        AT: AutoThrottleModeState,
        LNavMode: LNavModeState,
        ApprType: WT_ApproachType,
        GS: GlideslopeStatus,
        GP: GlidepathStatus,
        VPath: VnavPathStatus,
        AltState: AltitudeState
    })`, ctx);

    const plan = {
        waypoints: [],
        activeWaypointIndex: 1,
        procedureDetails: { approachIndex: 0, destinationRunwayIndex: 0 },
        destinationAirfield: { infos: { approaches: [{ name: 'ILS RW09L' }] } }
    };
    const fpm = {
        getFlightPlan: () => plan,
        getActiveWaypoint: () => null,
        getActiveWaypointIndex: () => 1,
        setActiveWaypointIndex() {}
    };
    const fmc = Object.create(exp.BoeingFMC.prototype);
    fmc._pendingVNAVActivation = false;
    fmc.flightPlanManager = fpm;
    fmc.getThrustTakeOffLimit = () => 102;
    fmc.getThrustClimbLimit = () => 92;

    const selector = new exp.Selector(fpm, fmc);
    selector._guidanceActive = true;
    selector.approachMode = exp.ApprType.ILS;
    selector.currentLateralActiveState = exp.L.HDG;
    selector.currentVerticalActiveState = exp.V.ALT;
    selector.selectedAlt1 = 2000;
    selector.pressureAltitudeTarget = 2000;
    fmc._navModeSelector = selector;

    const vnavMock = {
        _vnavState: 'NONE',
        _activeConstraint: {},
        _firstPossibleDescentIndex: 0,
        _currentFlightSegment: { type: 3 },
        _currPos: { lat: 0, long: 0, alt: 2000 },
        indicatedAltitude: 2000,
        flightplan: plan,
        trackPath: () => ({ fpa: 3.0, deviation: 0, endsLevel: false, fpta: 2000 }),
        trackApproachGlidepath: () => ({ fpa: 0, deviation: 0, fpta: 0 }),
        getDistanceToTarget: () => 10,
        getTargetAltitude: () => 2000
    };
    const vap = new exp.VnavAP(vnavMock, selector);
    const loc = new exp.LocDirector(selector);

    // Wire real FMA columns.
    const fmaEls = {
        c3t: createMockElement(),
        c3m: createMockElement(),
        h3t: createMockElement()
    };
    const fma = { fdActive: true };
    const col3Top = new exp.Col3Top(fma, fmaEls.c3t, fmaEls.h3t);
    const col3Mid = new exp.Col3Mid(fma, fmaEls.c3m, null);
    const updateFma = (dt = 100) => {
        exp.ApproachStatus.update(dt);
        col3Top.update(dt);
        col3Mid.update(dt);
        return {
            top: col3Top.getCurrentModeText(),
            mid: col3Mid.getCurrentModeText(),
            flareState: exp.ApproachStatus.flareState,
            rolloutState: exp.ApproachStatus.rolloutState,
            raw: JSON.parse(storage.CJ4_fmaValues || '{}')
        };
    };

    const step = (dtMs = 500) => {
        sim.now += dtMs;
        vnavMock.indicatedAltitude = sim.alt;
        vnavMock._currPos.alt = sim.alt;
        selector.generateInputDataEvents();
        selector.processEvents();
        loc.update();
        vap.update();
        selector.processEvents();
        return updateFma(dtMs);
    };

    const pressApp = () => fmc.onEvent('B777_FMC_1_AP_APP_ARM');
    const pressLoc = () => fmc.onEvent('B777_FMC_1_AP_LOC_ARM');
    const clearWrites = () => { writes.length = 0; };
    const writesFor = key => writes.filter(w => w.key === key);

    return {
        exp, vars, sim, storage, writes, plan, fmc, selector, vap, loc, vnavMock,
        setIls, clearIls, step, pressApp, pressLoc, clearWrites, writesFor,
        flushDelayedWrites, updateFma, createMockElement
    };
}

// ============================================================================
// SCENARIOS
// ============================================================================

test('01-LOC-CAPTURED-GS-FROM-BELOW-CONVERGES', () => {
    const h = createApproachHarness();
    h.setIls(3, { gsi: -100, gsErrorDeg: -0.59, cdi: 0, dme: 6.0 });
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.pressApp();
    let fma = h.step(500);
    assert.equal(h.vap._glideslopeStatus, h.exp.GS.GS_ARMED);
    assert.equal(fma.mid, 'G/S', 'White G/S armed');
    assert.equal(fma.top, 'ALT', 'ALT remains active until beam');

    // Approach glideslope from below (-0.59 -> -0.25 -> -0.09 -> capture).
    h.setIls(3, { gsi: -42, gsErrorDeg: -0.25, cdi: 0, dme: 5.5 });
    h.step(500);
    assert.equal(h.vap._glideslopeStatus, h.exp.GS.GS_ARMED, 'Still armed outside capture threshold');

    h.clearWrites();
    h.setIls(3, { gsi: -15, gsErrorDeg: -0.09, cdi: 0, dme: 5.0 });
    fma = h.step(500);
    assert.equal(h.vap._glideslopeStatus, h.exp.GS.GS_CAPTURE);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS);
    assert.equal(fma.top, 'G/S', 'Green G/S active');
    assert.equal(fma.mid, '', 'No FLARE above 1500 ft RA');
});

test('01B-NO-FLARE-ABOVE-1500-AND-CONVERGENCE', () => {
    const h = createApproachHarness();
    h.sim.agl = 1780;
    h.sim.alt = 1800;
    h.setIls(3, { gsi: -15, gsErrorDeg: -0.09, cdi: 0, dme: 5.0 });
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.pressApp();
    h.step(500);
    let fma = h.step(500);
    assert.equal(fma.top, 'G/S');
    assert.equal(fma.mid, '', 'No FLARE above 1500 ft RA');

    // Simulate closing loop over 12 seconds at 150 kt with real aircraft vs tracking.
    const nominalVs = -101.2686667 * 150 * Math.tan(3 * Math.PI / 180); // -796 fpm
    let heightErrFt = -47.7; // -0.09 deg at 5 NM
    let dme = 5.0;
    h.clearWrites();
    for (let i = 0; i < 24; i++) {
        const errDeg = Math.atan(heightErrFt / (dme * 6076.12)) * 180 / Math.PI;
        h.setIls(3, { gsi: Math.round((errDeg / 0.7) * 119), gsErrorDeg: errDeg, cdi: 0, dme });
        h.step(500);
        const cmdVs = h.vars['AUTOPILOT VERTICAL HOLD VAR:2'];
        assert(cmdVs < -200 && cmdVs > -1600, `bounded descent cmdVs=${cmdVs}`);
        // Simple first-order plant.
        h.sim.vs += 0.35 * (cmdVs - h.sim.vs);
        heightErrFt += ((h.sim.vs - nominalVs) / 60) * 0.5;
        dme -= (150 / 3600) * 0.5;
    }
    assert.equal(h.vap._glideslopeStatus, h.exp.GS.GS_ACTIVE, 'Promoted from GS_CAPTURE to GS_ACTIVE');
    assert(Math.abs(heightErrFt) < 25, `Converged tightly onto beam: heightErrFt=${heightErrFt.toFixed(1)}`);
    assert.equal(h.writesFor('K:AP_APR_HOLD_ON').length, 0, 'No competing native APR hold command');
});

test('02-APP-BEFORE-LOC-CAPTURE', () => {
    const h = createApproachHarness();
    h.setIls(3, { gsi: 0, gsErrorDeg: 0, cdi: 127, dme: 6.0 }); // LOC not captured yet
    h.pressApp();
    let fma = h.step(500);
    assert.equal(h.selector.currentLateralArmedState, h.exp.L.APPR);
    assert.equal(h.vap._glideslopeStatus, h.exp.GS.GS_ARMED);
    assert.notEqual(h.selector.currentVerticalActiveState, h.exp.V.GS, 'Must NOT capture G/S before LOC!');
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.ALTS, 'Holds selected MCP altitude');
    assert.equal(fma.mid, 'G/S');

    // Bring LOC inside capture gate (LocDirector queues LOC_ACTIVE; next update captures G/S).
    h.setIls(3, { gsi: 0, gsErrorDeg: 0, cdi: 40, dme: 6.0 });
    h.step(500);
    assert.equal(h.selector.currentLateralActiveState, h.exp.L.APPR, 'LOC captured');
    h.step(500);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS, 'G/S activates after LOC capture');
});

test('03-APP-AFTER-LOC-CAPTURE', () => {
    const h = createApproachHarness();
    h.setIls(3, { gsi: -80, gsErrorDeg: -0.47, cdi: 30, dme: 6.0 });
    h.pressLoc();
    h.step(500);
    h.step(500);
    assert.equal(h.selector.currentLateralActiveState, h.exp.L.APPR, 'LOC captured first');
    assert.equal(h.vap._glideslopeStatus, h.exp.GS.GS_CAN_ARM, 'G/S available, NOT armed on LOC-only');
    assert.equal(h.updateFma(100).mid, '', 'No white G/S on LOC-only');

    h.pressApp();
    let fma = h.step(500);
    assert.equal(h.selector.currentLateralActiveState, h.exp.L.APPR, 'LOC remains captured when APP pressed');
    assert.equal(h.vap._glideslopeStatus, h.exp.GS.GS_ARMED);
    assert.equal(fma.mid, 'G/S');

    h.setIls(3, { gsi: -10, gsErrorDeg: -0.06, cdi: 0, dme: 5.5 });
    fma = h.step(500);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS);
    assert.equal(fma.top, 'G/S');
});

test('04-EXACT-CENTERED-GS-ACCEPTED', () => {
    const h = createApproachHarness();
    h.setIls(3, { gsi: 0, gsErrorDeg: 0, cdi: 0, dme: 5.0 });
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.pressApp();
    h.step(500); // arms
    const fma = h.step(500); // captures exact 0.0
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS, 'Exact zero deviation MUST activate G/S');
    assert.equal(fma.top, 'G/S');
});

test('05-SKIPPED-CROSSING-BETWEEN-UPDATES', () => {
    const h = createApproachHarness();
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.pressApp();
    h.setIls(3, { gsi: -68, gsErrorDeg: -0.40, cdi: 0, dme: 5.0 });
    h.step(500); // armed, prev=-0.40
    h.setIls(3, { gsi: +43, gsErrorDeg: +0.25, cdi: 0, dme: 4.8 }); // jumped across 0 between ticks
    h.step(500);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS, 'Clean skipped crossing activates G/S');
});

test('06-INVALID-RECEIVER-AND-NO-WHITE-GS', () => {
    const h = createApproachHarness();
    h.vars['L:WT_CJ4_LNAV_MODE'] = 1; // Explicit NAV1 selected, empty
    h.setIls(3, { gsi: 0, gsErrorDeg: 0, cdi: 0 }); // ILS exists only on NAV3
    h.selector.handleNAVModeChanged();
    h.pressApp();
    const fma = h.step(500);
    assert.equal(h.vap._glideslopeStatus, h.exp.GS.NONE, 'Explicit NAV1 must not hijack NAV3');
    assert.equal(fma.mid, '', 'White G/S MUST NOT illuminate without valid armed state');
});

test('07-FMS-WITH-TUNED-ILS-NAV3-AND-PFD-ALIGNED', () => {
    const h = createApproachHarness();
    h.vars['L:WT_CJ4_LNAV_MODE'] = 0; // FMS
    h.setIls(3, { ident: 'IL9L', freq: 110.9, gsi: -10, gsErrorDeg: -0.06, cdi: 0, dme: 7.4 });
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.pressApp();
    h.step(500);
    h.step(500);
    assert.equal(h.vars['L:WT_B777_ILS_NAV_INDEX'], 3, 'Published receiver index 3');
    assert.equal(h.loc.radioIndex, 3);
    assert.equal(h.vap.ilsReceiverIndex, 3);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS, 'FMS mode with tuned ILS on NAV3 captures G/S');

    // Verify ILSIndicator prefers L:WT_B777_ILS_NAV_INDEX even if getBestILSBeacon returns NAV1.
    const ind = Object.create(h.exp.ILSIndicator.prototype);
    ind.gsVisible = true; ind.locVisible = true; ind.infoVisible = true;
    ind.gs_cursorMinY = 300; ind.gs_cursorMaxY = 100; ind.gs_cursorPosX = 420;
    ind.loc_cursorMinX = 120; ind.loc_cursorMaxX = 380; ind.loc_cursorPosY = 400;
    ind.gs_cursorGroup = h.createMockElement(); ind.gs_cursorShapeUp = h.createMockElement();
    ind.loc_cursorGroup = h.createMockElement(); ind.loc_cursorShapeRight = h.createMockElement();
    ind.InfoGroup = h.createMockElement(); ind.ILSIdent = h.createMockElement(); ind.ILSDist = h.createMockElement();
    ind.NAVIdent = h.createMockElement();
    ind.gps = { radioNav: { getBestILSBeacon: () => ({ id: 1, ident: 'WRONG', freq: 108.1 }) } };
    ind.updateMarkerBeacon = () => {};
    ind.updateNPS = () => {};
    ind.update(100);
    assert.equal(ind.ILSIdent.textContent, 'IL9L', 'PFD uses active AP receiver 3');
    assert.equal(ind.ILSDist.textContent, 'DME 7.4');
});

test('08-NAV1-NAV2-NAV3-RECEIVER-SELECTION', () => {
    for (const [mode, idx, ident] of [[1, 1, 'IN1'], [2, 2, 'IN2'], [0, 3, 'IN3']]) {
        const h = createApproachHarness();
        h.vars['L:WT_CJ4_LNAV_MODE'] = mode;
        h.setIls(idx, { ident, gsi: 0, gsErrorDeg: 0, cdi: 0 });
        h.selector.handleNAVModeChanged();
        h.selector.currentLateralActiveState = h.exp.L.APPR;
        h.pressApp();
        h.step(500);
        h.step(500);
        assert.equal(h.vap.ilsReceiverIndex, idx, `mode=${mode} uses receiver ${idx}`);
        assert.equal(h.loc.radioIndex, idx, `LocDirector uses receiver ${idx}`);
        assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS);
    }
});

test('09-LOC-WITHOUT-GLIDESLOPE-STAYS-LATERAL', () => {
    const h = createApproachHarness();
    h.setIls(3, { hasNav: true, hasLoc: true, hasGs: false, cdi: 20 });
    h.pressApp();
    h.step(500);
    h.step(500);
    assert.equal(h.selector.currentLateralActiveState, h.exp.L.APPR, 'LOC captured');
    assert.equal(h.loc.state, h.exp.LocDirectorState.ACTIVE, 'LocDirector must stay ACTIVE without G/S!');
    assert.equal(h.vap._glideslopeStatus, h.exp.GS.NONE);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.ALTS);
    assert.equal(h.updateFma(100).mid, '', 'No white G/S without G/S signal');
});

test('10-LOC-ONLY-MODE-NO-GS', () => {
    const h = createApproachHarness();
    h.setIls(3, { gsi: 0, gsErrorDeg: 0, cdi: 15 });
    h.pressLoc();
    h.step(500);
    h.step(500);
    assert.equal(h.selector.currentLateralActiveState, h.exp.L.APPR);
    assert.equal(h.loc.state, h.exp.LocDirectorState.ACTIVE);
    assert.equal(h.vap._glideslopeStatus, h.exp.GS.GS_CAN_ARM);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.ALTS);
    assert.equal(h.updateFma(100).mid, '');
});

test('11-SIGNAL-LOSS-SAFE-ARREST-AND-RECOVERY', () => {
    const h = createApproachHarness();
    h.sim.alt = 1600;
    h.sim.agl = 1580;
    h.setIls(3, { gsi: 0, gsErrorDeg: 0, cdi: 0, dme: 5.0 });
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.pressApp();
    h.step(500);
    h.step(500);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS);

    // Drop G/S signal abruptly while descending.
    h.sim.vs = -800;
    h.setIls(3, { hasNav: true, hasLoc: true, hasGs: false, cdi: 0 });
    h.clearWrites();
    const fmaLost = h.step(500);
    assert.equal(h.vap._glideslopeStatus, h.exp.GS.GS_LOST);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.ALT, 'Reverts safely to ALT hold');
    assert.equal(h.vars['AUTOPILOT VERTICAL HOLD VAR:2'], 0, 'Zero VS — no uncontrolled dive');
    assert.equal(fmaLost.top, 'ALT');

    // Recover signal cleanly -> re-arms (never dives blindly).
    h.setIls(3, { hasNav: true, hasLoc: true, hasGs: true, gsi: -40, gsErrorDeg: -0.24, cdi: 0 });
    const fmaRec = h.step(500);
    assert.equal(h.vap._glideslopeStatus, h.exp.GS.GS_ARMED);
    assert.equal(fmaRec.mid, 'G/S');
});

test('12-DELAYED-SIMULATOR-FEEDBACK', () => {
    const h = createApproachHarness();
    h.sim.delayWrites = true;
    h.setIls(3, { gsi: 0, gsErrorDeg: 0, cdi: 0 });
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.vars['L:AP_APP_ARMED'] = 1;
    h.step(500);
    h.step(500);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS);
    h.flushDelayedWrites();
    assert.equal(h.vars['AUTOPILOT VS SLOT INDEX'], 2);
    assert.equal(h.writesFor('K:AP_APR_HOLD_ON').length, 0);
});

for (const dt of [500, 250]) test('GS-DELAYED-CAPTURE-FROM-FLC-193KT-' + dt, () => {
    const h = createApproachHarness();
    h.sim.gs = 193;
    h.sim.vs = -1550;
    h.sim.alt = 1760;
    h.sim.agl = 1730;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 5000;
    h.selector.currentVerticalActiveState = h.exp.V.FLC;
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.vars['L:AP_APP_ARMED'] = 1;
    h.setIls(3, { dme: 6.6, gsi: -19 });
    h.step(dt);
    h.vars['AUTOPILOT VERTICAL HOLD'] = 0;
    h.clearWrites();
    h.sim.delayWrites = true;
    const fma = h.step(dt);
    h.flushDelayedWrites();
    assert.equal(fma.top, 'G/S');
    assert.equal(h.vars['AUTOPILOT VERTICAL HOLD'], 1, 'green G/S with V/S off after delayed capture');
    assert.equal(h.writesFor('K:AP_PANEL_VS_HOLD').length, 0);
    assert.equal(h.writesFor('K:AP_PANEL_VS_ON').length, 1);
    let range = 6.6;
    let error = -85;
    const nominal = -101.2686667 * h.sim.gs * Math.tan(Math.PI / 60);
    for (let i = 0; i < 50000 / dt; i++) {
        const deg = Math.atan2(error, range * 6076.12) * 180 / Math.PI;
        h.setIls(3, { dme: range, gsi: Math.round(deg * 119 / 0.7), gsErrorDeg: deg });
        h.step(dt);
        h.flushDelayedWrites();
        assert.equal(h.vars['AUTOPILOT VS SLOT INDEX'], 2);
        assert.equal(h.vars['AUTOPILOT VERTICAL HOLD'], 1);
        assert.equal(h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'], 5000);
        const cmd = h.vars['AUTOPILOT VERTICAL HOLD VAR:2'];
        h.sim.vs += (cmd - h.sim.vs) * (1 - Math.pow(0.81, dt / 500));
        h.sim.alt += h.sim.vs * dt / 60000;
        error += (h.sim.vs - nominal) * dt / 60000;
        range -= h.sim.gs * dt / 3600000;
    }
    assert(Math.abs(error) < 15, 'residual error ' + error);
});

for (const mach of [false, true]) test('GS-MCP-SPEED-' + (mach ? 'MACH' : 'IAS'), () => {
    const h = createApproachHarness();
    const slot = 'AUTOPILOT SPEED SLOT INDEX';
    const speed = mach ? 'AUTOPILOT MACH HOLD VAR:' : 'AUTOPILOT AIRSPEED HOLD VAR:';
    const selected = mach ? 0.52 : 138;
    h.sim.machMode = mach;
    h.vars[slot] = 2;
    h.vars[speed + 1] = selected;
    h.vars[speed + 2] = mach ? 0.68 : 240;
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.selector.isVNAVOn = true;
    h.vars['L:WT_CJ4_VNAV_ON'] = 1;
    h.setIls(3, { gsi: -60 });
    h.pressApp();
    h.step(250);
    assert.equal(h.vars[slot], 2, 'arming retains managed speed');
    h.setIls(3, { gsi: 0 });
    h.sim.delayWrites = true;
    assert.equal(h.step(250).top, 'G/S');
    h.flushDelayedWrites();
    h.sim.delayWrites = false;
    assert.equal(h.vars[speed + 1], selected, 'capture overwrote MCP');
    assert.equal(h.vars[slot], 1, 'still flying managed speed');
    h.vars[speed + 1] = mach ? 0.50 : 135;
    h.vars[slot] = 2;
    h.clearWrites();
    h.step(500);
    assert.equal(h.vars[slot], 1, 'recover from stale managed slot');
    assert.equal(h.vars[speed + h.vars[slot]], mach ? 0.50 : 135);
    h.clearWrites();
    h.step(500);
    assert.equal(h.writesFor('K:SPEED_SLOT_INDEX_SET').length, 0);
});

test('GS-EMPTY-MCP-SEEDS-CURRENT-SPEED-ONCE', () => {
    const h = createApproachHarness();
    h.vars['AUTOPILOT SPEED SLOT INDEX'] = 2;
    h.vars['AUTOPILOT AIRSPEED HOLD VAR:1'] = 0;
    h.vars['AUTOPILOT AIRSPEED HOLD VAR:2'] = 166;
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.setIls(3, { gsi: 0 });
    h.pressApp();
    h.step(250);
    h.step(250);
    assert.equal(h.vars['AUTOPILOT AIRSPEED HOLD VAR:1'], 166);
    assert.equal(h.vars['AUTOPILOT SPEED SLOT INDEX'], 1);
    h.fmc.onEvent('THROTTLE_TO_GA');
    h.step(250);
    h.clearWrites();
    h.vars['AUTOPILOT SPEED SLOT INDEX'] = 2;
    h.step(250);
    assert.equal(h.writesFor('K:SPEED_SLOT_INDEX_SET').length, 0, 'release slot after GA');
});

test('GS-RW22R-RELEASE-STALE-ALTITUDE-AND-TRACK-ABOVE-BEAM', () => {
    const h = createApproachHarness();
    h.sim.gs = 135;
    h.sim.alt = 1140;
    h.sim.vs = 1000;
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:2'] = 1150;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 5000;
    h.setIls(3, { gsi: 0, dme: 2.1 });
    h.pressApp();
    h.step(250);
    h.step(250);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS);
    assert.equal(h.vars['AUTOPILOT ALTITUDE SLOT INDEX'], 2);
    assert.equal(h.vars['AUTOPILOT ALTITUDE LOCK VAR:2'], -5000);
    h.vars['AUTOPILOT ALTITUDE SLOT INDEX'] = 3;
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:2'] = 60000;
    h.setIls(3, { gsi: 119, gsErrorDeg: 1.2, dme: 1.9 });
    for (let i = 0; i < 16; i++) h.step(250);
    assert.equal(h.vars['AUTOPILOT ALTITUDE SLOT INDEX'], 2);
    assert.equal(h.vars['AUTOPILOT ALTITUDE LOCK VAR:2'], -5000);
    assert.equal(h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'], 5000);
    assert(h.vars['AUTOPILOT VERTICAL HOLD VAR:2'] < -715);
    h.clearWrites();
    h.step(250);
    assert.equal(h.writesFor('AP_ALT_VAR_SET_ENGLISH').length, 0);
});

test('GS-RESTORE-OVERWRITTEN-TARGET-WITHOUT-SPAM', () => {
    const h = createApproachHarness();
    h.sim.gs = 193;
    h.sim.vs = -1025;
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.setIls(3, { dme: 6.6, gsi: 0 });
    h.pressApp();
    for (let i = 0; i < 25; i++) h.step(500);
    const demand = h.vars['AUTOPILOT VERTICAL HOLD VAR:2'];
    assert(Math.abs(demand + 1025) < 10);
    h.clearWrites();
    h.vars['AUTOPILOT VERTICAL HOLD VAR:2'] = -1550;
    h.step(500);
    assert.equal(h.vars['AUTOPILOT VERTICAL HOLD VAR:2'], demand, 'unchanged demand must repair lost target');
    h.step(500);
    assert.equal(h.writesFor('AP_VS_VAR_SET_ENGLISH').length, 1);
    h.vars['AUTOPILOT VS SLOT INDEX'] = 1;
    h.vars['AUTOPILOT VERTICAL HOLD'] = 0;
    h.step(500);
    assert.equal(h.vars['AUTOPILOT VS SLOT INDEX'], 2);
    assert.equal(h.vars['AUTOPILOT VERTICAL HOLD'], 1);
    assert.equal(h.vars['AUTOPILOT VERTICAL HOLD VAR:2'], demand);
    h.vars['AUTOPILOT GLIDESLOPE ACTIVE'] = 1;
    h.vars['AUTOPILOT VERTICAL HOLD VAR:2'] = 0;
    h.clearWrites();
    h.step(500);
    assert.equal(h.writesFor('AP_VS_VAR_SET_ENGLISH').length, 0);
    h.vars['AUTOPILOT GLIDESLOPE ACTIVE'] = 0;
    h.step(500);
    assert.equal(h.vars['AUTOPILOT VERTICAL HOLD VAR:2'], demand);
});

test('13-VNAV-SPD-AND-PATH-AND-ALT-HOLD-TO-GS', () => {
    for (const [label, startVert, vnavOn, vPath] of [
        ['VNAV_SPD', 'FLC', true, 'NONE'],
        ['VNAV_PATH', 'PATH', true, 'PATH_ACTIVE'],
        ['ALT_HOLD', 'ALT', false, 'NONE']
    ]) {
        const h = createApproachHarness();
        h.selector.currentLateralActiveState = h.exp.L.APPR;
        h.selector.currentVerticalActiveState = startVert;
        h.selector.isVNAVOn = vnavOn;
        h.vars['L:WT_CJ4_VNAV_ON'] = vnavOn ? 1 : 0;
        h.vap._vnavPathStatus = vPath;
        h.setIls(3, { gsi: -6, gsErrorDeg: -0.04, cdi: 0, dme: 5.0 });
        h.pressApp();
        h.step(500);
        const fma = h.step(500);
        assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS, `${label} -> G/S`);
        assert.equal(h.selector.isVNAVOn, false, `${label} clears VNAV`);
        assert.equal(h.vap._vnavPathStatus, 'NONE', `${label} clears PATH`);
        assert.equal(h.vars['L:AP_FLCH_ACTIVE'], 0, `${label} clears FLCH`);
        assert.equal(h.vars['L:AP_ALT_HOLD_ACTIVE'], 0, `${label} clears ALT HOLD`);
        assert.equal(h.selector.currentAutoThrottleStatus, h.exp.AT.SPD, `${label} commands A/T SPD`);
        assert.equal(fma.top, 'G/S', `${label} FMA green G/S`);
    }
});

test('14-MCP-MISSED-APPROACH-ALT-PRESERVED-AND-NO-PULLOFF', () => {
    const h = createApproachHarness();
    h.setIls(3, { gsi: 0, gsErrorDeg: 0, cdi: 0, dme: 4.5 });
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.pressApp();
    h.step(500);
    h.step(500);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS);

    // Pilot dials missed approach altitude 2000 -> 5000 ft on MCP while tracking G/S.
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 5000;
    const fma = h.step(500);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS, 'MCP altitude change must NOT pull off G/S');
    assert.equal(h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'], 5000, 'MCP slot 3 preserved');
    assert.equal(fma.top, 'G/S');
});

test('15-TOGA-EXITS-GS-CLEANLY', () => {
    const h = createApproachHarness();
    h.setIls(3, { gsi: 0, gsErrorDeg: 0, cdi: 0, dme: 2.0 });
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.pressApp();
    h.step(500);
    h.step(500);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS);

    // Press TO/GA.
    h.fmc.onEvent('THROTTLE_TO_GA');
    const fma = h.step(500);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GA);
    assert.equal(h.vap._glideslopeStatus, h.exp.GS.NONE);
    assert.equal(h.selector.currentArmedApproachVerticalState, h.exp.V.NONE);
    assert.equal(fma.top, 'TO/GA');
});

test('16-RNAV-GP-REGRESSION', () => {
    const h = createApproachHarness();
    h.selector.approachMode = h.exp.ApprType.RNAV;
    h.plan.destinationAirfield.infos.approaches = [{ name: 'RNAV RW09L' }];
    h.vnavMock.trackApproachGlidepath = () => ({ fpa: 3.0, deviation: -50, fpta: 50 });
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.pressApp();
    let fma = h.step(500);
    assert.equal(h.vap._glidepathStatus, h.exp.GP.GP_ARMED);
    assert.equal(h.vap._glideslopeStatus, h.exp.GS.NONE, 'ILS G/S stays off on RNAV');
    assert.equal(fma.mid, 'G/P', 'White G/P armed');

    h.vars['AUTOPILOT SPEED SLOT INDEX'] = 2;
    h.vars['AUTOPILOT AIRSPEED HOLD VAR:2'] = 240;
    h.step(500); // activates GP_ACTIVE
    fma = h.step(500); // followGlidepath() intercepts and promotes verticalMode to GP
    assert.equal(h.vap._glidepathStatus, h.exp.GP.GP_ACTIVE);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GP);
    assert.equal(fma.top, 'G/P', 'Green G/P active');
    assert.equal(h.vars['AUTOPILOT SPEED SLOT INDEX'], 1);
    assert.equal(h.vars['AUTOPILOT AIRSPEED HOLD VAR:1'], 150);
});

test('17-FALSE-FLARE-PREVENTION-AND-TRUE-FLARE', () => {
    const h = createApproachHarness();
    // Exact pilot RW09L screenshot case: LOC + VNAV SPD at 1070 ft RA, NO G/S active!
    h.sim.agl = 1070;
    h.sim.alt = 1090;
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.selector.currentVerticalActiveState = h.exp.V.FLC;
    h.selector.isVNAVOn = true;
    h.vars['L:WT_CJ4_VNAV_ON'] = 1;
    h.setIls(3, { gsi: -100, gsErrorDeg: -0.60, cdi: 0, dme: 3.5 });
    h.pressApp();
    let fma = h.step(500);
    assert.equal(fma.top, 'VNAV SPD');
    assert.equal(fma.mid, 'G/S', 'White G/S, NOT FLARE!');
    assert.equal(fma.flareState, 0, 'FLARE must NOT arm while VNAV SPD active');

    // Now capture G/S at 1070 ft RA -> FLARE arms cleanly, green FLARE at <=60 ft RA.
    h.setIls(3, { gsi: 0, gsErrorDeg: 0, cdi: 0, dme: 3.3 });
    fma = h.step(500);
    assert.equal(fma.top, 'G/S');
    assert.equal(fma.mid, 'FLARE', 'FLARE arms when LOC+GS active at <=1500 ft RA');
    h.sim.agl = 50;
    h.sim.alt = 70;
    fma = h.step(500);
    assert.equal(fma.top, 'FLARE', 'Green FLARE at <=60 ft RA on confirmed G/S');
});

test('18-GROUNDSPEED-SWEEP-130-150-170-200KT', () => {
    for (const gs of [130, 150, 170, 200]) {
        const h = createApproachHarness();
        h.sim.gs = gs;
        h.sim.ias = gs;
        h.sim.agl = 1800;
        h.sim.alt = 1820;
        h.selector.currentLateralActiveState = h.exp.L.APPR;
        h.pressApp();
        h.setIls(3, { gsi: -10, gsErrorDeg: -0.06, cdi: 0, dme: 5.5 });
        h.step(500); // arm

        const nominalVs = -101.2686667 * gs * Math.tan(3 * Math.PI / 180);
        let heightErrFt = -35;
        let dme = 5.5;
        const cmds = [];
        for (let i = 0; i < 20; i++) {
            const errDeg = Math.atan(heightErrFt / (dme * 6076.12)) * 180 / Math.PI;
            h.setIls(3, { gsi: Math.round((errDeg / 0.7) * 119), gsErrorDeg: errDeg, cdi: 0, dme });
            h.step(500);
            const cmdVs = h.vars['AUTOPILOT VERTICAL HOLD VAR:2'];
            cmds.push(cmdVs);
            h.sim.vs += 0.35 * (cmdVs - h.sim.vs);
            heightErrFt += ((h.sim.vs - nominalVs) / 60) * 0.5;
            dme -= (gs / 3600) * 0.5;
        }
        const finalVs = cmds.at(-1);
        assert(Math.abs(finalVs - nominalVs) < 180, `GS=${gs}kt finalVs=${finalVs} near nominal=${nominalVs.toFixed(0)}`);
        assert(Math.abs(heightErrFt) < 30, `GS=${gs}kt converged err=${heightErrFt.toFixed(1)} ft`);
        assert(cmds.every(v => v <= 200 && v >= -2000), `GS=${gs}kt bounded commands`);
    }
});

test('19-MULTIPLE-APPROACH-ATTEMPTS-AND-RETUNE', () => {
    const h = createApproachHarness();
    h.setIls(3, { ident: 'RW09', freq: 110.3, gsi: 0, gsErrorDeg: 0, cdi: 0 });
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.pressApp();
    h.step(500);
    h.step(500);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS);

    // Abort / retune to a different ILS runway (111.5) -> invalidates old receiver cache!
    h.fmc.onEvent('THROTTLE_TO_GA');
    h.step(500);
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.selector.currentVerticalActiveState = h.exp.V.ALT;
    h.setIls(3, { ident: 'RW27', freq: 111.5, gsi: -80, gsErrorDeg: -0.47, cdi: 0 });
    h.pressApp();
    h.step(500);
    assert.equal(h.vap._glideslopeStatus, h.exp.GS.GS_ARMED, 'Second approach arms cleanly on new freq');
    h.setIls(3, { ident: 'RW27', freq: 111.5, gsi: -8, gsErrorDeg: -0.05, cdi: 0 });
    h.step(500);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS, 'Second approach captures cleanly');
});

test('20-OPPOSITE-SIGN-GS-ERROR-ALIGNMENT', () => {
    // Verify safeguard if live MSFS delivers NAV GLIDE SLOPE ERROR with opposite sign to NAV GSI.
    const h = createApproachHarness();
    h.selector.currentLateralActiveState = h.exp.L.APPR;
    h.pressApp();
    // Below GS: GSI=-50 (negative), suppose SimVar error is +0.30 (opposite sign).
    h.setIls(3, { gsi: -50, gsErrorDeg: +0.30, cdi: 0, dme: 5.0 });
    h.step(500);
    assert.equal(h.vap._gsErrorSign, -1, 'Learned opposite sign from clear GSI sample');
    // Now slightly above GS: GSI=+10, error=-0.06 -> canonical +0.06 -> commands descent faster than nominal.
    h.setIls(3, { gsi: +10, gsErrorDeg: -0.06, cdi: 0, dme: 5.0 });
    h.step(500);
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.GS);
    assert(h.vars['AUTOPILOT VERTICAL HOLD VAR:2'] < 0, 'Commands descent on opposite-sign SimVar');
});

for (const capture of [false, true]) {
    test('APP-02-RELEASE-' + (capture ? 'TRACKING' : 'ARMED'), () => {
        const h = createApproachHarness();
        const s = h.selector;
        h.setIls(3, { gsi: capture ? 0 : -95, gsErrorDeg: capture ? 0 : -0.65, cdi: 0, dme: 4 });
        s.currentLateralActiveState = h.exp.L.APPR;
        h.pressApp();
        h.step(500);
        h.step(500);
        assert.equal(s.currentVerticalActiveState === h.exp.V.GS, capture);
        h.vars['AUTOPILOT APPROACH HOLD'] = 1;
        h.clearWrites();
        s.queueEvent('LOC_PRESSED');
        s.queueEvent('gs_active');
        h.fmc.onEvent('THROTTLE_TO_GA');
        s.queueEvent('loc_active');
        s.queueEvent('gs_active');
        h.step(500);
        s.handleTogaChanged(false);
        h.step(500);
        assert.equal(s.currentLateralActiveState, h.exp.L.GA);
        assert.equal(s.currentVerticalActiveState, h.exp.V.GA);
        assert.equal(h.vap._glideslopeStatus, h.exp.GS.NONE);
        assert.equal(s.currentLateralArmedState, h.exp.L.NONE);
        for (const name of ['AP_APR_HOLD', 'AP_LOC_HOLD']) {
            assert.equal(h.writesFor('K:' + name + '_OFF').length, 1);
            assert.equal(h.writesFor('K:' + name + '_ON').length, 0);
        }
        s.handleHDGPressed();
        assert.equal(s.currentLateralActiveState, h.exp.L.HDG);
        h.vars['AUTOPILOT APPROACH HOLD'] = 0;
        s.currentVerticalActiveState = h.exp.V.ALT;
        h.setIls(3, { gsi: 0, gsErrorDeg: 0, cdi: 0, dme: 5 });
        h.pressApp();
        for (let i = 0; i < 5; i++) h.step(500);
        assert.equal(s.currentVerticalActiveState, h.exp.V.GS);
    });
}

for (const [mode, initial, vs, managed, continuous, expected] of [
    ['PATH', 2250, -900, 2100, true, 2000],
    ['PATH', 2250, -900, 2100, false, 2100],
    ['PATH', 2250, -900, 3000, true, 2000],
    ['FLC', 2250, -900, 1500, false, 2000],
    ['FLC', 2250, -900, 2100, false, 2100],
    ['FLC', 1750, 900, 1900, false, 1900],
    ['FLC', 1750, 900, 3000, false, 2000]
]) {
    test(`APP-03-${mode}-${initial}-${managed}-TO-${expected}`, () => {
        const h = createApproachHarness();
        const s = h.selector;
        s.isVNAVOn = true;
        s.currentVerticalActiveState = h.exp.V[mode];
        s.currentAltitudeTracking = h.exp.AltState.MANAGED;
        s.managedAltitudeTarget = managed;
        h.sim.vs = vs;
        h.sim.alt = initial;
        if (continuous) h.vap._pathInterceptStatus = 'CONTINUOUS';
        const transitions = [];
        for (let i = 0; i < 200; i++) {
            h.sim.now += 500;
            h.vnavMock.indicatedAltitude = h.sim.alt;
            h.vap.wtAltituteManager();
            const active = s.currentVerticalActiveState;
            if (active !== transitions[transitions.length - 1]) transitions.push(active);
            if (i === 0) assert.equal(h.vap._priorVerticalModeState.altitude, expected);
            const command = h.vars['AUTOPILOT VERTICAL HOLD VAR:2'];
            if (i > 0) h.sim.vs += 0.25 * (command - h.sim.vs);
            h.sim.alt += h.sim.vs / 120;
            assert((h.sim.alt - expected) * Math.sign(vs) < 20);
        }
        assert.deepEqual(transitions, expected === 2000
            ? [h.exp.V.ALTSCAP, h.exp.V.ALTS] : [h.exp.V.ALTVCAP, h.exp.V.ALTV]);
        assert(Math.abs(h.sim.alt - expected) < 20);
        assert.equal(s.pressureAltitudeTarget, expected);
    });
}

test('APP-03-MCP-CHANGED-DURING-MANAGED-CAPTURE', () => {
    const h = createApproachHarness();
    const s = h.selector;
    s.isVNAVOn = true;
    s.currentVerticalActiveState = h.exp.V.FLC;
    s.currentAltitudeTracking = h.exp.AltState.MANAGED;
    s.managedAltitudeTarget = 2100;
    h.sim.vs = -900;
    h.vnavMock.indicatedAltitude = 2250;
    h.vap.wtAltituteManager();
    assert.equal(s.currentVerticalActiveState, h.exp.V.ALTVCAP);
    s.selectedAlt1 = 2200;
    h.vap.wtAltituteManager();
    assert.equal(s.currentVerticalActiveState, h.exp.V.ALTSCAP);
    assert.equal(h.vap._priorVerticalModeState.altitude, 2200);
});

test('APP-03-CROSSING-BETWEEN-SAMPLES', () => {
    const h = createApproachHarness();
    h.selector.isVNAVOn = true;
    h.selector.currentVerticalActiveState = h.exp.V.FLC;
    h.sim.vs = -100;
    h.vnavMock.indicatedAltitude = 2050;
    h.vap.wtAltituteManager();
    h.vnavMock.indicatedAltitude = 1997;
    h.vap.wtAltituteManager();
    assert.equal(h.selector.currentVerticalActiveState, h.exp.V.ALTS);
    assert.equal(h.selector.pressureAltitudeTarget, 2000);
});

test('APP-03-CONTINUOUS-PATH-TO-VNAV-ALT', () => {
    const h = createApproachHarness();
    const s = h.selector;
    s.isVNAVOn = true;
    s.currentVerticalActiveState = h.exp.V.PATH;
    s.managedAltitudeTarget = 2100;
    h.sim.vs = -900;
    h.sim.alt = 2250;
    h.vnavMock._vnavState = 'PATH';
    h.vnavMock.trackPath = next => ({ fpa: 3, deviation: 0, endsLevel: false, fpta: next ? 1500 : 2100 });
    h.vap._vnavPathStatus = h.exp.VPath.PATH_ACTIVE;
    h.vap._pathInterceptStatus = 'INTERCEPTED';
    h.step(500);
    assert.equal(s.currentVerticalActiveState, h.exp.V.ALTSCAP);
    assert.equal(h.vap._priorVerticalModeState.altitude, 2000);
    for (let i = 0; i < 200; i++) {
        h.step(500);
        h.sim.vs += 0.25 * (h.vars['AUTOPILOT VERTICAL HOLD VAR:2'] - h.sim.vs);
        h.sim.alt += h.sim.vs / 120;
        assert(h.sim.alt >= 1980);
        assert([h.exp.V.ALTSCAP, h.exp.V.ALTS].includes(s.currentVerticalActiveState));
    }
    assert.equal(s.currentVerticalActiveState, h.exp.V.ALTS);
    assert.equal(s.pressureAltitudeTarget, 2000);
    h.vars['AUTOPILOT ALTITUDE LOCK VAR:3'] = 1000;
    h.step(500);
    assert.equal(s.pressureAltitudeTarget, 2000);
});

console.log(`B77W APPROACH SUITE: ${passed.length} passed, ${failed.length} failed`);
for (const id of passed) console.log(`  [PASS] ${id}`);
for (const f of failed) console.error(`  [FAIL] ${f.id}: ${f.err.message}`);
if (failed.length > 0 && process.argv.includes('--stack')) console.error(failed[0].err.stack);
if (failed.length > 0) process.exitCode = 1;
