class HorizonSimADIRU {
    //https://www.youtube.com/watch?v=1JyzVI5DX5E
    constructor() {
    }
    init() {
        this.resetTimers();
        this.currentPhase = !!SimVar.GetSimVarValue("SIM ON GROUND", "Bool");
        this.hasTO = !this.currentPhase;
        this.hasLanded = false;
        this.lastTime = SimVar.GetSimVarValue("E:SIMULATION TIME", "seconds");
    }
    resetTimers() {
        this.resetInitalTimer = 30;       //reset duration
        this.adiruTimer = 7 * 60;     //implement a better ADIRU logic later
        this.instantAlignRequested = false;
    }
    update(electricityIsAvail, _deltaTime) {
        // Calculate deltatime
        const timeNow = SimVar.GetSimVarValue("E:SIMULATION TIME", "seconds");
        let elapsed = Number.isFinite(timeNow) && Number.isFinite(this.lastTime)
            ? Math.max(0, timeNow - this.lastTime)
            : Math.max(0, _deltaTime || 0) / 1000;
        this.lastTime = timeNow;

        //phase change logic for ADIRU handler
        const onGround = !!SimVar.GetSimVarValue("SIM ON GROUND", "Bool");
        if (onGround !== this.currentPhase) {
            this.hasLanded = onGround;
            this.hasTO = !onGround;
            this.currentPhase = onGround;
        }
        SimVar.SetSimVarValue("L:B777_Plane_Landed", "Bool", this.hasLanded);
        SimVar.SetSimVarValue("L:B777_Plane_TookOff", "Bool", this.hasTO);

        //ADIRU handler logic
        const buttonOn = SimVar.GetSimVarValue("L:B777_ADIRU_BUTTON_STATE", "Bool");
        const state = SimVar.GetSimVarValue("L:B777_ADIRU_STATE", "Enum");
        const enginesRunning = SimVar.GetSimVarValue("ENG COMBUSTION:1", "Bool") || SimVar.GetSimVarValue("ENG COMBUSTION:2", "Bool");
        const shutdownAllowed = onGround && (!this.hasLanded || !enginesRunning);
        let nextState = state;

        if (!electricityIsAvail || (!buttonOn && shutdownAllowed)) {
            this.resetTimers();
            nextState = 0;
        } else if (state === -1) {
            //fail state
            this.resetTimers();
        } else if (buttonOn && state !== 2) {
            //initial/reset
            if (state === 0) {
                const used = Math.min(elapsed, this.resetInitalTimer);
                this.resetInitalTimer -= used;
                elapsed -= used;
                if (this.resetInitalTimer === 0) nextState = 1;
            }

            //align ADIRU
            if (nextState === 1) {
                this.adiruTimer = this.instantAlignRequested ? 0 : Math.max(0, this.adiruTimer - elapsed);
                if (this.adiruTimer === 0) nextState = 2;
            }
        }

        this.instantAlignRequested = false;
        if (nextState === 2) this.adiruTimer = 0;
        if (nextState !== state) SimVar.SetSimVarValue("L:B777_ADIRU_STATE", "Enum", nextState);
        const secondsLeft = nextState === 1 ? Math.ceil(this.adiruTimer) : 0;
        SimVar.SetSimVarValue("L:B777_ADIRU_TIME_LEFT", "Enum", secondsLeft);
    }
}
