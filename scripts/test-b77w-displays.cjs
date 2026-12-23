const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = 'all-in-one-pack/horizonsim-captainsim-b77w-ge90/html_ui/Pages/VCockpit/Instruments/Airliners/B77W/EICAS/Pages/';
const vars = {};
const nodes = new Map();
const types = {};
function querySelector(id) {
    if (!nodes.has(id)) nodes.set(id, {
        style: {}, children: [], setAttribute(k, v) { this[k] = v; },
        appendChild(node) { this.children.push(node); }
    });
    return nodes.get(id);
}
const context = vm.createContext({
    document: { querySelector, body: { style: {} } },
    SimVar: { GetSimVarValue: key => vars[key] ?? 0 },
    Airliners: { EICASTemplateElement: class { querySelector(id) { return querySelector(id); } } },
    customElements: { define: (id, type) => { types[id] = type; } }
});
for (const file of ['ECL/ECLDatabase', 'B777_LowerEICAS_ECL', 'CS777-300ER_LowerEICAS_GEAR']) {
    vm.runInContext(fs.readFileSync(root + file + '.js', 'utf8'), context);
}
const ecl = new types['b777-lower-eicas-ecl']();
const click = id => querySelector('#' + id).onmousedown({ button: 0 });
ecl.init();
vars['L:XMLVAR_SEAT_BELTS_ON'] = vars['BRAKE PARKING INDICATOR'] = 1;
ecl.update(0);
assert.equal(ecl.nextChecklistIsPending, false);
click('item0');
click('item2');
assert.equal(ecl.nextChecklistIsPending, true);
click('item0');
assert.equal(ecl.nextChecklistIsPending, false);
click('normal-menu');
click('menu-item1');
click('item-ovrd');
assert.equal(ecl.checklistItems[0].status, 'overridden');
click('chkl-ovrd');
assert.equal(ecl.nextChecklistIsPending, true);
click('chkl-reset');
assert.equal(ecl.nextChecklistIsPending, false);
ecl.selectChecklist(0);
assert.equal(ecl.checklistItems[2].status, 'checked');
click('item0');
click('normal');
assert.equal(ecl.normalChecklistSequence, 1);
for (let i = 2; i < 10; i++) {
    ecl.selectChecklist(i);
    if (i === 3) assert.equal(ecl.nextChecklistIsPending, false);
}
const gear = new types['b777-lower-eicas-gear']();
querySelector('#closed-labels').children = [{style:{}}, {style:{}}, {style:{}}];
gear.init();
for (const position of [100, 50, 0, NaN]) {
    vars['GEAR LEFT POSITION'] = position;
    gear.update(0);
    assert.equal(gear.stripes[1].style.visibility, position === 50 ? 'visible' : 'hidden');
    assert.equal(gear.gearDoorClosedText.children[1].style.visibility, [0,100].includes(position) ? 'visible' : 'hidden');
    assert.equal(gear.stripes[2].style.visibility, 'hidden');
}
console.log('PASS normal checklist selection, sensing, overrides, reset, completion and GEAR isolation');

for (const page of ['Engine', 'Stat']) {
    const path = root + 'B777_LowerEICAS_' + page;
    const js = fs.readFileSync(path + '.js', 'utf8');
    const html = fs.readFileSync(path + '.html', 'utf8');
    for (const [, id] of js.matchAll(/querySelector\(["']#([\w-]+)["']\)/g)) {
        assert.ok(html.includes('id="' + id + '"'), page + ' missing ' + id);
    }
    vm.runInContext(js, context);
}
const engine = new types['b777-lower-eicas-engine']();
engine.ffValues = [{}, {}];
engine.ffUnitLabel = {};
vars['ENG FUEL FLOW GPH:1'] = 1200;
vars['ENG FUEL FLOW GPH:2'] = NaN;
for (const [unit, density, expected] of [['KG', 3, '3.6'], ['LBS', 6.7, '8.0']]) {
    context.WTDataStore = { get: () => unit };
    vars['FUEL WEIGHT PER GALLON'] = density;
    engine.updateFuelFlow();
    assert.equal(engine.ffValues[0].textContent, expected);
    assert.equal(engine.ffValues[1].textContent, '---');
    assert.equal(engine.ffUnitLabel.textContent, unit === 'KG' ? 'KG/HR X1000' : 'LB/HR X1000');
}
const stat = new types['b777-lower-eicas-stat']();
stat.hydFlags = {};
function indication() {
    return { classList: { toggle(name, on) { this[name] = on; } } };
}
for (const side of 'LCR') {
    stat.hydFlags[side] = indication();
    stat['hydraulic' + side] = indication();
    stat['hydQty' + side] = indication();
}
Object.assign(vars, { 'SIM ON GROUND': 1, 'HYDRAULIC RESERVOIR PERCENT:1': 45,
    'HYDRAULIC RESERVOIR PERCENT:3': 60, 'HYDRAULIC RESERVOIR PERCENT:2': 125,
    'L:B777_HYD_PRESS_L': 2400, 'L:B777_HYD_PRESS_C': 3000, 'L:B777_HYD_PRESS_R': NaN });
stat.updateHydraulic(stat.readData());
const flags = () => Object.values(stat.hydFlags).map(el => el.textContent);
assert.deepEqual(flags(), ['LO', 'RF', 'OF']);
assert.equal(stat.hydraulicL.classList.Amber, true);
assert.equal(stat.hydraulicC.classList.Amber, false);
assert.equal(stat.hydraulicR.textContent, '--');
vars['SIM ON GROUND'] = 0;
stat.updateHydraulic(stat.readData());
assert.deepEqual(flags(), ['LO', '', '']);
console.log('PASS ENG fuel flow units, missing data and STAT hydraulic flags');
