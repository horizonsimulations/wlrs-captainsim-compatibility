class FMC_Fuel {
    static ShowPage(fmc) {
        fmc.clearDisplay();
        
        const updateView = () => {
            FMC_Fuel.ShowPage(fmc);
        };

        fmc.refreshPageCallback = () => {
            updateView();
        };

        SimVar.SetSimVarValue("L:FMC_UPDATE_CURRENT_PAGE", "number", 1);

        const storedUnits = WTDataStore.get("OPTIONS_UNITS", "KG");

        const refuelStartedByUser = SimVar.GetSimVarValue("L:B777_FUELING_STARTED", "Bool");
        const refuelingRate = HorizonSimFueling.getRate();
        //will always STORE in KG
        const grossWeightText = (SimVar.GetSimVarValue("TOTAL WEIGHT", storedUnits)).toFixed(0);

        const weightPerGallon = SimVar.GetSimVarValue("FUEL WEIGHT PER GALLON", storedUnits);
        const currentFuel = (SimVar.GetSimVarValue("FUEL TOTAL QUANTITY", "gallons") * weightPerGallon).toFixed(0); //kg
        const targetKg = SimVar.GetSimVarValue("L:B777_FUEL_REQUEST", "KG");
        const targetFuel = storedUnits === "LBS" ? targetKg / FMC_Fuel.kgPerPound : targetKg;
        const targetFuelText = fmc.hasFuelRequest ? `${targetFuel.toFixed(0)}{small}${storedUnits}` : "□□□□□□";

        const currentCG = SimVar.GetSimVarValue("CG PERCENT", "percent over 100");

            fmc.setTemplate([
                ["FUEL"],
                ["\xa0CURRENT", "REQUEST"],
                [`${currentFuel}{small}${storedUnits}`, targetFuelText],
                ["\xa0GROSS WT"],
                [`${grossWeightText}{small}${storedUnits}`],
                ["\xa0CG", "TANKS DETAIL"],
                [`${(currentCG* 100).toFixed(1).toString()}%`, "VIEW>"],
                ["", "OFP REQUEST"],
                ["", FMC_Fuel.ofpRequestText],
                ["", "REFUEL RATE"],
                ["", `${refuelingRate}>`],
                ["\xa0RETURN TO", "REFUEL"],
                ["<UTILS", refuelStartedByUser ? "STOP>" : "START>"],
            ]);
        
        const canEditRequest = () => {
            if (fmc.fuelRequestPending || SimVar.GetSimVarValue("L:B777_FUELING_STARTED", "Bool")) {
                fmc.showErrorMessage("FUEL REQUEST ACTIVE");
                return false;
            }
            return true;
        };

        fmc.onRightInput[0] = async () => {
            const value = (fmc.inOut || "").trim();
            if (!value || !canEditRequest()) return;
            if (!/^\d+(?:\.\d+)?$/.test(value)) {
                fmc.showErrorMessage("NOT ALLOWED");
                return;
            }

            fmc.fuelRequestPending = true;
            try {
                const kg = storedUnits === "LBS" ? Number(value) * FMC_Fuel.kgPerPound : Number(value);
                if (await setDesiredFuel(fmc, kg)) fmc.clearUserInput();
            } finally {
                fmc.fuelRequestPending = false;
            }
        };

        fmc.onRightInput[2] = () => {
			FMC_Fuel.ShowDetailPage(fmc);
        };

        fmc.onRightInput[3] = async () => {
            if (!canEditRequest()) return;
            fmc.fuelRequestPending = true;
            FMC_Fuel.ofpRequestText = "SENDING";
            try {
                await new Promise(resolve => setTimeout(resolve, fmc.getInsertDelay()));
                const plan = await getSimBriefPlan(fmc);
                if (!plan) return;

                const units = String(plan.units).trim().toUpperCase();
                const amount = Number(String(plan.blockFuel).trim());
                if (!["KG", "KGS", "LB", "LBS"].includes(units) || !Number.isFinite(amount) || amount <= 0) {
                    fmc.showErrorMessage("INVALID OFP FUEL");
                    return;
                }
                const kg = units.startsWith("LB") ? amount * FMC_Fuel.kgPerPound : amount;
                if (await setDesiredFuel(fmc, kg)) {
                    Coherent.call("PLAY_INSTRUMENT_SOUND", "uplink_chime");     //INOP
                }
            } catch (error) {
                fmc.showErrorMessage("OFP REQUEST FAILED");
            } finally {
                fmc.fuelRequestPending = false;
                FMC_Fuel.ofpRequestText = "SEND>";
            }
        };

        fmc.onRightInput[4] = () => {
            const index = WTDataStore.get("B777 REFUEL RATE INDEX", 0);
            WTDataStore.set("B777 REFUEL RATE INDEX", (index + 1) % 3);
        };

        fmc.onLeftInput[5] = () => {
            FMC_Utils.ShowPage1(fmc);
        };
        
        fmc.onRightInput[5] = () => {
            if (SimVar.GetSimVarValue("L:B777_FUELING_STARTED", "Bool")) {
                SimVar.SetSimVarValue("L:B777_FUELING_STARTED", "Bool", false);
            } else if (fmc.fuelRequestPending || !fmc.hasFuelRequest) {
                fmc.showErrorMessage("ENTER FUEL REQUEST");
            } else if (!HorizonSimFueling.airplaneCanFuel(HorizonSimFueling.getRate())) {
                fmc.showErrorMessage("FUELING NOT AVAILABLE");
            } else {
                SimVar.SetSimVarValue("L:B777_FUELING_STARTED", "Bool", true);
            }
        };
        
    }

    static ShowDetailPage(fmc) {
        fmc.clearDisplay();

        const updateView = () => {
            FMC_Fuel.ShowDetailPage(fmc);
        };

        fmc.refreshPageCallback = () => {
            updateView();
        };

        SimVar.SetSimVarValue("L:FMC_UPDATE_CURRENT_PAGE", "number", 1);

        const storedUnits = WTDataStore.get("OPTIONS_UNITS", "KG");

        const weightPerGallon = SimVar.GetSimVarValue("FUEL WEIGHT PER GALLON", storedUnits);

        const fuelTankCenterCurText = (SimVar.GetSimVarValue("FUEL TANK CENTER QUANTITY", "Gallons")*weightPerGallon).toFixed(0);
        const fuelTankLeftCurText = (SimVar.GetSimVarValue("FUEL TANK LEFT MAIN QUANTITY", "Gallons")*weightPerGallon).toFixed(0);
        const fuelTankRightCurText = (SimVar.GetSimVarValue("FUEL TANK RIGHT MAIN QUANTITY", "Gallons")*weightPerGallon).toFixed(0);


        fmc.setTemplate([
            ["FUEL TANKS DETAIL"],
            ["CENTER", ""],
            [`${fuelTankCenterCurText}{small}${storedUnits}`, ""],
            ["LEFT MAIN", ""],
            [`${fuelTankLeftCurText}{small}${storedUnits}`, ""],
            ["RIGHT MAIN", ""],
            [`${fuelTankRightCurText}{small}${storedUnits}`, ""],
            ["", ""],
            ["", ""],
            ["", ""],
            ["", ""],
            ["\xa0RETURN TO", ""],
            ["<FUEL PAGE", ""],
        ]);

        fmc.onLeftInput[5] = () => {
            FMC_Fuel.ShowPage(fmc);
        };

    }
}

