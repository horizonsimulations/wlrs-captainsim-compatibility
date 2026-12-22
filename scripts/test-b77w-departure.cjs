// Independent Cycle 05 (TEST-05) offline regression harness for B77W departure,
// thrust reduction, takeoff speed, TAKEOFF REF setters and second-flight lifecycle.
// Uses Node.js built-in modules only. Loads actual shipped aircraft JS files.
//
// Usage:
//   node scripts/test-b77w-departure.cjs           (baseline report mode, exits 0 on known defects)
//   node scripts/test-b77w-departure.cjs --strict  (exits 1 if confirmed A defects remain)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const STRICT = process.argv.includes('--strict');
const PAGES = path.resolve(__dirname, '../all-in-one-pack/horizonsim-captainsim-b77w-ge90/html_ui/Pages');
const WT_AP = 'B77W_HorizonSim/WT/Autopilot/';
const FMC_DIR = 'VCockpit/Instruments/Airliners/B77W/FMC/';
const EICAS_DIR = 'VCockpit/Instruments/Airliners/B77W/EICAS/';

const results = [];
function record(id, group, cls, expected, actual, extra = {}) {
    results.push({ id, group, cls, expected, actual, ...extra });
}

function createHarness(skipScript = "") {
    const reads = [];
    const writes = [];
    const timers = [];
    const errors = [];
    const vars = {
        'L:AIRLINER_FLIGHT_PHASE': 2,
        'L:AIRLINER_THR_RED_ALT': 1500,
        'L:AIRLINER_ACC_ALT': 3000,
        'L:WT_CJ4_VNAV_ON': 1,
        'L:AIRLINER_THRUST_TAKEOFF_MODE': 0,
        'L:AIRLINER_THRUST_CLIMB_MODE': 0,
        'AUTOPILOT FLIGHT LEVEL CHANGE': 0,
        'AUTOPILOT FLIGHT DIRECTOR ACTIVE:1': 1,
        'AUTOPILOT FLIGHT DIRECTOR ACTIVE:2': 0,
        'AUTOPILOT MASTER': 1,
        'AUTOPILOT AIRSPEED HOLD VAR:1': 180,
        'AUTOPILOT MACH HOLD VAR:1': 0.80,
        'AUTOPILOT ALTITUDE LOCK VAR:3': 10000,
        'SIM ON GROUND': 0,
        'AMBIENT TEMPERATURE': 15,
        'TOTAL WEIGHT': 550000,
        'FUEL TOTAL QUANTITY': 25000,
        'FUEL WEIGHT PER GALLON': 3.04,
        'PAYLOAD STATION WEIGHT:1': 45000,
        'PLANE LATITUDE': 0,
        'PLANE LONGITUDE': 0,
        'AIRSPEED TRUE': 160,
        'INDICATED ALTITUDE': 1000,
        'INDICATED ALTITUDE:1': 1000,
        'LOCAL TIME': 3600
    };
    const sim = {
        ground: false,
        alt: 1000,
        agl: 1000,
        vs: 1800,
        ias: 170,
        machMode: false,
        ap: true,
        toga: false,
        armed: true,
        flaps: 2,
        phase: 2,
        toMode: 0,
        clbMode: 0,
        delayWrites: false,
        now: 1000,
        fma: null
    };
    const localStore = {};
    const airports = {};
    let nextTimerId = 1;

    class WayPoint {}
    class AirportInfo {
        constructor() {
            this.oneWayRunways = [];
            this.departures = [];
            this.arrivals = [];
            this.approaches = [];
            this.transitionAltitude = 18000;
            this.coordinates = { lat: 0, long: 0, alt: 0 };
        }
    }
    class BaseAirliners {
        Init() {}
        onEvent() {}
        onInteractionEvent() {}
        onUpdate() {}
        onPowerOn() {}
        onShutDown() {}
        clearDisplay() {}
        setTemplate() {}
        showErrorMessage(msg) { this.lastError = msg; }
        clearUserInput() { this.inOut = ''; }
    }

    const recordWrite = (type, key, unit, value) => {
        writes.push({ type, key, unit, value });
        if (type === 'SimVar' && !sim.delayWrites) {
            if (key === 'K:FLIGHT_LEVEL_CHANGE_ON') vars['AUTOPILOT FLIGHT LEVEL CHANGE'] = 1;
            else if (key === 'K:FLIGHT_LEVEL_CHANGE_OFF') vars['AUTOPILOT FLIGHT LEVEL CHANGE'] = 0;
            else vars[key] = value;
        }
        if (type === 'Coherent' && !sim.delayWrites) {
            if (key === 'AP_SPD_VAR_SET') vars['AUTOPILOT AIRSPEED HOLD VAR:' + unit] = value;
            else if (key === 'AP_MACH_VAR_SET') vars['AUTOPILOT MACH HOLD VAR:' + unit] = value;
        }
    };

    const ctx = vm.createContext({
        BaseAirliners,
        WayPoint,
        AirportInfo,
        registerInstrument() {},
        customElements: { define() {} },
        diffAndSetHTML(el, html) { if (el) el.innerHTML = html; },
        console: { log() {}, warn() {}, error(e) { errors.push(e); } },
        performance: { now: () => sim.now },
        setTimeout: (fn, ms) => {
            const id = nextTimerId++;
            timers.push({ id, fn, ms, cancelled: false });
            return id;
        },
        clearTimeout: id => {
            const t = timers.find(item => item.id === id);
            if (t) t.cancelled = true;
        },
        clearInterval() {},
        localStorage: {
            setItem: (k, v) => {
                localStore[k] = v;
                if (k === 'CJ4_fmaValues') { try { sim.fma = JSON.parse(v); } catch {} }
            },
            getItem: k => localStore[k] ?? null
        },
        Coherent: {
            call: (name, arg1, arg2) => recordWrite('Coherent', name, arg1, arg2)
        },
        SimVar: {
            GetSimVarValue: key => {
                reads.push(key);
                if (key === 'INDICATED ALTITUDE' || key === 'INDICATED ALTITUDE:1') return sim.alt;
                if (key === 'SIM ON GROUND') return sim.ground ? 1 : 0;
                return vars[key] ?? 0;
            },
            GetGlobalVarValue: key => vars[key] ?? 0,
            GetGameVarValue: () => 300,
            SetSimVarValue: (key, unit, value) => recordWrite('SimVar', key, unit, value)
        },
        Simplane: {
            getIsGrounded: () => sim.ground,
            getAltitude: () => sim.alt,
            getAltitudeAboveGround: () => sim.agl,
            getVerticalSpeed: () => sim.vs,
            getIndicatedSpeed: () => sim.ias,
            getAutoPilotActive: () => sim.ap,
            getAutoPilotMachModeActive: () => sim.machMode,
            getAutoPilotAirspeedHoldValue: () => vars['AUTOPILOT AIRSPEED HOLD VAR:1'],
            getAutoPilotMachHoldValue: () => vars['AUTOPILOT MACH HOLD VAR:1'],
            getAutoPilotTOGAActive: () => Number(sim.toga),
            getAutoPilotThrottleArmed: () => sim.armed,
            getFlapsHandleIndex: () => sim.flaps,
            getFlapsLimitSpeed: () => 250,
            getCurrentFlightPhase: () => sim.phase,
            getEngineThrustTakeOffMode: () => sim.toMode,
            getEngineThrustClimbMode: () => sim.clbMode,
            getHeadingMagnetic: () => 180,
            getGroundSpeed: () => 250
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
        Aircraft: { B777: 1, AS01B: 2 },
        Airliners: { EICASInfoPanelManager: class {} },
        ThrottleMode: { AUTO: 0, HOLD: 1, CLIMB: 4, TOGA: 5 },
        WTDataStore: { get: (_, fallback) => fallback },
        SegmentType: { Departure: 0, Enroute: 1, Arrival: 2, Approach: 3, Missed: 4 },
        FlightPlanSegment: { Empty: {} },
        FMCDataManager: class { constructor(fmc) { this._fmc = fmc; } },
        Avionics: {
            Curve: class { add() {} evaluate() { return 15; } },
            CurveTool: { NumberInterpolation: 0 },
            Utils: {
                RAD2DEG: 180 / Math.PI,
                Clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
                computeGreatCircleDistance: (a, b) => Math.hypot((b.lat - a.lat) * 60, (b.long - a.long) * 60),
                formatRunway: r => String(r || '').trim()
            }
        },
        LatLongAlt: class { constructor(lat, long, alt = 0) { this.lat = lat; this.long = long; this.alt = alt; } },
        EmptyCallback: { Void() {}, Boolean() {} },
        CJ4_FMC_PilotWaypointParser: { parseInput: async () => false },
        MessageService: { getInstance: () => ({ post() {} }) },
        FMCRoutePage: null,
        FMC_Menu: { ShowPage() {} },
        HorizonSimBase: class { init() {} },
        SaltyModules: class { update() {} },
        CJ4_FMC_PilotWaypoint_Manager: class { activate() {} },
        B777_FMC_VNAVPage: { ShowPage1() {}, ShowPage2() {}, ShowPage3() {} },
        Utils: { Clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)) },
        RadioNav: { isHz50Compliant: () => true },
        VnavState: { NONE: 'NONE', PATH: 'PATH', DIRECT: 'DIRECT' },
        FlightPlanManager: { FlightPlanVersionKey: 'L:WT_CJ4_FPLN_VER' }
    });

    for (const file of [
        WT_AP + 'WT_VnavAutopilot.js',
        WT_AP + 'B777RSNavModeSelector.js',
        'B77W_Api/SimbriefApiB77W.js',
        FMC_DIR + 'UTILS/B777_FMC_Simbrief.js',
        FMC_DIR + 'B777_FMCMainDisplay.js',
        FMC_DIR + 'Boeing777_FMC.js',
        FMC_DIR + 'B777_FMC_MainDisplay.js',
        FMC_DIR + 'B777_FMC_TakeOffPage.js',
        FMC_DIR + 'B777_FMC_RoutePage.js',
        FMC_DIR + 'B777_FMC_PosReport.js',
        EICAS_DIR + 'Boeing777_Common.js',
        'B77W_HorizonSim/HorizonSimConnection.js'
    ]) {
        if (file === skipScript) continue;
        vm.runInContext(fs.readFileSync(path.join(PAGES, file), 'utf8'), ctx, { filename: file });
    }

    const exp = vm.runInContext(`({
        FMC: B777_FMC_MainDisplay,
        Selector: B777RSNavModeSelector,
        TakeOffPage: FMCTakeOffPage,
        RoutePage: FMCRoutePage,
        Position: FMC_PosReport,
        Setup: FMC_Utils_Simbrief,
        ThrustModeDisplay: Boeing.ThrustModeDisplay,
        V: VerticalNavModeState,
        L: LateralNavModeState,
        AT: AutoThrottleModeState,
        getFplnFromSimBrief: typeof getFplnFromSimBrief === 'function' ? getFplnFromSimBrief : undefined
    })`, ctx);

    const makeAirport = (icao, elevFt, lat = 0, long = 0, rwyElemsFt = null) => {
        const info = new AirportInfo();
        const elevM = Number.isFinite(elevFt) ? elevFt / 3.28084 : NaN;
        info.coordinates = { lat, long, alt: elevFt };
        info.transitionAltitude = 18000;
        const list = rwyElemsFt === null ? (Number.isFinite(elevFt) ? [elevFt] : []) : rwyElemsFt;
        info.oneWayRunways = list.map((rf, i) => ({
            designation: i === 0 ? '09' : '27',
            elevation: Number.isFinite(rf) ? rf / 3.28084 : NaN
        }));
        const wp = new WayPoint();
        wp.icao = icao;
        wp.ident = icao;
        wp.altitudeinFP = elevFt;
        wp.infos = info;
        return wp;
    };

    const plan = {
        originAirfield: null,
        destinationAirfield: null,
        procedureDetails: {
            departureIndex: -1, departureRunwayIndex: -1, originRunwayIndex: -1,
            arrivalIndex: -1, arrivalRunwayIndex: -1, destinationRunwayIndex: -1,
            approachIndex: -1
        },
        activeWaypointIndex: 0,
        waypoints: [],
        get hasOrigin() { return !!this.originAirfield; },
        get hasDestination() { return !!this.destinationAirfield; },
        findSegmentByWaypointIndex: () => 0,
        getSegment: () => ctx.FlightPlanSegment.Empty,
        getRunway: (runways, name) => runways.find(r => r.designation === name)
    };
    const fpm = {
        getOrigin: () => plan.originAirfield,
        getDestination: () => plan.destinationAirfield,
        getFlightPlan: () => plan,
        getCurrentFlightPlan: () => plan,
        getCurrentFlightPlanIndex: () => 0,
        getWaypoint: idx => plan.waypoints[idx] || null,
        getDepartureRunway: () => plan.originAirfield && plan.originAirfield.infos.oneWayRunways[plan.procedureDetails.originRunwayIndex],
        getDetectedCurrentRunway: () => null,
        getActiveWaypoint: () => null,
        getActiveWaypointIndex: () => plan.activeWaypointIndex,
        getWaypoints: () => plan.waypoints,
        getWaypointsCount: () => plan.waypoints.length,
        getDeparture: () => null,
        getEnRouteWaypoints: () => [],
        clearFlightPlan: cb => { plan.originAirfield = null; plan.destinationAirfield = null; plan.waypoints = []; cb && cb(); },
        createNewFlightPlan: cb => { plan.originAirfield = null; plan.destinationAirfield = null; plan.waypoints = []; cb && cb(); },
        setOrigin: (icao, cb) => { plan.originAirfield = airports[icao] || null; cb && cb(); },
        setDestination: (icao, cb) => { plan.destinationAirfield = airports[icao] || null; cb && cb(); },
        setOriginRunwayIndex: (idx, cb) => { plan.procedureDetails.originRunwayIndex = idx; cb && cb(); },
        setApproachTransitionIndex: (_, cb) => cb && cb(),
        setArrivalProcIndex: (_, cb) => cb && cb(),
        setApproachIndex: (_, cb) => cb && cb(),
        setActiveWaypointIndex: (idx, cb) => { plan.activeWaypointIndex = idx; cb && cb(); },
        copyCurrentFlightPlanInto() {},
        onCurrentGameFlightLoaded() {},
        pauseSync() {},
        resumeSync() {}
    };

    const makeEl = () => ({
        textContent: '',
        innerHTML: '',
        style: { paddingLeft: '' },
        classList: { add() {}, remove() {}, toggle() {} }
    });
    const childEls = {};
    const fmc = new exp.FMC();
    Object.assign(fmc, {
        _vnav: { update() {} },
        _lnav: { update() {} },
        _currentVerticalAutopilot: { update() {} },
        _lastUpdateAPTime: 0,
        updateAutopilotCooldown: -1,
        _apCooldown: 500,
        currentFlightPhase: 2,
        v1Speed: 140,
        vRSpeed: 145,
        v2Speed: 150,
        _thrustTakeOffMode: 0,
        _thrustCLBMode: 0,
        _thrustTakeOffTemp: 20,
        thrustReductionAltitude: 1500,
        accelerationAltitude: 3000,
        transitionAltitude: 18000,
        cruiseFlightLevel: 350,
        _isStepClimbing: false,
        flightPhaseHasChangedToCruise: false,
        flightPhaseHasChangedToDescent: false,
        togaSpeedSet: false,
        throttleHasIdled: false,
        landingReverseAvail: false,
        _touchdownRequest: undefined,
        selectedApproachFlap: NaN,
        selectedApproachSpeed: NaN,
        _titleElement: makeEl(),
        _pageCurrentElement: makeEl(),
        _pageCountElement: makeEl(),
        _labelElements: Array.from({ length: 6 }, () => Array.from({ length: 4 }, makeEl)),
        _lineElements: Array.from({ length: 6 }, () => Array.from({ length: 4 }, makeEl)),
        _labels: Array.from({ length: 6 }, () => ['', '', '', '']),
        _lines: Array.from({ length: 6 }, () => ['', '', '', '']),
        _inOutElement: makeEl(),
        getChildById: id => (childEls[id] || (childEls[id] = makeEl())),
        generateHTMLLayout() {},
        inOut: '',
        defaultInputErrorMessage: 'INVALID ENTRY',
        onLeftInput: [],
        onRightInput: [],
        simbrief: { originIcao: '', destinationIcao: '', route: '', navlog: [], flight_number: '', icao_airline: '', rteUplinkReady: false, perfUplinkReady: false },
        dataManager: {
            GetAirportByIdent: async ident => airports[String(ident || '').trim()] || null
        },
        setAPManagedSpeed() {},
        getTakeOffManagedSpeed() { return this.v2Speed + 25; },
        getClbManagedSpeed: () => 250,
        getCrzManagedSpeed: () => 280,
        getDesManagedSpeed: () => 240,
        getWeight: () => 550,
        getInsertDelay: () => 0,
        eraseTemporaryFlightPlan: cb => cb && cb(),
        ensureCurrentFlightPlanIsTemporary: cb => cb && cb(),
        registerPeriodicPageRefresh() {},
        insertWaypoint: (icao, idx, cb) => { plan.waypoints.push({ icao }); cb && cb(true); },
        updateFlightNo(no) { this.flightNo = no; },
        setMsg(m) { this.lastMsg = m; },
        lastError: null
    });
    const savedDataManager = fmc.dataManager;
    Object.defineProperty(fmc, 'flightPlanManager', { value: fpm, configurable: true });
    fmc.Init();
    fmc.dataManager = savedDataManager;
    fmc._thrustTakeOffTemp = 20;
    fmc.cruiseFlightLevel = 350;
    fmc._navModeSelector = new exp.Selector(fpm, fmc);
    fmc._navModeSelector._guidanceActive = true;
    fmc._navModeSelector.isVNAVOn = true;

    const eicasEl = { innerHTML: '' };
    const thrustDisplay = new exp.ThrustModeDisplay(eicasEl);

    const tick = (ms = 501) => { sim.now += ms; fmc.updateAutopilot(); };
    const clearLog = () => { reads.length = 0; writes.length = 0; errors.length = 0; };
    const writesFor = key => writes.filter(w => w.key === key);
    const flushTimers = () => {
        for (const t of timers) {
            if (!t.cancelled) { t.cancelled = true; t.fn(); }
        }
    };

    return {
        ctx, exp, vars, sim, reads, writes, timers, errors, airports, plan, fpm, fmc,
        thrustDisplay, eicasEl, makeAirport, tick, clearLog, writesFor, flushTimers
    };
}

