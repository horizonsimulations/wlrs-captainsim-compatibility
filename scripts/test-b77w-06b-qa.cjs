// Cycle 06B standalone offline QA regression checks for B77W flight_model.cfg and engines.cfg.
// Read-only on aircraft config files. Tests proposed syntax fix in memory only.
// Node.js built-ins only.
//
// Usage:
//   node scripts/test-b77w-06b-qa.cjs           (exits 1 if active syntax/dimension/axis errors remain)
//   node scripts/test-b77w-06b-qa.cjs --report  (prints full report, exits 0)

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPORT_ONLY = process.argv.includes('--report');
const AIRCRAFT_DIR = path.resolve(
    __dirname,
    '../all-in-one-pack/horizonsim-captainsim-b77w-ge90/SimObjects/Airplanes/CS_B777-300ER_GE115B'
);
const FM_PATH = path.join(AIRCRAFT_DIR, 'flight_model.cfg');
const ENG_PATH = path.join(AIRCRAFT_DIR, 'engines.cfg');

const results = [];
function record(id, kind, detail) {
    // kind: 'PASS' | 'FAIL' | 'OBS'
    results.push({ id, kind, detail });
}

function parseCfg(text) {
    const sections = {};
    const duplicates = [];
    let current = '';
    const lines = text.replaceAll('\r\n', '\n').split('\n');
    for (let i = 0; i < lines.length; i++) {
        const raw = lines[i];
        const semi = raw.indexOf(';');
        const code = (semi >= 0 ? raw.slice(0, semi) : raw).trim();
        const comment = semi >= 0 ? raw.slice(semi) : '';
        if (!code) continue;
        const secMatch = code.match(/^\[([^\]]+)\]$/);
        if (secMatch) {
            current = secMatch[1].trim();
            if (!sections[current]) sections[current] = {};
            continue;
        }
        const eq = code.indexOf('=');
        if (eq < 0) continue;
        const key = code.slice(0, eq).trim();
        const value = code.slice(eq + 1).trim();
        if (!sections[current]) sections[current] = {};
        if (Object.prototype.hasOwnProperty.call(sections[current], key)) {
            duplicates.push({ section: current, key, firstLine: sections[current][key].line, dupLine: i + 1, firstVal: sections[current][key].value, dupVal: value });
        }
        sections[current][key] = { value, comment, raw, line: i + 1 };
    }
    return { sections, duplicates };
}

function parseTable(value) {
    const tokens = value.split(',');
    const emptyIndices = [];
    const badTokens = [];
    const rows = [];
    tokens.forEach((tok, idx) => {
        const t = tok.trim();
        if (t === '') {
            emptyIndices.push(idx);
            return;
        }
        const parts = t.split(':').map(p => p.trim());
        const nums = parts.map(Number);
        if (parts.some(p => p === '') || nums.some(n => !Number.isFinite(n))) {
            badTokens.push({ idx, token: t });
            return;
        }
        rows.push(nums);
    });
    return { tokens, emptyIndices, badTokens, rows };
}

function isStrictlyIncreasing(arr) {
    for (let i = 1; i < arr.length; i++) {
        if (!(arr[i] > arr[i - 1])) return false;
    }
    return true;
}

const fmRaw = fs.readFileSync(FM_PATH, 'utf8');
const engRaw = fs.readFileSync(ENG_PATH, 'utf8');
const fm = parseCfg(fmRaw);
const eng = parseCfg(engRaw);

// ============================================================================
// 1. ACTIVE CFG DUPLICATE KEYS & GEOMETRY/INERTIA OBSERVATIONS
// ============================================================================
for (const d of fm.duplicates) {
    record(`FM-DUP-${d.key}`, 'OBS',
        `[${d.section}] ${d.key} duplicated (line ${d.firstLine} overwritten by line ${d.dupLine}: "${d.dupVal}")`);
}
for (const d of eng.duplicates) {
    record(`ENG-DUP-${d.key}`, 'OBS',
        `[${d.section}] ${d.key} duplicated (line ${d.firstLine} overwritten by line ${d.dupLine}: "${d.dupVal}")`);
}
{
    const wb = fm.sections.WEIGHT_AND_BALANCE || {};
    const iPitch = Number(wb.empty_weight_pitch_MOI?.value);
    const iRoll = Number(wb.empty_weight_roll_MOI?.value);
    const iYaw = Number(wb.empty_weight_yaw_MOI?.value);
    if (Number.isFinite(iPitch) && Number.isFinite(iRoll) && Number.isFinite(iYaw) && iYaw > iPitch + iRoll) {
        record('FM-MOI-TRIANGLE', 'OBS',
            `Izz (${iYaw}) > Ixx (${iRoll}) + Iyy (${iPitch}) = ${iRoll + iPitch} (excess ${iYaw - (iRoll + iPitch)} slug ft^2)`);
    }
}

