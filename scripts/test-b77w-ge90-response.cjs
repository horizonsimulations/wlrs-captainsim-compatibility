// Cycle 06B.2 standalone offline QA script for B77W GE90 engines.cfg response chain:
//   throttle -> commanded CN2 (mach_0 / mach_hi) -> corrected FF (inverse lookup) -> CN1 (n2_to_n1)
// Also verifies preservation of tuned starter rates, fuel scalar, PID and spool parameters.
// Read-only on engines.cfg. Node.js built-ins only.
//
// Usage:
//   node scripts/test-b77w-ge90-response.cjs           (exits 1 if any FAIL)
//   node scripts/test-b77w-ge90-response.cjs --report  (prints report, exits 0)

const fs = require('node:fs');
const path = require('node:path');

const REPORT_ONLY = process.argv.includes('--report');
const ENG_PATH = path.resolve(
    __dirname,
    '../all-in-one-pack/horizonsim-captainsim-b77w-ge90/SimObjects/Airplanes/CS_B777-300ER_GE115B/engines.cfg'
);

const results = [];
function record(id, kind, detail) {
    // kind: 'PASS' | 'FAIL' | 'OBS'
    results.push({ id, kind, detail });
}

function parseCfg(text) {
    const sections = {};
    let current = '';
    for (const raw of text.replaceAll('\r\n', '\n').split('\n')) {
        const semi = raw.indexOf(';');
        const code = (semi >= 0 ? raw.slice(0, semi) : raw).trim();
        if (!code) continue;
        const sec = code.match(/^\[([^\]]+)\]$/);
        if (sec) {
            current = sec[1].trim();
            if (!sections[current]) sections[current] = {};
            continue;
        }
        const eq = code.indexOf('=');
        if (eq < 0) continue;
        const key = code.slice(0, eq).trim();
        const value = code.slice(eq + 1).trim();
        sections[current][key] = value;
    }
    return sections;
}

function parseTable(value) {
    const tokens = value.split(',');
    const emptyCount = tokens.filter(t => t.trim() === '').length;
    const rows = tokens.map(t => t.trim().split(':').map(p => Number(p.trim())));
    const bad = rows.some(r => r.some(n => !Number.isFinite(n)));
    return { rows, emptyCount, bad };
}

function isStrictlyAsc(arr) {
    for (let i = 1; i < arr.length; i++) {
        if (!(arr[i] > arr[i - 1])) return false;
    }
    return true;
}

function interp1D(xs, ys, x) {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
    for (let i = 1; i < xs.length; i++) {
        if (x <= xs[i]) {
            const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
            return ys[i - 1] + t * (ys[i] - ys[i - 1]);
        }
    }
    return ys[ys.length - 1];
}

function interp2D(table, rowVal, colVal) {
    const colAxis = table[0].slice(1);
    const data = table.slice(1);
    const rowAxis = data.map(r => r[0]);
    const rowValsAtCol = data.map(r => interp1D(colAxis, r.slice(1), colVal));
    return interp1D(rowAxis, rowValsAtCol, rowVal);
}

const cfg = parseCfg(fs.readFileSync(ENG_PATH, 'utf8'));
const gen = cfg.GENERALENGINEDATA || {};
const turb = cfg.TURBINEENGINEDATA || {};
const jet = cfg.JET_ENGINE || {};

// ============================================================================
// 1. ENABLE FLAGS & TUNED PARAMETER PRESERVATION
// ============================================================================
for (const flag of ['use_commanded_ne_table', 'use_corrected_n2_from_ff_table', 'use_n2_to_n1_table']) {
    const ok = Number(turb[flag]) === 1;
    record(`FLAG-${flag.toUpperCase()}`, ok ? 'PASS' : 'FAIL', `${flag}=${turb[flag]} (expected 1)`);
}

