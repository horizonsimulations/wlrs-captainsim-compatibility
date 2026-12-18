class FMC_MAINT_ADIRU_Monitor {
    static ShowPage(fmc) {
        fmc.clearDisplay();

        let displayedState;

        const updateView = () => {
            const state = SimVar.GetSimVarValue("L:B777_ADIRU_STATE", "Enum");
            if (state === displayedState) return;
            displayedState = state;
            const adiruState = ["NOT ALIGNED[color]red", "ALIGNING[color]yellow", "ALIGNED[color]green"][state] || "FAILED[color]red";
            fmc.setTemplate([
                ["ADIRU MONITOR"],
                [],
                ["ADIRU STATUS", adiruState],
                ["", ""],
                ["<UPDATE ADIRU STATUS", ""],
                ["", ""],
                ["<ADIRU INSTANT ALIGN", ""],
                ["", ""],
                ["", ""],
                ["", ""],
                ["", ""],
                ["", "", "__FMCSEPARATOR"],
                ["<INDEX", ""]
            ]);
        }
        fmc.pageUpdate = updateView;
        fmc.refreshPageCallback = updateView;
        updateView();

        fmc.onLeftInput[2] = () => {
            const state = SimVar.GetSimVarValue("L:B777_ADIRU_STATE", "Enum");
            if (!SimVar.GetSimVarValue("L:B777_ADIRU_BUTTON_STATE", "Bool")) {
                fmc.showErrorMessage("ADIRU BUTTON OFF");
            } else if (!SimVar.GetSimVarValue("CIRCUIT ON:9", "Bool")) {
                fmc.showErrorMessage("ADIRU NO POWER");
            } else if (state === 1) {
                fmc.HorizonSimBase.adiru.instantAlignRequested = true;
            } else if (state !== 2) {
                fmc.showErrorMessage(state === -1 ? "ADIRU FAILED" : "ADIRU NOT READY");
            }
        };

        fmc.onLeftInput[1] = () => {
            FMC_MAINT_ADIRU_Monitor.ShowPage(fmc);
        }
                  
        fmc.onLeftInput[5] = () => {
            FMC_MAINT_Index.ShowPage(fmc);
        }
    }
}