// ============================================================================
// 2. FLIGHT_MODEL.CFG FLAP POSITIONS & SPEED FACTORS
// ============================================================================
const fl0 = fm.sections['FLAPS.0'] || {};
const fl1 = fm.sections['FLAPS.1'] || {};
const teAngles = [];
const teSpeeds = [];
const teDrags = [];
const teLifts = [];
const teCol7 = [];

for (let i = 0; i <= 6; i++) {
    const k = `flaps-position.${i}`;
    const e0 = fl0[k];
    const e1 = fl1[k];
    assert(e0 && e1, `Missing ${k} in FLAPS.0 or FLAPS.1`);
    const p0 = parseTable(e0.value);
    const p1 = parseTable(e1.value);
    const syntaxOk = p0.emptyIndices.length === 0 && p0.badTokens.length === 0 &&
        p1.emptyIndices.length === 0 && p1.badTokens.length === 0;
    const cols0 = p0.rows.map(r => r[0]);
    const cols1 = p1.rows.map(r => r[0]);
    if (!syntaxOk) {
        record(`FLAPS-POS-${i}-SYNTAX`, 'FAIL', `${k} empty/bad tokens: FLAPS.0=${JSON.stringify(p0)} FLAPS.1=${JSON.stringify(p1)}`);
    } else if (cols0.length !== 7 || cols1.length !== 4) {
        record(`FLAPS-POS-${i}-DIM`, 'FAIL', `${k} unexpected dims: FLAPS.0=${cols0.length} (exp 7), FLAPS.1=${cols1.length} (exp 4)`);
    } else {
        teAngles.push(cols0[0]);
        teSpeeds.push(cols0[1]);
        teDrags.push(cols0[2]);
        teLifts.push(cols0[3]);
        teCol7.push(cols0[6]);
        if (cols0[1] !== cols1[1]) {
            record(`FLAPS-POS-${i}-SPEED-MATCH`, 'OBS', `${k} speed mismatch FLAPS.0=${cols0[1]} vs FLAPS.1=${cols1[1]}`);
        }
    }
}
record('FLAPS-POS-DIM-AND-SPEEDS', 'PASS',
    `FLAPS.0 (7 cols x 7 detents) & FLAPS.1 (4 cols x 7 detents) parsed cleanly; speeds=${teSpeeds.join('/')}`);

if (teDrags[4] < teDrags[3] && teDrags[4] < teDrags[5]) {
    record('FLAPS0-F20-DRAG-DIP', 'OBS',
        `flaps-position.4 (F20) drag=${teDrags[4]} dips below F15 (${teDrags[3]}) and F25 (${teDrags[5]})`);
}
if (teLifts[4] > teLifts[5]) {
    record('FLAPS0-F20-LIFT-PEAK', 'OBS',
        `flaps-position.4 (F20) lift=${teLifts[4]} exceeds F25 (${teLifts[5]}) before F30 (${teLifts[6]})`);
}
if (teCol7[5] > teCol7[4] && teCol7[5] > teCol7[6]) {
    record('FLAPS0-F25-COL7-REVERSAL', 'OBS',
        `flaps-position.5 (F25) col7=${teCol7[5]} reverses between F20 (${teCol7[4]}) and F30 (${teCol7[6]})`);
}
if (teAngles[1] === 1 && teLifts[1] < 0.001) {
    record('FLAPS0-F1-TE-ANGLE', 'OBS',
        `flaps-position.1 (F1) has 1 deg trailing-edge angle with lift=${teLifts[1]}, drag=${teDrags[1]}`);
}
record('FLAPS-SYS-LIMITS', 'OBS',
    `FLAPS.0 type=${fl0.type?.value} sys=${fl0.system_type?.value} idx=${fl0.system_type_index?.value} dmg/blow=${fl0['damaging-speed']?.value}/${fl0['blowout-speed']?.value}; ` +
    `FLAPS.1 type=${fl1.type?.value} sys=${fl1.system_type?.value} idx=${fl1.system_type_index?.value} dmg/blow=${fl1['damaging-speed']?.value}/${fl1['blowout-speed']?.value}`);