// Required present even when deprecated (MSFS SDK legacy fallback guard).
record(
    'PARAM-FUEL_FLOW_GAIN_PRESENT',
    Object.prototype.hasOwnProperty.call(turb, 'fuel_flow_gain') && Number.isFinite(Number(turb.fuel_flow_gain)) ? 'PASS' : 'FAIL',
    `fuel_flow_gain=${turb.fuel_flow_gain} (must remain present; SDK recommends 0)`
);

const preserved = [
    ['GENERALENGINEDATA', gen, 'fuel_flow_scalar', 0.633, 'tuned fuel burn scalar'],
    ['GENERALENGINEDATA', gen, 'starter_type', 2, 'bleed air starter'],
    ['TURBINEENGINEDATA', turb, 'starter_N1_max_pct', 12, 'starter-only N1 cap'],
    ['TURBINEENGINEDATA', turb, 'starter_N1_rate', 16, 'tuned in bd367645 (14->16)'],
    ['TURBINEENGINEDATA', turb, 'n1_normal_tc', 1, 'normal N1 spool factor'],
    ['TURBINEENGINEDATA', turb, 'n1_start_max_rate', 2.3, 'tuned in 988980e4 (2.5->2.3)'],
    ['TURBINEENGINEDATA', turb, 'n1_start_combustion_max_rate', 5.4, 'tuned in 988980e4 (5.0->5.4)'],
    ['TURBINEENGINEDATA', turb, 'bleed_air_on_n2_tc', 1, 'bleed air N2 time constant'],
    ['TURBINEENGINEDATA', turb, 'min_n1_for_starter_cutoff', 16, 'starter cutoff N1'],
    ['TURBINEENGINEDATA', turb, 'min_n2_for_starter_cutoff', 63, 'starter cutoff N2'],
    ['TURBINEENGINEDATA', turb, 'min_n2_for_apu_bleed_air_cutoff', 52, 'APU bleed cutoff N2'],
    ['TURBINEENGINEDATA', turb, 'low_idle_n1', 20.5, 'GE90-115B low idle N1'],
    ['TURBINEENGINEDATA', turb, 'low_idle_n2', 67.2, 'tuned in 988980e4 (68.2->67.2)'],
    ['TURBINEENGINEDATA', turb, 'high_n1', 117.5, 'EASA high N1'],
    ['TURBINEENGINEDATA', turb, 'high_n2', 121.0, 'EASA high N2'],
    ['TURBINEENGINEDATA', turb, 'idle_fuel_flow', 1920, 'idle fuel flow'],
    ['TURBINEENGINEDATA', turb, 'idle_high_fuel_flow', 2020, 'high idle fuel flow'],
    ['TURBINEENGINEDATA', turb, 'high_fuel_flow', 28000, 'high fuel flow'],
    ['TURBINEENGINEDATA', turb, 'fuel_flow_max', 33000, 'max fuel flow (was ;20800)'],
    ['TURBINEENGINEDATA', turb, 'fuel_flow_controller_p', 0.55, 'FF PID P'],
    ['TURBINEENGINEDATA', turb, 'fuel_flow_controller_i', 0.01, 'FF PID I'],
    ['TURBINEENGINEDATA', turb, 'fuel_flow_controller_d', 0.08, 'FF PID D'],
    ['TURBINEENGINEDATA', turb, 'fuel_flow_controller_iboundary', 3.5, 'FF PID I boundary'],
    ['TURBINEENGINEDATA', turb, 'fuel_flow_controller_dboundary', 10.0, 'FF PID D boundary'],
    ['TURBINEENGINEDATA', turb, 'static_thrust', 115540, 'GE90-115B EASA SL thrust'],
    ['TURBINEENGINEDATA', turb, 'ThrustSpecificFuelConsumption', 0.5, 'legacy TSFC'],
    ['JET_ENGINE', jet, 'thrust_scalar', 1.0, 'thrust scalar']
];
let preservedFail = 0;
const driftDetails = [];
for (const [sec, obj, key, expected, note] of preserved) {
    const actual = Number(obj[key]);
    if (!Number.isFinite(actual) || Math.abs(actual - expected) > 1e-6) {
        preservedFail++;
        driftDetails.push(`${sec}.${key}=${obj[key]} (exp ${expected}, ${note})`);
    }
}
record(
    'PARAMS-TUNED-PRESERVED',
    preservedFail === 0 ? 'PASS' : 'FAIL',
    preservedFail === 0
        ? `all ${preserved.length} tuned starter/fuel/PID/spool parameters match baseline`
        : `${preservedFail} drift(s): ${driftDetails.join('; ')}`
);

