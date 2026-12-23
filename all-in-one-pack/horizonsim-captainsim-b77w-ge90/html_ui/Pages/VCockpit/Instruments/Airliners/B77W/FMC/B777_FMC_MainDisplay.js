class B777_FMC_MainDisplay extends Boeing_FMC {
    constructor() {
        super(...arguments);
        this.activeSystem = "FMC";
        this._registered = false;
        this._lastActiveWP = 0;
        this._wasApproachActive = false;
        this.selectedApproachFlap = NaN;
        this.selectedApproachSpeed = NaN;
        this._climbN1Table = [
            [88.7, 88.6, 90.3, 92.6, 95.3, 98.0, 101.3, 105.1, 105.1, 103.8],
            [90.4, 90.1, 90.1, 91.2, 93.9, 96.5, 99.8,  103.6, 103.5, 102.2],
            [92.4, 92.3, 92.3, 92.3, 92.7, 95.0, 98.2,  101.9, 101.9, 100.7],
            [91.5, 94.2, 94.2, 94.2, 94.4, 95.2, 96.8,  100.3, 100.2, 99.0],    
            [90.0, 92.6, 95.2, 96.0, 96.4, 96.8, 98.1,  99.0,  98.6,  97.4],
            [89.2, 91.8, 94.4, 96.8, 97.0, 97.4, 98.5,  99.5,  99.0,  98.6],
            [88.4, 91.0, 93.5, 95.9, 97.5, 97.9, 99.0,  99.8,  99.5,  99.2],
            [87.6, 90.2, 92.7, 95.1, 97.0, 98.3, 99.3,  100.3, 99.8,  99.6],
            [86.9, 89.4, 91.9, 94.2, 96.1, 98.0, 99.8,  100.9, 100.3, 100.0],
            [86.1, 88.6, 91.0, 93.3, 95.2, 97.1, 99.8,  101.7, 101.0, 100.6],
            [85.3, 87.7, 90.2, 92.5, 94.3, 96.2, 98.8,  102.9, 101.9, 101.4],
            [84.4, 86.9, 89.3, 91.6, 93.4, 95.3, 97.9,  102.8, 102.8, 102.2],
            [83.6, 86.1, 88.4, 90.7, 92.5, 94.4, 96.9,  101.8, 101.8, 101.3],    
            [82.8, 85.2, 87.6, 89.8, 91.6, 93.4, 96.0,  100.8, 100.8, 100.2],
            [81.9, 84.3, 86.7, 88.9, 90.7, 92.5, 95.0,  99.8,  99.8,  99.2],
            [81.1, 83.5, 85.8, 88.0, 89.7, 91.5, 94.0,  98.8,  98.8,  98.2],
            [80.2, 82.6, 84.9, 87.0, 88.8, 90.6, 93.0,  97.7,  97.7,  97.2]
        ];
        this._climbN1TempRow = [60, 50, 40, 30, 20, 15, 10, 5, 0, -5, -10, -15, -20, -25, -30, -35, -40];
        this._takeOffN1Table = [
            [96.6,  96.9,  96.9,  96.9,  NaN,   NaN,   NaN,   NaN,   NaN,   NaN,   NaN],
            [99.2,  99.9,  99.9,  99.8,  99.8,  99.9,  NaN,   NaN,   NaN,   NaN,   NaN],
            [100.1, 101.4, 101.3, 101.3, 101.4, 101.3, 101.3, 101.3, NaN,   NaN,   NaN],
            [100.9, 102.6, 102.3, 102.5, 102.4, 102.5, 102.6, 102.5, 102.5, 102.0, 101.3],
            [101.6, 103.1, 103.1, 103.1, 103.1, 103.2, 103.1, 103.2, 103.1, 102.7, 102.4],
            [101.1, 103.6, 103.7, 103.6, 103.6, 103.7, 103.7, 103.7, 103.7, 103.3, 103.0],
            [100.2, 102.7, 103.4, 104.0, 104.2, 104.3, 104.5, 104.6, 104.6, 104.2, 103.7],
            [99.4,  101.9, 102.5, 103.1, 103.6, 104.1, 104.8, 105.0, 105.5, 105.3, 104.8],
            [98.6,  101.0, 101.6, 102.2, 102.7, 103.3, 103.9, 104.5, 105.3, 105.6, 105.5],
            [97.7,  100.1, 100.7, 101.3, 101.8, 102.4, 103.0, 103.6, 104.4, 104.8, 105.1],
            [96.8,  99.2,  99.8,  100.4, 100.9, 101.4, 102.1, 102.7, 103.5, 103.9, 104.2],
            [96.0,  98.3,  98.9,  99.5,  100.0, 100.5, 101.1, 102.6, 101.7, 103.0, 103.3],
            [94.2,  96.5,  97.1,  97.7,  98.2,  99.7,  99.3,  99.9,  100.7, 101.1, 101.4],
            [92.4,  94.7,  95.2,  95.8,  96.3,  96.8,  97.4,  97.9,  98.7,  99.1,  99.4],
            [90.5,  92.8,  93.3,  93.9,  94.3,  94.8,  95.4,  96.0,  96.8,  97.1,  97.4],
            [88.6,  90.9,  91.4,  91.9,  92.4,  92.9,  93.4,  94.0,  94.8,  95.1, 95.4],
            [86.7,  88.9,  89.4,  89.9 , 90.4,  90.9,  91.4,  92.0,  92.7,  93.1, 93.3]
        ];
        this._takeOffN1TempRow = [60, 50, 45, 40, 35, 30, 25, 20, 15, 5, 0, -10, -20, -30, -40, -50];
        this._thrustTakeOffMode = 0;
        this._thrustCLBMode = 0;
        this._thrustTakeOffTemp = 20;
        this._lastUpdateAPTime = NaN;
        this.refreshFlightPlanCooldown = 0;
        this.updateAutopilotCooldown = 0;
        this._previousApMasterStatus = false;
        this._apMasterStatus = false;
        this._apHasDeactivated = false;
        this._previousAThrStatus = false;
        this._aThrStatus = false;
        this._aThrHasActivated = false;
        this._hasReachedTopOfDescent = false;
        this._apCooldown = 500;
        this._pilotWaypoints = undefined;
        this._lnav = undefined;
        this._fpHasChanged = false;
        this._activatingDirectTo = false;
        this._activatingDirectToExisting = false;
        this.vfrLandingRunway = undefined;
        this.vfrRunwayExtension = undefined;
        this.modVfrRunway = false;
        this.deletedVfrLandingRunway = undefined;
        this.selectedWaypoint = undefined;
        this.throttleHasIdled = false;
        this.landingReverseAvail = false;
        this.togaSpeedSet = false;

        //Timer for periodic page refresh
        this._pageRefreshTimer = null;

        this._TORwyWindHdg = "";
        this._TORwyWindSpd = "";
        this.messages = [];
        this.sentMessages = [];
        this.atcComm = {            
            estab: false,
            loggedTo: "",
            nextCtr: "",
            maxUlDelay: "",
            ads: "",
            adsEmerg: "",
            dlnkStatus: "NO COMM",
            uplinkPeding: false,
            fltNo: "",
            origin: "",
            planDep: "",
            dest: "",
            eta: "",
            altn: "",
            company: ""
        };
        this.companyComm = {
            estab: false,
            company: "",
        };
        this.simbrief = {
            route: "",
            cruiseAltitude: "",
            originIcao: "",
            destinationIcao: "",
            originPlanRwy: "",
            destinationPlanRwy: "",
            alternateIcao: "",
            alternatePlanRwy: "",
            blockFuel: "",
            payload: "",
            estZfw: "",
            costIndex: "",
            navlog: "",
            icao_airline: "",
            flight_number: "",
            avgTropopause: "",
            ete: "",
            blockTime: "",
            outTime: "",
            onTime: "",
            inTime: "",
            offTime: "",
            taxiFuel: "",
            tripFuel: "",
            altnFuel: "",
            finResFuel: "",
            contFuel: "",
            route_distance: "",
            passengerCount: "",
            cargoLoad: "",
            takeOffPlanRunway: "",
            flexTemp: "",
            rteUplinkReady: false,            
            perfUplinkReady: false
        }
        this.fixInfo = [];
        this.pdc = {
            fltNo: "",
            dept: "",
            atis: "",
            stand: "",
            acType: "",
            dest: "",
            freeText: "",
            ats: "",
            sendStatus: ""
        }
    }
    get templateID() { return "B777_FMC"; }
    
    // Property for EXEC handling
    get fpHasChanged() {
        return this._fpHasChanged;
    }
    set fpHasChanged(value) {
        this._fpHasChanged = value;
        if (this._fpHasChanged) {
            SimVar.SetSimVarValue("L:FMC_EXEC_ACTIVE", "number", 1);
        } else {
            SimVar.SetSimVarValue("L:FMC_EXEC_ACTIVE", "number", 0);
        }
    }

    connectedCallback() {
        super.connectedCallback();
        if (!this._registered) {
            RegisterViewListener("JS_LISTENER_KEYEVENT", () => {
                console.log("JS_LISTENER_KEYEVENT registered.");
                B777RSNavModeSelector.connectThrottleInputs(this);
                RegisterViewListener("JS_LISTENER_FACILITY", () => {
                    console.log("JS_LISTENER_FACILITY registered.");
                    this._registered = true;
                });
            });

            this.addEventListener("FlightStart", async function () {
                if (localStorage.length > 0) {
                    localStorage.clear();
                }
            }.bind(this));
        }
    }
    Init() {
        super.Init();
        // Maybe this gets rid of slowdown on first fpln mod
        this.flightPlanManager.copyCurrentFlightPlanInto(1);
        this.timer = 0;
        this.currentSeatBeltChimeState = null;
        this.lastSeatBeltChimeState = null;
        this.currentNoSmokingChimeState = null;
        this.lastNoSmokingChimeState = null;
        this.currentCabinChimeState = null;
        this.lastCabinChimeState = null;
        let oat = SimVar.GetSimVarValue("AMBIENT TEMPERATURE", "celsius");
        this._thrustTakeOffTemp = Math.ceil(oat / 10) * 10;
        this.aircraftType = Aircraft.B777;
        this.maxCruiseFL = 431;
        this.HorizonSimBase = new HorizonSimBase();
        this.saltyModules = new SaltyModules();
        this.HorizonSimBase.init();
        this.lastTime = SimVar.GetSimVarValue("E:SIMULATION TIME", "seconds");
        this.screenTimeInit = 240; //240s init screen
        this.fmcScreenTimeInit = 60; //60s init screen, 2 stages: black, fade, full
        if (WTDataStore.get("OPTIONS_UNITS", "KG") == "KG") {
            this.units = true;
            this.useLbs = false;
        } else if (WTDataStore.get("OPTIONS_UNITS", "KG") == "LBS") {
            this.units = false;
            this.useLbs = true;
        }
        this.updateReferenceSpeeds();
        this.onInit = () => {
            B777_FMC_InitRefIndexPage.ShowPage1(this);
        };
        this.onLegs = () => {
            B777_FMC_LegsPage.ShowPage1(this);
        };
        this.onRte = () => {
            FMCRoutePage.ShowPage1(this);
        };
        this.onAltn = () => {
            FMCRoutePage.ShowPage2(this);
        };
        this.onDepArr = () => {
            B777_FMC_DepArrIndexPage.ShowPage1(this);
        };
        this.onRad = () => {
            B777_FMC_NavRadioPage.ShowPage(this);
        };
        this.onVNAV = () => {
            if (Simplane.getCurrentFlightPhase() <= FlightPhase.FLIGHT_PHASE_CLIMB) {
                B777_FMC_VNAVPage.ShowPage1(this);
            }
            else if (Simplane.getCurrentFlightPhase() === FlightPhase.FLIGHT_PHASE_CRUISE) {
                B777_FMC_VNAVPage.ShowPage2(this);
                this.flightPhaseHasChangedToCruise = false;
            }
            else {
                B777_FMC_VNAVPage.ShowPage3(this);
                this.flightPhaseHasChangedToDescent = false;
            }
        };
        this.onProg = () => {
            B777_FMC_ProgPage.ShowPage1(this);
        };
        this.onAtc = () => { 
            //FMC_ATC_Index.ShowPage(this);
        };
        this.onFmcComm = () => { 
            FMC_COMM_Index.ShowPage(this);
        };
        this.onMenu = () => { 
            FMC_Menu.ShowPage(this);
        };
        this.onHold = () => {
            B777_FMC_HoldsPage.handleHoldPressed(this);
        };
        FMC_Menu.ShowPage(this);
        this._pilotWaypoints = new CJ4_FMC_PilotWaypoint_Manager(this);
        this._pilotWaypoints.activate();
    }
    onInteractionEvent(args) {
        super.onInteractionEvent(args);
        const apPrefix = "B777_AP_";
        if (args[0].startsWith(apPrefix)) {
            const event = args[0].substring(apPrefix.length);
            if (event === "NAV_PRESSED") {
                this.onEvent("AP_LNAV");
                return;
            }
            if (event === "VNAV_PRESSED" || event === "FLC_PRESSED") {
                this.onEvent(event === "VNAV_PRESSED" ? "AP_VNAV" : "AP_FLCH");
                return;
            }
            this._navModeSelector.onNavChangedEvent(event);
        }
    }
    onPowerOn() {
        super.onPowerOn();
        Coherent.call("GENERAL_ENG_THROTTLE_MANAGED_MODE_SET", ThrottleMode.HOLD);
    }
    onUpdate(_deltaTime) {
        super.onUpdate(_deltaTime);        
        this.updateAutopilot();
        //this.updateAutoThrottle();        //will implement with the switch later
        this.updateUnits();
        this.updateAltitudeAlerting();      //check this later
        if (this.timer == 100) {
            this.updateReferenceSpeeds();
            this.timer = 0;
        }
        this.saltyModules.update(_deltaTime);
        this.timer ++;
        
        this.updatePaxSignal();
        this.APStateManager();
        this.flapsSlatsManager();

        if (this.currFlightPlanManager && this.refreshPageCallback &&
            (this._lastActiveWP != this.currFlightPlanManager.getActiveWaypointIndex() ||
             this._wasApproachActive != this.currFlightPlanManager.isActiveApproach())) {
            this._lastActiveWP = this.currFlightPlanManager.getActiveWaypointIndex();
            this._wasApproachActive = this.currFlightPlanManager.isActiveApproach();
            //this.refreshPageCallback();
        }

        //update screen state
        const now = SimVar.GetSimVarValue("E:SIMULATION TIME", "seconds");
        const elapsed = Number.isFinite(now) && Number.isFinite(this.lastTime)
            ? Math.max(0, now - this.lastTime)
            : Math.max(0, _deltaTime || 0) / 1000;
        this.lastTime = now;
        this.updateScreenState(elapsed);

        this.HorizonSimBase.update(_deltaTime);
    }
    updateScreenState(elapsed) {
        //anything but battery:)
        // Bus 1 sees both external feeds and generators through the actual ties.
        // The battery curve tops out at 25.4 V. Circuit 26 requires 26 V.
        const busVolts = SimVar.GetSimVarValue("ELECTRICAL MAIN BUS VOLTAGE:1", "volts");
        const screenState = SimVar.GetSimVarValue("L:B777_SCREEN_STATE", "Number");
        const fmcState = SimVar.GetSimVarValue("L:B777_FMC_SCREEN_STATE", "Number");
        const cduPowered = SimVar.GetSimVarValue("CIRCUIT ON:27", "Bool");

        if (!(busVolts >= 20)) {
            if (screenState) SimVar.SetSimVarValue("L:B777_SCREEN_STATE", "Number", 0); //shutdown
            if (fmcState) SimVar.SetSimVarValue("L:B777_FMC_SCREEN_STATE", "Number", 0);
            this.screenTimeInit = 240;
            this.fmcScreenTimeInit = 60;
            return;
        }

        if (!screenState) {
            this.screenTimeInit = busVolts >= 26 ? Math.max(0, this.screenTimeInit - elapsed) : 240;
            if (this.screenTimeInit === 0) SimVar.SetSimVarValue("L:B777_SCREEN_STATE", "Number", 1);
        }

        if (!cduPowered || (busVolts < 26 && fmcState !== 2)) {
            this.fmcScreenTimeInit = 60;
            if (fmcState) SimVar.SetSimVarValue("L:B777_FMC_SCREEN_STATE", "Number", 0);
        } else if (fmcState !== 2 && busVolts >= 26) {
            // Runway and airborne FLTs start with the displays ready and CDU at stage 1.
            this.fmcScreenTimeInit = screenState && fmcState === 1 && this.fmcScreenTimeInit === 60
                ? 0 : Math.max(0, this.fmcScreenTimeInit - elapsed);
            const nextState = this.fmcScreenTimeInit === 0 ? 2 : this.fmcScreenTimeInit <= 45 ? 1 : 0;
            if (fmcState !== nextState) SimVar.SetSimVarValue("L:B777_FMC_SCREEN_STATE", "Number", nextState);
        }
    }
    updateUnits() {
        if (WTDataStore.get("OPTIONS_UNITS", "KG") == "KG") {
            this.units = true;
            this.useLbs = false;
        } else if (WTDataStore.get("OPTIONS_UNITS", "KG") == "LBS") {
            this.units = false;
            this.useLbs = true;
        }
    }
    flapsSlatsManager() {
        //FLAPS LIMIT ARE IN FM.CFG
        //AUTOFLAPS retract
        if (SimVar.GetSimVarValue("INDICATED ALTITUDE", "feet") > 20000) {
            SimVar.SetSimVarValue("LEADING EDGE FLAPS LEFT PERCENT", "Percent Over 100", 0);
            SimVar.SetSimVarValue("TRAILING EDGE FLAPS LEFT PERCENT", "Percent Over 100", 0);
            SimVar.SetSimVarValue("LEADING EDGE FLAPS RIGHT PERCENT", "Percent Over 100", 0);
            SimVar.SetSimVarValue("TRAILING EDGE FLAPS RIGHT PERCENT", "Percent Over 100", 0);
        }
        //AUTOSLATS anti stall. Disabled due to imediate response
        /*
        if (SimVar.GetSimVarValue("AIRSPEED INDICATED", "Kts") < SimVar.GetSimVarValue("L:B777_FMC_MIN_MANUEVER_SPEED", "Kts")) {
            SimVar.SetSimVarValue("LEADING EDGE FLAPS LEFT PERCENT", "Percent Over 100", 1);
            SimVar.SetSimVarValue("LEADING EDGE FLAPS RIGHT PERCENT", "Percent Over 100", 1);
        }
        else {
            let slatPosition = [0, 0.5, 0.5, 0.5, 0.5, 1, 1];
            //set to handle. This will overrides the handle in fm and cockpit anw
            let index = SimVar.GetSimVarValue("FLAPS HANDLE INDEX", "Number");
            SimVar.SetSimVarValue("LEADING EDGE FLAPS LEFT PERCENT", "Percent Over 100", slatPosition[index]);
            SimVar.SetSimVarValue("LEADING EDGE FLAPS RIGHT PERCENT", "Percent Over 100", slatPosition[index]);
        }
        */
    }
    APStateManager() {
        let isOn = SimVar.GetSimVarValue("AUTOPILOT MASTER", "Bool");
        SimVar.SetSimVarValue("L:B777_Boeing_Autopilot_Disconnected", "Bool", isOn ? 0 : 1);
    }
    updatePaxSignal() {
        this.currentSeatBeltChimeState = SimVar.GetSimVarValue("L:XMLVAR_SEAT_BELTS_ON", "Bool");
        this.currentNoSmokingChimeState = SimVar.GetSimVarValue("L:XMLVAR_NO_SMOKING_ON", "Bool");
        this.currentCabinChimeState = SimVar.GetSimVarValue("L:B777_CABIN_CHIME_TOGGLE", "Bool")
        if ((SimVar.GetSimVarValue("L:SEAT_BELTS_MODE", "number") == 1 && SimVar.GetSimVarValue("A:INDICATED ALTITUDE", "feet") < 10000) || SimVar.GetSimVarValue("L:SEAT_BELTS_MODE", "number") == 2) {
            SimVar.SetSimVarValue("L:XMLVAR_SEAT_BELTS_ON", "Bool", true);
            SimVar.SetSimVarValue("CABIN SEATBELTS ALERT SWITCH", "Bool", true);
        }
        else {
            SimVar.SetSimVarValue("L:XMLVAR_SEAT_BELTS_ON", "Bool", false);
            SimVar.SetSimVarValue("CABIN SEATBELTS ALERT SWITCH", "Bool", false);
        }

        //seatbelt chime
        if (this.lastSeatBeltChimeState !== this.currentSeatBeltChimeState) {
            SimVar.SetSimVarValue("K:CABIN_SEATBELTS_ALERT_SWITCH_TOGGLE", "Bool", true);
            this.lastSeatBeltChimeState = this.currentSeatBeltChimeState;
        }

        if ((SimVar.GetSimVarValue("L:NO_SMOKING_MODE", "number") == 1 && SimVar.GetSimVarValue("A:INDICATED ALTITUDE", "feet") < 10000) || SimVar.GetSimVarValue("L:NO_SMOKING_MODE", "number") == 2) {
            SimVar.SetSimVarValue("L:XMLVAR_NO_SMOKING_ON", "Bool", true);
            SimVar.SetSimVarValue("CABIN NO SMOKING ALERT SWITCH", "Bool", true);
        }
        else {
            SimVar.SetSimVarValue("L:XMLVAR_NO_SMOKING_ON", "Bool", false);
            SimVar.SetSimVarValue("CABIN NO SMOKING ALERT SWITCH", "Bool", false);
        }

        //no smoking chime
        if (this.lastNoSmokingChimeState !== this.currentNoSmokingChimeState) {
            SimVar.SetSimVarValue("K:CABIN_SEATBELTS_ALERT_SWITCH_TOGGLE", "Bool", true);
            this.lastNoSmokingChimeState = this.currentNoSmokingChimeState;
        }

        //cabin chime button
        if (this.lastCabinChimeState !== this.currentCabinChimeState) {
            SimVar.SetSimVarValue("K:CABIN_SEATBELTS_ALERT_SWITCH_TOGGLE", "Bool", true);       //use the same sound:) since there's no sound in the pack
            this.lastCabinChimeState = this.currentCabinChimeState;
        }
    }
    onInputAircraftSpecific(input) {
        console.log("B777_FMC_MainDisplay.onInputAircraftSpecific input = '" + input + "'");
        if (input === "LEGS") {
            if (this.onLegs) {
                this.onLegs();
            }
            return true;
        }
        if (input === "RTE") {
            if (this.onRte) {
                this.onRte();
            }
            return true;
        }
        if (input === "VNAV") {
            if (this.onVNAV) {
                this.onVNAV();
            }
        }
        if (input === "PROG") {
            if (this.onProg) {
                this.onProg();
            }
        }
        if (input === "ATC") {
            if (this.onAtc) {
                this.onAtc();
            }
        }
        if (input === "FMCCOMM") {
            if (this.onFmcComm) {
                this.onFmcComm();
            }
        }
        if (input === "MENU") {
            if (this.onMenu) {
                this.onMenu();
            }
        }
        return false;
    }
    /**
 * Registers a periodic page refresh with the FMC display.
 * @param {number} interval The interval, in ms, to run the supplied action.
 * @param {function} action An action to run at each interval. Can return a bool to indicate if the page refresh should stop.
 * @param {boolean} runImmediately If true, the action will run as soon as registered, and then after each
 * interval. If false, it will start after the supplied interval.
 */
    registerPeriodicPageRefresh(action, interval, runImmediately) {
        this.unregisterPeriodicPageRefresh();

        const refreshHandler = () => {
            const isBreak = action();
            if (isBreak) {
                return;
            }
            this._pageRefreshTimer = setTimeout(refreshHandler, interval);
        };

        if (runImmediately) {
            refreshHandler();
        } else {
            this._pageRefreshTimer = setTimeout(refreshHandler, interval);
        }
    }

    /**
     * Unregisters a periodic page refresh with the FMC display.
     */
    unregisterPeriodicPageRefresh() {
        if (this._pageRefreshTimer) {
            clearInterval(this._pageRefreshTimer);
        }
    }
    setMsg(value = "") {
        this.userMsg = value;
        if (value === "") {
            this.setFmsMsg();
        } else {
            this.showErrorMessage(value);
        }
    }

    setFmsMsg(value = "") {
        if (value === "") {
            if (this._fmcMsgReceiver.hasMsg()) {
                value = this._fmcMsgReceiver.getMsgText();
            }
        }
        if (value !== this._msg) {
            this._msg = value;
            if (this.userMsg === "") {
                this.showErrorMessage(value);
            }
        }
    }
    _getIndexFromTemp(temp) {
        if (temp < -10)
            return 0;
        if (temp < 0)
            return 1;
        if (temp < 10)
            return 2;
        if (temp < 20)
            return 3;
        if (temp < 30)
            return 4;
        if (temp < 40)
            return 5;
        if (temp < 43)
            return 6;
        if (temp < 45)
            return 7;
        if (temp < 47)
            return 8;
        if (temp < 49)
            return 9;
        if (temp < 51)
            return 10;
        if (temp < 53)
            return 11;
        if (temp < 55)
            return 12;
        if (temp < 57)
            return 13;
        if (temp < 59)
            return 14;
        if (temp < 61)
            return 15;
        if (temp < 63)
            return 16;
        if (temp < 65)
            return 17;
        if (temp < 66)
            return 18;
        return 19;
    }
    getTakeOffFLapHandle(){
        switch(this.getTakeOffFlap()){
            case 0: return 0;
            case 1: return 1;
            case 5: return 2;
            case 15: return 3;
            case 20: return 4;
            case 25: return 5;
            case 30: return 6;
        }
    }
    hasTakeoffInputs() {
        const weight = this.getWeight(true);
        return !!this.flightPlanManager.getOrigin() && [5, 15, 20].includes(this.getTakeOffFlap()) &&
            Number.isFinite(weight) && weight > 0 &&
            Number.isFinite(SimVar.GetSimVarValue("AMBIENT TEMPERATURE", "celsius"));
    }
    calculateTakeoffSpeeds() {
        if (!this.hasTakeoffInputs()) return [];
        const runway = this.flightPlanManager.getDepartureRunway() || this.flightPlanManager.getDetectedCurrentRunway();
        const runwayCoef = runway && Number.isFinite(runway.length) && runway.length > 0
            ? Utils.Clamp((runway.length - 1250) / 1250, 0, 1) : 1;
        const weight = Utils.Clamp((this.getWeight(true) - 550) / (1000 - 550), 0, 1);
        const flap = this.getTakeOffFLapHandle() - 3;
        const index = this._getIndexFromTemp(SimVar.GetSimVarValue("AMBIENT TEMPERATURE", "celsius"));
        const speed = (table, factor, correction) => {
            const [min, max] = table[index];
            return Math.round((min * (1 - runwayCoef) + max * runwayCoef) * factor - flap * correction);
        };
        // Keep the existing performance curves. An inconsistent V1 requires manual entry.
        return [
            speed(B777_FMC_MainDisplay._v1s, 0.93 + (1.5 - 0.93) * weight, 10),
            speed(B777_FMC_MainDisplay._vRs, 0.95 + (1.4 - 0.95) * weight, 11),
            speed(B777_FMC_MainDisplay._v2s, 0.978 + (1.5 - 0.974) * weight, 12)
        ];
    }
    publishTakeoffSpeeds(requested) {
        const fields = ["v1Speed", "vRSpeed", "v2Speed"];
        const names = ["V1", "VR", "V2"];
        const calculated = this.calculateTakeoffSpeeds();
        const selected = fields.map((field, i) => requested === undefined
            ? !this["custom" + names[i] + "Speed"] : requested === i);
        const values = fields.map((field, i) => selected[i] ? calculated[i] : this[field]);
        const valid = value => Number.isFinite(value) && value > 0;
        if (requested === 0 && !valid(values[1])) values[1] = calculated[1];
        for (let i = 2; i >= 0; i--) {
            if (!selected[i]) continue;
            const value = values[i];
            const conflict = values.some((other, j) => valid(other) &&
                ((j > i && value > other) || (j < i && !selected[j] && value < other)));
            const result = valid(value) && !conflict ? value : undefined;
            if (requested !== undefined && !result) return false;
            this[fields[i]] = result;
            this["custom" + names[i] + "Speed"] = false;
            SimVar.SetSimVarValue("L:AIRLINER_" + names[i] + "_SPEED", "Knots", result || 0);
        }
        return true;
    }
    updateVSpeeds() {
        if (Simplane.getIsGrounded() && this.flightPlanManager.getCurrentFlightPlanIndex() === 0 &&
            !this.wasTurnedOff()) this.publishTakeoffSpeeds();
    }
    _computeV1Speed() {
        return this.publishTakeoffSpeeds(0);
    }
    _computeVRSpeed() {
        return this.publishTakeoffSpeeds(1);
    }
    _computeV2Speed() {
        return this.publishTakeoffSpeeds(2);
    }
    getFlapTakeOffSpeed() {
        return this.getCleanTakeOffSpeed() - 40;
    }
    getSlatTakeOffSpeed() {
        return this.getCleanTakeOffSpeed() - 20;
    }
    getCleanTakeOffSpeed() {
        return this.getCleanApproachSpeed();
    }
    getClimbTransitionSpeed(cleanSpeed = this.getCleanTakeOffSpeed()) {
        return Math.max(cleanSpeed, 250);
    }

    /**
     * Computes Boeing 777-300ER ECON climb IAS (kts) from Cost Index (0..999),
     * bounded between clean maneuver speed (UP) and Vmo margin (320 kt, below 330 kt Vmo).
     * Mirrors the CI-driven climb schedule concept used by official MSFS Boeing FMCs.
     */
    getEconClimbSpeed(cleanSpeed = this.getCleanTakeOffSpeed(), machCross = NaN) {
        const rawFactor = typeof this.getCostIndexFactor === "function"
            ? this.getCostIndexFactor()
            : (Number.isFinite(this.costIndex) ? this.costIndex / 999 : 0.1);
        const ciFactor = Math.max(0, Math.min(1, Number.isFinite(rawFactor) ? rawFactor : 0.1));
        const baseEcon = 275 + 45 * Math.pow(ciFactor, 0.4);
        const floor = Number.isFinite(cleanSpeed) && cleanSpeed > 0 ? cleanSpeed : 220;
        const machCap = Number.isFinite(machCross) && machCross > 0 ? machCross : 320;
        return Math.round(Math.min(Math.max(baseEcon, floor), 320, machCap));
    }


    /* Sets VNAV CLB or DES speed restriction and altitude */
    setSpeedRestriction(_speed, _altitude, _isDescent) {
        if (!_isDescent) {
            SimVar.SetSimVarValue("L:B777_SPEED_RESTRICTION", "knots", _speed);
            SimVar.SetSimVarValue("L:B777_SPEED_RESTRICTION_ALT", "feet", _altitude);
        }
        else {
            SimVar.SetSimVarValue("L:B777_SPEED_RESTRICTION_DES", "knots", _speed);
            SimVar.SetSimVarValue("L:B777_SPEED_RESTRICTION_DES_ALT", "feet", _altitude);
        }
    }

    //VNAV climb speed commands 5 knots below current flap placard speed
    getClbManagedSpeed(_cduPageEconRequest) {
        let flapsHandleIndex = Simplane.getFlapsHandleIndex();
        let flapLimitSpeed = Simplane.getFlapsLimitSpeed(this.aircraft, flapsHandleIndex);
        let alt = Simplane.getAltitude();
        let speedTrans = 10000; //revise here
        let speed = flapLimitSpeed - 5;
        let flapsUPmanueverSpeed = this.getCleanTakeOffSpeed();
        let speedRestr = SimVar.GetSimVarValue("L:B777_SPEED_RESTRICTION", "knots");
        let speedRestrAlt = SimVar.GetSimVarValue("L:B777_SPEED_RESTRICTION_ALT", "feet");
        let clbMode = SimVar.GetSimVarValue("L:B777_VNAV_CLB_MODE", "Enum");
        let mach = this.getCrzMach();
        let machCross = SimVar.GetGameVarValue("FROM MACH TO KIAS", "number", mach);
        let machMode = Simplane.getAutoPilotMachModeActive();
        let isSpeedIntervention = SimVar.GetSimVarValue("L:AP_SPEED_INTERVENTION_ACTIVE", "number");
        //When flaps 1 - commands UP + 20 or speed transition, whichever higher 
        if (flapsHandleIndex <= 1 && alt <= speedTrans) {
            speed = this.getClimbTransitionSpeed(flapsUPmanueverSpeed);
        }
        //ECON SPEED Above 10000 commands lowest of UP + 100, 355kts or Cruise Mach
        //ECON SPEED Above 10000 commands CI-based optimal climb speed bounded by UP, 320 kt (Vmo margin), and Cruise Mach
        if ((flapsHandleIndex <= 1 && alt > speedTrans) || _cduPageEconRequest) {
            speed = this.getEconClimbSpeed(flapsUPmanueverSpeed, machCross);
            if (_cduPageEconRequest) {
                return speed;
            }
        }
        if (clbMode == 2) {
            speed = SimVar.GetSimVarValue("L:B777_VNAV_CLB_SPEED", "knots");
            if (machMode && !isSpeedIntervention) {
                this.managedMachOff();
            }
            return speed;
        }
        // The transition is a clean target. Respect the installed flap limit until retraction.
        if (flapsHandleIndex === 1 && Number.isFinite(flapLimitSpeed) && flapLimitSpeed > 5) {
            speed = Math.min(speed, flapLimitSpeed - 5);
        }
        if (alt < speedRestrAlt && speedRestrAlt !== 0 && speedRestr > 0) {
            speed = Math.min(speed, speedRestr);
        }
        if (!isSpeedIntervention && Number.isFinite(machCross) && machCross > 0) {
            if (speed >= machCross - 0.5 && !machMode) this.managedMachOn();
            else if (speed < machCross - 2 && machMode) this.managedMachOff();
        }
        return speed;
    }

    /* Returns VNAV cruise speed target in accordance with active VNAV mode. REVISE HERE*/
    getCrzManagedSpeed(cduSpeedRequest) {
        let flapsUPmanueverSpeed = this.getCleanTakeOffSpeed();
        let mach = this.getCrzMach();
        let machlimit = SimVar.GetGameVarValue("FROM MACH TO KIAS", "number", mach);
        let machMode = Simplane.getAutoPilotMachModeActive();
        let crzMode = SimVar.GetSimVarValue("L:B777_VNAV_CRZ_MODE", "Enum");
        let speed = Math.min(flapsUPmanueverSpeed + 100, 350, machlimit);
        let isSpeedIntervention = SimVar.GetSimVarValue("L:AP_SPEED_INTERVENTION_ACTIVE", "number");
        if (crzMode == 0) {
            if (speed >= machlimit && !machMode && !isSpeedIntervention && !cduSpeedRequest) {
                this.managedMachOn();
            }
            else if (speed < machlimit && machMode && !isSpeedIntervention && !cduSpeedRequest) {
                this.managedMachOff();
            }
        }
        else if (crzMode == 3) {
            speed = SimVar.GetSimVarValue("L:B777_CRZ_SPEED", "knots");
            if (machMode && !isSpeedIntervention && !cduSpeedRequest) {
                this.managedMachOff();
            }
        }
        else if (crzMode == 4) {
            let mach = SimVar.GetSimVarValue("L:B777_CRZ_MACH", "mach");
            speed = SimVar.GetGameVarValue("FROM MACH TO KIAS", "knots", mach);
            if (!machMode && !isSpeedIntervention && !cduSpeedRequest) {
                this.managedMachOn();
            }
        }
        if (this.cruiseFlightLevel < 100) {
            speed = Math.max(flapsUPmanueverSpeed + 40, 250);
        }
        return speed;
    }

    /* Returns VNAV descent speed target in accordance with active VNAV mode */
    getDesManagedSpeed(_cduPageEconRequest) {
        let mach = this.getCrzMach();
        let machlimit = SimVar.GetGameVarValue("FROM MACH TO KIAS", "number", mach);
        let altitude = Simplane.getAltitude();
        let desMode = SimVar.GetSimVarValue("L:B777_VNAV_DES_MODE" , "Enum");
        let machMode = Simplane.getAutoPilotMachModeActive();
        let speed = Math.min(280, machlimit);
        let isSpeedIntervention = SimVar.GetSimVarValue("L:AP_SPEED_INTERVENTION_ACTIVE", "number");
        if (_cduPageEconRequest) {
            return speed;
        }
        // Set descend speed to 270 knots below 25000 ft (FCOM recommendation for minimum fuel burn)
        if (altitude <= 25000 && altitude > 10500) {
            if (machMode && !isSpeedIntervention) {
                this.managedMachOff();
            }
            return speed = 270;
        }
        else if (altitude <= 10500) {
            if (machMode && !isSpeedIntervention) {
                this.managedMachOff();
            }
            return speed = 240;
        }
        else if (desMode == 2) {
            speed = SimVar.GetSimVarValue("L:B777_DES_SPEED", "knots");
            if (machMode && !isSpeedIntervention) {
                this.managedMachOff();
            }
        }
        else if (desMode == 3) {
            let mach = SimVar.GetSimVarValue("L:B777_ECON_DES_MACH", "mach");
            speed = SimVar.GetGameVarValue("FROM MACH TO KIAS", "knots", mach);
        }
        else if (desMode == 0) {
            if (speed < machlimit && machMode && !isSpeedIntervention) {
                this.managedMachOff();
            }
            else if (speed >= machlimit && !machMode && !isSpeedIntervention) {
                this.managedMachOn();

            }
        }
        return speed;
    }

    /* Gets Cruise Mach number from altitude - Used regression from B777-200LR data using weight correction factor needs B748 data to refine. REVISE HERE */
    getCrzMach() {
        let roundedFlightLevel = Math.ceil(this.cruiseFlightLevel / 10) * 10;
        let weightCorrectionFactor = 0.999;
        let grossWeight = this.getWeight(true) * weightCorrectionFactor * 1000;
        let crzMach = 0.84;
        const flightLeveltoGradient = {
            250: 5.67576e-7,
            260: 5.79697e-7,
            270: 6.02121e-7,
            280: 6.11667e-7,
            290: 6.09394e-7,
            300: 5.98788e-7,
            310: 5.68182e-7,
            320: 5.20455e-7,
            330: 4.72424e-7,
            340: 4.90417e-7,
            350: 4.23333e-7,
            360: 4.375e-7,
            370: 3.5744e-7,
            380: 4.75e-7,
            390: 3.85714e-7,
            400: 3.95e-7,
            410: 2.825e-7,
            420: 2.925e-7,
            430: 1.425e-7
        };
        const flightLeveltoIntercept = {
            250: 0.423363636,
            260: 0.428745455,
            270: 0.430181818,
            280: 0.4405,
            290: 0.456690909,
            300: 0.473981818,
            310: 0.499272727,
            320: 0.531881818,
            330: 0.563436364,
            340: 0.567852778,
            350: 0.606933333,
            360: 0.612,
            370: 0.65460119,
            380: 0.6215,
            390: 0.664714286,
            400: 0.6715,
            410: 0.72065,
            420: 0.72545,
            430: 0.78395
        };
        if (this.cruiseFlightLevel <= 240) {
            crzMach = 1;
        }
        else {
            crzMach = Math.min(0.843, (grossWeight * flightLeveltoGradient[roundedFlightLevel] + flightLeveltoIntercept[roundedFlightLevel]));
        }
        return crzMach;
    }
    getManagedApproachSpeed() {
        if (SimVar.GetSimVarValue("L:AIRLINER_VREF_SPEED", "knots")) {
            return SimVar.GetSimVarValue("L:AIRLINER_VREF_SPEED", "knots") + 5;
        }
        return SimVar.GetSimVarValue("L:B777_VREF30", "knots") + 5;
    }
    getCleanApproachSpeed() {
        let cleanApproachSpeed = SimVar.GetSimVarValue("L:B777_VREF30", "knots") + 80;
        return cleanApproachSpeed;
    }

    /* Turns off VNAV Mach speed mode */
    managedMachOff() {
        if (this.getIsVNAVActive()){
            SimVar.SetSimVarValue("K:AP_MANAGED_SPEED_IN_MACH_OFF", "number", 1);
            SimVar.SetSimVarValue("L:XMLVAR_AirSpeedIsInMach", "bool", 0);
        }
    }

    /* Turns on VNAV Mach speed mode */
    managedMachOn() {
        if (this.getIsVNAVActive()){
            SimVar.SetSimVarValue("K:AP_MANAGED_SPEED_IN_MACH_ON", "number", 1);
            SimVar.SetSimVarValue("L:XMLVAR_AirSpeedIsInMach", "bool", 1);
        }
    }

    updateReferenceSpeeds() {
        const tonnes = SimVar.GetSimVarValue("TOTAL WEIGHT", "kg") / 1000;
        this.updateVREF20(tonnes);
        this.updateVREF25(tonnes);
        this.updateVREF30(tonnes);
    }

    // LATAM PI.10.20, 777-300ER. Remove the approach additive before interpolation.
    // The heavy anchors support maneuver calculations and do not change landing limits.
    publishVref(flaps, tonnes, speeds) {
        if (!Number.isFinite(tonnes) || tonnes < 160 || tonnes > 360) return;
        const position = (tonnes - 160) / 50;
        const left = Math.min(Math.floor(position), speeds.length - 2);
        const speed = speeds[left] + (position - left) * (speeds[left + 1] - speeds[left]);
        SimVar.SetSimVarValue("L:B777_VREF" + flaps, "knots", Math.round(speed));
    }

    /* Calculates VREF for Flap 20 using Polynomial regression derived from FCOM data */
    // Bounded interpolation replaces the original polynomial across the full weight range.
    updateVREF20(tonnes = SimVar.GetSimVarValue("TOTAL WEIGHT", "kg") / 1000) {
        this.publishVref(20, tonnes, [134, 154, 171, 186, 198]);
    }

    /* Calculates VREF for Flap 25 using Polynomial regression derived from FCOM data */
    // Bounded interpolation replaces the original polynomial across the full weight range.
    updateVREF25(tonnes = SimVar.GetSimVarValue("TOTAL WEIGHT", "kg") / 1000) {
        this.publishVref(25, tonnes, [125, 144, 160, 174, 185]);
    }

    /* Calculates VREF for Flap 30 using Polynomial regression derived from FCOM data */
    // Bounded interpolation replaces the original polynomial across the full weight range.
    updateVREF30(tonnes = SimVar.GetSimVarValue("TOTAL WEIGHT", "kg") / 1000) {
        this.publishVref(30, tonnes, [121, 137, 152, 168, 184]);
    }
    setSelectedApproachFlapSpeed(s) {
        let flap = NaN;
        let speed = NaN;
        if (s) {
            let sSplit = s.split("/");
            flap = parseInt(sSplit[0]);
            speed = parseInt(sSplit[1]);
        }
        if (isFinite(flap) || isFinite(speed)) {
            if (isFinite(flap) && flap >= 0 && flap < 60) {
                this.selectedApproachFlap = flap;
                SimVar.SetSimVarValue("L:B777_SELECTED_APPROACH_FLAP", "number", this.selectedApproachFlap);
                SimVar.SetSimVarValue("H:B777_EICAS_2_UPDATE_ECL", "bool", 1);
            }
            if (isFinite(speed) && speed >= 100 && speed < 300) {
                this.selectedApproachSpeed = speed;
                SimVar.SetSimVarValue("L:AIRLINER_VREF_SPEED", "Knots", speed);
            }
            return true;
        }
        this.showErrorMessage(this.defaultInputErrorMessage);
        return false;
    }
    clearDisplay() {
        super.clearDisplay();
        this.onPrevPage = EmptyCallback.Void;
        this.onNextPage = EmptyCallback.Void;
    }
    getOrSelectWaypointByIdent(ident, callback) {
        this.dataManager.GetWaypointsByIdent(ident).then((waypoints) => {
            if (!waypoints || waypoints.length === 0) {
                return callback(undefined);
            }
            if (waypoints.length === 1) {
                return callback(waypoints[0]);
            }
            B777_FMC_SelectWptPage.ShowPage(this, waypoints, callback);
        });
    }
    getClimbThrustN1(temperature, altitude) {
        let lineIndex = 0;
        for (let i = 0; i < this._climbN1TempRow.length; i++) {
            lineIndex = i;
            if (temperature > this._climbN1TempRow[i]) {
                break;
            }
        }
        let rowIndex = Math.floor(altitude / 5000);
        rowIndex = Math.max(0, rowIndex);
        rowIndex = Math.min(rowIndex, this._climbN1Table[0].length - 1);
        return this._climbN1Table[lineIndex][rowIndex];
    }
    getTakeOffThrustN1(temperature, airportAltitude) {
        let lineIndex = 0;
        for (let i = 0; i < this._takeOffN1TempRow.length; i++) {
            lineIndex = i;
            if (temperature > this._takeOffN1TempRow[i]) {
                break;
            }
            lineIndex = i;
        }
        let rowIndex = Math.floor(airportAltitude / 1000) + 1;
        rowIndex = Math.max(0, rowIndex);
        rowIndex = Math.min(rowIndex, this._takeOffN1Table[0].length - 1);
        return this._takeOffN1Table[lineIndex][rowIndex];
    }
    getThrustTakeOffMode() {
        return this._thrustTakeOffMode;
    }
    setThrustTakeOffMode(m) {
        if (m >= 0 && m <= 2) {
            if (m !== this._thrustTakeOffMode && Simplane.getIsGrounded()) this.clearVSpeeds();
            this._thrustTakeOffMode = m;
            SimVar.SetSimVarValue("L:AIRLINER_THRUST_TAKEOFF_MODE", "number", this._thrustTakeOffMode);
        }
    }
    getThrustCLBMode() {
        return this._thrustCLBMode;
    }
    setThrustCLBMode(m) {
        if (m >= 0 && m <= 2) {
            this._thrustCLBMode = m;
            SimVar.SetSimVarValue("L:AIRLINER_THRUST_CLIMB_MODE", "number", this._thrustCLBMode);
        }
    }
    getThrustTakeOffTemp() {
        return this._thrustTakeOffTemp;
    }
    setThrustTakeOffTemp(s) {
        let v = /^-?\d+(?:\.\d+)?$/.test(s) ? Number(s) : NaN;
        if (isFinite(v)) {
            let oat = SimVar.GetSimVarValue("AMBIENT TEMPERATURE", "celsius");
            if (v >= oat && v < 80 && Number.isFinite(this.getThrustTakeOffLimit(v))) {
                if (Math.abs(v - this._thrustTakeOffTemp) > 1 && Simplane.getIsGrounded()) this.clearVSpeeds();
                this._thrustTakeOffTemp = v;
                return true;
            }
            this.showErrorMessage("OUT OF RANGE");
            return false;
        }
        this.showErrorMessage(this.defaultInputErrorMessage);
        return false;
    }
    getThrustTakeOffLimit(temperature = this.getThrustTakeOffTemp()) {
        const active = this.flightPlanManager.getFlightPlan(0);
        const airport = active && active.originAirfield;
        if (airport) {
            const coordinateAltitude = airport.infos && airport.infos.coordinates && airport.infos.coordinates.alt;
            const runway = this.runwayElevationFeet(active, true);
            const altitude = Number.isFinite(coordinateAltitude) && (coordinateAltitude !== 0 || runway === -1)
                ? coordinateAltitude : runway === -1 ? NaN : runway;
            if (!Number.isFinite(altitude) || !Number.isFinite(temperature)) return NaN;
            let n1 = this.getTakeOffThrustN1(temperature, altitude) - this.getThrustTakeOffMode() * 10;
            return n1;
        } else {
            return 100;
        }
    }
    getThrustClimbLimit() {
        let altitude = Simplane.getAltitude();
        let temperature = SimVar.GetSimVarValue("AMBIENT TEMPERATURE", "celsius");
        if (!Number.isFinite(altitude) || !Number.isFinite(temperature)) return NaN;
        let n1 = this.getClimbThrustN1(temperature, altitude) - this.getThrustCLBMode() * 8.6;
        return n1;
    }
    departureUsesTakeoffThrust() {
        if (Simplane.getIsGrounded()) return true;
        const altitude = Simplane.getAltitude();
        const threshold = SimVar.GetSimVarValue("L:AIRLINER_THR_RED_ALT", "number");
        if (!Number.isFinite(altitude) || !Number.isFinite(threshold)) return undefined;
        return altitude < threshold;
    }
    publishThrustLimit(limit) {
        // An unavailable table cell must leave the last simulator limit intact.
        if (Number.isFinite(limit) && limit > 0) {
            SimVar.SetSimVarValue("AUTOPILOT THROTTLE MAX THRUST", "number", limit);
        }
    }
    updateAutopilot() {
        let now = performance.now();
        let dt = now - this._lastUpdateAPTime;
        this._lastUpdateAPTime = now;
        if (isFinite(dt)) {
            this.updateAutopilotCooldown -= dt;
        }
        if (SimVar.GetSimVarValue("L:AIRLINER_FMC_FORCE_NEXT_UPDATE", "number") === 1) {
            SimVar.SetSimVarValue("L:AIRLINER_FMC_FORCE_NEXT_UPDATE", "number", 0);
            this.updateAutopilotCooldown = -1;
        }
        if (this._navModeSelector && this._navModeSelector._servoOverride) {
            this._navModeSelector.updateServoOverride(now);
        }
        if (this._navModeSelector && this._navModeSelector._togaAdvance) {
            this._navModeSelector.checkTogaAdvance(now);
        } else if (this._navModeSelector && this._navModeSelector._monitorTakeoffHold) {
            this._navModeSelector.checkTakeoffHold();
        }
        if (this._navModeSelector && this._navModeSelector._climbRamp) {
            this._navModeSelector.updateClimbThrust(now);
        }
        if (this._navModeSelector && this._navModeSelector.monitorClimbThrust) {
            this._navModeSelector.monitorClimbThrust(now);
        }
        // The cockpit and hardware both change native TO/GA. React to that edge
        // without sending another toggle or increasing the steady guidance update rate.
        if (this.updateAutopilotCooldown >= 0 && this._navModeSelector &&
            this._navModeSelector.needsTogaUpdate()) {
            this.updateAutopilotCooldown = -1;
        }
        // Poll hardware independently of route prediction and speed scheduling.
        // Coalesce cockpit button presses into one director pass on the next frame.
        const fullUpdate = this.updateAutopilotCooldown <= 0 || !this._navModeSelector || dt < 0;
        const selector = this._navModeSelector;
        const guidanceDue = fullUpdate || selector.guidanceRequested ||
            !Number.isFinite(this._lastGuidanceTime) || now - this._lastGuidanceTime >= 250;
        if (guidanceDue || !Number.isFinite(this._lastModeTime) || now - this._lastModeTime >= 100) {
            this._lastModeTime = now;
            let currentApMasterStatus = SimVar.GetSimVarValue("AUTOPILOT MASTER", "boolean");
            if (currentApMasterStatus != this._apMasterStatus) {
                this._apMasterStatus = currentApMasterStatus;
                this._forceNextAltitudeUpdate = true;
            }
            this._apHasDeactivated = !currentApMasterStatus && this._previousApMasterStatus;
            this._previousApMasterStatus = currentApMasterStatus;
            if (!this._navModeSelector) {
                this._navModeSelector = new B777RSNavModeSelector(this.flightPlanManager, this);
            }
            
            if (!guidanceDue) {
                selector.generateInputDataEvents();
                selector.processEvents();
                return;
            }
            this._lastGuidanceTime = now;
            this._navModeSelector.guidanceRequested = false;
            //RUN VNAV ALWAYS
            if (this._vnav === undefined) {
                this._vnav = new WT_BaseVnav(this.flightPlanManager, this);
                this._vnav.activate();
            } else if (fullUpdate) {
                try {
                    this._vnav.update();
                } catch (error) {
                    console.error(error);
                }
            }

            //RUN LNAV ALWAYS
            if (this._lnav === undefined) {
                this._lnav = new LNavDirector(this.flightPlanManager, this._navModeSelector);
            } else {
                try {
                    this._lnav.update();
                } catch (error) {
                    console.error(error);
                }
            }

            this._navModeSelector.generateInputDataEvents();
            this._navModeSelector.processEvents(false);

            //RUN VERTICAL AP ALWAYS
            if (this._currentVerticalAutopilot === undefined) {
                this._currentVerticalAutopilot = new WT_VerticalAutopilot(this._vnav, this._navModeSelector);
                this._currentVerticalAutopilot.activate();
            } else {
                try {
                    this._currentVerticalAutopilot.update();
                } catch (error) {
                    console.error(error);
                }
            }

            // Apply capture events and publish the resulting FMA in the same pass.
            this._navModeSelector.dispatchModeEvents();
            this._navModeSelector.publishModes();
            if (!fullUpdate) return;

            // RUN SPEED RESTRICTION OBSERVER
            /*if (this._speedObs === undefined) {
                this._speedObs = new CJ4_SpeedObserver(this.flightPlanManager);
            } else {
                try {
                    this._speedObs.update();
                } catch (error) {
                    console.error(error);
                }
            }*/
            // FCOM 4.20.12. Terrain changes after liftoff must not move the VNAV gate.
            if (Simplane.getIsGrounded()) {
                const ias = Simplane.getIndicatedSpeed();
                if (ias < 80) this._takeoffBaro = undefined;
                if (this._pendingVNAVActivation && !this.groundNavReady(true)) this.cancelPendingVNAV();
                if (this._navModeSelector.currentLateralArmedState === LateralNavModeState.LNAV &&
                    !this.groundNavReady(false)) this._navModeSelector.cancelLnavForHeading();
                if (ias >= 100 && !Number.isFinite(this._takeoffBaro)) {
                    this._takeoffBaro = Simplane.getAltitude();
                }
            }
            if (this._pendingVNAVActivation) {
                const altitude = this.vnavDepartureHeight();
                if (this.pendingVNAVBlocked() || !SimVar.GetSimVarValue("L:AP_VNAV_ARMED", "number")) {
                    this.cancelPendingVNAV();
                }
                else if (Number.isFinite(altitude) && altitude >= 400 && !Simplane.getIsGrounded()) {
                    this._pendingVNAVActivation = false;
                    // VNAV engagement selects the actual A/T mode, including disarmed A/T.
                    this._navModeSelector.onNavChangedEvent('VNAV_PRESSED');
                }
            }
            if (!Simplane.getIsGrounded() && Number.isFinite(this._takeoffBaro) &&
                (this.vnavDepartureHeight() >= 400 || this.currentFlightPhase > FlightPhase.FLIGHT_PHASE_CLIMB)) {
                this._takeoffBaro = undefined;
            }
            //IDLE at 25' RA if AT still engaged.
            const landingPhase = SimVar.GetSimVarValue("L:AIRLINER_FLIGHT_PHASE", "number");
            const landing = (landingPhase === 5 || landingPhase === 6) && !this._navModeSelector.togaPushedForTO &&
                this._navModeSelector.currentVerticalActiveState !== VerticalNavModeState.GA;
            if (!landing || !Simplane.getIsGrounded()) {
                this.landingReverseAvail = false;
                this._touchdownRequest = undefined;
            }
            if (!landing) this.throttleHasIdled = false;
            if (landing) {
                let altitude = Simplane.getAltitudeAboveGround();
                if (Number.isFinite(altitude) && altitude < 25 && this.throttleHasIdled === false &&
                    Simplane.getAutoPilotThrottleArmed() && this._navModeSelector.currentAutoThrottleStatus !== AutoThrottleModeState.NONE &&
                    !this._navModeSelector._servoOverride && this._navModeSelector.currentAutoThrottleStatus !== AutoThrottleModeState.HOLD) {
                    this._navModeSelector.currentAutoThrottleStatus = AutoThrottleModeState.IDLE;
                    SimVar.SetSimVarValue("K:AP_N1_HOLD", "bool", 1);
                    SimVar.SetSimVarValue("K:AP_N1_REF_SET", "number", 0);
                    this.throttleHasIdled = true;
                }
                if (Simplane.getIsGrounded() && this.landingReverseAvail === false) {
                    // Keep the one-second reverse handoff, but only for this touchdown.
                    const request = {};
                    this._touchdownRequest = request;
                    setTimeout(() => {
                        if (this._touchdownRequest !== request) return;
                        const phase = SimVar.GetSimVarValue("L:AIRLINER_FLIGHT_PHASE", "number");
                        if (!Simplane.getIsGrounded() || (phase !== 5 && phase !== 6) ||
                            this._navModeSelector.currentVerticalActiveState === VerticalNavModeState.GA ||
                            this._navModeSelector.togaPushedForTO) {
                            this.landingReverseAvail = false;
                            return;
                        }
                        SimVar.SetSimVarValue("K:AP_N1_HOLD", "bool", 0);
                        Coherent.call("GENERAL_ENG_THROTTLE_MANAGED_MODE_SET", ThrottleMode.HOLD);
                        this._navModeSelector.currentAutoThrottleStatus = AutoThrottleModeState.NONE;
                      }, 1000);
                    this.landingReverseAvail = true;
                }
            }
            this.updateTakeoffHold();
            if (this._navModeSelector.currentVerticalActiveState === VerticalNavModeState.TO || this._navModeSelector.currentVerticalActiveState === VerticalNavModeState.GA) {
                this.handleTogaMode();
            }
            const phase = this.currentFlightPhase;
            const managed = this.getIsVNAVActive();
            if (phase < FlightPhase.FLIGHT_PHASE_TAKEOFF) {
                this.publishThrustLimit(this.getThrustTakeOffLimit() / 100);
            } else if (phase === FlightPhase.FLIGHT_PHASE_TAKEOFF || phase === FlightPhase.FLIGHT_PHASE_CLIMB) {
                if (managed) {
                    const speed = phase === FlightPhase.FLIGHT_PHASE_TAKEOFF ? this.getTakeOffManagedSpeed() : this.getClbManagedSpeed();
                    if (Number.isFinite(speed) && speed > 0) this.setAPManagedSpeed(speed, Aircraft.B777);
                }
                //Sets CLB Thrust when passing thrust reduction altitude
                const takeoff = this.departureUsesTakeoffThrust();
                if (takeoff !== undefined) {
                    const limit = takeoff ? this.getThrustTakeOffLimit() : this.getThrustClimbLimit();
                    const selector = this._navModeSelector;
                    // A new lever ceiling alone does not change an active N1 reference.
                    if (!takeoff && Number.isFinite(limit) && limit > 0 &&
                        selector.currentAutoThrottleStatus === AutoThrottleModeState.THRREF &&
                        selector.currentVerticalActiveState === VerticalNavModeState.FLC &&
                        !selector._climbRamp &&
                        Simplane.getAutoPilotThrottleArmed()) {
                        if (selector._usingTakeoffReference) {
                            selector.beginClimbThrust(limit, now);
                        } else if (selector._climbTrim && selector._climbTrim.engines) {
                            selector._thrustRefN1 = limit;
                        } else if (!Number.isFinite(selector._thrustRefN1) || Math.round(limit) !== Math.round(selector._thrustRefN1)) {
                            selector._thrustRefN1 = limit;
                            SimVar.SetSimVarValue("K:AP_N1_REF_SET", "number", Math.round(limit));
                        }
                    }
                    if (!selector._climbRamp) this.publishThrustLimit(limit / 100);
                }
            } else if (managed && phase === FlightPhase.FLIGHT_PHASE_CRUISE) {
                this.setAPManagedSpeed(this.getCrzManagedSpeed(), Aircraft.B777);
                this.publishThrustLimit(this.getThrustClimbLimit() / 100);
            }
            else if (this.currentFlightPhase === FlightPhase.FLIGHT_PHASE_DESCENT) {
                if (this.getIsVNAVActive()) {
                    let speed = this.getDesManagedSpeed();
                    this.setAPManagedSpeed(speed, Aircraft.B777);
                }
            }
            else if (this.currentFlightPhase === FlightPhase.FLIGHT_PHASE_APPROACH) {
                if (this.getIsVNAVActive()) {
                    let speed = this.getDesManagedSpeed();
                    this.setAPManagedSpeed(speed, Aircraft.B777);
                }
            }
            this.updateAutopilotCooldown = this._apCooldown;
        }
    }
    updateAutoThrottle() {
         //K:AUTO_THROTTLE_ARM ?
        const ATArmSwitchState = SimVar.GetSimVarValue("L:XMLVAR_AUTO_THROTTLE_ARM_0_STATE", "Bool");
        const ATDisconectState = SimVar.GetSimVarValue("A:AUTOTHROTTLE ACTIVE", "Bool");
        if (ATArmSwitchState && ATDisconectState) {
            //SimVar.SetSimVarValue("A:AUTOPILOT THROTTLE ARM", "Bool", false);
            //SimVar.SetSimVarValue("K:AUTO_THROTTLE_ARM", "Number", 1);
            //SimVar.GetSimVarValue("L:XMLVAR_AUTO_THROTTLE_ARM_0_STATE", "Bool", true);
        }
        else {
        }
    }
    updateTakeoffHold() {
        const selector = this._navModeSelector;
        if (!selector.togaPushedForTO) return;
        if (!Simplane.getIsGrounded() || !Simplane.getAutoPilotThrottleArmed() ||
            selector.currentAutoThrottleStatus !== AutoThrottleModeState.THRREF) {
            selector.togaPushedForTO = false;
            return;
        }
        const ias = Simplane.getIndicatedSpeed();
        if (!Number.isFinite(ias) || ias < 80) return;

        // Consume this takeoff request once, even if IAS fluctuates around 80 kt.
        selector.togaPushedForTO = false;
        selector.handleThrottleToHold();
        selector._monitorTakeoffHold = true;
        selector._togaAdvance = undefined;
    }

    handleTogaMode() {
        // A default TO state during an invalid airborne initialization is not a takeoff command.
        if (this._navModeSelector._basicModesPending) return;
        if (Simplane.getIsGrounded()) {
            this.togaSpeedSet = false;
            return;
        }
        let vSpeed = Simplane.getVerticalSpeed();
        if (vSpeed > 900) {
            if (!this.togaSpeedSet && Number.isFinite(this.v2Speed) && this.v2Speed > 0 &&
                this._navModeSelector.currentVerticalActiveState === VerticalNavModeState.TO) {
                Coherent.call("AP_SPD_VAR_SET", 1, this.v2Speed + 10);
                this.togaSpeedSet = true;
            }
            this._navModeSelector.ensureFlightLevelChange();
        }
    }
    updateAltitudeAlerting() {
        let alertState = SimVar.GetSimVarValue("L:B777_ALT_ALERT", "bool");
        let mcpAlt = Simplane.getAutoPilotDisplayedAltitudeLockValue();
        let alt = Simplane.getAltitude();
        let vSpeed = Simplane.getVerticalSpeed();
        if (vSpeed > 400) {
            if (mcpAlt - alt <= 900 && mcpAlt - alt >= 200) {
                SimVar.SetSimVarValue("L:B777_ALT_ALERT", "bool", 1);
            } 
        }
        else if (vSpeed < -400) {
            if (alt - mcpAlt <= 900 && alt - mcpAlt >= 200) {
                SimVar.SetSimVarValue("L:B777_ALT_ALERT", "bool", 1);
            }
        }
        if (alertState !== 0) {
            if (Math.abs(mcpAlt - alt) < 200 || Math.abs(mcpAlt - alt) > 900) {
                SimVar.SetSimVarValue("L:B777_ALT_ALERT", "bool", 0);
            }
        }
    }
    static stringTohhmm(value) {
        value = value.padStart(4, "0");
        const h = parseInt(value.slice(0, 2));
        const m = parseInt(value.slice(2, 4));
        return h.toFixed(0).padStart(2, "0") + ":" + m.toFixed(0).padStart(2, "0");
    }
    
    refreshGrossWeight(_force = false) {
        let gw = 0;
        let isInMetric = BaseAirliners.unitIsMetric(Aircraft.A320_NEO);
        if (isInMetric) {
            gw = Math.round(SimVar.GetSimVarValue("TOTAL WEIGHT", "kg"));
            if (this.gwUnit)
                this.gwUnit.textContent = "KG";
        }
        else {
            gw = Math.round(SimVar.GetSimVarValue("TOTAL WEIGHT", "lbs"));
            if (this.gwUnit)
                this.gwUnit.textContent = "LBS";
        }
        if ((gw != this.currentGW) || _force) {
            this.currentGW = gw;
            if (this.gwValue != null) {
                this.gwValue.textContent = this.currentGW.toString();
            }
        }
    }

    // SALTY FUNCTIONS
    // INCOMING AOC MESSAGES
    getMessages() {
        return this.messages;
    }
    getMessage(id, type) {
        const messages = this.messages;
        const currentMessageIndex = messages.findIndex(m => m["id"].toString() === id.toString());
        if (type === 'previous') {
            if (messages[currentMessageIndex - 1]) {
                return messages[currentMessageIndex - 1];
            }
            return null;
        } else if (type === 'next') {
            if (messages[currentMessageIndex + 1]) {
                return messages[currentMessageIndex + 1];
            }
            return null;
        }
        return messages[currentMessageIndex];
    }
    getMessageIndex(id) {
        return this.messages.findIndex(m => m["id"].toString() === id.toString());
    }
    addMessage(message) {
        this.messages.unshift(message);
        const cMsgCnt = SimVar.GetSimVarValue("L:B777_COMPANY_MSG_COUNT", "Number");
        SimVar.SetSimVarValue("L:B777_COMPANY_MSG_COUNT", "Number", cMsgCnt + 1);
    }
    deleteMessage(id) {
        if (!this.messages[id]["opened"]) {
            const cMsgCnt = SimVar.GetSimVarValue("L:B777_COMPANY_MSG_COUNT", "Number");
            SimVar.SetSimVarValue("L:B777_COMPANY_MSG_COUNT", "Number", cMsgCnt <= 1 ? 0 : cMsgCnt - 1);
        }
        this.messages.splice(id, 1);
    }

    // OUTGOING/SENT AOC MESSAGES

    /* Delay when uplinking data */
    getUplinkDelay() {
        return 1000 + 750 * Math.random();
    }
    /* Delay when inserting data */
    getInsertDelay() {
        return 650 + 500 * Math.random();
    }
    getSentMessages() {
        return this.sentMessages;
    }
    getSentMessage(id, type) {
        const messages = this.sentMessages;
        const currentMessageIndex = messages.findIndex(m => m["id"].toString() === id.toString());
        if (type === 'previous') {
            if (messages[currentMessageIndex - 1]) {
                return messages[currentMessageIndex - 1];
            }
            return null;
        } else if (type === 'next') {
            if (messages[currentMessageIndex + 1]) {
                return messages[currentMessageIndex + 1];
            }
            return null;
        }
        return messages[currentMessageIndex];
    }
    getSentMessageIndex(id) {
        return this.sentMessages.findIndex(m => m["id"].toString() === id.toString());
    }
    addSentMessage(message) {
        this.sentMessages.unshift(message);
    }
    deleteSentMessage(id) {
        this.sentMessages.splice(id, 1);
    }
    getTimeString(time) {
        var hours = time.getUTCHours();
        hours = hours.toString();
        hours = hours.padStart(2, "0");
        var minutes = time.getUTCMinutes();
        minutes = minutes.toString();
        minutes = minutes.padStart(2, "0");
        var timeString = hours + minutes + "Z";
        return timeString
    }

    /* VISUALS */

    _formatCell(str) {
        return str
            .replace(/{white}/g, "<span class='white'>")
            .replace(/{blue}/g, "<span class='blue'>")
            .replace(/{yellow}/g, "<span class='yellow'>")
            .replace(/{green}/g, "<span class='green'>")
            .replace(/{red}/g, "<span class='red'>")
            .replace(/{magenta}/g, "<span class='magenta'>")
            .replace(/{inop}/g, "<span class='inop'>")
            .replace(/{small}/g, "<span class='s-text'>")
            .replace(/{sp}/g, "&nbsp;")
            .replace(/{end}/g, "</span>");
    }

    getTitle() {
        if (this._title === undefined) {
            this._title = this._titleElement.textContent;
        }
        return this._title;
    }
    setTitle(content) {
        let color = content.split("[color]")[1];
        if (!color) {
            color = "white";
        }
        this._title = content.split("[color]")[0];
        this._titleElement.classList.remove("white", "blue", "yellow", "green", "red", "inop", "magenta");
        this._titleElement.classList.add(color);
        this._titleElement.innerHTML = this._title;
    }
    getPageCurrent() {
        if (this._pageCurrent === undefined) {
            this._pageCurrent = parseInt(this._pageCurrentElement.textContent);
        }
        return this._pageCurrent;
    }
    setPageCurrent(value) {
        if (typeof (value) === "number") {
            this._pageCurrent = value;
        }
        else if (typeof (value) === "string") {
            this._pageCurrent = parseInt(value);
        }
        this._pageCurrentElement.textContent = (this._pageCurrent > 0 ? this._pageCurrent : "") + "";
    }
    getPageCount() {
        if (this._pageCount === undefined) {
            this._pageCount = parseInt(this._pageCountElement.textContent);
        }
        return this._pageCount;
    }
    setPageCount(value) {
        if (typeof (value) === "number") {
            this._pageCount = value;
        }
        else if (typeof (value) === "string") {
            this._pageCount = parseInt(value);
        }
        this._pageCountElement.textContent = (this._pageCount > 0 ? this._pageCount : "") + "";
        if (this._pageCount === 0) {
            this.getChildById("page-slash").textContent = "";
        }
        else {
            this.getChildById("page-slash").textContent = "/";
        }
    }
    getLabel(row, col = 0) {
        if (!this._labels[row]) {
            this._labels[row] = [];
        }
        return this._labels[row][col];
    }
    setLabel(label, row, col = -1) {
        if (col >= this._labelElements[row].length) {
            return;
        }
        if (!this._labels[row]) {
            this._labels[row] = [];
        }
        if (!label) {
            label = "";
        }
        if (col === -1) {
            for (let i = 0; i < this._labelElements[row].length; i++) {
                this._labels[row][i] = "";
                this._labelElements[row][i].textContent = "";
            }
            col = 0;
        }
        if (label === "__FMCSEPARATOR") {
            label = "---------------------------";
        }
        if (label !== "") {
            let color = label.split("[color]")[1];
            if (!color) {
                color = "white";
            }
            let e = this._labelElements[row][col];
            e.classList.remove("white", "blue", "yellow", "green", "red", "inop", "magenta");
            e.classList.add(color);
            label = label.split("[color]")[0];
        }
        this._labels[row][col] = label;
        this._labelElements[row][col].textContent = label;
    }
    getLine(row, col = 0) {
        if (!this._lines[row]) {
            this._lines[row] = [];
        }
        return this._lines[row][col];
    }
    setLine(content, row, col = -1) {
        if (col >= this._lineElements[row].length) {
            return;
        }
        if (!content) {
            content = "";
        }
        if (!this._lines[row]) {
            this._lines[row] = [];
        }
        if (col === -1) {
            for (let i = 0; i < this._lineElements[row].length; i++) {
                this._lines[row][i] = "";
                this._lineElements[row][i].textContent = "";
            }
            col = 0;
        }
        if (content === "__FMCSEPARATOR") {
            content = "------------------------";
        }
        if (content !== "") {
            if (content.indexOf("[s-text]") !== -1) {
                content = content.replace("[s-text]", "");
                this._lineElements[row][col].classList.add("s-text");
            }
            else {
                this._lineElements[row][col].classList.remove("s-text");
            }
            let color = content.split("[color]")[1];
            if (!color) {
                color = "white";
            }
            let e = this._lineElements[row][col];
            e.classList.remove("white", "blue", "yellow", "green", "red", "magenta", "inop");
            e.classList.add(color);
            content = content.split("[color]")[0];
        }
        content = content.replace("\<", "&lt");
        this._lines[row][col] = content;
        this._lineElements[row][col].innerHTML = this._lines[row][col];
    }
    get inOut() {
        return this.getInOut();
    }
    getInOut() {
        if (this._inOut === undefined) {
            this._inOut = this._inOutElement.textContent;
        }
        return this._inOut;
    }
    set inOut(v) {
        this.setInOut(v);
    }
    setInOut(content) {
        this._inOut = content;
        this._inOutElement.textContent = this._inOut;
        if (content === FMCMainDisplay.clrValue) {
            this._inOutElement.style.paddingLeft = "8%";
        }
        else {
            this._inOutElement.style.paddingLeft = "";
        }
    }
    setTemplate(template) {
        if (template[0]) {
            this.setTitle(template[0][0]);
            this.setPageCurrent(template[0][1]);
            this.setPageCount(template[0][2]);
        }
        for (let i = 0; i < 6; i++) {
            let tIndex = 2 * i + 1;
            if (template[tIndex]) {
                if (template[tIndex][1] !== undefined) {
                    this.setLabel(template[tIndex][0], i, 0);
                    this.setLabel(template[tIndex][1], i, 1);
                    this.setLabel(template[tIndex][2], i, 2);
                    this.setLabel(template[tIndex][3], i, 3);
                }
                else {
                    this.setLabel(template[tIndex][0], i, -1);
                }
            }
            tIndex = 2 * i + 2;
            if (template[tIndex]) {
                if (template[tIndex][1] !== undefined) {
                    this.setLine(template[tIndex][0], i, 0);
                    this.setLine(template[tIndex][1], i, 1);
                    this.setLine(template[tIndex][2], i, 2);
                    this.setLine(template[tIndex][3], i, 3);
                }
                else {
                    this.setLine(template[tIndex][0], i, -1);
                }
            }
        }
        if (template[13]) {
            this.setInOut(template[13][0]);
        }
        SimVar.SetSimVarValue("L:AIRLINER_MCDU_CURRENT_FPLN_WAYPOINT", "number", this.currentFlightPlanWaypointIndex);
        // Apply formatting helper to title page, lines and labels
        if (this._titleElement !== null) {
            this._titleElement.innerHTML = this._formatCell(this._titleElement.innerHTML);
        }
        this._lineElements.forEach((row) => {
            row.forEach((column) => {
                if (column !== null) {
                    column.innerHTML = this._formatCell(column.innerHTML);
                }
            });
        });
        this._labelElements.forEach((row) => {
            row.forEach((column) => {
                if (column !== null) {
                    column.innerHTML = this._formatCell(column.innerHTML);
                }
            });
        });
    }

    //basic Javascript Function
    indexOf(str, searchValue, fromIndex = 0) {
        if (fromIndex < 0) {
            fromIndex = 0;
        } else if (fromIndex >= str.length) {
            return -1;
        }
    
        for (let i = fromIndex; i < str.length; i++) {
            if (str.substring(i, i + searchValue.length) === searchValue) {
                return i;
            }
        }
    
        return -1;
    }
}
B777_FMC_MainDisplay._v1s = [
    [130, 156],
    [128, 154],
    [127, 151],
    [125, 149],
    [123, 147],
    [122, 145],
    [121, 143],
    [120, 143],
    [120, 143],
    [120, 142],
    [119, 142],
    [119, 142],
    [119, 142],
    [119, 141],
    [118, 141],
    [118, 141],
    [118, 140],
    [118, 140],
    [117, 140],
    [117, 140],
];
B777_FMC_MainDisplay._vRs = [
    [130, 158],
    [128, 156],
    [127, 154],
    [125, 152],
    [123, 150],
    [122, 148],
    [121, 147],
    [120, 146],
    [120, 146],
    [120, 145],
    [119, 145],
    [119, 144],
    [119, 144],
    [119, 143],
    [118, 143],
    [118, 142],
    [118, 142],
    [118, 141],
    [117, 141],
    [117, 140],
];
B777_FMC_MainDisplay._v2s = [
    [135, 163],
    [133, 160],
    [132, 158],
    [130, 157],
    [129, 155],
    [127, 153],
    [127, 151],
    [126, 150],
    [125, 150],
    [125, 149],
    [124, 149],
    [124, 148],
    [124, 148],
    [123, 147],
    [123, 146],
    [123, 146],
    [123, 145],
    [122, 145],
    [122, 144],
    [121, 144],
];
registerInstrument("fmc-b777-main-display", B777_FMC_MainDisplay);