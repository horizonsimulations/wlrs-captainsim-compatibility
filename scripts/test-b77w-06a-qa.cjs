// Cycle 06A independent offline QA regression suite for B77W flight-model gauges.
// Loads the REAL shipped FMC and PFD JS files (including any helper methods).
// Node.js built-ins only. No aircraft files modified.
//
// Usage:
//   node scripts/test-b77w-06a-qa.cjs           (exits 1 if any invariant check fails)
//   node scripts/test-b77w-06a-qa.cjs --report  (prints full report, exits 0)

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPORT_ONLY = process.argv.includes('--report');
const B77W_ROOT = path.resolve(
    __dirname,
    '../all-in-one-pack/horizonsim-captainsim-b77w-ge90/html_ui/Pages/VCockpit/Instruments/Airliners/B77W'
);
const KG_PER_LB = 0.45359237;
const LBS_PER_TONNE = 1000 / KG_PER_LB;

const checks = [];
function check(id, passed, detail, kind = 'invariant') {
    checks.push({ id, passed, detail, kind });
}

function loadInstruments() {
    const simState = {
        weightKg: 210000,
        flapAngleDeg: 0,
        slatAngleDeg: 0,
        flapHandleIndex: 0,
        fuelGallons: 20000,
        fuelWeightKgPerGal: 3.04,
        cgPercent: 24,
        altFt: 5000,
        machMode: false,
        vnavOn: 1,
        waypointsNumber: 0,
        speedRestr: 0,
        speedRestrAlt: 0,
        clbMode: 0,
        crzMode: 0,
        crzSpeed: 280,
        machToKias: 310
    };
    const vars = {};
    const reads = new Set();

    class BaseAirliners {
        showErrorMessage(msg) { this.lastError = msg; }
        clearUserInput() { this.inOut = ''; }
    }
    class HTMLElement {}

    const ctx = vm.createContext({
        BaseAirliners,
        HTMLElement,
        Aircraft: { B777: 1, A320_NEO: 0, AS01B: 2 },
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
        EmptyCallback: { Void() {}, Boolean() {} },
        WTDataStore: { get: (_, fallback) => fallback },
        registerInstrument() {},
        customElements: { define() {} },
        console: { log() {}, warn() {}, error() {} },
        Avionics: { SVG: { NS: 'http://www.w3.org/2000/svg' }, Utils: { Clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)) } },
        Coherent: { call() {} },
        Simplane: {
            getWeight: () => { reads.add('Simplane.getWeight'); return simState.weightKg; },
            getAltitude: () => simState.altFt,
            getFlapsHandleIndex: () => simState.flapHandleIndex,
            getFlapsLimitSpeed: () => 250,
            getAutoPilotMachModeActive: () => simState.machMode,
            getIsGrounded: () => true
        },
        SimVar: {
            GetSimVarValue(key, unit) {
                reads.add(`${key}|${unit}`);
                if (key === 'TOTAL WEIGHT') {
                    return unit === 'pounds' || unit === 'lbs'
                        ? simState.weightKg / KG_PER_LB
                        : simState.weightKg;
                }
                if (key === 'FUEL TOTAL QUANTITY') return simState.fuelGallons;
                if (key === 'FUEL WEIGHT PER GALLON') return simState.fuelWeightKgPerGal;
                if (key === 'CG PERCENT') return simState.cgPercent;
                if (key === 'TRAILING EDGE FLAPS LEFT ANGLE') return simState.flapAngleDeg;
                if (key === 'TRAILING EDGE FLAPS RIGHT ANGLE') return simState.flapAngleDeg;
                if (key === 'LEADING EDGE FLAPS LEFT ANGLE' || key === 'LEADING EDGE FLAPS RIGHT ANGLE') return simState.slatAngleDeg;
                if (key === 'LEADING EDGE FLAPS LEFT PERCENT' || key === 'LEADING EDGE FLAPS RIGHT PERCENT') return simState.slatAngleDeg / 30 * 100;
                if (key === 'FLAPS HANDLE INDEX') return simState.flapHandleIndex;
                if (key === 'C:fs9gps:FlightPlanWaypointsNumber') return simState.waypointsNumber;
                if (key === 'L:WT_CJ4_VNAV_ON') return simState.vnavOn;
                if (key === 'L:B777_SPEED_RESTRICTION') return simState.speedRestr;
                if (key === 'L:B777_SPEED_RESTRICTION_ALT') return simState.speedRestrAlt;
                if (key === 'L:B777_VNAV_CLB_MODE') return simState.clbMode;
                if (key === 'L:B777_VNAV_CRZ_MODE') return simState.crzMode;
                if (key === 'L:B777_CRZ_SPEED') return simState.crzSpeed;
                return vars[key] ?? 0;
            },
            GetGameVarValue(key) {
                if (key === 'FROM MACH TO KIAS') return simState.machToKias;
                return 300;
            },
            SetSimVarValue(key, unit, value) {
                vars[key] = value;
                return Promise.resolve();
            }
        }
    });

    for (const rel of [
        'FMC/B777_FMCMainDisplay.js',
        'FMC/Boeing777_FMC.js',
        'FMC/B777_FMC_MainDisplay.js',
        'PFD/AirspeedIndicator.js'
    ]) {
        vm.runInContext(fs.readFileSync(path.join(B77W_ROOT, rel), 'utf8'), ctx, { filename: rel });
    }

    const classes = vm.runInContext('({ FMC: B777_FMC_MainDisplay, Airspeed: Jet_PFD_AirspeedIndicator })', ctx);

    const makeFmc = () => {
        const fmc = new classes.FMC();
        fmc.lastError = null;
        fmc.defaultInputErrorMessage = 'INVALID ENTRY';
        fmc.cruiseFlightLevel = 350;
        fmc._fuelVarsUpdatedGrossWeight = NaN;
        fmc.wasTurnedOff = () => false;
        fmc._computeV1Speed = () => {};
        fmc._computeVRSpeed = () => {};
        fmc._computeV2Speed = () => {};
        fmc.managedMachOn = () => { simState.machMode = true; };
        fmc.managedMachOff = () => { simState.machMode = false; };
        fmc.getCrzMach = () => 0.84;
        Object.defineProperty(fmc, 'flightPlanManager', { value: { getCurrentFlightPlanIndex: () => 0, getOrigin: () => null }, configurable: true });
        return fmc;
    };

    const makePfd = () => Object.create(classes.Airspeed.prototype);

    return { simState, vars, reads, makeFmc, makePfd };
}