// ============================================================================
// 2. THROTTLE -> COMMANDED NE (CN2) TABLES
// ============================================================================
const tM0 = parseTable(turb.mach_0_corrected_commanded_ne_table);
const tMHi = parseTable(turb.mach_hi_corrected_commanded_ne_table);
for (const [name, tbl, expCorner] of [
    ['MACH0-NE', tM0, 0],
    ['MACHHI-NE', tMHi, 0.9]
]) {
    const width = tbl.rows[0].length;
    const dimsOk = tbl.rows.every(r => r.length === width) && width === 3;
    const pAxis = tbl.rows[0].slice(1);
    const thrAxis = tbl.rows.slice(1).map(r => r[0]);
    const monoThr = isStrictlyAsc(tbl.rows.slice(1).map(r => r[1])) && isStrictlyAsc(tbl.rows.slice(1).map(r => r[2]));
    const monoAlt = tbl.rows.slice(1).every(r => r[2] >= r[1]);
    const ok = tbl.emptyCount === 0 && !tbl.bad && dimsOk && isStrictlyAsc(pAxis) && isStrictlyAsc(thrAxis) && monoThr && monoAlt;
    record(
        `TBL-${name}`,
        ok ? 'PASS' : 'FAIL',
        `corner=${tbl.rows[0][0]} (ref ${expCorner}), 1/delta=[${pAxis.join(',')}], thr=[${thrAxis.join(',')}], ` +
        `rows=${tbl.rows.length - 1}, monoThr=${monoThr}, monoAlt=${monoAlt}`
    );
}

// Track the original v0.9.5 crossover separately. The Mach tables have distinct
// throttle breakpoints. Both must increase with throttle at each pressure ratio.
const pSamples = [1.0, 4.0, 7.572];
const thrSamples = [0, 0.2, 0.35, 0.5, 0.685, 0.93, 1.0];
const neHiDrops = [];
const baselineHi = 102.412865 + (105.700142 - 102.412865) * (0.35 - 0.29) / (0.38 - 0.29);
for (const p of pSamples) {
    for (const thr of thrSamples) {
        const ne0 = interp2D(tM0.rows, thr, p);
        const neHi = interp2D(tMHi.rows, thr, p);
        if (p === 7.572 && thr === 0.35) {
            const preserved = Math.abs(ne0 - 105.166138) < 1e-6 && Math.abs(neHi - baselineHi) < 1e-6;
            record('NE-CROSSOVER-BASELINE', preserved ? 'OBS' : 'FAIL',
                `p=${p} thr=${thr}: M0=${ne0}, M0.9=${neHi}, v0.9.5 retained=${preserved}`);
            continue;
        }
        if (neHi + 1e-6 < ne0) neHiDrops.push(`p=${p} thr=${thr}: ${ne0.toFixed(2)}>${neHi.toFixed(2)}`);
    }
}
record(
    'NE-NO-NEW-CROSSOVERS',
    neHiDrops.length === 0 ? 'PASS' : 'FAIL',
    neHiDrops.length === 0 ? 'mach_hi >= mach_0 across remaining sampled (1/delta, throttle) points' : neHiDrops.join('; ')
);

