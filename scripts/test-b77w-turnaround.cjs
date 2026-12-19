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
