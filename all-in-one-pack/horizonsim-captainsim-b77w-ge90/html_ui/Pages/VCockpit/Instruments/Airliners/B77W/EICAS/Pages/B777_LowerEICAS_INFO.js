var B777_LowerEICAS_INFO;
(function (B777_LowerEICAS_INFO) {
    // HS-DISP: INFO key now shows a maintenance data page.
    // The old autopilot debug readout is kept: set L:B777_INFO_DEBUG to 1 to show it.
    const DASHES = "--";
    // Missing or non-finite SimVar values show dashes (FCOM 10.40.2), never "NaN".
    const finite = (v) => typeof v === "number" && isFinite(v);
    const fmt = (v, digits) => finite(v) ? v.toFixed(digits) : DASHES;
    class Display extends Airliners.EICASTemplateElement {
        constructor() {
            super();
            this.isInitialised = false;
            this.timer = 0;
        }
        get templateID() { return "B777LowerEICASINFOTemplate" }
        connectedCallback() {
            super.connectedCallback();
            TemplateElement.call(this, this.init.bind(this));
        }
        init() {
            // Lookups are cached; init() may run twice (connectedCallback and EICASPage.init).
            this.cache = {};
            this.el = (id) => this.cache[id] || (this.cache[id] = this.querySelector("#" + id));
            this.debugShown = undefined;
            this.maintPage = this.el("MaintPage");
            this.debugPage = this.el("DebugPage");
            this.debug = [];
            for (let i = 1; i <= 8; i++)
                this.debug[i] = this.el("debug" + i);
            this.isInitialised = true;
        }
        setText(id, text, amber = false) {
            const t = this.el(id);
            if (!t)
                return;
            if (t.textContent !== text)
                t.textContent = text;
            if (t.classList.contains("Amber") !== amber)
                t.classList.toggle("Amber", amber);
        }
        update(_deltaTime) {
            if (!this.isInitialised)
                return;
            this.timer -= _deltaTime;
            if (this.timer > 0)
                return;
            this.timer = 250;
            const debugOn = SimVar.GetSimVarValue("L:B777_INFO_DEBUG", "number") == 1;
            if (debugOn !== this.debugShown) {
                this.debugShown = debugOn;
                this.maintPage.style.display = debugOn ? "none" : "";
                this.debugPage.style.display = debugOn ? "" : "none";
            }
            if (debugOn)
                this.updateDebug();
            else
                this.updateMaint();
        }
        updateMaint() {
            for (let i = 1; i <= 2; i++) {
                const egt = SimVar.GetSimVarValue("ENG EXHAUST GAS TEMPERATURE:" + i, "celsius");
                const n2 = SimVar.GetSimVarValue("ENG N2 RPM:" + i, "percent");
                const oilP = SimVar.GetSimVarValue("GENERAL ENG OIL PRESSURE:" + i, "psi");
                const oilT = SimVar.GetSimVarValue("GENERAL ENG OIL TEMPERATURE:" + i, "celsius");
                const vib = SimVar.GetSimVarValue("ENG VIBRATION:" + i, "number");
                const hrs = SimVar.GetSimVarValue("GENERAL ENG ELAPSED TIME:" + i, "hours");
                const running = SimVar.GetSimVarValue("GENERAL ENG COMBUSTION:" + i, "bool");
                this.setText("EGT_" + i, fmt(egt, 0), egt > 1090);
                this.setText("N2_" + i, fmt(n2, 1));
                this.setText("OILP_" + i, fmt(oilP, 0), !!running && finite(oilP) && oilP < 10);
                this.setText("OILT_" + i, fmt(oilT, 0), oilT > 165);
                this.setText("VIB_" + i, fmt(vib, 1), vib > 4);
                this.setText("HRS_" + i, fmt(hrs, 1));
            }
            // HS-DISP: HYD-01. Columns L, C, R (HYD_1..3) show the modeled system pressures that HYD, STAT
            // and the HYD PRESS SYS cautions use (L:B777_HYD_PRESS_L/C/R, written by HorizonSimBase.updateHydraulics).
            // The raw HYDRAULIC PRESSURE:n indices are single legacy pumps (2 = R engine, 3 = C1), not systems.
            // Zero is a valid pressure. Amber below 2600 psi, the panel.xml HYD PRESS SYS caution limit.
            const hydSides = ["L", "C", "R"];
            for (let i = 1; i <= 3; i++) {
                const p = SimVar.GetSimVarValue("L:B777_HYD_PRESS_" + hydSides[i - 1], "psi");
                this.setText("HYD_" + i, finite(p) ? (Math.round(p / 10) * 10).toFixed(0) : DASHES, finite(p) && p < 2600);
            }
            this.setText("APU_RPM", fmt(SimVar.GetSimVarValue("APU PCT RPM", "percent"), 0));
            for (let i = 1; i <= 2; i++) {
                const v = SimVar.GetSimVarValue("ELECTRICAL BATTERY VOLTAGE:" + i, "volts");
                this.setText("BATT_" + i, fmt(v, 0), finite(v) && v < 22);
            }
            const adiru = SimVar.GetSimVarValue("L:B777_ADIRU_STATE", "Enum");
            const adiruText = adiru >= 2 ? "NAV" : adiru == 1 ? "ALIGN" : "OFF";
            this.setText("ADIRU", adiruText, adiru < 2);
        }
        updateDebug() {
            const fmaValues = localStorage.getItem("CJ4_fmaValues");
            if (!fmaValues)
                return;
            const v = JSON.parse(fmaValues);
            this.debug[1].textContent = "ACTIVE PITCH MODE: " + v.verticalMode;
            this.debug[2].textContent = "ARMED ALTITUDE: " + v.altitudeArmed;
            this.debug[3].textContent = "ACTIVE ROLL MODE: " + v.lateralMode;
            this.debug[4].textContent = "ARMED ROLL MODE: " + v.lateralArmed;
            this.debug[5].textContent = "VNAV ARMED STATE: " + v.vnavArmed;
            this.debug[6].textContent = "APPROACH VERT ARMED: " + v.approachVerticalArmed;
            this.debug[7].textContent = "APPROACH ACTIVE: " + v.approachActive;
        }
    }
    B777_LowerEICAS_INFO.Display = Display;
})(B777_LowerEICAS_INFO || (B777_LowerEICAS_INFO = {}));
customElements.define("b777-lower-eicas-info", B777_LowerEICAS_INFO.Display);