const highN2 = Number(turb.high_n2);
const m0Max = tM0.rows.at(-1)[2];
const mHiMax = tMHi.rows.at(-1)[2];
if (m0Max > highN2 || mHiMax > highN2) {
    record(
        'OBS-NE-EXCEEDS-HIGH_N2',
        'OBS',
        `at 1/delta=7.572 & thr=1.0: mach_0=${m0Max}, mach_hi=${mHiMax} exceed high_n2=${highN2} (clamped at top of corrected_n2_from_ff_table)`
    );
}

// ============================================================================
// 3. CORRECTED FUEL FLOW -> N2 TABLE
// ============================================================================
const tFfN2 = parseTable(turb.corrected_n2_from_ff_table);
const ffAxis = tFfN2.rows.map(r => r[0]);
const n2AxisFf = tFfN2.rows.map(r => r[1]);
const ffOk = tFfN2.emptyCount === 0 && !tFfN2.bad && tFfN2.rows.every(r => r.length === 2) &&
    isStrictlyAsc(ffAxis) && isStrictlyAsc(n2AxisFf);
record(
    'TBL-CORRECTED-N2-FROM-FF',
    ffOk ? 'PASS' : 'FAIL',
    `rows=${tFfN2.rows.length}, FF=${ffAxis[0]}..${ffAxis.at(-1)}, CN2=${n2AxisFf[0]}..${n2AxisFf.at(-1)}, bothAsc=${ffOk}`
);

// Check slope knee in corrected_n2_from_ff_table (dCN2/dFF).
const slopes = [];
for (let i = 1; i < tFfN2.rows.length; i++) {
    slopes.push({
        from: n2AxisFf[i - 1],
        to: n2AxisFf[i],
        dFF: ffAxis[i] - ffAxis[i - 1],
        slope: (n2AxisFf[i] - n2AxisFf[i - 1]) / (ffAxis[i] - ffAxis[i - 1])
    });
}
const sKnee = slopes.find(s => s.from === 70 && s.to === 87);
const sPrev = slopes.find(s => s.to === 70);
const sNext = slopes.find(s => s.from === 87);
if (sKnee && sPrev && sNext) {
    record(
        'OBS-FF-TO-N2-SLOPE-KNEE',
        'OBS',
        `dCN2/dFF dips from ${sPrev.slope.toFixed(1)} (${sPrev.from}->${sPrev.to}%) to ${sKnee.slope.toFixed(1)} ` +
        `(70->87%, dFF=${sKnee.dFF.toFixed(4)}) then jumps to ${sNext.slope.toFixed(1)} (87->${sNext.to}%)`
    );
}

// ============================================================================
// 4. N2 -> N1 TABLE & END-TO-END CHAIN
// ============================================================================
const tN2N1 = parseTable(turb.n2_to_n1_table);
const n2N1Width = tN2N1.rows[0].length;
const n2N1Mach = tN2N1.rows[0].slice(1);
const n2N1Data = tN2N1.rows.slice(1);
const n2N1Ok = tN2N1.emptyCount === 0 && !tN2N1.bad && tN2N1.rows.every(r => r.length === n2N1Width) &&
    n2N1Width === 3 && isStrictlyAsc(n2N1Mach) &&
    isStrictlyAsc(n2N1Data.map(r => r[0])) &&
    isStrictlyAsc(n2N1Data.map(r => r[1])) &&
    isStrictlyAsc(n2N1Data.map(r => r[2]));
record(
    'TBL-N2-TO-N1',
    n2N1Ok ? 'PASS' : 'FAIL',
    `rows=${n2N1Data.length}, Mach=[${n2N1Mach.join(',')}], CN2=${n2N1Data[0][0]}..${n2N1Data.at(-1)[0]}, ` +
    `M0_N1=${n2N1Data[0][1]}..${n2N1Data.at(-1)[1]}, M0.9_N1=${n2N1Data[0][2]}..${n2N1Data.at(-1)[2]}`
);

