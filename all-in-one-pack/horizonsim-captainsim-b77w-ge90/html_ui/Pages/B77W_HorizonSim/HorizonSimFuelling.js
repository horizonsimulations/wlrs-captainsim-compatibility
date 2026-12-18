const CENTER_MODIFIER = 3;

class HorizonSimFueling {
    init() {
        SimVar.SetSimVarValue("L:B777_FUELING_STARTED", "Bool", false);
        SimVar.SetSimVarValue("L:FUEL_TEMP", "Celsius", 20);
        this.timeRefueling = 0;
    }

    constructor() {}

    defuelTank() {
        return -29;
    }

    refuelTank() {
        return 29;
    }

    update(_deltaTime) {
        if (!SimVar.GetSimVarValue("L:B777_FUELING_STARTED", "Bool")) {
            this.timeRefueling = 0;
            return;
        }

        const refuelingRate = HorizonSimFueling.getRate();
        if (!HorizonSimFueling.airplaneCanFuel(refuelingRate)) {
            this.timeRefueling = 0;
            SimVar.SetSimVarValue("L:B777_FUELING_STARTED", "Bool", false);
            return;
        }

        /* Fuel current sim vars */
        let main1Current = SimVar.GetSimVarValue("FUEL TANK LEFT MAIN QUANTITY", "Gallons");
        let main2Current = SimVar.GetSimVarValue("FUEL TANK RIGHT MAIN QUANTITY", "Gallons");
        let centerCurrent = SimVar.GetSimVarValue("FUEL TANK CENTER QUANTITY", "Gallons");

        /* Fuel target sim vars */
        const main1Target = SimVar.GetSimVarValue("L:B777_FUEL_TANK_LEFT_MAIN_QUANTITY_REQUEST", "Gallons");
        const main2Target = SimVar.GetSimVarValue("L:B777_FUEL_TANK_RIGHT_MAIN_QUANTITY_REQUEST", "Gallons");
        const centerTarget = SimVar.GetSimVarValue("L:B777_FUEL_TANK_CENTER_QUANTITY_REQUEST", "Gallons");

        if (refuelingRate == "INSTANT") {
            SimVar.SetSimVarValue("FUEL TANK LEFT MAIN QUANTITY", "Gallons", main1Target);
            SimVar.SetSimVarValue("FUEL TANK RIGHT MAIN QUANTITY", "Gallons", main2Target);
            SimVar.SetSimVarValue("FUEL TANK CENTER QUANTITY", "Gallons", centerTarget);
            SimVar.SetSimVarValue("L:B777_FUELING_STARTED", "Bool", false);
            return;
        }
        
        this.timeRefueling += _deltaTime;

        // The configured REAL interval is two seconds.
        let msDelayRefueling = 2000;    //update (refuel) every second
        if (refuelingRate == "FAST") {
            msDelayRefueling = 200;
        }
        
        //DEFUELING (order is MAIN WING TANKS, CENTER)
        // Drain the center first, reversing the fill sequence.
        /* Center */
        if (this.timeRefueling >= msDelayRefueling) {
            this.timeRefueling %= msDelayRefueling;

            if (centerCurrent > centerTarget) {
                centerCurrent += this.defuelTank();
                if (centerCurrent < centerTarget) {
                    centerCurrent = centerTarget;
                }
                SimVar.SetSimVarValue("FUEL TANK CENTER QUANTITY", "Gallons", centerCurrent);
                if (centerCurrent != centerTarget) {
                    return;
                }
            }
            /* Main 1 and 2*/
            if (main1Current > main1Target || main2Current > main2Target) {
                if (main1Current > main1Target) {
                    main1Current = Math.max(main1Current + this.defuelTank(), main1Target);
                }
                if (main2Current > main2Target) {
                    main2Current = Math.max(main2Current + this.defuelTank(), main2Target);
                }
                SimVar.SetSimVarValue("FUEL TANK LEFT MAIN QUANTITY", "Gallons", main1Current);
                SimVar.SetSimVarValue("FUEL TANK RIGHT MAIN QUANTITY", "Gallons", main2Current);
                if (main1Current > main1Target || main2Current > main2Target) {
                    return;
                }
            }

            // REFUELING (order is MAIN WING TANKS, CENTER)
            /* Main 1 and 2 */
            if (main1Current < main1Target || main2Current < main2Target) {
                main1Current += this.refuelTank();
                main2Current += this.refuelTank();
                if (main1Current > main1Target) {
                    main1Current = main1Target;
                }
                if (main2Current > main2Target) {
                    main2Current = main2Target;
                }
                SimVar.SetSimVarValue("FUEL TANK LEFT MAIN QUANTITY", "Gallons", main1Current);
                SimVar.SetSimVarValue("FUEL TANK RIGHT MAIN QUANTITY", "Gallons", main2Current);
                if (main1Current != main1Target || main2Current != main2Target) {
                    return;
                }
            }
            /* Center */
            if (centerCurrent < centerTarget) {
                centerCurrent += this.refuelTank();
                if (centerCurrent > centerTarget) {
                    centerCurrent = centerTarget;
                }
                SimVar.SetSimVarValue("FUEL TANK CENTER QUANTITY", "Gallons", centerCurrent);
                if (centerCurrent != centerTarget) {
                    return;
                }
            }
            // Done fueling
            this.timeRefueling = 0;
            SimVar.SetSimVarValue("L:B777_FUELING_STARTED", "Bool", false);
        }
        

    }

    static getRate() {
        return ["REAL", "FAST", "INSTANT"][WTDataStore.get("B777 REFUEL RATE INDEX", 0)] || "REAL";
    }

    static airplaneCanFuel(rate) {
        const gs = SimVar.GetSimVarValue("GPS GROUND SPEED", "knots");
        const isOnGround = SimVar.GetSimVarValue("SIM ON GROUND", "Bool");
        const eng1Running = SimVar.GetSimVarValue("ENG COMBUSTION:1", "Bool");
        const eng2Running = SimVar.GetSimVarValue("ENG COMBUSTION:2", "Bool");

        return isOnGround && (rate === "INSTANT" || (gs <= 0.1 && !eng1Running && !eng2Running));
    }
}