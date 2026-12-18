class FMC_Payload {
    static ShowPage(fmc) {
        fmc.clearDisplay();

        const updateView = () => {
            FMC_Payload.ShowPage(fmc);
        };

        fmc.refreshPageCallback = () => {
            updateView();
        };

        SimVar.SetSimVarValue("L:FMC_UPDATE_CURRENT_PAGE", "number", 1);

        const storedUnits = WTDataStore.get("OPTIONS_UNITS", "KG");

        const boardingStartedByUser = SimVar.GetSimVarValue("L:B777_BOARDING_STARTED", "Bool");
        const loadButton = boardingStartedByUser ? "STOP>" : "START>";

        const boardingRateIndex = WTDataStore.get("B777 BOARDING RATE INDEX", 0);
        let boardingRate;

        switch (boardingRateIndex) {
            case 0:
                boardingRate = "REAL";
                break;
            case 1:
                boardingRate = "FAST";
                break;
            case 2:
                boardingRate = "INSTANT";
                break;
            default:
                boardingRate = "TEST";
        }
       
        //all weight are stored in tons, convert to lbs on display only
        const maxCargo = B77W_CARGO_CAPACITY;  //kgs calibrate later
        SimVar.SetSimVarValue("L:B777_MAX_CARGO", "Number", maxCargo);

        const requestCargo = SimVar.GetSimVarValue("L:B777_CARGO_REQUEST", "KG");
        const requestCargoText = requestCargo === 0 ? "□□□□□□" : `${(payloadKgToUser(requestCargo)).toFixed(0)}{small}${storedUnits}`;
        
        const cargoKg = getTotalCargo();
        const payloadKg = getTotalPayload(cargoKg);
        const currentTotalCargo = payloadKgToUser(cargoKg);
        const currentTotalPayload = payloadKgToUser(payloadKg);
        const currentZFW = payloadKgToUser(getZfw(payloadKg));
        const currentCG = SimVar.GetSimVarValue("CG PERCENT", "percent");
        
        const maxPax = MAX_SEAT_AVAILABLE; //modify depends
        const paxTarget = this.getPaxTarget();
        const currentPax = this.getCurrentPax();

        const selectedPaxText = paxTarget === 0 ? `□□□/{small}${maxPax}` : `${paxTarget}/{small}${maxPax}`;
    
        fmc.setTemplate([
            ["PAYLOAD"],
            ["\xa0ACT CARGO", "SEL CARGO"],
            [`${(currentTotalCargo).toFixed(0)}{small}${storedUnits}`, requestCargoText],
            ["\xa0PAX BOARDED", "SEL PAX"],
            [`${currentPax}/{small}${paxTarget}`, selectedPaxText],
            ["\xa0TOTAL PAYLOAD", "DETAILS"],
            [`${currentTotalPayload.toFixed(0)}{small}${storedUnits}`, "SHOW>"],
            ["\xa0ZFW", "OFP REQUEST"],
            [`${currentZFW.toFixed(0)}{small}${storedUnits}`, FMC_Payload.ofpRequestText],
            ["\xa0ACT CG", "BOARDING RATE"],
            [`${currentCG.toFixed(1)}%`, `${boardingRate}>`],
            ["\xa0RETURN TO", "BOARDING"],
            ["<UTILS", loadButton],
        ]);
        
        fmc.onRightInput[0] = () => {
            let value = fmc.inOut;
            if (value) {
                value = Number(value);

                /*if (userToKg(value) < 44) {
                    value = Math.round(value * 1000);
                }*/

                if (value >= 0 && Math.round(payloadUserToKg(value)) <= maxCargo) {
                    HorizonSimBoarding.setTargetCargo(payloadUserToKg(value));
                    fmc.clearUserInput();
                } else fmc.showErrorMessage("NOT ALLOWED");
            }
        };
        
        fmc.onRightInput[1] = () => {
            let value = fmc.inOut;
            if (value) {
                if (Number.isInteger(Number(value)) && value >= 0 && value <= maxPax) {
                    HorizonSimBoarding.setTargetPax(value);
                    fmc.clearUserInput();
                } else fmc.showErrorMessage("NOT ALLOWED");
            }
        };
        
        fmc.onRightInput[2] = () => {
            FMC_Payload.ShowDetailsPage1(fmc);
        };
        
        fmc.onRightInput[3] = async () => {
            if (FMC_Payload.ofpRequestText === "SENDING") return;
            FMC_Payload.ofpRequestText = "SENDING";
            try {
                await new Promise(resolve => setTimeout(resolve, fmc.getInsertDelay()));
                const plan = await getSimBriefPlan(fmc);
                if (!plan) return;
                if (plan.aircraftBaseType !== "B77W") {
                    fmc.showErrorMessage("WRONG AIRCRAFT TYPE");
                    return;
                }
                const units = String(plan.units).trim().toUpperCase();
                const cargo = parseFloat(plan.cargoLoad);
                const pax = parseFloat(plan.paxCount);
                if (!["KGS", "KG", "LBS", "LB"].includes(units) || !Number.isFinite(cargo) ||
                    cargo < 0 || !Number.isInteger(pax) || pax < 0) {
                    fmc.showErrorMessage("INVALID OFP PAYLOAD");
                    return;
                }

                const cargoKg = units.startsWith("LB") ? cargo * B77W_KG_PER_LB : cargo;
                if (Math.round(cargoKg) > maxCargo || pax > maxPax) {
                    fmc.showErrorMessage("USE CUSTOM SB AIRFRAME");
                    return;
                }
                await HorizonSimBoarding.setTargetCargo(Math.round(cargoKg));
                await HorizonSimBoarding.setTargetPax(pax);
                Coherent.call("PLAY_INSTRUMENT_SOUND", "Chime");        //inop
            } finally {
                FMC_Payload.ofpRequestText = "SEND>";
            }
            
        };
        
        fmc.onRightInput[4] = () => {
			WTDataStore.set("B777 BOARDING RATE INDEX", parseInt((boardingRateIndex + 1) % 3));
        };

        fmc.onRightInput[5] = () => {
            if (SimVar.GetSimVarValue("L:B777_BOARDING_STARTED", "Bool")) {
                SimVar.SetSimVarValue("L:B777_BOARDING_STARTED", "Bool", false);
                return;
            }
            const requestedKg = this.getPaxTarget() * getBoardingPaxWeight()
                + SimVar.GetSimVarValue("L:B777_CARGO_REQUEST", "KG");
            if (getZfw(requestedKg) > B77W_MZFW_KG) {
                fmc.showErrorMessage("MAX ZFW EXCEEDED");
            } else if (boardingRate === "INSTANT" ? !SimVar.GetSimVarValue("SIM ON GROUND", "Bool") : !HorizonSimBoarding.airplaneCanBoard()) {
                fmc.showErrorMessage("BOARDING NOT AVAILABLE");
            } else SimVar.SetSimVarValue("L:B777_BOARDING_STARTED", "Bool", true);
        };
        
        fmc.onLeftInput[5] = () => {
            FMC_Utils.ShowPage1(fmc);
        };
    }

    static ShowDetailsPage1(fmc) {
    
        fmc.clearDisplay();

        const updateView = () => {
            FMC_Payload.ShowDetailsPage1(fmc);
        };

        fmc.refreshPageCallback = () => {
            updateView();
        };

        SimVar.SetSimVarValue("L:FMC_UPDATE_CURRENT_PAGE", "number", 1);

        const paxTarget = this.getPaxTarget();
        const currentPax = this.getCurrentPax();

        fmc.setTemplate([
            ["PAX DETAILS", "1", "3"],
            [`\xa0${paxStations.businessClass.name}`, ""],
            [this.buildStationValue(paxStations.businessClass), ""],
            [`\xa0${paxStations.premiumEconomy.name}`, ""],
            [this.buildStationValue(paxStations.premiumEconomy), ""],
            [`\xa0${paxStations.forwardEconomy.name}`, ""],
            [this.buildStationValue(paxStations.forwardEconomy), ""],
            [`\xa0${paxStations.rearEconomy.name}`, ""],
            [this.buildStationValue(paxStations.rearEconomy), ""],
            ["", ""],
            ["", ""],
            ["\xa0RETURN TO", "PAX BOARDED"],
            ["<PAYLOAD", `${currentPax}/{small}${paxTarget}`],
        ]);

        fmc.onLeftInput[5] = () => {
            FMC_Payload.ShowPage(fmc);
        };

        fmc.onNextPage = () => {
            FMC_Payload.ShowDetailsPage2(fmc);
        }
    }

    static ShowDetailsPage2(fmc) {
    
        fmc.clearDisplay();

        const updateView = () => {
            FMC_Payload.ShowDetailsPage2(fmc);
        };

        fmc.refreshPageCallback = () => {
            updateView();
        };

        SimVar.SetSimVarValue("L:FMC_UPDATE_CURRENT_PAGE", "number", 1);

        const storedUnits = WTDataStore.get("OPTIONS_UNITS", "KG");

        const currentTotalCargo = payloadKgToUser(getTotalCargo());

        const requestCargo = SimVar.GetSimVarValue("L:B777_CARGO_REQUEST", "KG");
        const requestCargoText = requestCargo === 0 ? "□□□□□□" : `${(payloadKgToUser(requestCargo)).toFixed(0)}{small}${storedUnits}`;
        
        fmc.setTemplate([
            ["CARGO DETAILS", "2", "3"],
            [`\xa0${cargoStations.fwdBag.name}`, ""],
            [`${this.buildStationValue(cargoStations.fwdBag)}{small}${storedUnits}`, ""],
            [`\xa0${cargoStations.aftBag.name}`, ""],
            [`${this.buildStationValue(cargoStations.aftBag)}{small}${storedUnits}`, ""],
            [`\xa0${cargoStations.bulkBag.name}`, ""],
            [`${this.buildStationValue(cargoStations.bulkBag)}{small}${storedUnits}`, ""],
            ["", ""],
            ["", ""],
            ["", ""],
            ["", ""],
            ["\xa0RETURN TO", "CARGO LOADED"],
            ["<PAYLOAD", `${currentTotalCargo.toFixed(0)}/{small}${requestCargoText}`],
        ]);

        fmc.onLeftInput[5] = () => {
            FMC_Payload.ShowPage(fmc);
        };

        fmc.onPrevPage = () => {
            FMC_Payload.ShowDetailsPage1(fmc);
        }

        fmc.onNextPage = () => {
            FMC_Payload.ShowDetailsPage3(fmc);
        }
    }

    static ShowDetailsPage3(fmc) {
    
        fmc.clearDisplay();

        const updateView = () => {
            FMC_Payload.ShowDetailsPage3(fmc);
        };

        fmc.refreshPageCallback = () => {
            updateView();
        };

        SimVar.SetSimVarValue("L:FMC_UPDATE_CURRENT_PAGE", "number", 1);

        const storedUnits = WTDataStore.get("OPTIONS_UNITS", "KG");
        const PAX_WEIGHT = payloadKgToUser(getBoardingPaxWeight()).toFixed(1);  //kg
        const BAG_WEIGHT = payloadKgToUser(WTDataStore.get("PAYLOAD BAG WEIGHT", 22)).toFixed(1);  //kg
        
        fmc.setTemplate([
            ["WEIGHT CUSTOMIZATION", "3", "3"],
            ["PAX WEIGHT", ""],
            [`${PAX_WEIGHT}{small}${storedUnits}`, ""],
            ["LUGGAGE WEIGHT", ""],
            [`${BAG_WEIGHT}{small}${storedUnits}`, ""],
            ["", ""],
            ["", ""],
            ["", ""],
            ["", ""],
            ["", ""],
            ["", ""],
            ["\xa0RETURN TO"],
            ["<PAYLOAD"],
        ]);

        fmc.onLeftInput[0] = () => {
            let value = fmc.inOut;
            if (value) {
                value = payloadUserToKg(Number(value));
                if (value >= 60 && value <= 100) {
                    WTDataStore.set("PAYLOAD PAX WEIGHT", value);
                    fmc.clearUserInput();
                } else fmc.showErrorMessage("NOT ALLOWED");
            }
        };

        fmc.onLeftInput[1] = () => {
            let value = fmc.inOut;
            if (value) {
                value = payloadUserToKg(Number(value));
                if (value >= 0 && value <= 28) {
                    WTDataStore.set("PAYLOAD BAG WEIGHT", value);
                    fmc.clearUserInput();
                } else fmc.showErrorMessage("NOT ALLOWED");
            }
        };

        fmc.onLeftInput[5] = () => {
            FMC_Payload.ShowPage(fmc);
        };

        fmc.onPrevPage = () => {
            FMC_Payload.ShowDetailsPage2(fmc);
        }
    }
    
    static buildStationValue(station) {
        const targetStation = SimVar.GetSimVarValue(`L:${station.simVar}_REQUEST`, "KG");
        const currentStation = SimVar.GetSimVarValue(`L:${station.simVar}`, "KG");

        if (station.seats) return currentStation + "/{small}" + targetStation;
        return `${payloadKgToUser(currentStation).toFixed(0)}/{small}${payloadKgToUser(targetStation).toFixed(0)}`;
    }

    static getPaxTarget() {
        return Object.values(paxStations)
            .map((station) => SimVar.GetSimVarValue(`L:${station.simVar}_REQUEST`, "Number"))
            .reduce((acc, cur) => acc + cur);
    }

    static getCurrentPax() {
        return Object.values(paxStations)
            .map((station) => SimVar.GetSimVarValue(`L:${station.simVar}`, "Number"))
            .reduce((acc, cur) => acc + cur);
    }
}

FMC_Payload.ofpRequestText = "SEND>";