// ============================================================================
// TEST GROUP A — THRUST REDUCTION (FMC-01 / FMC-09)
for (const armed of [true, false]) {
    const h = createHarness();
    const sel = h.fmc._navModeSelector;
    const modes = () => h.writesFor('GENERAL_ENG_THROTTLE_MANAGED_MODE_SET').map(w => w.unit);
    h.fmc.getThrustTakeOffLimit = () => 97;
    h.fmc.getThrustClimbLimit = () => 88;
    h.fmc.currentFlightPhase = 2;
    h.sim.armed = armed;
    h.sim.alt = 5399;
    h.sim.agl = 650;
    h.fmc._takeoffBaro = 5000;
    h.vars['L:AIRLINER_THR_RED_ALT'] = 6500;
    h.vars['L:WT_CJ4_VNAV_ON'] = 0;
    h.vars['L:AP_VNAV_ARMED'] = 1;
    h.fmc._pendingVNAVActivation = true;
    sel.isVNAVOn = false;
    sel.currentVerticalActiveState = h.exp.V.TO;
    sel.currentAutoThrottleStatus = armed ? h.exp.AT.HOLD : h.exp.AT.NONE;
    h.clearLog();
    h.tick();
    assert.equal(sel.currentAutoThrottleStatus, armed ? h.exp.AT.HOLD : h.exp.AT.NONE);
    assert.deepEqual(modes(), []);
    h.sim.alt = 5400;
    h.tick();
    assert.equal(sel.currentVerticalActiveState, h.exp.V.FLC);
    assert.equal(sel.currentAutoThrottleStatus, armed ? h.exp.AT.THRREF : h.exp.AT.NONE);
    assert.deepEqual(modes(), armed ? [h.ctx.ThrottleMode.TOGA] : []);
    h.sim.alt = 6499;
    h.tick();
    assert.equal(h.vars['AUTOPILOT THROTTLE MAX THRUST'], 0.97);
    h.sim.alt = 6500;
    h.tick();
    if (armed) {
        let last = h.vars['AUTOPILOT THROTTLE MAX THRUST'];
        assert.equal(last, 0.97);
        for (let n = 1; n <= 100; n++) {
            h.tick(50);
            const value = h.vars['AUTOPILOT THROTTLE MAX THRUST'];
            assert(value < last && last - value < 0.0012);
            if (n === 1 || n === 100) assert(last - value < 0.0001);
            if (n === 50) assert(Math.abs(value - 0.925) < 1e-8);
            last = value;
        }
        assert.equal(sel._climbRamp, undefined);
    }
    h.tick();
    assert.equal(h.vars['AUTOPILOT THROTTLE MAX THRUST'], 0.88);
    assert.deepEqual(modes(), armed ? [h.ctx.ThrottleMode.TOGA, h.ctx.ThrottleMode.CLIMB] : []);
    assert.deepEqual(h.writesFor('K:AP_N1_REF_SET').map(w => w.value), armed ? [97, 96, 95, 94, 93, 92, 91, 90, 89, 88] : []);
    const beforeConstraint = modes();
    const vertical = vm.runInContext('Object.create(WT_VerticalAutopilot.prototype)', h.ctx);
    Object.assign(vertical, {
        _navModeSelector: sel, _constraintStatus: 'OBSERVING_CLIMB',
        _activeConstraintIndex: 3, _vnav: { flightplan: { activeWaypointIndex: 1 } },
        checkAndSetManagedAltitude: () => false, checkAndSetTrackedAltitude() {}, setDonut() {}
    });
    vertical.observeConstraints();
    assert.deepEqual(modes(), beforeConstraint, 'climb constraint must not restore TOGA');
}
for (const reason of ['disconnect', 'disarm', 'speed', 'capture', 'ground']) {
    const h = createHarness();
    const selector = h.fmc._navModeSelector;
    selector.currentVerticalActiveState = h.exp.V.FLC;
    selector.activateThrustRefMode(true);
    selector.beginClimbThrust(85, h.sim.now);
    if (reason === 'disconnect') selector.disconnectAutoThrottle();
    if (reason === 'disarm') h.sim.armed = false;
    if (reason === 'speed') selector.currentAutoThrottleStatus = h.exp.AT.SPD;
    if (reason === 'capture') selector.currentVerticalActiveState = h.exp.V.ALTSCAP;
    if (reason === 'ground') h.sim.ground = true;
    h.clearLog();
    selector.updateClimbThrust(h.sim.now + 50);
    assert.equal(selector._climbRamp, undefined, reason);
    assert.equal(h.writesFor('AUTOPILOT THROTTLE MAX THRUST').length, 0, reason);
    assert.equal(h.writesFor('K:AP_N1_REF_SET').length, 0, reason);
}
record('A-THR-REF', 'A', 'D', 'HOLD to TO reference at 400 ft, then CLB at THR RED', 'PASS');
// ============================================================================
{
    // Synthetic airport matrix: sea level, 5000 ft, 8000 ft, below sea level (-1200 ft).
    for (const [label, elev] of [['SEA_LEVEL', 0], ['5000FT', 5000], ['8000FT', 8000], ['BELOW_SL', -1200]]) {
        const h = createHarness();
        h.airports.ORIG = h.makeAirport('ORIG', elev);
        h.plan.originAirfield = h.airports.ORIG;
        h.sim.alt = elev;
        h.sim.agl = 0;
        h.sim.phase = 2;
        h.fmc.currentFlightPhase = 2;
        h.fmc.recalculateTHRRedAccTransAlt();
        const expectedThrRedMsl = Math.round((elev / 3.28084) * 3.28 / 10) * 10 + 1500;
        assert.equal(h.vars['L:AIRLINER_THR_RED_ALT'], expectedThrRedMsl, `${label}: LVar stores MSL thr red`);
        assert.equal(h.fmc.thrustReductionAltitude, expectedThrRedMsl, `${label}: member matches LVar`);

        // Check right above true 1500 ft AGL (should be CLB thrust!).
        h.sim.alt = expectedThrRedMsl + 1;
        h.sim.agl = 1501;
        h.clearLog();
        h.tick(501);
        h.thrustDisplay.update();
        const maxThrustWrites = h.writesFor('AUTOPILOT THROTTLE MAX THRUST');
        const finalLimit = maxThrustWrites.at(-1)?.value;
        const expectedClb = h.fmc.getThrustClimbLimit() / 100;
        const eicasText = h.eicasEl.innerHTML;
        const ok = Math.abs(finalLimit - expectedClb) < 1e-6 && eicasText === 'CLB';
        record(`A-THR-RED-${label}`, 'A', elev === 0 ? (ok ? 'D' : 'A') : (ok ? 'D' : 'A'),
            `At ${expectedThrRedMsl + 1} ft MSL (1501 ft AGL), FMC commands CLB (${expectedClb.toFixed(4)}) and EICAS shows CLB`,
            `FMC final MAX THRUST=${finalLimit?.toFixed(4)} (${maxThrustWrites.length} writes), EICAS="${eicasText}", thrRedMsl=${expectedThrRedMsl}`);
    }
}
{
    // Detailed 5,000 ft airport with 1,500 ft reduction height: below (6499), at (6500), above (6501).
    const h = createHarness();
    h.airports.KDEN = h.makeAirport('KDEN', 5000);
    h.plan.originAirfield = h.airports.KDEN;
    h.fmc.recalculateTHRRedAccTransAlt();
    const thrRed = h.vars['L:AIRLINER_THR_RED_ALT']; // ~6500
    for (const [tag, msl] of [['BELOW_6499', thrRed - 1], ['EXACT_6500', thrRed], ['ABOVE_6501', thrRed + 1]]) {
        h.sim.alt = msl;
        h.sim.agl = msl - 5000;
        h.sim.phase = 2;
        h.fmc.currentFlightPhase = 2;
        h.clearLog();
        h.tick(501);
        h.thrustDisplay.update();
        const tw = h.writesFor('AUTOPILOT THROTTLE MAX THRUST').map(w => w.value);
        const eicasText = h.eicasEl.innerHTML;
        const toLim = h.fmc.getThrustTakeOffLimit() / 100;
        const clbLim = h.fmc.getThrustClimbLimit() / 100;
        const isExactMismatch = tag === 'EXACT_6500' && eicasText === 'TO' && tw.at(-1) === toLim;
        const isAboveMismatch = tag === 'ABOVE_6501' && eicasText === 'CLB' && Math.abs(tw.at(-1) - toLim) < 1e-6;
        const cls = tw.at(-1) === (msl < thrRed ? toLim : clbLim) && eicasText === (msl < thrRed ? 'TO' : 'CLB') ? 'D' : 'A';
        record(`A-KDEN-${tag}`, 'A', cls,
            tag === 'BELOW_6499'
                ? `TO limit (${toLim.toFixed(4)}) and EICAS TO`
                : `CLB limit (${clbLim.toFixed(4)}) and EICAS CLB`,
            `MSL=${msl} AGL=${h.sim.agl} thrRed=${thrRed} | writes=[${tw.map(v => v.toFixed(4)).join(', ')}] | EICAS="${eicasText}" | exactCheck=${isExactMismatch}`);
    }
}
{
    // Competing thrust writers within ONE updateAutopilot() cycle (sea level above thrRed in VNAV TAKEOFF).
    const h = createHarness();
    h.airports.KJFK = h.makeAirport('KJFK', 0);
    h.plan.originAirfield = h.airports.KJFK;
    h.fmc.recalculateTHRRedAccTransAlt();
    h.sim.alt = 2000;
    h.sim.agl = 2000;
    h.sim.phase = 2;
    h.fmc.currentFlightPhase = 2;
    h.vars['L:WT_CJ4_VNAV_ON'] = 1;
    h.clearLog();
    h.tick(501);
    const tw = h.writesFor('AUTOPILOT THROTTLE MAX THRUST').map(w => w.value);
    record('A-COMPETING-THRUST-WRITES', 'A', tw.length !== 1 ? 'A' : 'D',
        'Single AUTOPILOT THROTTLE MAX THRUST write per updateAutopilot() tick',
        `${tw.length} writes in 1 tick: [${tw.map(v => v.toFixed(4)).join(' -> ')}] (line 1108 TO limit overwritten by line 1231 CLB limit)`);
}
{
    // Changing terrain underneath aircraft at constant 6,600 ft MSL (5,000 ft airport, CLIMB phase).
    const h = createHarness();
    h.airports.KDEN = h.makeAirport('KDEN', 5000);
    h.plan.originAirfield = h.airports.KDEN;
    h.fmc.recalculateTHRRedAccTransAlt();
    h.fmc.currentFlightPhase = 3; // CLIMB
    h.sim.phase = 3;
    h.sim.alt = 6600;
    h.sim.agl = 1600; // over flat ground
    h.clearLog();
    h.tick(501);
    const limFlat = h.writesFor('AUTOPILOT THROTTLE MAX THRUST').at(-1)?.value;
    h.sim.agl = 600; // rising ridge underneath (still 6600 MSL)
    h.clearLog();
    h.tick(501);
    const limRidge = h.writesFor('AUTOPILOT THROTTLE MAX THRUST').at(-1)?.value;
    record('A-TERRAIN-AGL-SENSITIVITY', 'A', limFlat === h.fmc.getThrustClimbLimit() / 100 && limRidge === limFlat ? 'D' : 'A',
        'Constant 6600 ft MSL above 6500 ft thrRed should hold CLB thrust regardless of terrain AGL',
        `flat AGL=1600 -> ${limFlat?.toFixed(4)}, ridge AGL=600 -> ${limRidge?.toFixed(4)} (both < 6500 thrRed -> TO limit!)`);
}
{
    // Selected runway vs first airport runway (first=0 ft, selected index 1 = 5,000 ft).
    const h = createHarness();
    h.airports.SPLIT = h.makeAirport('SPLIT', undefined, 0, 0, [0, 5000]);
    h.plan.originAirfield = h.airports.SPLIT;
    h.plan.procedureDetails.originRunwayIndex = 1;
    h.fmc.recalculateTHRRedAccTransAlt();
    const selElev = h.fmc.runwayElevationFeet(h.plan, true);
    const got = h.vars['L:AIRLINER_THR_RED_ALT'];
    record('A-SELECTED-VS-FIRST-RWY', 'A', got === selElev + 1500 ? 'D' : 'A',
        `Use selected runway elevation (${selElev} ft -> ${selElev + 1500} ft)`,
        `recalculateTHRRedAccTransAlt() wrote ${got} ft (reads oneWayRunways[0] ignoring originRunwayIndex=1)`);
}
{
    // Missing runway info fallback updates LVar but leaves this.thrustReductionAltitude stale!
    const h = createHarness();
    h.fmc.thrustReductionAltitude = 9500; // stale from previous 8000 ft airport
    h.airports.NORWY = h.makeAirport('NORWY', NaN, 0, 0, []);
    h.plan.originAirfield = h.airports.NORWY;
    h.sim.alt = 200;
    h.fmc.recalculateTHRRedAccTransAlt();
    const lvar = h.vars['L:AIRLINER_THR_RED_ALT'];
    const prop = h.fmc.thrustReductionAltitude;
    record('A-MISSING-RWY-FALLBACK-SPLIT', 'A', lvar === prop ? 'D' : 'A',
        'Fallback updates both L:AIRLINER_THR_RED_ALT and this.thrustReductionAltitude consistently',
        `L:AIRLINER_THR_RED_ALT=${lvar}, this.thrustReductionAltitude=${prop} (stale member retained!)`);
}
{
    // VNAV inactive: updateAutopilot() does not perform thrust reduction switch.
    const h = createHarness();
    h.vars['L:WT_CJ4_VNAV_ON'] = 0;
    h.fmc._navModeSelector.isVNAVOn = false;
    h.sim.alt = 5000;
    h.sim.agl = 5000;
    h.sim.phase = 2;
    h.fmc.currentFlightPhase = 2;
    h.clearLog();
    h.tick(501);
    const tw = h.writesFor('AUTOPILOT THROTTLE MAX THRUST').map(w => w.value);
    assert.deepEqual(tw, [h.fmc.getThrustClimbLimit() / 100]);
    assert.equal(h.writesFor('K:AP_N1_REF_SET').length, 0);
    record('A-VNAV-INACTIVE-THR-RED', 'A', 'D',
        'Update the limit without overriding manual thrust', 'CLB limit only');
}