// Check Mach crossover & low-idle consistency.
const n1AtLowIdleN2 = interp2D(tN2N1.rows, Number(turb.low_idle_n2), 0);
record(
    'OBS-IDLE-N2-TO-N1',
    'OBS',
    `low_idle_n2=${turb.low_idle_n2}% -> M0 N1=${n1AtLowIdleN2.toFixed(2)}% (low_idle_n1=${turb.low_idle_n1}%; at legacy 68.2% was ${interp2D(tN2N1.rows, 68.2, 0).toFixed(2)}%)`
);
const crossovers = [];
for (let i = 1; i < n2N1Data.length; i++) {
    const dPrev = n2N1Data[i - 1][2] - n2N1Data[i - 1][1];
    const dCurr = n2N1Data[i][2] - n2N1Data[i][1];
    if (dPrev * dCurr < 0) {
        crossovers.push(`CN2 ${n2N1Data[i - 1][0]}->${n2N1Data[i][0]}`);
    }
}
if (crossovers.length) {
    record('OBS-N2N1-MACH-CROSSOVER', 'OBS', `M0.9-vs-M0 N1 sign flips at ${crossovers.join(', ')}`);
}

// End-to-end monotonic chain: throttle -> CN2 -> FF (inverse) -> CN1.
const chainPoints = [0, 0.2, 0.35, 0.5, 0.685, 0.93, 1.0];
const chainCases = [
    ['SL_M0', 0, 1.0],
    ['CLB_M0.5_P2.0', 0.5, 2.0],
    ['CRZ_M0.84_P5.4', 0.84, 5.4]
];
let chainOk = true;
const chainNotes = [];
for (const [label, mach, invDelta] of chainCases) {
    const mFrac = Math.min(Math.max(mach / 0.9, 0), 1);
    const pts = chainPoints.map(thr => {
        const cn2 = interp2D(tM0.rows, thr, invDelta) * (1 - mFrac) + interp2D(tMHi.rows, thr, invDelta) * mFrac;
        const ff = interp1D(n2AxisFf, ffAxis, cn2);
        const cn1 = interp2D(tN2N1.rows, cn2, mach);
        return { thr, cn2, ff, cn1 };
    });
    const ok = isStrictlyAsc(pts.map(p => p.cn2)) &&
        pts.every((p, i) => i === 0 || p.ff >= pts[i - 1].ff) &&
        isStrictlyAsc(pts.map(p => p.cn1));
    if (!ok) chainOk = false;
    const clampedCount = pts.filter(p => p.cn2 > n2AxisFf.at(-1)).length;
    const s0 = pts[0], sMid = pts[3], sMax = pts.at(-1);
    chainNotes.push(
        `${label}: thr0(${s0.cn2.toFixed(1)}%/ff${s0.ff.toFixed(4)}/N1=${s0.cn1.toFixed(1)}%) ` +
        `thr0.5(${sMid.cn2.toFixed(1)}%/ff${sMid.ff.toFixed(4)}/N1=${sMid.cn1.toFixed(1)}%) ` +
        `thr1(${sMax.cn2.toFixed(1)}%/ff${sMax.ff.toFixed(4)}/N1=${sMax.cn1.toFixed(1)}%${clampedCount ? `, ${clampedCount}clamped@121` : ''})`
    );
}
record('CHAIN-THROTTLE-CN2-FF-CN1', chainOk ? 'PASS' : 'FAIL', chainNotes.join(' | '));

// ============================================================================
// 5. SUMMARY & EXIT
// ============================================================================
const counts = { PASS: 0, FAIL: 0, OBS: 0 };
for (const r of results) counts[r.kind]++;
console.log(`CYCLE 06B.2 GE90 RESPONSE SUMMARY: total=${results.length} | PASS=${counts.PASS} | FAIL=${counts.FAIL} | OBS=${counts.OBS}`);
for (const r of results) {
    console.log(`  [${r.kind}] ${r.id}: ${r.detail}`);
}
if (!REPORT_ONLY && counts.FAIL > 0) {
    process.exitCode = 1;
}
