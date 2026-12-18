var B777_LowerEICAS_INFO;
(function (B777_LowerEICAS_INFO) {
    // HS-DISP: INFO key now shows a maintenance data page.
    // The old autopilot debug readout is kept: set L:B777_INFO_DEBUG to 1 to show it.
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
            this.el = (id) => this.querySelector("#" + id);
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
            this.maintPage.style.display = debugOn ? "none" : "";
            this.debugPage.style.display = debugOn ? "" : "none";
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
                this.setText("EGT_" + i, egt.toFixed(0), egt > 1090);
                this.setText("N2_" + i, n2.toFixed(1));
                this.setText("OILP_" + i, oilP.toFixed(0), running && oilP < 10);
                this.setText("OILT_" + i, oilT.toFixed(0), oilT > 165);
                this.setText("VIB_" + i, vib.toFixed(1), vib > 4);
                this.setText("HRS_" + i, hrs.toFixed(1));
            }
            for (let i = 1; i <= 3; i++) {
                const p = SimVar.GetSimVarValue("HYDRAULIC PRESSURE:" + i, "psi");
                this.setText("HYD_" + i, (Math.round(p / 10) * 10).toFixed(0), p < 1200);
            }
            this.setText("APU_RPM", SimVar.GetSimVarValue("APU PCT RPM", "percent").toFixed(0));
            for (let i = 1; i <= 2; i++) {
                const v = SimVar.GetSimVarValue("ELECTRICAL BATTERY VOLTAGE:" + i, "volts");
                this.setText("BATT_" + i, v.toFixed(0), v < 22);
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
