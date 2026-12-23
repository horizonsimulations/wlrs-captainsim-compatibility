var B777_LowerEICAS_Stat;
(function (B777_LowerEICAS_Stat) {
    // HS-DISP (DISP-01): STATUS display.
    // Layout and behaviour follow the LATAM B777 FCOM (GE90-115BL):
    //   1.30.19 / 1.40.9  - OXYGEN shows CREW PRESS only; passenger oxygen is chemical generators (no pressure).
    //   13.10.3           - hydraulic QTY flags: LO (amber), RF and OF (white, inhibited in flight).
    //   15.10.16-17       - status messages, PG n/m page number, STAT switch pages through messages.
    //   15.20.3           - the most recent status message is shown at the top of the list.
    //   10.40.2           - indications are replaced by dashes when source data is not available.
    const DASHES = "--";

    // Crew oxygen cylinder pressure (PSI).
    // No reliable source exists: MSFS has no oxygen SimVar, the Captain Sim interior XML only gives the
    // PASS OXYGEN switch a tooltip, and the Captain Sim system WASM exposes no oxygen variable.
    // The original hard-coded reading is kept as a documented static value until a systems model exists.
    const CREW_OXY_PRESS_STATIC = 1750;

    // Hydraulic reservoir flag limits (1.00 = normal service level).
    // PROVISIONAL: the FCOM documents the flags but not the limits. LO 0.50 is borrowed from the Boeing
    // HYD QTY HALF logic (public 787 material); RF and OF are engineering estimates. Confirm before tuning.
    const HYD_QTY_LO = 0.50;
    const HYD_QTY_RF = 0.70;
    const HYD_QTY_OF = 1.20;
    // Matches B777_LowerEICAS_INFO.js low hydraulic pressure amber threshold.
    const HYD_PRESS_LOW = 2600;

    const STATUS_LINES_PER_PAGE = 6;

    // Status message definitions: { text, isActive(data) }.
    // Real status message names come from the Dispatch Deviation Guide, which is not available to the project.
    // Entries marked PROVISIONAL use readable conditions but unverified names.
    // Other systems can add definitions with B777_LowerEICAS_Stat.addStatusMessage({ text, isActive }).
    const statusMessageDefs = [
        // PROVISIONAL name. Condition: reservoir quantity below the LO limit (same condition as the LO flag).
        { text: "HYD QTY L", isActive: d => d.hydQty.L !== null && d.hydQty.L < HYD_QTY_LO },
        { text: "HYD QTY C", isActive: d => d.hydQty.C !== null && d.hydQty.C < HYD_QTY_LO },
        { text: "HYD QTY R", isActive: d => d.hydQty.R !== null && d.hydQty.R < HYD_QTY_LO },
    ];
    function addStatusMessage(def) {
        if (def && typeof def.text === "string" && typeof def.isActive === "function")
            statusMessageDefs.push(def);
    }
    B777_LowerEICAS_Stat.addStatusMessage = addStatusMessage;

    function finite(value) {
        return (typeof value === "number" && isFinite(value)) ? value : null;
    }
    function pad2(value) {
        return String(value).padStart(2, "0");
    }

    class Display extends Airliners.EICASTemplateElement {
        constructor() {
            super();
            this.isInitialised = false;
        }
        get templateID() { return "B777LowerEICASStatTemplate"; }
        connectedCallback() {
            super.connectedCallback();
            TemplateElement.call(this, this.init.bind(this));
        }
        init() {
            // init() runs from connectedCallback and again from Airliners.EICASPage.init(); keep it idempotent.
            this.currentAPUCoolndex = 0;
            this.months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];


            this.apuEGTCool = []; //will be added later
            // HS-DISP: query inside this page instead of the whole document.
            this.date = this.querySelector("#date");
            this.utcTime = this.querySelector("#utctime");
            this.elapsedTime = this.querySelector("#elapsedtime");
            this.apuRPM = this.querySelector('#RPM');
            this.apuEGT = this.querySelector('#EGT');
            this.apuPress = this.querySelector('#apuOilPress');
            this.apuTemp = this.querySelector('#apuOilTemp');
            this.apuQty = this.querySelector('#apuOilQty');
            this.apuEGTUnit = this.querySelector("#egt-unit");
            this.apuOilPressUnit = this.querySelector("#press-unit");
            this.apuOilTempUnit = this.querySelector("#oilTemp-unit");
            this.hydraulicL = this.querySelector('#pressL');
            this.hydraulicC = this.querySelector('#pressC');
            this.hydraulicR = this.querySelector('#pressR');
            this.hydQtyL = this.querySelector("#hydQtyL");
            this.hydQtyC = this.querySelector("#hydQtyC");
            this.hydQtyR = this.querySelector("#hydQtyR");
            this.hydFlags = {
                L: this.querySelector("#hydFlagL"),
                C: this.querySelector("#hydFlagC"),
                R: this.querySelector("#hydFlagR"),
            };
            this.crewOxyPress = this.querySelector("#crewOxyPress");
            this.statusLines = [];
            for (let i = 0; i < STATUS_LINES_PER_PAGE; i++)
                this.statusLines.push(this.querySelector("#statusMsg" + i));
            this.statusPageText = this.querySelector("#statusPage");

            if (!this.apuEGT || !this.statusPageText) {
                // Template not stamped yet; the next init() call completes the set-up.
                return;
            }

            this.apuEGT.textContent = "";
            this.apuEGTUnit.textContent = "";
            this.apuOilTempUnit.textContent = "";
            this.apuOilPressUnit.textContent = "";
            this.apuPress.textContent = "";
            this.apuTemp.textContent = "";
            this.apuQty.textContent = "";

            if (!this.statusOrder) {
                // text -> activation sequence; preserved across init() calls and page changes.
                this.statusOrder = new Map();
                this.statusSequence = 0;
                this.statusPage = 0;
                this.activeStatus = [];
            }
            this.wasHidden = true;
            this.isInitialised = true;
        }

        update(_deltaTime) {
            if (!this.isInitialised)
                return;
            if (this.style.display === "none") {
                this.wasHidden = true;
                return;
            }
            if (this.wasHidden) {
                // Page (re-)entry: always start at status page 1 (FCOM 15.10.16).
                this.wasHidden = false;
                this.statusPage = 0;
            }
            const data = this.readData();
            this.updateHydraulic(data);
            this.updateAPUData();
            this.updateOxygen();
            this.updateStatusMessages(data);
            this.updateClock(_deltaTime);
        }

        readData() {
            const ground = !!SimVar.GetSimVarValue("SIM ON GROUND", "bool");
            const qty = (index) => {
                const v = finite(SimVar.GetSimVarValue("HYDRAULIC RESERVOIR PERCENT:" + index, "percent"));
                return v === null ? null : v / 100;
            };
            return {
                ground: ground,
                // Index order matches B777_LowerEICAS_HYD.js and HorizonSimBase.updateHydraulics: 1 = L, 3 = C, 2 = R.
                hydQty: { L: qty(1), C: qty(3), R: qty(2) },
                hydPress: {
                    L: finite(SimVar.GetSimVarValue("L:B777_HYD_PRESS_L", "psi")),
                    C: finite(SimVar.GetSimVarValue("L:B777_HYD_PRESS_C", "psi")),
                    R: finite(SimVar.GetSimVarValue("L:B777_HYD_PRESS_R", "psi")),
                },
            };
        }

        setText(element, text) {
            if (element && element.textContent !== text)
                element.textContent = text;
        }

        updateHydraulic(data) {
            const pressEls = { L: this.hydraulicL, C: this.hydraulicC, R: this.hydraulicR };
            const qtyEls = { L: this.hydQtyL, C: this.hydQtyC, R: this.hydQtyR };

            for (const side of ["L", "C", "R"]) {
                const press = data.hydPress[side];
                const qty = data.hydQty[side];
                const pressEl = pressEls[side];
                const qtyEl = qtyEls[side];
                this.setText(pressEl, press === null ? DASHES : press.toFixed(0));
                if (pressEl && pressEl.classList) {
                    pressEl.classList.toggle("Amber", press !== null && press < HYD_PRESS_LOW);
                }
                this.setText(qtyEl, qty === null ? DASHES : qty.toFixed(2));
                if (qtyEl && qtyEl.classList) {
                    qtyEl.classList.toggle("Amber", qty !== null && qty < HYD_QTY_LO);
                }
                this.updateHydFlag(this.hydFlags[side], qty, data.ground);
            }
        }

        updateHydFlag(flag, qty, ground) {
            if (!flag)
                return;
            let text = "";
            if (qty !== null) {
                if (qty < HYD_QTY_LO)
                    text = "LO";
                else if (ground && qty < HYD_QTY_RF)
                    text = "RF";
                else if (ground && qty > HYD_QTY_OF)
                    text = "OF";
            }
            this.setText(flag, text);
            flag.classList.toggle("Amber", text === "LO");
        }

        updateOxygen() {
            this.setText(this.crewOxyPress, CREW_OXY_PRESS_STATIC.toFixed(0));
        }

        updateStatusMessages(data) {
            const active = [];
            for (const def of statusMessageDefs) {
                let on = false;
                try {
                    on = !!def.isActive(data);
                } catch (e) {
                    on = false;
                }
                if (on) {
                    if (!this.statusOrder.has(def.text))
                        this.statusOrder.set(def.text, ++this.statusSequence);
                    active.push(def.text);
                } else {
                    this.statusOrder.delete(def.text);
                }
            }
            // Most recent message first (FCOM 15.20.3).
            active.sort((a, b) => this.statusOrder.get(b) - this.statusOrder.get(a));
            this.activeStatus = active;

            const pages = Math.max(1, Math.ceil(active.length / STATUS_LINES_PER_PAGE));
            if (this.statusPage >= pages)
                this.statusPage = pages - 1;
            const first = this.statusPage * STATUS_LINES_PER_PAGE;
            for (let i = 0; i < STATUS_LINES_PER_PAGE; i++)
                this.setText(this.statusLines[i], active[first + i] || "");
            this.setText(this.statusPageText, pages > 1 ? "PG " + (this.statusPage + 1) + " " + pages : "");
        }

        // Advance to the next page of status messages. Returns false when the last page is already shown,
        // so the caller can blank the display as the FCOM describes for the STAT switch (15.10.16).
        // Wired in B777_EICAS.onEvent for EICAS_CHANGE_PAGE_STAT.
        // Historical note, superseded by the STAT paging handler in B777_EICAS.onEvent.
        // Not yet wired: B777_EICAS.onEvent blanks on any repeated STAT press. See DISP-01-HANDOFF.md.
        showNextStatusPage() {
            if (!this.isInitialised)
                return false;
            const pages = Math.max(1, Math.ceil(this.activeStatus.length / STATUS_LINES_PER_PAGE));
            if (this.statusPage + 1 >= pages) {
                this.statusPage = 0;
                return false;
            }
            this.statusPage++;
            return true;
        }

        updateClock(_deltaTime) {
            // HS-DISP: use the simulator UTC clock (MSFS environment variables) so the STATUS display agrees
            // with the sim time; fall back to the computer clock when the sim values are not available.
            const zuluSeconds = finite(SimVar.GetSimVarValue("E:ZULU TIME", "seconds"));
            const zuluDay = finite(SimVar.GetSimVarValue("E:ZULU DAY OF MONTH", "number"));
            const zuluMonth = finite(SimVar.GetSimVarValue("E:ZULU MONTH OF YEAR", "number"));
            const zuluYear = finite(SimVar.GetSimVarValue("E:ZULU YEAR", "number"));
            let hours, minutes, seconds, day, monthIndex, year;
            if (zuluSeconds !== null && zuluDay && zuluMonth >= 1 && zuluMonth <= 12 && zuluYear) {
                const t = Math.floor(zuluSeconds) % 86400;
                hours = Math.floor(t / 3600);
                minutes = Math.floor((t % 3600) / 60);
                seconds = t % 60;
                day = zuluDay;
                monthIndex = zuluMonth - 1;
                year = zuluYear;
            } else {
                var utc = new Date();
                hours = utc.getUTCHours();
                minutes = utc.getUTCMinutes();
                seconds = utc.getUTCSeconds();
                day = utc.getUTCDate();
                monthIndex = utc.getUTCMonth();
                year = utc.getUTCFullYear();
            }
            var combinedUTC = pad2(hours) + ":" + pad2(minutes) + ":" + pad2(seconds);
            var combinedDate = pad2(day) + " " + this.months[monthIndex] + " " + pad2(year % 100);
            this.setText(this.utcTime, combinedUTC);
            this.setText(this.date, combinedDate);


            const elapsedSeconds = finite(SimVar.GetSimVarValue("L:ELAPSED_TIME_ENGINE", "seconds"));
            this.setText(this.elapsedTime, elapsedSeconds === null || elapsedSeconds < 0 ? DASHES + ":" + DASHES : this.getFormattedTime(elapsedSeconds));

        }

        getFormattedTime(seconds) {
            const hours = Math.floor(seconds / 3600);
            const minutes = Math.floor((seconds % 3600) / 60);
            return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
        }

        updateAPUData() {
            if ((SimVar.GetSimVarValue("APU PCT RPM", "percent")) > 3 || (SimVar.GetSimVarValue("L:XMLVAR_APU_StarterKnob_Pos", "Enum") == 1))
            {
                const value = (name, digits) => {
                    const v = finite(SimVar.GetSimVarValue(name, "number"));
                    return v === null ? DASHES : v.toFixed(digits);
                };
                // HS-DISP: the oil pressure and oil temperature units were cleared at init and never restored.
                this.setText(this.apuEGTUnit, "C");
                this.setText(this.apuOilPressUnit, "PSI");
                this.setText(this.apuOilTempUnit, "C");
                this.setText(this.apuEGT, value("L:APU_EGT", 0));
                this.setText(this.apuRPM, value("L:APU_RPM", 1));
                this.setText(this.apuPress, value("L:APU_OIL_PRESS", 0));
                this.setText(this.apuTemp, value("L:APU_OIL_TEMP", 0));
                this.setText(this.apuQty, value("L:APU_OIL_QTY", 1));
            }
            else
            {
                this.setText(this.apuEGTUnit, "");
                this.setText(this.apuEGT, "");
                this.setText(this.apuRPM, "");
                this.setText(this.apuOilTempUnit, "");
                this.setText(this.apuOilPressUnit, "");
                this.setText(this.apuPress, "");
                this.setText(this.apuTemp, "");
                this.setText(this.apuQty, "");
            }
        }
    }

    B777_LowerEICAS_Stat.Display = Display;
})(B777_LowerEICAS_Stat || (B777_LowerEICAS_Stat = {}));
customElements.define("b777-lower-eicas-stat", B777_LowerEICAS_Stat.Display);