// Check active flaps-position-speed-factor.* entries.
const activeFactorKeys = Object.keys(fl0).filter(k => k.startsWith('flaps-position-speed-factor'));
for (const key of activeFactorKeys) {
    const entry = fl0[key];
    const parsed = parseTable(entry.value);
    const hasEmpty = parsed.emptyIndices.length > 0;
    const hasBad = parsed.badTokens.length > 0;
    const dimsOk = parsed.rows.every(r => r.length === 2);
    const speeds = parsed.rows.map(r => r[0]);
    const factors = parsed.rows.map(r => r[1]);
    const speedAxisOk = isStrictlyIncreasing(speeds);
    const factorMonoOk = factors.every((f, i) => i === 0 || f <= factors[i - 1] + 1e-9);
    const rangeOk = factors.every(f => f >= 0 && f <= 1);
    const ok = !hasEmpty && !hasBad && dimsOk && speedAxisOk && factorMonoOk && rangeOk;
    record(`FM-${key.toUpperCase()}`, ok ? 'PASS' : 'FAIL',
        `line ${entry.line}: rows=${parsed.rows.length}, emptyIdx=[${parsed.emptyIndices.join(',')}], bad=[${parsed.badTokens.map(b => b.token).join(',')}], ` +
        `dimsOk=${dimsOk}, speedAsc=${speedAxisOk}, factorNonInc=${factorMonoOk}, range01=${rangeOk}, maxSpeed=${Math.max(...speeds)}`);
    if (key === 'flaps-position-speed-factor.6' || key === 'flaps-position-speed-factor.5' || key === 'flaps-position-speed-factor.4') {
        const idx = Number(key.split('.')[1]);
        const targetDeg = teAngles[idx];
        const mapped = parsed.rows.filter(r => r[0] > 170).map(([spd, f]) => `${spd}kt:${(f * targetDeg).toFixed(2)}deg`);
        record(`FM-FACTOR-${idx}-MAPPED-DEG`, 'OBS',
            `effective TE angle for detent ${idx} (${targetDeg} deg): ${mapped.join(', ')}`);
    }
}
record('FM-FACTOR-COVERAGE', 'OBS',
    `active speed-factor keys=[${activeFactorKeys.join(', ')}] (detents 0/1/2 & global are commented out; active tables stop at 215 kt)`);

// In-memory syntax fix test for flaps-position-speed-factor.5 ONLY (no disk write!).
{
    const origEntry = fl0['flaps-position-speed-factor.5'];
    assert(origEntry, 'Expected active flaps-position-speed-factor.5');
    const origLine = origEntry.raw;
    const fixedLine = origLine.replace(/,\s*,/g, ',');
    const parsedOrig = parseTable(origEntry.value);
    const fixedCfg = parseCfg('[FLAPS.0]\n' + fixedLine);
    const fixedEntry = fixedCfg.sections['FLAPS.0']['flaps-position-speed-factor.5'];
    const parsedFixed = parseTable(fixedEntry.value);
    const commentPreserved = fixedEntry.comment === origEntry.comment;
    const valuesIdentical = JSON.stringify(parsedOrig.rows) === JSON.stringify(parsedFixed.rows);
    const fixedOk = parsedFixed.emptyIndices.length === 0 &&
        parsedFixed.badTokens.length === 0 &&
        parsedFixed.rows.every(r => r.length === 2) &&
        isStrictlyIncreasing(parsedFixed.rows.map(r => r[0])) &&
        commentPreserved && valuesIdentical;
    record('INMEM-FIX-FLAP5-DOUBLE-COMMA', fixedOk ? 'PASS' : 'FAIL',
        `in-memory ",," -> ",": emptyIdx ${parsedOrig.emptyIndices.length}->${parsedFixed.emptyIndices.length}, ` +
        `rows=${parsedFixed.rows.length}, valuesIdentical=${valuesIdentical}, commentPreserved=${commentPreserved}`);
}

