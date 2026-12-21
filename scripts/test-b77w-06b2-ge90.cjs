'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const CFG_PATH = path.resolve(
  __dirname,
  '..',
  'all-in-one-pack',
  'horizonsim-captainsim-b77w-ge90',
  'SimObjects',
  'Airplanes',
  'CS_B777-300ER_GE115B',
  'engines.cfg'
);

const EPS = 1e-12;

function stripInlineComment(raw) {
  let inQuotes = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ';' && !inQuotes) {
      return raw.slice(0, i);
    }
  }
  return raw;
}

function parseCfg(content) {
  const sections = Object.create(null);
  let currentSection = null;
  const lines = content.split(/\r\n|\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(';')) {
      continue;
    }
    const secMatch = trimmed.match(/^\[([^\]]+)\]$/);
    if (secMatch) {
      currentSection = secMatch[1];
      if (!sections[currentSection]) {
        sections[currentSection] = Object.create(null);
      }
      continue;
    }
    if (!currentSection) {
      continue;
    }
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) {
      continue;
    }
    const key = line.slice(0, eqIdx).trim();
    const rawVal = stripInlineComment(line.slice(eqIdx + 1)).trim();
    sections[currentSection][key] = rawVal;
  }

  return sections;
}

function parseNumber(val, label) {
  const num = Number(val);
  assert.ok(Number.isFinite(num), `Expected finite number for ${label}, got: ${JSON.stringify(val)}`);
  return num;
}

function parsePairTable(val, label) {
  const entries = val.split(',').map((s) => s.trim()).filter(Boolean);
  assert.ok(entries.length >= 2, `${label} must contain at least 2 pairs`);
  return entries.map((entry, idx) => {
    const parts = entry.split(':').map((p) => p.trim());
    assert.strictEqual(parts.length, 2, `${label} entry ${idx} must have 2 colon-separated values: ${entry}`);
    return [parseNumber(parts[0], `${label}[${idx}].x`), parseNumber(parts[1], `${label}[${idx}].y`)];
  });
}

function parseMatrixTable(val, label) {
  const rows = val.split(',').map((s) => s.trim()).filter(Boolean);
  assert.ok(rows.length >= 2, `${label} must contain header and at least 1 data row`);
  const parsed = rows.map((row, rIdx) => {
    const cols = row.split(':').map((p) => p.trim());
    return cols.map((c, cIdx) => parseNumber(c, `${label}[${rIdx}][${cIdx}]`));
  });
  const width = parsed[0].length;
  assert.ok(width >= 2, `${label} header must contain at least 2 columns`);
  for (let r = 1; r < parsed.length; r += 1) {
    assert.strictEqual(parsed[r].length, width, `${label} row ${r} width mismatch: expected ${width}, got ${parsed[r].length}`);
  }
  return {
    corner: parsed[0][0],
    colAxis: parsed[0].slice(1),
    rowAxis: parsed.slice(1).map((row) => row[0]),
    values: parsed.slice(1).map((row) => row.slice(1)),
  };
}

function assertStrictlyIncreasing(arr, label) {
  for (let i = 1; i < arr.length; i += 1) {
    assert.ok(arr[i] > arr[i - 1], `${label} must be strictly increasing at index ${i}: ${arr[i - 1]} -> ${arr[i]}`);
  }
}

