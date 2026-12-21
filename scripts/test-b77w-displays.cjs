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