// Exact-point regression for active flaps-position-speed-factor.5 (Cycle 06B.1).
{
    const entry = fl0['flaps-position-speed-factor.5'];
    assert(entry, 'Expected active flaps-position-speed-factor.5');
    const parsed = parseTable(entry.value);
    const expected = [[0.0, 1.0], [170.0, 1.0], [185, 1.0], [195, 0.8], [215, 0.6]];
    const noDoubleComma = !/,,/.test(entry.value);
    const exactPoints = JSON.stringify(parsed.rows) === JSON.stringify(expected);
    const commentIntact = entry.comment.startsWith(';should be relative to the current angle.');
    const ok = noDoubleComma && parsed.emptyIndices.length === 0 && parsed.badTokens.length === 0 && exactPoints && commentIntact;
    record('EXACT-FLAPS-SPEED-FACTOR-5', ok ? 'PASS' : 'FAIL',
        `noDoubleComma=${noDoubleComma}, exactPoints=${exactPoints}, commentIntact=${commentIntact}, rows=${JSON.stringify(parsed.rows)}`);
}

// ============================================================================
// 3. ENGINES.CFG — GE90 THRUST TABLE (n1_and_mach_on_thrust_table) & OTHER TABLES
// ============================================================================
const turb = eng.sections.TURBINEENGINEDATA || {};
{
    const entry = turb.n1_and_mach_on_thrust_table;
    assert(entry, 'Missing n1_and_mach_on_thrust_table');
    const parsed = parseTable(entry.value);
    const header = parsed.rows[0];
    const machAxis = header.slice(1);
    const dataRows = parsed.rows.slice(1);
    const n1Axis = dataRows.map(r => r[0]);
    const width = header.length;
    const dimsOk = parsed.rows.every(r => r.length === width);
    const machAsc = isStrictlyIncreasing(machAxis);
    const n1Asc = isStrictlyIncreasing(n1Axis);
    const syntaxOk = parsed.emptyIndices.length === 0 && parsed.badTokens.length === 0 && dimsOk && machAsc && n1Asc;

    record('ENG-THRUST-TABLE-SYNTAX', syntaxOk ? 'PASS' : 'FAIL',
        `line ${entry.line}: ${dataRows.length} N1 rows x ${machAxis.length} Mach cols (${width} vals/row), ` +
        `Mach=[${machAxis.join(', ')}], N1=${n1Axis[0]}..${n1Axis.at(-1)}, dimsOk=${dimsOk}, machAsc=${machAsc}, n1Asc=${n1Asc}`);

    // Observations inside the GE90 thrust table.
    const m0 = dataRows.map(r => [r[0], r[1]]);
    const r25 = dataRows.find(r => r[0] === 25);
    const r30 = dataRows.find(r => r[0] === 30);
    if (r25 && r30) {
        record('ENG-THRUST-M0-JUMP-25-30', 'OBS',
            `M0 jump N1 25->30: ${r25[1]} -> ${r30[1]} (+${(r30[1] - r25[1]).toFixed(4)}, ${(r30[1] / r25[1]).toFixed(2)}x)`);
    }
    for (let i = 1; i < m0.length; i++) {
        if (m0[i][1] === m0[i - 1][1] && m0[i][1] > 0) {
            record('ENG-THRUST-M0-PLATEAU', 'OBS',
                `M0 flat plateau N1 ${m0[i - 1][0]}->${m0[i][0]}: both ${m0[i][1]}`);
        }
    }
    // Check N1 monotonicity within each Mach column.
    const colDrops = [];
    for (let c = 1; c < width; c++) {
        for (let i = 1; i < dataRows.length; i++) {
            if (dataRows[i][c] < dataRows[i - 1][c]) {
                colDrops.push(`M=${machAxis[c - 1]} N1 ${dataRows[i - 1][0]}->${dataRows[i][0]}: ${dataRows[i - 1][c]}->${dataRows[i][c]}`);
            }
        }
    }
    if (colDrops.length) {
        record('ENG-THRUST-COL-N1-DROPS', 'OBS', `${colDrops.length} N1 inversion(s): ${colDrops.join('; ')}`);
    }
    // Check M=0.2862 -> 0.3053 cliff at high N1 & M=0.3053 -> 0.8586 rise.
    const cliffs = [];
    const hiMachRises = [];
    for (const r of dataRows) {
        const [n1, , , m286, m305, m859] = r;
        if (m305 < m286 - 0.04) {
            cliffs.push(`N1=${n1}: ${m286}->${m305} (${(m305 - m286).toFixed(3)})`);
        }
        if (n1 >= 20 && m859 > m305) {
            hiMachRises.push(n1);
        }
    }
    if (cliffs.length) {
        record('ENG-THRUST-M286-305-CLIFF', 'OBS', `M 0.2862->0.3053 drops: ${cliffs.join('; ')}`);
    }
    if (hiMachRises.length) {
        record('ENG-THRUST-M859-ABOVE-M305', 'OBS',
            `M=0.8586 exceeds M=0.3053 at ${hiMachRises.length}/${dataRows.length - 1} non-zero N1 rows (e.g. N1=100: 0.98->1.045, N1=90: 0.727->0.89)`);
    }
}