async function setDesiredFuel(fmc, blockFuelKg) {
    const centerTankCapacity = 27290;
    const totalMainTanksCapacity = 2 * 10300;
    const kgPerGallon = SimVar.GetSimVarValue("FUEL WEIGHT PER GALLON", "KG");
    if (!Number.isFinite(kgPerGallon) || kgPerGallon <= 0 ||
        !Number.isFinite(blockFuelKg) || blockFuelKg < 0 || blockFuelKg > 145525 ||
        blockFuelKg > (totalMainTanksCapacity + centerTankCapacity) * kgPerGallon) {
        fmc.showErrorMessage("NOT ALLOWED");
        return false;
    }

    const gallons = blockFuelKg / kgPerGallon;
    const mainTankFill = Math.min(totalMainTanksCapacity, gallons);
    const centerTankFill = Math.min(centerTankCapacity, gallons - mainTankFill);
    fmc.hasFuelRequest = false;
    try {
        await SimVar.SetSimVarValue("L:B777_FUEL_TANK_LEFT_MAIN_QUANTITY_REQUEST", "Gallons", mainTankFill / 2);
        await SimVar.SetSimVarValue("L:B777_FUEL_TANK_RIGHT_MAIN_QUANTITY_REQUEST", "Gallons", mainTankFill / 2);
        await SimVar.SetSimVarValue("L:B777_FUEL_TANK_CENTER_QUANTITY_REQUEST", "Gallons", centerTankFill);
        await SimVar.SetSimVarValue("L:B777_FUEL_REQUEST", "KG", blockFuelKg);
    } catch (error) {
        fmc.showErrorMessage("FUEL REQUEST FAILED");
        return false;
    }
    fmc.hasFuelRequest = true;
    fmc.updateFuelVars();
    return true;
}

function userToKg(userInput) {
    const storedUnits = WTDataStore.get("OPTIONS_UNITS", "KG");
    if (storedUnits == "LBS") {
        return userInput/2.205;
    }
    return userInput;
}

function kgToUser(userInput) {
    const storedUnits = WTDataStore.get("OPTIONS_UNITS", "KG");
    if (storedUnits == "LBS") {
        return userInput*2.205;
    }
    return userInput;
}

FMC_Fuel.kgPerPound = 0.45359237;
FMC_Fuel.ofpRequestText = "SEND>";