// ============================================================================
// TEST GROUP B — TAKEOFF SPEED (FMC-02 / 900 fpm workaround)
// ============================================================================
for (const [label, v2, expectedSpd] of [
    ['VALID-150', 150, 160],
    ['UNDEF', undefined, null],
    ['NAN', NaN, null],
    ['ZERO', 0, null]
]) {
    const h = createHarness();
    h.fmc.v2Speed = v2;
    h.fmc._navModeSelector.currentVerticalActiveState = h.exp.V.TO;
    h.sim.vs = 1500;
    h.sim.ground = false;
    h.clearLog();
    h.fmc.handleTogaMode();
    const spdWrites = h.writesFor('AP_SPD_VAR_SET').map(w => w.value);
    const flagged = h.fmc.togaSpeedSet;
    if (expectedSpd !== null) {
        assert.equal(spdWrites[0], expectedSpd);
        assert.equal(flagged, true);
        record(`B-V2-${label}`, 'B', 'D', `AP_SPD_VAR_SET=${expectedSpd}, togaSpeedSet=true`,
            `AP_SPD_VAR_SET=[${spdWrites.join(',')}], togaSpeedSet=${flagged}`);
    } else {
        const clean = spdWrites.length === 0 && !flagged;
        record(`B-V2-${label}`, 'B', clean ? 'D' : 'A',
            'Reject invalid V2: zero AP_SPD_VAR_SET writes and togaSpeedSet remains false',
            `AP_SPD_VAR_SET=[${spdWrites.map(String).join(',')}], togaSpeedSet=${flagged}`);
    }
}
{
    // Late arrival of valid V2 after NaN tick.
    const h = createHarness();
    h.fmc.v2Speed = NaN;
    h.fmc._navModeSelector.currentVerticalActiveState = h.exp.V.TO;
    h.sim.vs = 1500;
    h.clearLog();
    h.fmc.handleTogaMode();
    h.fmc.v2Speed = 155;
    h.fmc.handleTogaMode();
    const spdWrites = h.writesFor('AP_SPD_VAR_SET').map(w => w.value);
    record('B-V2-LATE-ARRIVAL', 'B', spdWrites.includes(165) ? 'D' : 'A',
        'Valid V2 arriving after invalid tick still commands 165 kt once',
        `AP_SPD_VAR_SET=[${spdWrites.map(String).join(',')}] (blocked because togaSpeedSet latched on NaN!)`);
}
{
    // Manual speed overwrite & Mach mode interaction.
    const h = createHarness();
    h.vars['AUTOPILOT AIRSPEED HOLD VAR:1'] = 210;
    h.fmc.v2Speed = 150;
    h.fmc._navModeSelector.currentVerticalActiveState = h.exp.V.TO;
    h.sim.vs = 1500;
    h.sim.machMode = true;
    h.clearLog();
    h.fmc.handleTogaMode();
    const spdWrites = h.writesFor('AP_SPD_VAR_SET').map(w => w.value);
    const machWrites = h.writesFor('AP_MACH_VAR_SET').map(w => w.value);
    record('B-MANUAL-AND-MACH', 'B', 'B',
        'Record 900 fpm helper overwriting manual 210 kt / Mach mode (confirm intent vs pilot window)',
        `machMode=true, AP_SPD_VAR_SET=[${spdWrites.join(',')}], AP_MACH_VAR_SET=[${machWrites.join(',')}]`);
}
{
    // 900 fpm threshold preservation (899, 900, 901) + repeated cycles + GA mode.
    for (const vs of [899, 900, 901]) {
        const h = createHarness();
        h.fmc.v2Speed = 150;
        h.fmc._navModeSelector.currentVerticalActiveState = h.exp.V.TO;
        h.sim.vs = vs;
        h.clearLog();
        h.fmc.handleTogaMode();
        h.fmc.handleTogaMode(); // repeat
        const expected = vs > 900 ? 1 : 0;
        assert.equal(h.writesFor('AP_SPD_VAR_SET').length, expected, `vs=${vs} single command`);
        assert.equal(h.writesFor('K:FLIGHT_LEVEL_CHANGE_ON').length, expected, `vs=${vs} single FLC`);
    }
    const hGa = createHarness();
    hGa.fmc.v2Speed = 150;
    hGa.fmc._navModeSelector.currentVerticalActiveState = hGa.exp.V.GA;
    hGa.sim.vs = 1500;
    hGa.clearLog();
    hGa.fmc.handleTogaMode();
    assert.equal(hGa.writesFor('AP_SPD_VAR_SET').length, 0, 'GA must not write v2+10');
    assert.equal(hGa.writesFor('K:FLIGHT_LEVEL_CHANGE_ON').length, 1, 'GA engages FLC >900 fpm');
    record('B-900FPM-AND-GA-CONTROL', 'B', 'D',
        '900 fpm boundary (899/900 off, 901 on), single command on repeat, GA skips v2+10',
        'All boundary, repeat and GA assertions passed (protected workaround intact)');
}