function setFmcGrossKlb(fmc, grossKlb, cg, flap) {
    const zfwKlb = Math.min(grossKlb, 500);
    const fuelKlb = Math.max(grossKlb - zfwKlb, 0);
    fmc.zeroFuelWeight = zfwKlb / 2.204623;
    fmc.blockFuel = fuelKlb / 2.204623;
    fmc.zeroFuelWeightMassCenter = cg;
    fmc._takeOffFlap = flap;
    fmc.takeOffTrim = NaN;
}

// ============================================================================
// 1. WEIGHT AND CG TRIM INTERPOLATION (RETAIN +6, FLAPS 5/15/20, 400-775 KLB)
// ============================================================================
{
    const env = loadInstruments();
    const fmc = env.makeFmc();
    const weights = [400, 425, 450, 500, 525, 550, 600, 650, 675, 700, 750, 762.5, 775];
    const cgs = [14, 16.5, 19, 21.5, 24, 26.5, 29, 31.5, 34, 39, 44];
    const flaps = [5, 15, 20];

    let allFinite = true;
    let firstBadFinite = '';
    const wtIssues = [];
    const cgIssues = [];

    for (const flap of flaps) {
        // Weight monotonicity and non-flatness across 400..775 klb at fixed CG.
        for (const cg of [14, 19, 24, 29, 34, 39, 44]) {
            const vals = weights.map(w => {
                setFmcGrossKlb(fmc, w, cg, flap);
                fmc.updateTakeOffTrim();
                const v = fmc.takeOffTrim;
                if (!Number.isFinite(v) && allFinite) {
                    allFinite = false;
                    firstBadFinite = `flap=${flap} w=${w} cg=${cg} -> ${v}`;
                }
                return v;
            });
            const min = Math.min(...vals);
            const max = Math.max(...vals);
            if (max - min < 0.05) {
                wtIssues.push(`flat F${flap} CG${cg}: all ~${min.toFixed(2)}`);
            }
            for (let i = 1; i < vals.length; i++) {
                if (Number.isFinite(vals[i]) && Number.isFinite(vals[i - 1]) && vals[i] + 1e-6 < vals[i - 1]) {
                    wtIssues.push(`drop F${flap} CG${cg} ${weights[i - 1]}->${weights[i]}: ${vals[i - 1].toFixed(2)}->${vals[i].toFixed(2)}`);
                    break;
                }
            }
        }
        // CG monotonicity (aft CG => lower trim) across 14..44% at fixed weights.
        for (const w of [400, 550, 700, 775]) {
            const vals = cgs.map(cg => {
                setFmcGrossKlb(fmc, w, cg, flap);
                fmc.updateTakeOffTrim();
                return fmc.takeOffTrim;
            });
            for (let i = 1; i < vals.length; i++) {
                if (!Number.isFinite(vals[i]) || !Number.isFinite(vals[i - 1]) || vals[i] > vals[i - 1] + 1e-6) {
                    cgIssues.push(`F${flap} W${w} CG${cgs[i - 1]}->${cgs[i]}: ${vals[i - 1]}->${vals[i]}`);
                    break;
                }
            }
        }
    }

    // Specific anchor check retaining +6 workaround: F5 @ 400 klb & 700 klb, 24% CG.
    setFmcGrossKlb(fmc, 400, 24, 5); fmc.updateTakeOffTrim(); const f5_400 = fmc.takeOffTrim;
    setFmcGrossKlb(fmc, 550, 24, 5); fmc.updateTakeOffTrim(); const f5_550 = fmc.takeOffTrim;
    setFmcGrossKlb(fmc, 700, 24, 5); fmc.updateTakeOffTrim(); const f5_700 = fmc.takeOffTrim;
    setFmcGrossKlb(fmc, 775, 24, 5); fmc.updateTakeOffTrim(); const f5_775 = fmc.takeOffTrim;

    check('TRIM-FINITE', allFinite, allFinite ? 'all 400-775 klb x 14-44% CG x F5/15/20 finite' : firstBadFinite);
    check(
        'TRIM-ANCHOR-PLUS6-F5-24',
        Math.abs(f5_400 - 8.73) < 0.02 && Math.abs(f5_700 - 11.86) < 0.02 && f5_775 > f5_700 && f5_700 > f5_550 && f5_550 > f5_400,
        `F5 CG24: 400=${f5_400.toFixed(2)} (exp 8.73), 550=${f5_550.toFixed(2)} (exp 10.72), 700=${f5_700.toFixed(2)} (exp 11.86), 775=${f5_775.toFixed(2)}`
    );
    check(
        'TRIM-WEIGHT-SENSITIVITY-MONOTONIC',
        wtIssues.length === 0,
        wtIssues.length === 0 ? 'monotonic & non-flat for all F5/15/20 and CG 14-44%' : `${wtIssues.length} issue(s): ${wtIssues.slice(0, 4).join('; ')}`
    );
    check(
        'TRIM-CG-MONOTONIC',
        cgIssues.length === 0,
        cgIssues.length === 0 ? 'non-increasing aft CG trim across all F5/15/20 & W 400-775' : `${cgIssues.length} issue(s): ${cgIssues.slice(0, 3).join('; ')}`
    );

    // Endpoint / invalid input robustness.
    const invalidCases = [];
    for (const [label, w, cg] of [
        ['lowW300', 300, 24],
        ['highW820', 820, 24],
        ['lowCG10', 550, 10],
        ['highCG50', 550, 50],
        ['nanCG', 550, NaN],
        ['nanW', NaN, 24]
    ]) {
        setFmcGrossKlb(fmc, 550, 24, 5);
        fmc.updateTakeOffTrim();
        const prev = fmc.takeOffTrim;
        setFmcGrossKlb(fmc, w, cg, 5);
        fmc.takeOffTrim = prev;
        let threw = null;
        try { fmc.updateTakeOffTrim(); } catch (e) { threw = e.message; }
        const out = fmc.takeOffTrim;
        invalidCases.push(`${label}:${threw ? 'THREW(' + threw + ')' : (Number.isFinite(out) ? out.toFixed(2) : String(out))}`);
    }
    const nanProduced = invalidCases.some(c => c.includes('NaN') || c.includes('THREW'));
    check('TRIM-BOUNDARY-INVALID-GUARD', !nanProduced, invalidCases.join(', '), 'diagnostic');
}

