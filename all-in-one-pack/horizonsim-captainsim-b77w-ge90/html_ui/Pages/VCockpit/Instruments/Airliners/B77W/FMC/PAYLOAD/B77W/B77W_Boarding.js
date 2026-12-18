class HorizonSimBoarding {
    constructor() {
        this.boardingState = "finished";
        this.timeBoarding = -200;
        this.timeCargoLoading = -300;
        const payloadConstruct = new PayloadConstructor();
        this.paxStations = payloadConstruct.paxStations;
        this.cargoStations = payloadConstruct.cargoStations;
    }

    async init() {
        await HorizonSimBoarding.setTargetPax(0);
        for (const station of Object.values(this.paxStations)) {
            await this.fillPaxStation(station, 0);
        }
        await this.loadPaxPayload();
        await this.loadCargoZero();
        await SimVar.SetSimVarValue("L:B777_CARGO_REQUEST", "KG", 0);
    }
    
    async fillPaxStation(station, paxToFill) {
        const pax = Math.min(paxToFill, station.seats);
        station.pax = pax;

        await SimVar.SetSimVarValue(`L:${station.simVar}`, "KG", parseInt(pax));
    }
    
    async fillCargoStation(station, loadToFill) {
        station.load = loadToFill;
        await SimVar.SetSimVarValue(`L:${station.simVar}`, "KG", parseInt(loadToFill));
    }
    
    static async distributeTarget(stations, field, requested, capacity) {
        // Round cumulative shares so every passenger and kilogram is assigned exactly once.
        let cumulative = 0;
        let assigned = 0;
        for (const station of stations) {
            cumulative += station[field];
            const target = Math.round(requested * cumulative / capacity);
            await SimVar.SetSimVarValue(`L:${station.simVar}_REQUEST`, "KG", target - assigned);
            assigned = target;
        }
    }

    static async setTargetPax(numberOfPax) {
        const pax = Number(numberOfPax);
        if (!Number.isInteger(pax) || pax < 0 || pax > MAX_SEAT_AVAILABLE) return;
        await this.distributeTarget(Object.values(paxStations).reverse(), "seats", pax, MAX_SEAT_AVAILABLE);
        //await fillStation(paxStations["rearEconomy"], 1, paxRemaining);
    }

    static async setTargetCargo(cargo) {
        // The FMC defines hold limits separately from the initial station loads.
        const maxLoadInCargoHold = B77W_CARGO_CAPACITY; // from flight_model.cfg in kg
        const kg = Math.round(cargo);
        if (!Number.isFinite(kg) || kg < 0 || kg > maxLoadInCargoHold) return;
        await this.distributeTarget(Object.values(cargoStations), "weight", kg, maxLoadInCargoHold);  //try not to use this last
        await SimVar.SetSimVarValue("L:B777_CARGO_REQUEST", "KG", kg);
    }

    async loadPaxPayload() {
        const weight = getBoardingPaxWeight();
        for (const paxStation of Object.values(this.paxStations)) {
            await SimVar.SetSimVarValue(`PAYLOAD STATION WEIGHT:${paxStation.stationIndex}`, "KG", paxStation.pax * weight);
        }
    }

    async loadCargoPayload() {
        for (const loadStation of Object.values(this.cargoStations)) {
            await SimVar.SetSimVarValue(`PAYLOAD STATION WEIGHT:${loadStation.stationIndex}`, "KG", loadStation.load);
        }
    }

    async loadCargoZero() {
        for (const station of Object.values(this.cargoStations)) {
            await SimVar.SetSimVarValue(`PAYLOAD STATION WEIGHT:${station.stationIndex}`, "KG", 0);
            await SimVar.SetSimVarValue(`L:${station.simVar}_REQUEST`, "KG", 0);
            await SimVar.SetSimVarValue(`L:${station.simVar}`, "KG", 0);
        }
    }
    
    async update(_deltaTime) {
        this.timeBoarding += _deltaTime;
        this.timeCargoLoading += _deltaTime;

        const boardingStartedByUser = SimVar.GetSimVarValue("L:B777_BOARDING_STARTED", "Bool");
        
        if (!boardingStartedByUser) return;
        const boardingRate = ["REAL", "FAST", "INSTANT"][WTDataStore.get("B777 BOARDING RATE INDEX", 0)] || "REAL";
        if (boardingRate === "INSTANT" ? !SimVar.GetSimVarValue("SIM ON GROUND", "Bool") : !HorizonSimBoarding.airplaneCanBoard()) {
            return;
        }

        const isFilled = station => SimVar.GetSimVarValue(`L:${station.simVar}`, "KG")
            === SimVar.GetSimVarValue(`L:${station.simVar}_REQUEST`, "KG");
        if (Object.values(this.paxStations).every(isFilled) && Object.values(this.cargoStations).every(isFilled)) {
            // Finish boarding
            this.boardingState = "finished";
            await this.loadPaxPayload();
            await SimVar.SetSimVarValue("L:B777_BOARDING_STARTED", "Bool", false);
            return;
        }
        this.boardingState = "boarding";

        if (boardingRate == "INSTANT") {
            // Instant
            for (const paxStation of Object.values(this.paxStations)) {
                const stationCurrentPaxTarget = SimVar.GetSimVarValue(`L:${paxStation.simVar}_REQUEST`, "KG");
                await this.fillPaxStation(paxStation, stationCurrentPaxTarget);
            }
            for (const loadStation of Object.values(this.cargoStations)) {
                const stationCurrentLoadTarget = SimVar.GetSimVarValue(`L:${loadStation.simVar}_REQUEST`, "KG");
                await this.fillCargoStation(loadStation, stationCurrentLoadTarget);
            }
            await this.loadPaxPayload();
            await this.loadCargoPayload();
            return;
        }

        let msDelayBoarding = 60;
        let msDelayCargo = 140;

        if (boardingRate == "REAL") {
            msDelayBoarding = 4000;
            msDelayCargo = 6000;
        }

        if (this.timeBoarding > msDelayBoarding) {
            this.timeBoarding = 0;

            // Stations logic:
            for (const paxStation of Object.values(this.paxStations).reverse()) {
                const stationCurrentPax = SimVar.GetSimVarValue(`L:${paxStation.simVar}`, "KG");
                const stationCurrentPaxTarget = SimVar.GetSimVarValue(`L:${paxStation.simVar}_REQUEST`, "KG");

                if (stationCurrentPax === stationCurrentPaxTarget) continue;
                await this.fillPaxStation(paxStation, stationCurrentPax + Math.sign(stationCurrentPaxTarget - stationCurrentPax));
                break;
            }
            await this.loadPaxPayload();
        }

        if (this.timeCargoLoading > msDelayCargo) {
            this.timeCargoLoading = 0;

            // Stations logic:
            for (const station of Object.values(this.cargoStations)) {
                const current = SimVar.GetSimVarValue(`L:${station.simVar}`, "KG");
                const target = SimVar.GetSimVarValue(`L:${station.simVar}_REQUEST`, "KG");
                if (current === target) continue;
                await this.fillCargoStation(station, current + Math.max(-40, Math.min(40, target - current)));
                break;
            }
            await this.loadCargoPayload();
        }
    }

    static airplaneCanBoard() {
        const gs = SimVar.GetSimVarValue("GPS GROUND SPEED", "knots");
        const isOnGround = SimVar.GetSimVarValue("SIM ON GROUND", "Bool");
        const eng1Running = SimVar.GetSimVarValue("ENG COMBUSTION:1", "Bool");
        const eng2Running = SimVar.GetSimVarValue("ENG COMBUSTION:2", "Bool");

        return !(gs > 0.1 || eng1Running || eng2Running || !isOnGround);
    }
}

//teevee replacement
function payloadUserToKg(userInput) {
    const storedUnits = WTDataStore.get("OPTIONS_UNITS", "KG");
    if (storedUnits == "LBS") {
        return userInput * B77W_KG_PER_LB;
    }
    return userInput;
}

function payloadKgToUser(userInput) {
    const storedUnits = WTDataStore.get("OPTIONS_UNITS", "KG");
    if (storedUnits == "LBS") {
        return userInput / B77W_KG_PER_LB;
    }
    return userInput;
}