// ============================================================================
// TEST GROUP C — FMC TAKEOFF REF SETTERS (FMC-04 / FMC-05 / FMC-06)
// ============================================================================
for (const [label, fnName, input] of [
    ['NO-ORIGIN-ACCEL', 'trySetAccelerationAltitude', '3000'],
    ['NO-ORIGIN-THRRED', 'trySetThrustReductionAltitude', '1500']
]) {
    const h = createHarness();
    h.plan.originAirfield = null;
    let threw = null;
    try { h.fmc[fnName](input); } catch (e) { threw = e.name + ': ' + e.message; }
    record(`C-${label}`, 'C', threw ? 'A' : 'D',
        'Handle missing origin safely without throwing',
        threw || 'returned without exception');
}
{
    const h = createHarness();
    h.airports.KDEN = h.makeAirport('KDEN', 5000);
    h.plan.originAirfield = h.airports.KDEN;
    for (const [label, input, shouldAccept] of [
        ['EMPTY', '', false],
        ['ALPHA', 'ABC', false],
        ['TRAILING-ALPHA', '1500ABC', false],
        ['NEGATIVE', '-500', false],
        ['ZERO', '0', false],
        ['EXCESSIVE', '99999', false],
        ['MINUS-ONE', '399', false], ['MINIMUM', '400', true], ['MAXIMUM', '9999', true],
        ['VALID-1500', '1500', true]
    ]) {
        h.clearLog();
        const ret = h.fmc.trySetThrustReductionAltitude(input);
        const wrote = h.writesFor('L:AIRLINER_THR_RED_ALT').map(w => w.value);
        const ok = ret === shouldAccept;
        record(`C-THRRED-${label}`, 'C', ok ? 'D' : 'A',
            `Accept=${shouldAccept}`,
            `returned=${ret}, L:AIRLINER_THR_RED_ALT writes=[${wrote.join(',')}]`);
    }

    // Incomplete origin (no altitudeinFP).
    h.airports.INC = h.makeAirport('INC', undefined);
    h.plan.originAirfield = h.airports.INC;
    const retInc = h.fmc.trySetThrustReductionAltitude('1500');
    record('C-INCOMPLETE-ORIGIN', 'C', retInc === false ? 'D' : 'A', 'Missing elevation cannot silently become sea level',
        `returned=${retInc}, wrote=${h.vars['L:AIRLINER_THR_RED_ALT']}`);

    // Destination-only change overwrites manual override!
    h.plan.originAirfield = h.airports.KDEN;
    h.airports.KLAX = h.makeAirport('KLAX', 125);
    h.fmc.trySetThrustReductionAltitude('2200'); // 7200 MSL
    assert.equal(h.fmc.thrustReductionAltitude, 7200);
    h.fmc.updateRouteDestination('KLAX', () => {});
    // Flush microtask promise from async GetAirportByIdent.
    h.plan.destinationAirfield = h.airports.KLAX;
    h.fmc.recalculateTHRRedAccTransAlt();
    record('C-MANUAL-OVERRIDE-CLOBBER', 'C', h.fmc.thrustReductionAltitude === 7200 ? 'D' : 'A',
        'Manual thrust reduction height (7200 ft) survives recalculateTHRRedAccTransAlt()',
        `after recalculate: thrustReductionAltitude=${h.fmc.thrustReductionAltitude} (clobbered to default!)`);

    // Callback mismatch via FMCTakeOffPage.ShowPage2!
    let pageRefreshed = false;
    h.exp.TakeOffPage.ShowPage2(h.fmc);
    const origShow2 = h.exp.TakeOffPage.ShowPage2;
    h.exp.TakeOffPage.ShowPage2 = () => { pageRefreshed = true; };
    h.fmc.inOut = '2000';
    h.fmc.onRightInput[2]();
    h.exp.TakeOffPage.ShowPage2 = origShow2;
    record('C-CALLBACK-MISMATCH', 'C', pageRefreshed ? 'D' : 'A',
        'FMCTakeOffPage onRightInput[2] callback refreshes page after valid entry',
        `pageRefreshed=${pageRefreshed} (trySetThrustReductionAltitude ignores callback argument!)`);

    // Bonus FMC-06: trySetTransAltitude writes v2Speed instead of transitionAltitude!
    h.fmc.v2Speed = 152;
    h.clearLog();
    h.fmc.trySetTransAltitude('18000');
    const transWrite = h.writesFor('L:AIRLINER_TRANS_ALT').at(-1)?.value;
    record('C-TRANS-ALT-WRITES-V2', 'C', transWrite === 18000 ? 'D' : 'A',
        'trySetTransAltitude("18000") writes 18000 to L:AIRLINER_TRANS_ALT',
        `wrote ${transWrite} (this.v2Speed!) instead of 18000`);
}