// ============================================================================
// 2. SAME-WEIGHT CG REFRESH (updateFuelVars + takeOffTrim)
// ============================================================================
(async () => {
    {
        const env = loadInstruments();
        const fmc = env.makeFmc();
        fmc._takeOffFlap = 5;

        // Baseline load at 250.0 t, CG 20%.
        env.simState.weightKg = 250000;
        env.simState.cgPercent = 20;
        await fmc.updateFuelVars();
        fmc.updateTakeOffTrim();
        const cgInitial = fmc.zeroFuelWeightMassCenter;
        const trimInitial = fmc.takeOffTrim;

        // Shift payload at EXACT same gross weight (250.0 t, CG 20% -> 28%).
        env.simState.weightKg = 250000;
        env.simState.cgPercent = 28;
        await fmc.updateFuelVars();
        const cgSameWeight = fmc.zeroFuelWeightMassCenter;
        fmc.updateTakeOffTrim();
        const trimSameWeight = fmc.takeOffTrim;

        // Small weight change inside same floored tonne (250.0 t -> 250.8 t, CG 30%).
        env.simState.weightKg = 250800;
        env.simState.cgPercent = 30;
        await fmc.updateFuelVars();
        const cgSameFloorT = fmc.zeroFuelWeightMassCenter;

        // Weight change crossing floored tonne (250.8 t -> 251.2 t, CG 25%) control.
        env.simState.weightKg = 251200;
        env.simState.cgPercent = 25;
        await fmc.updateFuelVars();
        const cgCrossT = fmc.zeroFuelWeightMassCenter;

        // Invalid CG guard probe (NaN at same weight must not clobber valid 25%).
        env.simState.cgPercent = NaN;
        await fmc.updateFuelVars();
        const cgAfterNaN = fmc.zeroFuelWeightMassCenter;

        check('CG-INIT-LOAD', cgInitial === 20, `initial 250t CG=${cgInitial} (exp 20), trim=${trimInitial.toFixed(2)}`);
        check(
            'CG-SAME-WEIGHT-REFRESH',
            cgSameWeight === 28,
            `same 250t CG 20->28: zeroFuelWeightMassCenter=${cgSameWeight}, trim ${trimInitial.toFixed(2)}->${trimSameWeight.toFixed(2)}`
        );
        check(
            'CG-SAME-FLOORED-TONNE-REFRESH',
            cgSameFloorT === 30,
            `250.0->250.8t CG 28->30: zeroFuelWeightMassCenter=${cgSameFloorT}`
        );
        check('CG-CROSS-TONNE-CONTROL', cgCrossT === 25, `250.8->251.2t CG 30->25: zeroFuelWeightMassCenter=${cgCrossT}`);
        check('CG-INVALID-NAN-GUARD', cgAfterNaN === 25, `after CG=NaN: zeroFuelWeightMassCenter=${cgAfterNaN}`, 'diagnostic');
    }

    // ========================================================================
    // 3. VREF MONOTONICITY 170-350 t (VREF20, VREF25, VREF30 + UP consumers)
    // ========================================================================
    {
        const env = loadInstruments();
        const fmc = env.makeFmc();
        const tonnes = [];
        for (let t = 170; t <= 350; t += 5) tonnes.push(t);
        for (const extra of [251, 311, 349]) if (!tonnes.includes(extra)) tonnes.push(extra);
        tonnes.sort((a, b) => a - b);

        const series = { v20: [], v25: [], v30: [], cleanAppr: [], clbUp: [], clbEcon: [], crzUp: [] };
        for (const t of tonnes) {
            env.simState.weightKg = t * 1000;
            env.simState.flapHandleIndex = 0;
            env.simState.altFt = 5000;
            env.simState.machMode = false;
            fmc.zeroFuelWeight = Math.min(t, 230);
            fmc.blockFuel = Math.max(t - 230, 0);
            fmc.updateVREF20();
            fmc.updateVREF25();
            fmc.updateVREF30();
            series.v20.push(env.vars['L:B777_VREF20']);
            series.v25.push(env.vars['L:B777_VREF25']);
            series.v30.push(env.vars['L:B777_VREF30']);
            series.cleanAppr.push(fmc.getCleanApproachSpeed());
            series.clbUp.push(fmc.getClbManagedSpeed(false));
            series.clbEcon.push(fmc.getClbManagedSpeed(true));
            series.crzUp.push(fmc.getCrzManagedSpeed(true));
        }

        const checkMono = (name, arr) => {
            let maxDrop = 0;
            let dropSample = '';
            let badFinite = null;
            for (let i = 0; i < arr.length; i++) {
                if (!Number.isFinite(arr[i]) || arr[i] <= 0) {
                    badFinite = `${tonnes[i]}t=${arr[i]}`;
                    break;
                }
                if (i > 0 && arr[i] < arr[i - 1]) {
                    const drop = arr[i - 1] - arr[i];
                    if (drop > maxDrop) {
                        maxDrop = drop;
                        dropSample = `${tonnes[i - 1]}t:${arr[i - 1]}->${tonnes[i]}t:${arr[i]}`;
                    }
                }
            }
            const ok = !badFinite && maxDrop === 0;
            const idx = i => arr[tonnes.indexOf(i)];
            check(
                name,
                ok,
                badFinite
                    ? `invalid value ${badFinite}`
                    : `170=${idx(170)}, 210=${idx(210)}, 250=${idx(250)}, 310=${idx(310)}, 340=${idx(340)}, 350=${idx(350)} kt${maxDrop > 0 ? ` | maxDrop=${maxDrop} (${dropSample})` : ''}`
            );
        };

        checkMono('VREF20-MONOTONIC-170-350T', series.v20);
        checkMono('VREF25-MONOTONIC-170-350T', series.v25);
        checkMono('VREF30-MONOTONIC-170-350T', series.v30);
        checkMono('VREF30-CLEAN-APPR-CONSUMER', series.cleanAppr);
        checkMono('VREF30-CLB-UP-CONSUMER', series.clbUp);
        checkMono('VREF30-CLB-ECON-CONSUMER', series.clbEcon);
        checkMono('VREF30-CRZ-UP-CONSUMER', series.crzUp);

        const orderIssues = [];
        for (let i = 0; i < tonnes.length; i++) {
            if (!(series.v20[i] >= series.v25[i] && series.v25[i] >= series.v30[i])) {
                orderIssues.push(`${tonnes[i]}t(${series.v20[i]}/${series.v25[i]}/${series.v30[i]})`);
            }
        }
        check(
            'VREF-FLAP-ORDERING-20GE25GE30',
            orderIssues.length === 0,
            orderIssues.length === 0 ? 'VREF20 >= VREF25 >= VREF30 across 170-350 t' : `${orderIssues.length} inversion(s): ${orderIssues.slice(0, 5).join(', ')}`
        );
    }

    // ========================================================================
    // 4. PFD CONTINUITY LEAVING CLEAN (Jet_PFD_AirspeedIndicator.getStallSpeed1G)
    // ========================================================================
    {
        const env = loadInstruments();
        const pfd = env.makePfd();
        const angles = [0, 0.0001, 0.001, 0.01, 0.1, 0.5, 1, 2, 5, 10, 15, 20, 25, 30];
        const discIssues = [];
        const angleMonoIssues = [];
        const weightMonoIssues = [];

        for (const t of [170, 210, 250, 300, 350]) {
            env.simState.weightKg = t * 1000;
            const vals = angles.map(a => {
                env.simState.flapAngleDeg = a;
                env.simState.slatAngleDeg = a;
                return pfd.getStallSpeed1G();
            });
            const stepJump = Math.abs(vals[2] - vals[0]); // 0 -> 0.001 deg
            if (!vals.every(v => Number.isFinite(v) && v > 0) || stepJump > 2.0) {
                discIssues.push(`${t}t: 0deg=${vals[0].toFixed(3)} -> 0.001deg=${vals[2].toFixed(3)} (jump=${stepJump.toFixed(3)} kt)`);
            }
            for (let i = 1; i < vals.length; i++) {
                if (vals[i] > vals[i - 1] + 0.05) {
                    angleMonoIssues.push(`${t}t ${angles[i - 1]}->${angles[i]}deg: ${vals[i - 1].toFixed(2)}->${vals[i].toFixed(2)}`);
                    break;
                }
            }
        }
        for (const a of [0, 1, 5, 15, 30]) {
            env.simState.flapAngleDeg = a;
            env.simState.slatAngleDeg = a;
            const vs = [170, 210, 250, 300, 350].map(t => {
                env.simState.weightKg = t * 1000;
                return pfd.getStallSpeed1G();
            });
            for (let i = 1; i < vs.length; i++) {
                if (!(vs[i] > vs[i - 1])) {
                    weightMonoIssues.push(`angle=${a}deg index=${i}: ${vs.map(v => v.toFixed(2)).join('/')}`);
                    break;
                }
            }
        }

        const readsSlat = [...env.reads].some(r => r.includes('LEADING EDGE'));
        check(
            'PFD-CONTINUITY-LEAVING-CLEAN',
            discIssues.length === 0,
            discIssues.length === 0 ? 'step 0->0.001 deg <= 2.0 kt across 170-350 t' : discIssues.join('; ')
        );
        check(
            'PFD-FLAP-ANGLE-MONOTONIC',
            angleMonoIssues.length === 0,
            angleMonoIssues.length === 0 ? 'non-increasing 0->30 deg across 170-350 t' : angleMonoIssues.join('; ')
        );
        check(
            'PFD-WEIGHT-MONOTONIC',
            weightMonoIssues.length === 0,
            weightMonoIssues.length === 0 ? 'strictly increasing 170->350 t at 0/1/5/15/30 deg' : weightMonoIssues.join('; ')
        );
        check(
            'PFD-SLAT-INPUT-OBSERVATION',
            readsSlat,
            readsSlat ? 'getStallSpeed1G() reads leading-edge/slat SimVar' : 'getStallSpeed1G() reads TRAILING EDGE FLAPS LEFT ANGLE only (no leading-edge/slat read)',
            'diagnostic'
        );
    }

    // Codex integration checks. A missing lookup must clear the CDU suggestion, never reuse an old value.
    {
        const { makeFmc, simState, vars } = loadInstruments();
        const fmc = makeFmc();
        setFmcGrossKlb(fmc, 675, 26.5, 5);
        fmc.updateTakeOffTrim();
        check('TRIM-BILINEAR', Math.abs(fmc.takeOffTrim - (6 + (5.59 + 4.11 + 5.86 + 4.40) / 4)) < 1e-8,
            'midway between both weights and both CG columns');
        fmc.zeroFuelWeightMassCenter = 50;
        fmc.updateTakeOffTrim();
        check('TRIM-NO-STALE-VALUE', !Number.isFinite(fmc.takeOffTrim), 'out-of-domain input clears the suggestion');
        simState.weightKg = 210000;
        simState.cgPercent = 24;
        await fmc.updateFuelVars();
        const before = fmc.takeOffTrim;
        simState.cgPercent = 28;
        await fmc.updateFuelVars();
        check('TRIM-AUTO-REFRESH', Number.isFinite(fmc.takeOffTrim) && fmc.takeOffTrim < before,
            'CG-only change updates trim without an extra page action');
        fmc.setZeroFuelCG('23.5', () => {});
        await fmc.updateFuelVars();
        check('TRIM-MANUAL-ENTRY', fmc.zeroFuelWeightMassCenter === 23.5, 'steady sensor preserves CDU input');
        fmc.updateReferenceSpeeds();
        check('VREF-210T', vars['L:B777_VREF20'] === 154 && vars['L:B777_VREF25'] === 144 &&
            vars['L:B777_VREF30'] === 137, 'check each reference without the approach additive');
        simState.weightKg = 350000;
        fmc.updateReferenceSpeeds();
        check('HEAVY-UP', fmc.getCleanTakeOffSpeed() === 261 && fmc.getSlatTakeOffSpeed() === 241 &&
            fmc.getFlapTakeOffSpeed() === 221 && fmc.getClbManagedSpeed(false) === fmc.getClimbTransitionSpeed(),
            'heavy maneuver speeds and clean transition agree');
        simState.flapHandleIndex = 1;
        simState.machMode = true;
        check('FLAP1-CAP', fmc.getClbManagedSpeed(false) === 245 && !simState.machMode,
            'respect mocked 250 kt flap placard minus five and leave Mach mode');
        simState.weightKg = NaN;
        fmc.updateReferenceSpeeds();
        check('VREF-BAD-SAMPLE', vars['L:B777_VREF30'] === 181, 'invalid sample cannot overwrite the last reference');
    }

    // Print concise report.
    const passed = checks.filter(c => c.passed).length;
    const failed = checks.filter(c => !c.passed && c.kind === 'invariant').length;
    const diagFailed = checks.filter(c => !c.passed && c.kind === 'diagnostic').length;

    console.log(`CYCLE 06A QA SUMMARY: total=${checks.length} | passed=${passed} | failed_invariant=${failed} | diagnostic_note=${diagFailed}`);
    for (const c of checks) {
        const tag = c.passed ? 'PASS' : (c.kind === 'diagnostic' ? 'NOTE' : 'FAIL');
        console.log(`  [${tag}] ${c.id}: ${c.detail}`);
    }
    if (!REPORT_ONLY && failed > 0) {
        process.exitCode = 1;
    }
})().catch(err => {
    console.error(err);
    process.exitCode = 1;
});