function assertNonDecreasing(arr, label, tol = EPS) {
  for (let i = 1; i < arr.length; i += 1) {
    assert.ok(
      arr[i] >= arr[i - 1] - tol,
      `${label} reversal at index ${i}: ${arr[i - 1]} -> ${arr[i]}`
    );
  }
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function findBracket(axis, x) {
  if (x <= axis[0]) {
    return { i0: 0, i1: 0, t: 0 };
  }
  const last = axis.length - 1;
  if (x >= axis[last]) {
    return { i0: last, i1: last, t: 0 };
  }
  for (let i = 0; i < last; i += 1) {
    const a = axis[i];
    const b = axis[i + 1];
    if (x >= a && x <= b) {
      return { i0: i, i1: i + 1, t: (x - a) / (b - a) };
    }
  }
  throw new Error(`Value ${x} could not be bracketed in axis`);
}

function evalBilinear(table, rowVal, colVal) {
  const rb = findBracket(table.rowAxis, rowVal);
  const cb = findBracket(table.colAxis, colVal);
  const v00 = table.values[rb.i0][cb.i0];
  const v01 = table.values[rb.i0][cb.i1];
  const v10 = table.values[rb.i1][cb.i0];
  const v11 = table.values[rb.i1][cb.i1];
  const low = lerp(v00, v01, cb.t);
  const high = lerp(v10, v11, cb.t);
  return lerp(low, high, rb.t);
}

function evalPairLinear(pairs, x) {
  const xs = pairs.map((p) => p[0]);
  const b = findBracket(xs, x);
  return lerp(pairs[b.i0][1], pairs[b.i1][1], b.t);
}

function evalPairInverse(pairs, y) {
  const ys = pairs.map((p) => p[1]);
  const b = findBracket(ys, y);
  return lerp(pairs[b.i0][0], pairs[b.i1][0], b.t);
}

function run() {
  const raw = fs.readFileSync(CFG_PATH, 'utf8');
  const cfg = parseCfg(raw);

  const general = cfg.GENERALENGINEDATA;
  const turbine = cfg.TURBINEENGINEDATA;
  const jet = cfg.JET_ENGINE;
  assert.ok(general, 'Missing [GENERALENGINEDATA]');
  assert.ok(turbine, 'Missing [TURBINEENGINEDATA]');
  assert.ok(jet, 'Missing [JET_ENGINE]');

  // 1. Line endings and preserved comments/workarounds
  assert.ok(!/\r(?!\n)/.test(raw), 'Unexpected bare CR in engines.cfg');
  for (const snippet of [
    ';Fuel flow scalar',
    '; Gain on fuel flow',
    ';use_old_fuelflow_simvar = 1',
    ';issue with 100% thrust here',
    ';n2_starter_rate = 0.025',
    ';n2_starter_max_rate = 3.0',
    ';n2_raw_starter = 30',
  ]) {
    assert.ok(raw.includes(snippet), `Expected preserved comment missing: ${snippet}`);
  }

  // 2. Legacy required fuel_flow_gain set to 0 per MSFS SDK
  assert.strictEqual(turbine.fuel_flow_gain, '0', 'fuel_flow_gain must be exactly 0 per MSFS SDK');

  // 3. Thrust table structure, targeted fix at N1=23 Mach=0.22, and bilinear monotonicity across N1
  const thrustTable = parseMatrixTable(turbine.n1_and_mach_on_thrust_table, 'n1_and_mach_on_thrust_table');
  assert.strictEqual(thrustTable.corner, 0, 'n1_and_mach_on_thrust_table corner must be 0');
  assertStrictlyIncreasing(thrustTable.colAxis, 'thrust Mach breakpoints');
  assertStrictlyIncreasing(thrustTable.rowAxis, 'thrust N1 breakpoints');
  assert.deepStrictEqual(thrustTable.colAxis, [0, 0.22, 0.2862, 0.3053, 0.8586]);

  const idxN1_20 = thrustTable.rowAxis.indexOf(20);
  const idxN1_23 = thrustTable.rowAxis.indexOf(23);
  const idxN1_25 = thrustTable.rowAxis.indexOf(25);
  const idxMach_022 = thrustTable.colAxis.indexOf(0.22);
  assert.ok(idxN1_20 !== -1 && idxN1_23 !== -1 && idxN1_25 !== -1, 'Expected N1 rows 20, 23, 25');
  assert.ok(idxMach_022 !== -1, 'Expected Mach column 0.22');

  const v20 = thrustTable.values[idxN1_20][idxMach_022];
  const v23 = thrustTable.values[idxN1_23][idxMach_022];
  const v25 = thrustTable.values[idxN1_25][idxMach_022];
  assert.strictEqual(v20, 0.0382, 'Endpoint N1=20 Mach=0.22 must remain fixed at 0.0382');
  assert.strictEqual(v25, 0.045, 'Endpoint N1=25 Mach=0.22 must remain fixed at 0.045');
  const expectedV23 = v20 + ((23 - 20) / (25 - 20)) * (v25 - v20);
  assert.ok(Math.abs(v23 - expectedV23) <= EPS, `Expected N1=23 Mach=0.22 to be ${expectedV23}, got ${v23}`);
  assert.ok(Math.abs(v23 - 0.04228) <= EPS, `Expected N1=23 Mach=0.22 to be 0.04228, got ${v23}`);

  // Zero-N1 row must stay 0 across all Mach columns
  for (let c = 0; c < thrustTable.colAxis.length; c += 1) {
    assert.strictEqual(thrustTable.values[0][c], 0, `N1=0 Mach=${thrustTable.colAxis[c]} must be 0`);
  }

  // Raw table columns non-decreasing with N1; Mach 0.22 column strictly increasing
  for (let c = 0; c < thrustTable.colAxis.length; c += 1) {
    const col = thrustTable.values.map((row) => row[c]);
    assertNonDecreasing(col, `thrustTable col Mach=${thrustTable.colAxis[c]}`);
  }
  assertStrictlyIncreasing(
    thrustTable.values.map((row) => row[idxMach_022]),
    'thrustTable col Mach=0.22'
  );

  // Bilinear interpolation monotonicity across N1 for breakpoint and intermediate Mach samples
  const machSamples = [0, 0.05, 0.11, 0.22, 0.25, 0.2862, 0.295, 0.3053, 0.45, 0.6, 0.78, 0.8586];
  const n1Samples = [];
  for (let n1 = 0; n1 <= 110; n1 += 0.5) {
    n1Samples.push(n1);
  }
  for (const mach of machSamples) {
    const vals = n1Samples.map((n1) => evalBilinear(thrustTable, n1, mach));
    for (let i = 0; i < vals.length; i += 1) {
      assert.ok(Number.isFinite(vals[i]) && vals[i] >= 0, `Invalid thrust multiplier at N1=${n1Samples[i]}, M=${mach}`);
    }
    assertNonDecreasing(vals, `bilinear thrust vs N1 at Mach=${mach}`);
  }

  // Spot-check unchanged reference values at Mach 0
  assert.strictEqual(evalBilinear(thrustTable, 100, 0), 1.04);
  assert.strictEqual(evalBilinear(thrustTable, 110, 0), 1.122721);

  // 4. Linked throttle -> commanded Ne (N2) -> corrected FF -> N2 -> N1 -> thrust maps
  assert.strictEqual(parseNumber(turbine.use_commanded_ne_table, 'use_commanded_ne_table'), 1);
  assert.strictEqual(parseNumber(turbine.use_corrected_n2_from_ff_table, 'use_corrected_n2_from_ff_table'), 1);
  assert.strictEqual(parseNumber(turbine.use_n2_to_n1_table, 'use_n2_to_n1_table'), 1);

  const cmdM0 = parseMatrixTable(turbine.mach_0_corrected_commanded_ne_table, 'mach_0_corrected_commanded_ne_table');
  const cmdMHi = parseMatrixTable(turbine.mach_hi_corrected_commanded_ne_table, 'mach_hi_corrected_commanded_ne_table');
  assert.strictEqual(cmdM0.corner, 0, 'mach_0_corrected_commanded_ne_table corner Mach must be 0');
  assert.strictEqual(cmdMHi.corner, 0.9, 'mach_hi_corrected_commanded_ne_table corner Mach must be 0.9');
  assert.deepStrictEqual(cmdM0.colAxis, [1, 7.572]);
  assert.deepStrictEqual(cmdMHi.colAxis, [1, 7.572]);

  for (const [name, tbl] of [
    ['mach_0_corrected_commanded_ne_table', cmdM0],
    ['mach_hi_corrected_commanded_ne_table', cmdMHi],
  ]) {
    assertStrictlyIncreasing(tbl.colAxis, `${name} invPressureRatio axis`);
    assertStrictlyIncreasing(tbl.rowAxis, `${name} throttle axis`);
    assert.strictEqual(tbl.rowAxis[0], 0, `${name} throttle must start at 0`);
    assert.strictEqual(tbl.rowAxis[tbl.rowAxis.length - 1], 1, `${name} throttle must end at 1`);
    for (let c = 0; c < tbl.colAxis.length; c += 1) {
      assertStrictlyIncreasing(
        tbl.values.map((row) => row[c]),
        `${name} col ${tbl.colAxis[c]}`
      );
    }
    for (let r = 0; r < tbl.rowAxis.length; r += 1) {
      assertNonDecreasing(tbl.values[r], `${name} row throttle=${tbl.rowAxis[r]}`);
    }
  }

  const ffToN2 = parsePairTable(turbine.corrected_n2_from_ff_table, 'corrected_n2_from_ff_table');
  assert.ok(ffToN2.length <= 10, `corrected_n2_from_ff_table exceeds SDK 10-pair limit: ${ffToN2.length}`);
  assertStrictlyIncreasing(ffToN2.map((p) => p[0]), 'corrected_n2_from_ff_table FF');
  assertStrictlyIncreasing(ffToN2.map((p) => p[1]), 'corrected_n2_from_ff_table N2');
  assert.deepStrictEqual(ffToN2[0], [0, 0]);
  assert.deepStrictEqual(ffToN2[ffToN2.length - 1], [0.0865, 121]);

  const n2ToN1 = parseMatrixTable(turbine.n2_to_n1_table, 'n2_to_n1_table');
  assert.strictEqual(n2ToN1.corner, 0, 'n2_to_n1_table corner must be 0');
  assert.deepStrictEqual(n2ToN1.colAxis, [0, 0.9]);
  assertStrictlyIncreasing(n2ToN1.rowAxis, 'n2_to_n1_table N2 axis');
  for (let c = 0; c < n2ToN1.colAxis.length; c += 1) {
    assertStrictlyIncreasing(
      n2ToN1.values.map((row) => row[c]),
      `n2_to_n1_table col Mach=${n2ToN1.colAxis[c]}`
    );
  }

  function evalCommandedNe(throttle, mach, invPressureRatio) {
    const mFrac = Math.max(0, Math.min(1, (mach - cmdM0.corner) / (cmdMHi.corner - cmdM0.corner)));
    const ne0 = evalBilinear(cmdM0, throttle, invPressureRatio);
    const neHi = evalBilinear(cmdMHi, throttle, invPressureRatio);
    return lerp(ne0, neHi, mFrac);
  }

  const chainMachSamples = [0, 0.22, 0.3053, 0.5, 0.8586, 0.9];
  const invPSamples = [1, 2.5, 5.0, 7.572];
  const throttleSamples = [];
  for (let i = 0; i <= 20; i += 1) {
    throttleSamples.push(i / 20);
  }

  for (const mach of chainMachSamples) {
    for (const invP of invPSamples) {
      const cmdNeArr = [];
      const corrFfArr = [];
      const n2RoundTripArr = [];
      const n1Arr = [];
      const thrustArr = [];
      for (const throttle of throttleSamples) {
        const cmdNe = evalCommandedNe(throttle, mach, invP);
        const corrFf = evalPairInverse(ffToN2, cmdNe);
        const n2FromFf = evalPairLinear(ffToN2, corrFf);
        const n1 = evalBilinear(n2ToN1, n2FromFf, mach);
        const thrustMult = evalBilinear(thrustTable, n1, mach);
        cmdNeArr.push(cmdNe);
        corrFfArr.push(corrFf);
        n2RoundTripArr.push(n2FromFf);
        n1Arr.push(n1);
        thrustArr.push(thrustMult);
      }
      assertStrictlyIncreasing(cmdNeArr, `commanded Ne at M=${mach}, invP=${invP}`);
      assertNonDecreasing(corrFfArr, `linked corrected FF at M=${mach}, invP=${invP}`);
      assertNonDecreasing(n2RoundTripArr, `linked N2 at M=${mach}, invP=${invP}`);
      assertNonDecreasing(n1Arr, `linked N1 at M=${mach}, invP=${invP}`);
      assertNonDecreasing(thrustArr, `linked thrust multiplier at M=${mach}, invP=${invP}`);
    }
  }

  // Interior sea-level Mach 0 chain (throttle 0..0.93 stays strictly within all table domains)
  const slInteriorThrottles = [0, 0.2, 0.27, 0.35, 0.5, 0.685, 0.93];
  const slCorrFf = [];
  const slN1 = [];
  const slThrust = [];
  for (const throttle of slInteriorThrottles) {
    const cmdNe = evalCommandedNe(throttle, 0, 1);
    assert.ok(cmdNe >= 0 && cmdNe <= 121, `SL M=0 commanded Ne out of FF table range: ${cmdNe}`);
    const corrFf = evalPairInverse(ffToN2, cmdNe);
    const n2 = evalPairLinear(ffToN2, corrFf);
    assert.ok(Math.abs(n2 - cmdNe) <= 1e-9, `FF<->N2 round-trip mismatch at throttle=${throttle}`);
    const n1 = evalBilinear(n2ToN1, n2, 0);
    assert.ok(n1 >= 0 && n1 <= 110, `SL M=0 interior N1 out of thrust table range: ${n1}`);
    slCorrFf.push(corrFf);
    slN1.push(n1);
    slThrust.push(evalBilinear(thrustTable, n1, 0));
  }
  assertStrictlyIncreasing(slCorrFf, 'SL M=0 interior corrected FF');
  assertStrictlyIncreasing(slN1, 'SL M=0 interior N1');
  assertStrictlyIncreasing(slThrust, 'SL M=0 interior thrust multiplier');

  // 5. Preserve existing starter, spool, fuel scalar, thrust, and PID values
  const expectedGeneral = {
    engine_type: 1,
    fuel_flow_scalar: 0.633,
    min_throttle_limit: -0.48,
    starter_type: 2,
  };
  for (const [key, expected] of Object.entries(expectedGeneral)) {
    assert.strictEqual(parseNumber(general[key], `GENERALENGINEDATA.${key}`), expected);
  }

  const expectedTurbine = {
    static_thrust: 115540,
    rated_N2_rpm: 11292,
    ThrustSpecificFuelConsumption: 0.5,
    starter_N1_max_pct: 12,
    starter_N1_rate: 16,
    min_condition_lever_for_combustion: 0,
    min_n1_for_combustion: 4,
    min_n2_for_combustion: 10,
    min_n1_for_starter_cutoff: 16,
    min_n2_for_starter_cutoff: 63,
    min_n2_for_apu_bleed_air_cutoff: 52,
    bleed_air_on_n2_tc: 1,
    n1_normal_tc: 1,
    n1_start_max_rate: 2.3,
    n1_start_combustion_max_rate: 5.4,
    idle_fuel_flow: 1920,
    idle_high_fuel_flow: 2020,
    low_idle_n1: 20.5,
    low_idle_n2: 67.2,
    high_n1: 117.5,
    high_n2: 121.0,
    high_fuel_flow: 28000,
    min_n2_for_fuel_flow: 15,
    mach_influence_on_n1: 10,
    fuel_flow_max: 33000,
    fuel_flow_controller_p: 0.55,
    fuel_flow_controller_i: 0.01,
    fuel_flow_controller_d: 0.08,
    fuel_flow_controller_iboundary: 3.5,
    fuel_flow_controller_dboundary: 10.0,
  };
  for (const [key, expected] of Object.entries(expectedTurbine)) {
    assert.strictEqual(parseNumber(turbine[key], `TURBINEENGINEDATA.${key}`), expected);
  }

  assert.strictEqual(
    turbine.n2_from_bleed_air_psi_table,
    '0.0:0.0, 4.0:8.0, 10.0:18.0, 18.0:25.0',
    'n2_from_bleed_air_psi_table must be preserved'
  );
  const bleedTable = parsePairTable(turbine.n2_from_bleed_air_psi_table, 'n2_from_bleed_air_psi_table');
  assertStrictlyIncreasing(bleedTable.map((p) => p[0]), 'bleed air psi');
  assertStrictlyIncreasing(bleedTable.map((p) => p[1]), 'bleed air N2');

  assert.strictEqual(parseNumber(jet.thrust_scalar, 'JET_ENGINE.thrust_scalar'), 1.0);

  console.log('PASS: B77W 06B.2 GE90 engines.cfg offline regression checks succeeded.');
  console.log(
    `  fuel_flow_gain=${turbine.fuel_flow_gain}, fuel_flow_scalar=${general.fuel_flow_scalar}, ` +
    `n1_and_mach_on_thrust_table[N1=23, M=0.22]=${v23}, thrustRows=${thrustTable.rowAxis.length}, ` +
    `n2ToN1Rows=${n2ToN1.rowAxis.length}`
  );
}

run();