// ============================================================================
// TEST GROUP D — SECOND FLIGHT LIFECYCLE (FMC-03 / FMC-07 / FMC-10)
// ============================================================================
async function runLifecycle() {
    const h = createHarness();
    h.airports.KDEN = h.makeAirport('KDEN', 5000, 39.85, -104.67);
    h.airports.KLAX = h.makeAirport('KLAX', 125, 33.94, -118.41);
    h.airports.KSFO = h.makeAirport('KSFO', 13, 37.62, -122.38);
    h.airports.KSEA = h.makeAirport('KSEA', 433, 47.45, -122.31);

    const initialFuel = h.vars['FUEL TOTAL QUANTITY'];
    const initialPayload = h.vars['PAYLOAD STATION WEIGHT:1'];

    // 1. Initial departure setup.
    h.plan.originAirfield = h.airports.KDEN;
    h.plan.destinationAirfield = h.airports.KLAX;
    h.fmc.currentFlightPhase = 2;
    h.sim.phase = 2;
    h.vars['L:AIRLINER_FLIGHT_PHASE'] = 2;
    h.fmc.v1Speed = 138;
    h.fmc.vRSpeed = 144;
    h.fmc.v2Speed = 152;
    h.fmc.recalculateTHRRedAccTransAlt();
    h.fmc.togaSpeedSet = true;

    // 2. Climb -> 3. Cruise (step climb + VNAV page flag) -> 4. Descent -> 5. Approach -> 6. Touchdown.
    h.fmc.currentFlightPhase = 3;
    h.fmc._isStepClimbing = true;
    h.fmc.flightPhaseHasChangedToCruise = true;
    h.fmc.flightPhaseHasChangedToDescent = true;
    h.fmc.currentFlightPhase = 4;
    h.sim.phase = 4;
    // Check FMC-07 onVNAV `=== false` no-op!
    h.fmc.onVNAV();
    record('D-ONVNAV-NOOP-CLEAR', 'D', h.fmc.flightPhaseHasChangedToCruise === false ? 'D' : 'A',
        'onVNAV() clears flightPhaseHasChangedToCruise in CRUISE phase',
        `flightPhaseHasChangedToCruise=${h.fmc.flightPhaseHasChangedToCruise} (uses === instead of = at B777_FMC_MainDisplay.js:241)`);

    h.fmc.currentFlightPhase = 6;
    h.sim.phase = 6;
    h.vars['L:AIRLINER_FLIGHT_PHASE'] = 6;
    h.fmc.selectedApproachFlap = 30;
    h.fmc.selectedApproachSpeed = 142;
    h.sim.agl = 20;
    h.sim.ground = false;
    h.fmc._navModeSelector.currentAutoThrottleStatus = h.exp.AT.SPD;
    h.tick(501); // arms throttleHasIdled at < 25 ft RA
    assert.equal(h.fmc.throttleHasIdled, true);
    h.sim.agl = 0;
    h.sim.ground = true;
    h.tick(501); // arms landingReverseAvail + _touchdownRequest timer
    assert.equal(h.fmc.landingReverseAvail, true);
    assert(h.fmc._touchdownRequest !== undefined);

    // 7. Ground turnaround -> 8. Second flight via manual FMCRoutePage.setOrigin().
    h.vars['SIM ON GROUND'] = 1;
    const routePage = Object.create(h.exp.RoutePage.prototype);
    routePage._fmc = h.fmc;
    routePage.update = () => {};
    routePage.setOrigin('KSFO');
    await new Promise(r => setImmediate(r));
    routePage.setDestination('KSEA');
    await new Promise(r => setImmediate(r));

    const stale = {
        phase: h.fmc.currentFlightPhase,
        phaseLVar: h.vars['L:AIRLINER_FLIGHT_PHASE'],
        v1: h.fmc.v1Speed, vR: h.fmc.vRSpeed, v2: h.fmc.v2Speed,
        togaSpeedSet: h.fmc.togaSpeedSet,
        throttleHasIdled: h.fmc.throttleHasIdled,
        landingReverseAvail: h.fmc.landingReverseAvail,
        stepClimb: h.fmc._isStepClimbing,
        cruiseFlag: h.fmc.flightPhaseHasChangedToCruise,
        descentFlag: h.fmc.flightPhaseHasChangedToDescent,
        apprFlap: h.fmc.selectedApproachFlap,
        apprSpd: h.fmc.selectedApproachSpeed
    };
    const isClean = stale.phase === 2 && stale.phaseLVar === 2 && !stale.v1 && !stale.vR && !stale.v2 && !stale.throttleHasIdled && !stale.landingReverseAvail && !Number.isFinite(stale.apprFlap) && !Number.isFinite(stale.apprSpd) && !stale.togaSpeedSet && !stale.stepClimb && !stale.cruiseFlag && !stale.descentFlag;
    record('D-SECOND-FLIGHT-MANUAL', 'D', isClean ? 'D' : 'A',
        'New ground origin/destination resets flight phase, V-speeds, TO/GA, step-climb and VNAV flags',
        JSON.stringify(stale));

    // Also verify fuel and payload were NOT touched.
    assert.equal(h.vars['FUEL TOTAL QUANTITY'], initialFuel, 'fuel preserved');
    assert.equal(h.vars['PAYLOAD STATION WEIGHT:1'], initialPayload, 'payload preserved');
    record('D-FUEL-PAYLOAD-PRESERVED', 'D', 'D', 'Fuel and payload remain unchanged across lifecycle',
        `fuel=${h.vars['FUEL TOTAL QUANTITY']}, payload=${h.vars['PAYLOAD STATION WEIGHT:1']}`);

    // SimBrief route-update path (getFplnFromSimBrief).
    h.fmc.simbrief = { originIcao: 'KSFO', destinationIcao: 'KSEA', route: 'KSFO DCT KSEA', navlog: [], flight_number: '123', icao_airline: 'UAL', cruiseAltitude: '35000' };
    h.fmc.currentFlightPhase = 6;
    h.vars['L:AIRLINER_FLIGHT_PHASE'] = 6;
    h.fmc.v2Speed = 152;
    // Model ACT vs MOD using the production erase, copy and insert callbacks.
    let active = { ...h.plan };
    let index = 0;
    delete h.fmc.eraseTemporaryFlightPlan;
    delete h.fmc.ensureCurrentFlightPlanIsTemporary;
    h.fpm.getCurrentFlightPlanIndex = () => index;
    h.fpm.getFlightPlan = i => i === 0 && index === 1 ? active : h.plan;
    h.fpm.setCurrentFlightPlanIndex = (i, _, cb) => {
        index = i;
        if (!i) for (const key of ['originAirfield','destinationAirfield','waypoints','activeWaypointIndex']) h.plan[key] = active[key];
        cb(true);
    };
    h.fpm.copyCurrentFlightPlanInto = (i, cb) => {
        active = { ...h.plan };
        cb();
    };
    h.fpm.activateApproach = () => {};
    const upload = async () => {
        await h.exp.getFplnFromSimBrief(h.fmc);
        await new Promise(r => setImmediate(r));
    };
    h.fmc.simbrief.originIcao = 'KDEN';
    await upload();
    assert.equal(index, 1);
    assert.equal(h.fmc.currentFlightPhase, 6);
    assert.equal(h.fmc.v2Speed, 152);
    assert.equal(active.originAirfield.ident, 'KSFO');
    h.fmc.eraseTemporaryFlightPlan();
    assert.equal(h.plan.originAirfield.ident, 'KSFO');
    assert.equal(h.fmc.v2Speed, 152);
    assert.equal(h.fmc.currentFlightPhase, 6);
    h.fmc.simbrief.destinationIcao = 'XXXX';
    await upload();
    assert.equal(index, 0);
    assert.equal(h.fmc.currentFlightPhase, 6);
    assert.equal(h.fmc.v2Speed, 152);
    h.fmc.simbrief.destinationIcao = 'KSEA';
    await upload();
    h.fmc.insertTemporaryFlightPlan();
    assert.equal(index, 0);
    assert.equal(h.plan.originAirfield.ident, 'KDEN');
    record('D-SECOND-FLIGHT-SIMBRIEF', 'D', h.fmc.currentFlightPhase === 2 && !h.fmc.v2Speed ? 'D' : 'A',
        'SimBrief new route on ground resets prior APPROACH phase and V2',
        `phase=${h.fmc.currentFlightPhase}, phaseLVar=${h.vars['L:AIRLINER_FLIGHT_PHASE']}, v2=${h.fmc.v2Speed}`);

    // Bonus FMC-10: tryUpdateFromTo overwrites tmpOrigin with destination!
    await new Promise(resolve => h.fmc.tryUpdateFromTo('KDEN/KLAX', () => resolve()));
    record('D-TRYUPDATE-FROMTO-TMPORIGIN', 'D', h.fmc.tmpOrigin === 'KDEN' ? 'D' : 'A',
        'tryUpdateFromTo("KDEN/KLAX") keeps tmpOrigin="KDEN"',
        `tmpOrigin="${h.fmc.tmpOrigin}" (overwritten with destination at B777_FMCMainDisplay.js:513!)`);

    // Negative controls: airborne diversion, route MOD, go-around, power interruption.
    h.vars['SIM ON GROUND'] = 0;
    h.sim.ground = false;
    h.fmc.currentFlightPhase = 4;
    h.fmc.v2Speed = 152;
    routePage.setOrigin('KLAX');
    assert.equal(h.fmc.isDisplayingErrorMessage, true, 'airborne setOrigin flagged error');
    assert.equal(h.fmc.inOut, 'NOT ON GROUND', 'airborne setOrigin blocked');
    assert.equal(h.fmc.currentFlightPhase, 4, 'airborne diversion must not reset flight phase');
    assert.equal(h.fmc.v2Speed, 152, 'airborne diversion must not clear V2');
    h.fmc._navModeSelector.currentVerticalActiveState = h.exp.V.GA;
    h.fmc.currentFlightPhase = 6;
    h.fmc.stageGroundDeparture();
    h.fmc.commitGroundDeparture();
    assert.equal(h.fmc.currentFlightPhase, 6);
    assert.equal(h.fmc.v2Speed, 152);
    h.fmc.onShutDown();
    h.fmc.initRadioNav = () => {};
    h.fmc.updateFuelVars = () => {};
    h.fmc.onPowerOn();
    assert.equal(h.fmc.currentFlightPhase, 6);
    assert.equal(h.plan.originAirfield.ident, 'KDEN');
    record('D-NEG-CONTROLS', 'D', 'D',
        'Airborne setOrigin blocked with NOT ON GROUND; flight state preserved',
        `inOut="${h.fmc.inOut}", phase=${h.fmc.currentFlightPhase}, v2=${h.fmc.v2Speed}`);
}

