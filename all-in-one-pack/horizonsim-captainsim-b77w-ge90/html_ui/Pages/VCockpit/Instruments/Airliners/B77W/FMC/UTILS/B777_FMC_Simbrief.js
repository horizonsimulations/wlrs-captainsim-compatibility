class FMC_Utils_Simbrief {
    static ShowPage(fmc) {
        fmc.clearDisplay();
        let simbriefId = WTDataStore.get("OPTIONS_SIMBRIEF_ID", "");
        let simbriefUser = WTDataStore.get("OPTIONS_SIMBRIEF_USER", "");

        fmc.setTemplate([
            ["SIMBRIEF"],
            ["SIMBRIEF ID", ""],
            [`[${simbriefId}]`, ``],
            ["SIMBRIEF USERNAME", ""],
            [`[${simbriefUser}]`, ""],
            ["STATUS", ""],
            [fmc._ofpStatus || "UNCHECKED", "CHECK>"],
            ["", ""],
            ["", ""],
            ["", ""],
            ["", ""],
            ["\xa0RETURN TO", ""],
            ["<UTILS", ""]
        ]);
        
        const setAccount = useId => {
            const value = String(fmc.inOut || "").trim();
            fmc.clearUserInput();
            if (!value) return;
            const clear = value === FMCMainDisplay.clrValue || value === "DELETE";
            if (!clear && useId && !/^\d{1,7}$/.test(value)) {
                fmc.showErrorMessage("CHECK PILOT ID");
                return;
            }
            WTDataStore.set(useId ? "OPTIONS_SIMBRIEF_ID" : "OPTIONS_SIMBRIEF_USER", clear ? "" : value);
            if (!clear) WTDataStore.set(useId ? "OPTIONS_SIMBRIEF_USER" : "OPTIONS_SIMBRIEF_ID", "");
            fmc._ofpRequest = undefined;
            fmc._ofpStatus = "";
            fmc.simbrief.rteUplinkReady = false;
            fmc.simbrief.perfUplinkReady = false;
            FMC_Utils_Simbrief.ShowPage(fmc);
        };
        /* LSK1 */
        fmc.onLeftInput[0] = () => setAccount(true);
        /* LSK2 */
        fmc.onLeftInput[1] = () => setAccount(false);
        fmc.onRightInput[2] = async () => {
            if (typeof getSimBriefPlan !== "function") {
                fmc._ofpStatus = "LINK NOT LOADED";
                FMC_Utils_Simbrief.ShowPage(fmc);
                return;
            }
            // Join a request started on RTE or PERF and show its result here.
            let check = fmc.onRightInput[2];
            try {
                const pending = getSimBriefPlan(fmc);
                FMC_Utils_Simbrief.ShowPage(fmc);
                check = fmc.onRightInput[2];
                await pending;
            } catch (error) {
                if (fmc.onRightInput[2] === check) fmc._ofpStatus = "REQUEST ERROR";
            } finally {
                if (fmc.onRightInput[2] === check) FMC_Utils_Simbrief.ShowPage(fmc);
            }
        };

        /* LSK6 */
        fmc.onLeftInput[5] = () => {
            FMC_Utils.ShowPage1(fmc);
        }
    }
}