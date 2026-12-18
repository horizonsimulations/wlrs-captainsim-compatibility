class HorizonSimBase {
    constructor() {
        this.adiru = new HorizonSimADIRU();
        this.jettison = new HorizonSimJettison();   //mostly inop until CS add knob anim
        this.HorizonSimBoarding = new HorizonSimBoarding();
        this.HorizonSimFueling = new HorizonSimFueling();
        this.animHandler = new teeveeAnimHanlder();
    }
    init() {
        this.hydraulicElapsed = 200;
        this.lastHydFlaps = undefined;
        this.adiru.init();
        this.jettison.init();
        this.HorizonSimBoarding.init();
        this.HorizonSimFueling.init();
        this.animHandler.init();
        SimVar.SetSimVarValue("L:ELAPSED_TIME_ENGINE", "number", 0);
    }
    update(_deltaTime) {
        // alternatively may be able to use this.isElectricityAvailable() SimVar.GetSimVarValue("CIRCUIT GENERAL PANEL ON", "Bool") to get electricity status
        this.adiru.update(SimVar.GetSimVarValue("CIRCUIT ON:9", "Bool"), _deltaTime);
        this.hydraulicElapsed += Math.max(0, _deltaTime || 0);
        if (this.hydraulicElapsed >= 200) {
            this.hydraulicElapsed %= 200;
            this.updateHydraulics();
        }
        this.jettison.update();
        this.HorizonSimFueling.update(_deltaTime);
        this.HorizonSimBoarding.update(_deltaTime);
        this.animHandler.update();
    }
    updateHydraulics() {
        // Legacy MSFS pump order: engine L/R, electric C1/C2, electric demand L/R.
        const read = (name, unit = "Bool") => SimVar.GetSimVarValue(name, unit);
        const set = (name, value, unit = "Number") => SimVar.SetSimVarValue("L:B777_HYD_" + name, unit, value);
        const normal = 2600;
        const selected = id => !!read("HYDRAULIC SWITCH:" + id);
        const mode = name => read("L:XMLVAR_HYDRAULICS_" + name, "Number");
        const pressure = id => Math.max(0, read("HYDRAULIC PRESSURE:" + id, "psi") || 0);
        const electricCircuits = { 3: 89, 4: 90, 5: 91, 6: 92 };
        const electric = id => selected(id) && read("CIRCUIT ON:" + electricCircuits[id]) ? pressure(id) : 0;
        const external = id => read("EXTERNAL POWER AVAILABLE:" + id) && read("EXTERNAL POWER ON:" + id);
        const generator = id => read("GENERAL ENG MASTER ALTERNATOR:" + id) &&
            read("GENERAL ENG COMBUSTION:" + id) && read("ELECTRICAL GENALT BUS VOLTAGE:" + id, "volts") >= 26;
        const ground = read("SIM ON GROUND");
        const engL = generator(1);
        const engR = generator(2);
        const apu = read("APU GENERATOR ACTIVE:1") && read("APU GENERATOR SWITCH:1") &&
            read("ELECTRICAL GENALT BUS VOLTAGE:3", "volts") >= 26;
        const priExt = external(1);
        const secExt = external(2);
        const gearDown = read("GEAR HANDLE POSITION");
        const gearMoving = ["LEFT", "RIGHT", "CENTER"].some(side => {
            const position = read("GEAR " + side + " POSITION", "percent");
            return position > 0 && position < 100;
        });
        const flaps = read("TRAILING EDGE FLAPS LEFT PERCENT", "percent");
        const flapsMoving = this.lastHydFlaps !== undefined && this.lastHydFlaps !== flaps;
        this.lastHydFlaps = flaps;
        // Approximate takeoff and landing demand from configuration and thrust.
        const takeoff = ground && Math.max(read("TURB ENG N1:1", "percent"), read("TURB ENG N1:2", "percent")) >= 70;
        const highDemand = takeoff || gearMoving || (!ground && (gearDown || flaps > 0));

        // 0 standby/load shed, 1 producing pressure, 2 commanded low, 3 selected off.
        const pump = (name, enabled, command, psi) => {
            const state = !enabled ? 3 : !command ? 0 : psi >= normal ? 1 : 2;
            set(name, state);
        };
        const sideSystem = (side, id, selector) => {
            const primary = selected(id) && read("TURB ENG N2:" + id, "percent") > 0 ? pressure(id) : 0;
            const auto = highDemand || primary < normal || (ground && side === "R");
            const command = selector === 2 || (selector === 1 && auto);
            set("DEMAND_" + id, Number(command), "Bool");
            const demand = command ? electric(id + 4) : 0;
            pump("PRI_" + id, selected(id), true, primary);
            pump("DEM_" + id, selector !== 0, command, demand);
            set("PRESS_" + side, Math.max(primary, demand), "psi");
            return demand >= normal;
        };
        const leftRunning = sideSystem("L", 1, mode("DEMAND_LEFT"));
        const rightRunning = sideSystem("R", 2, mode("DEMAND_RIGHT"));

        // FCOM 13.20.2. Keep the C2 switch selected while its electrical feed is shed.
        const c1 = electric(3);
        const singleGroundSource = !engL && !engR && (priExt || secExt || apu) && !(priExt && (secExt || apu));
        const sources = [engL, engR, apu].filter(Boolean).length;
        const loaded = sources === 1 && read("ELECTRICAL GENALT LOAD:" + (engL ? 1 : engR ? 2 : 3), "percent") >= 100;
        const shed = selected(3) && selected(4) && (ground ? singleGroundSource :
            leftRunning && rightRunning && c1 >= normal && loaded);
        set("SHED_C2", Number(shed), "Bool");
        const c2 = shed ? 0 : electric(4);
        pump("PRI_3", selected(3), true, c1);
        pump("PRI_4", selected(4), !shed, c2);

        // The legacy SDK has no air-driven pump. Model its output for the instruments.
        const air1 = mode("C1");
        const air2 = mode("C2");
        const needAir = highDemand || flapsMoving || Math.max(c1, c2) < normal;
        const run1 = air1 === 2 || (air1 === 1 && air2 !== 2 && needAir);
        const run2 = !run1 && (air2 === 2 || (air2 === 1 && needAir));
        const bleed = [1, 2].some(id => read("BLEED AIR ENGINE:" + id) &&
            read("TURB ENG BLEED AIR:" + id, "psi") > 0) ||
            (read("BLEED AIR APU") && read("APU PCT RPM", "percent") >= 95);
        const quantity = read("HYDRAULIC RESERVOIR PERCENT:3", "percent over 100");
        // Quantity is a service level, not a pressure multiplier.
        const airPressure = bleed && (run1 || run2) && quantity > 0 ? 3000 : 0;
        pump("DEM_3", air1 !== 0, run1, airPressure);
        pump("DEM_4", air2 !== 0, run2, airPressure);
        set("PRESS_C", Math.max(c1, c2, airPressure), "psi");
    }
}