// ============================================================================
// TEST GROUP E — ADDITIONAL EDGE CASES
// ============================================================================
function runEdgeCases() {
    // 1. Delayed SimVar feedback for L:AIRLINER_THR_RED_ALT.
    const h1 = createHarness();
    h1.sim.delayWrites = true;
    h1.sim.alt = 3000;
    h1.sim.agl = 3000;
    h1.vars['L:AIRLINER_THR_RED_ALT'] = 5000; // stale delayed value
    h1.fmc.currentFlightPhase = 2;
    h1.clearLog();
    h1.tick(501);
    const limDelayed = h1.writesFor('AUTOPILOT THROTTLE MAX THRUST').at(-1)?.value;
    record('E-DELAYED-THR-RED-FEEDBACK', 'E', 'B',
        'Stale L:AIRLINER_THR_RED_ALT keeps commanding TO limit until SimVar catches up',
        `AGL=3000, stale LVar=5000 -> MAX THRUST=${limDelayed?.toFixed(4)}`);

    // 2. Duplicate update events at same altitude (should be idempotent in final value).
    const h2 = createHarness();
    h2.sim.alt = 2000;
    h2.sim.agl = 2000;
    h2.clearLog();
    h2.tick(501);
    const firstWrites = h2.writesFor('AUTOPILOT THROTTLE MAX THRUST').length;
    h2.tick(501);
    const totalWrites = h2.writesFor('AUTOPILOT THROTTLE MAX THRUST').length;
    record('E-DUPLICATE-UPDATES', 'E', firstWrites === 1 && totalWrites === 2 ? 'D' : 'A',
        'Repeated ticks remain deterministic (note competing writes per tick tracked in A-COMPETING-THRUST-WRITES)',
        `tick1Writes=${firstWrites}, tick2Total=${totalWrites}`);

    // 3. Missing airport coordinates in updateLandingReference() must not throw.
    const h3 = createHarness();
    h3.airports.NOC = h3.makeAirport('NOC', 100);
    h3.airports.NOC.infos.coordinates = null;
    h3.plan.originAirfield = h3.airports.NOC;
    h3.plan.destinationAirfield = h3.airports.NOC;
    let threwCoord = null;
    try { h3.fmc.updateLandingReference(); } catch (e) { threwCoord = e.message; }
    assert.equal(threwCoord, null);
    record('E-MISSING-COORDS', 'E', 'D', 'updateLandingReference() ignores missing airport coordinates without throwing', 'no exception');

    // 4. Invalid altitude data (NaN AGL / NaN MSL).
    const h4 = createHarness();
    h4.sim.alt = NaN;
    h4.sim.agl = NaN;
    h4.fmc.currentFlightPhase = 2;
    h4.clearLog();
    h4.tick(501);
    const nanWrites = h4.writesFor('AUTOPILOT THROTTLE MAX THRUST').map(w => w.value);
    record('E-NAN-ALTITUDE', 'E', nanWrites.every(Number.isFinite) && nanWrites.length <= 1 ? 'D' : 'A',
        'NaN AGL should not silently fall into the else branch and command CLB thrust below reduction height',
        `NaN < thrRedAlt is false -> fell into else branch! writes=[${nanWrites.map(v => v.toFixed(4)).join(', ')}]`);

    // 5. Repeated takeoff attempts: togaSpeedSet remains true after abort!
    const h5 = createHarness();
    h5.fmc.v2Speed = 150;
    h5.fmc._navModeSelector.currentVerticalActiveState = h5.exp.V.TO;
    h5.sim.vs = 1500;
    h5.fmc.handleTogaMode(); // attempt 1
    assert.equal(h5.fmc.togaSpeedSet, true);
    h5.sim.ground = true; // abort/return to ground
    h5.fmc.handleTogaMode();
    h5.fmc.updateTakeoffHold();
    h5.fmc.v2Speed = 162; // new V2 for attempt 2
    h5.sim.ground = false;
    h5.clearLog();
    h5.fmc.handleTogaMode(); // attempt 2
    const attempt2Writes = h5.writesFor('AP_SPD_VAR_SET').map(w => w.value);
    record('E-REPEATED-TO-ATTEMPT', 'E', attempt2Writes.includes(172) ? 'D' : 'A',
        'Second takeoff attempt commands new V2+10 (172 kt)',
        `AP_SPD_VAR_SET=[${attempt2Writes.join(',')}] (stale togaSpeedSet=true blocks second attempt!)`);

    // 6. Rapid CDU input: calling onRightInput[2] twice back-to-back.
    const h6 = createHarness();
    h6.airports.KDEN = h6.makeAirport('KDEN', 5000);
    h6.plan.originAirfield = h6.airports.KDEN;
    h6.exp.TakeOffPage.ShowPage2(h6.fmc);
    h6.fmc.inOut = '1800';
    h6.clearLog();
    h6.fmc.onRightInput[2]();
    h6.fmc.onRightInput[2](); // inOut cleared by first press
    const cduWrites = h6.writesFor('L:AIRLINER_THR_RED_ALT').map(w => w.value);
    assert.deepEqual(cduWrites, [6800]);
    record('E-RAPID-CDU-INPUT', 'E', 'D',
        'Second empty press after clearUserInput() does not overwrite valid 6800 ft entry',
        `L:AIRLINER_THR_RED_ALT writes=[${cduWrites.join(',')}], inOut="${h6.fmc.inOut}"`);
}