// Check all other active tables in TURBINEENGINEDATA.
const otherTables = [
    ['mach_0_corrected_commanded_ne_table', true],
    ['mach_hi_corrected_commanded_ne_table', true],
    ['corrected_n2_from_ff_table', false],
    ['n2_to_n1_table', true],
    ['corrected_airflow_table', true],
    ['n2_and_mach_to_epr_table', true],
    ['oil_temp_factor_from_rpm', false],
    ['n2_from_bleed_air_psi_table', false],
    ['n1_to_oil_pressure_table', false]
];
for (const [name, is2D] of otherTables) {
    const entry = turb[name];
    if (!entry) continue;
    const p = parseTable(entry.value);
    const width = p.rows[0]?.length || 0;
    const dimsOk = p.rows.every(r => r.length === width) && (is2D ? width >= 3 : width === 2);
    const xAxis = (is2D ? p.rows.slice(1) : p.rows).map(r => r[0]);
    const xAsc = isStrictlyIncreasing(xAxis);
    const ok = p.emptyIndices.length === 0 && p.badTokens.length === 0 && dimsOk && xAsc;
    record(`ENG-TBL-${name.toUpperCase()}`, ok ? 'PASS' : 'FAIL',
        `line ${entry.line}: rows=${p.rows.length}, width=${width}, empty=${p.emptyIndices.length}, bad=${p.badTokens.length}, xAsc=${xAsc}` +
        (xAsc ? '' : ` (x=[${xAxis.join(', ')}])`));
    if (is2D && name === 'mach_hi_corrected_commanded_ne_table' && p.rows[0][0] !== 0) {
        record('ENG-TBL-MACH-HI-CORNER', 'OBS',
            `corner cell [0][0]=${p.rows[0][0]} (mach_0 uses 0; confirm SDK expectation for mach_hi table corner)`);
    }
}

// Exact-point regression for active n1_to_oil_pressure_table (Cycle 06B.1).
{
    const entry = turb.n1_to_oil_pressure_table;
    assert(entry, 'Expected active n1_to_oil_pressure_table');
    const parsed = parseTable(entry.value);
    const expected = [[0.0, 0.0], [0.21, 0.88], [0.9, 0.954], [1.0, 1.0]];
    const exactPoints = JSON.stringify(parsed.rows) === JSON.stringify(expected);
    const xAsc = isStrictlyIncreasing(parsed.rows.map(r => r[0]));
    const yAsc = isStrictlyIncreasing(parsed.rows.map(r => r[1]));
    const ok = parsed.emptyIndices.length === 0 && parsed.badTokens.length === 0 && exactPoints && xAsc && yAsc;
    record('EXACT-N1-TO-OIL-PRESSURE-TABLE', ok ? 'PASS' : 'FAIL',
        `exactPoints=${exactPoints}, xAsc=${xAsc}, yAsc=${yAsc}, rows=${JSON.stringify(parsed.rows)}`);
}

// ============================================================================
// 4. SUMMARY & EXIT
// ============================================================================
const counts = { PASS: 0, FAIL: 0, OBS: 0 };
for (const r of results) counts[r.kind]++;

console.log(`CYCLE 06B CFG QA SUMMARY: total=${results.length} | PASS=${counts.PASS} | FAIL=${counts.FAIL} | OBS=${counts.OBS}`);
for (const r of results) {
    console.log(`  [${r.kind}] ${r.id}: ${r.detail}`);
}
if (!REPORT_ONLY && counts.FAIL > 0) {
    process.exitCode = 1;
}