(async () => {
    for (const [file, status] of [
        ['B77W_HorizonSim/HorizonSimConnection.js', 'LINK NOT LOADED'],
        ['B77W_Api/SimbriefApiB77W.js', 'API NOT LOADED']
    ]) {
        const missing = createHarness(file);
        const unit = missing.fmc;
        missing.ctx.WTDataStore = { get: key => key === 'OPTIONS_SIMBRIEF_ID' ? '12345' : '' };
        unit.setTemplate = rows => { unit.screen = rows; };
        missing.exp.Setup.ShowPage(unit);
        unit.onEvent('B777_FMC_1_BTN_R3');
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(unit.screen[6][0], status);
        assert.equal(unit._ofpRequest, undefined);
    }
    const link = createHarness();
    const account = {};
    link.ctx.WTDataStore = { get: (k, fallback) => account[k] || fallback, set: (k,v) => account[k] = v };
    const cdu = link.fmc;
    cdu.setTemplate = rows => { cdu.screen = rows; };
    cdu.clearDisplay = () => { cdu.onLeftInput = []; cdu.onRightInput = []; };
    link.exp.Setup.ShowPage(cdu);
    cdu.inOut = '12345';
    cdu.onLeftInput[0]();
    link.ctx.fetch = () => new Promise(() => {});
    cdu.onEvent('1_BTN_R3');
    assert.equal(cdu.screen[6][0], 'CHECKING');
    const firstRequest = cdu._ofpRequest;
    cdu.onEvent('2_BTN_R3');
    assert.equal(cdu._ofpRequest, firstRequest);
    await new Promise(resolve => setImmediate(resolve));
    link.flushTimers();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(cdu.screen[6][0], 'SIMBRIEF TIMEOUT');
    const rte = new link.exp.RoutePage(cdu);
    rte.bindEvents();
    link.ctx.fetch = async () => ({ok:false, status:400});
    await cdu.onLeftInput[2]();
    assert.equal(cdu._ofpStatus, 'CHECK PILOT ID');
    assert.equal(rte.store.requestData, '<SEND');
    const fixes = [{ident: 'FIX01', pos_lat: '39.5', pos_long: '-105.5'}];
    let navlog = fixes;
    link.ctx.fetch = async () => ({ok:true, json:async () => ({
        navlog,
        origin:{icao_code:'KDEN'}, destination:{icao_code:'KSFO'}, general:{route:'DCT',initial_altitude:34000,costindex:0},
        params:{},aircraft:{},fuel:{},weights:{},times:{}
    })});
    await cdu.onLeftInput[2]();
    assert.equal(cdu._ofpStatus, 'ID VALID');
    assert.equal(cdu.simbrief.navlog.length, 1, 'json=v2 navlog array');
    assert.equal(cdu.simbrief.navlog[0].pos_long, '-105.5');
    navlog = { fix: fixes };
    assert.equal(rte.store.loadUplink, '<LOAD');
    assert.equal(cdu.simbrief.perfUplinkReady, true);
    link.exp.Setup.ShowPage(cdu);
    cdu.inOut = 'TESTUSER';
    cdu.onLeftInput[1]();
    cdu.onEvent('B777_FMC_2_BTN_R3');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(cdu.screen[6][0], 'USER VALID');
    assert.equal(cdu.simbrief.navlog[0].ident, 'FIX01', 'legacy navlog.fix wrapper');
    assert.equal(account.OPTIONS_SIMBRIEF_ID, '');
    let hits = 0;
    cdu.onLeftInput[0] = () => { hits++; };
    cdu.onEvent('1_BTN_L1');
    cdu.onEvent('2_BTN_L1');
    assert.equal(hits, 2);
    record('SIMBRIEF-CDU', 'F', 'D', 'Timeout, retry, LOAD, alias and both keypads', 'OK');
    const perf = createHarness();
    const f = perf.fmc;
    assert.equal(perf.exp.Position.formatAltitude(35000, 18000), 'FL350');
    assert.equal(perf.exp.Position.formatAltitude(6000, 5000), 'FL060');
    assert.equal(perf.exp.Position.formatAltitude(4200, 5000), '4200');
    perf.plan.originAirfield = perf.makeAirport('HIGH', 5000);
    perf.plan.procedureDetails.originRunwayIndex = 0;
    const rejected = !f.setThrustTakeOffTemp('55');
    perf.clearLog();
    perf.tick(501);
    const limits = perf.writesFor('AUTOPILOT THROTTLE MAX THRUST');
    record('PERF-SEL', 'A', rejected && limits.length && limits.every(w => Number.isFinite(w.value)) ? 'D' : 'A',
        'Reject unavailable N1 and keep a valid thrust limit', JSON.stringify(limits));
    f._takeOffFlap = -1;
    f.clearVSpeeds();
    perf.clearLog();
    f._computeV2Speed();
    record('PERF-FLAPS', 'B', !f.v2Speed && perf.writesFor('L:AIRLINER_V2_SPEED').every(w => w.value === 0) ? 'D' : 'A',
        'No invalid V2 without flaps', String(f.v2Speed));
    let invalid = 0, complete = 0;
    for (const oat of [-10, 0, 15, 20, 30, 40]) for (const length of [2000, 2500, 3000])
    for (const weight of [450, 500, 550, 600, 650, 700, 750, 777]) for (const flap of [5, 15, 20]) {
        perf.vars['AMBIENT TEMPERATURE'] = oat;
        perf.plan.originAirfield.infos.oneWayRunways[0].length = length;
        f.getWeight = () => weight;
        f._takeOffFlap = flap;
        f.clearVSpeeds();
        f._computeV1Speed(); f._computeVRSpeed(); f._computeV2Speed();
        const speeds = [f.v1Speed, f.vRSpeed, f.v2Speed];
        if (speeds.every(Number.isFinite)) complete++;
        if (speeds.some(v => v !== undefined && !(Number.isFinite(v) && v > 0)) ||
            f.v1Speed > f.vRSpeed || f.vRSpeed > f.v2Speed || !f.vRSpeed || !f.v2Speed) invalid++;
    }
    record('PERF-ORDER', 'B', !invalid && complete >= 314 ? 'D' : 'A',
        'Valid ordered speeds or explicitly unavailable V1', JSON.stringify({invalid, complete}));
    f.clearVSpeeds();
    assert.equal(f.trySetV1Speed('145'), true);
    assert.equal(f.trySetVRSpeed('144'), false);
    assert.equal(f.trySetVRSpeed('150'), true);
    assert.equal(f.trySetV2Speed('149'), false);
    assert.equal(f.trySetV2Speed('155'), true);
    f.publishTakeoffSpeeds();
    assert.deepEqual([f.v1Speed, f.vRSpeed, f.v2Speed], [145, 150, 155]);
    perf.sim.ground = true;
    f.setThrustTakeOffMode(1);
    assert.equal(f.v2Speed, undefined);
    f.trySetV2Speed('155');
    f.setThrustTakeOffMode(1);
    assert.equal(f.v2Speed, 155);
    perf.vars['AMBIENT TEMPERATURE'] = 15;
    assert.equal(f.setThrustTakeOffTemp('35'), true);
    assert.equal(f.v2Speed, undefined);
    const step = createHarness();
    step.fmc.currentFlightPhase = 4;
    step.vars['L:AIRLINER_FLIGHT_PHASE'] = 4;
    step.fmc.cruiseFlightLevel = 350;
    step.fmc._isStepClimbing = true;
    step.sim.alt = 31000;
    step.fmc.checkUpdateFlightPhase();
    assert.equal(step.fmc.currentFlightPhase, 4);
    step.sim.alt = 35000;
    step.fmc.checkUpdateFlightPhase();
    assert.equal(step.fmc._isStepClimbing, false);
    step.sim.alt = 31000;
    step.fmc.checkUpdateFlightPhase();
    assert.equal(step.fmc.currentFlightPhase, 5);
    assert.equal(step.fmc.flightPhaseHasChangedToDescent, true);
    step.sim.phase = 5;
    step.fmc.onVNAV();
    assert.equal(step.fmc.flightPhaseHasChangedToDescent, false);
    await runLifecycle();
    runEdgeCases();

    const byCls = { A: 0, B: 0, C: 0, D: 0 };
    for (const r of results) byCls[r.cls] = (byCls[r.cls] || 0) + 1;

    console.log(`TEST-05 SUMMARY (${STRICT ? 'STRICT' : 'NORMAL'}): total=${results.length} | A(defect)=${byCls.A} | B(sim-dep)=${byCls.B} | C(limit)=${byCls.C} | D(control)=${byCls.D}`);
    for (const r of results) {
        console.log(`  [${r.cls}] ${r.id} (Group ${r.group}): actual="${r.actual}" | expected="${r.expected}"`);
    }
    if (STRICT && byCls.A > 0) {
        console.error(`STRICT MODE FAILED: ${byCls.A} confirmed defect(s) (class A) reproduced.`);
        process.exitCode = 1;
    }
})().catch(err => {
    console.error(err);
    process.exitCode = 1;
});
