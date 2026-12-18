var B777_LowerEICAS_HYD;
(function (B777_LowerEICAS_HYD) {
    class Display extends Airliners.EICASTemplateElement {
        constructor() {
            super();
            this.isInitialised = false;

            this.lineL_ENG = new Array();
            this.lineR_ENG = new Array();
            this.lineL_ELEC = new Array();
            this.lineR_ELEC = new Array();

        }
        get templateID() { return "B777LowerEICASHydTemplate"; }
        connectedCallback() {
            super.connectedCallback();
            TemplateElement.call(this, this.init.bind(this));
        }
        init() {
            this.pressL = this.querySelector("#pressLvalue");
            this.pressC = this.querySelector("#pressCvalue");
            this.pressR = this.querySelector("#pressRvalue");
            this.qtyL = this.querySelector("#qtyLvalue");
            this.qtyC = this.querySelector("#qtyCvalue");
            this.qtyR = this.querySelector("#qtyRvalue");

            this.refreshElapsed = 0;

            //document.querySelector("#L_ELEC_PUMP")

            //add elements
            this.lineL_ENG.push(this.querySelector("#L_ENG_ACTIVE1"));
            this.lineL_ENG.push(this.querySelector("#L_ENG_ACTIVE2"));
            this.lineR_ENG.push(this.querySelector("#R_ENG_ACTIVE1"));
            this.lineR_ENG.push(this.querySelector("#R_ENG_ACTIVE2"));
            this.lineL_ELEC.push(this.querySelector("#L_ELEC_ACTIVE1"));
            this.lineL_ELEC.push(this.querySelector("#L_ELEC_ACTIVE2"));
            this.lineR_ELEC.push(this.querySelector("#R_ELEC_ACTIVE1"));
            this.lineR_ELEC.push(this.querySelector("#R_ELEC_ACTIVE2"));
            

            //initial hide
            for(var i = 0; i < this.lineL_ENG.length; i++) {
                this.lineL_ENG[i].setAttribute("visibility", "hidden");
            }
            for(var i = 0; i < this.lineL_ENG.length; i++) {
                this.lineL_ELEC[i].setAttribute("visibility", "hidden");
            }
            for(var i = 0; i < this.lineR_ENG.length; i++) {
                this.lineR_ENG[i].setAttribute("visibility", "hidden");
            }
            for(var i = 0; i < this.lineR_ENG.length; i++) {
                this.lineR_ELEC[i].setAttribute("visibility", "hidden");
            }
            this.querySelector("#L_SHARE1").setAttribute("visibility", "hidden");
            this.querySelector("#L_SHARE2").setAttribute("visibility", "hidden");
            this.querySelector("#L_ENG_PUMP").setAttribute("visibility", "hidden");
            this.querySelector("#L_ELEC_PUMP").setAttribute("visibility", "hidden");
            this.querySelector("#R_SHARE1").setAttribute("visibility", "hidden");
            this.querySelector("#R_SHARE2").setAttribute("visibility", "hidden");
            this.querySelector("#R_ENG_PUMP").setAttribute("visibility", "hidden");
            this.querySelector("#R_ELEC_PUMP").setAttribute("visibility", "hidden");

            this.updateHydraulic();
            this.isInitialised = true;
        }

        update(_deltaTime) {
            if (!this.isInitialised) return;
            this.refreshElapsed += _deltaTime;
            if (this.refreshElapsed >= 200) {
                this.refreshElapsed %= 200;
                this.updateHydraulic();
            }
        }

        updateHydraulic() {
            this.pressL.textContent = (SimVar.GetSimVarValue("L:B777_HYD_PRESS_L", "psi")).toFixed(0);
            this.pressC.textContent = (SimVar.GetSimVarValue("L:B777_HYD_PRESS_C", "psi")).toFixed(0);
            this.pressR.textContent = (SimVar.GetSimVarValue("L:B777_HYD_PRESS_R", "psi")).toFixed(0);

            this.qtyL.textContent = ((SimVar.GetSimVarValue("HYDRAULIC RESERVOIR PERCENT:1", "percent"))/100).toFixed(2);
            this.qtyC.textContent = ((SimVar.GetSimVarValue("HYDRAULIC RESERVOIR PERCENT:3", "percent"))/100).toFixed(2);
            this.qtyR.textContent = ((SimVar.GetSimVarValue("HYDRAULIC RESERVOIR PERCENT:2", "percent"))/100).toFixed(2);

            this.updateLogicSwitches();
            this.updateLogicKnobs();
        }

        drawPump(id, source, lines) {
            const state = SimVar.GetSimVarValue("L:B777_HYD_" + source, "Number");
            const flow = state === 1 ? "visible" : "hidden";
            this.querySelector("#" + id + "_FAULT").setAttribute("visibility", state === 2 ? "visible" : "hidden");
            if (lines) {
                this.querySelector("#" + id + "_PUMP").setAttribute("visibility", flow);
                for (const line of lines) line.setAttribute("visibility", flow);
            } else {
                this.querySelector("#" + id + "_FLOW").setAttribute("visibility", flow);
            }
        }

        updateLogicSwitches() {
            //handles ON position for engine driven pumps (only when engine running)
            //turn on when circuit on
            this.drawPump("L_ENG", "PRI_1", this.lineL_ENG);
            //turn on when circuit on
            this.drawPump("R_ENG", "PRI_2", this.lineR_ENG);
            this.drawPump("C1_ELEC", "PRI_3");
            this.drawPump("C2_ELEC", "PRI_4");
        }

        updateLogicKnobs() {
            //handles ON position
            //SimVar.SetSimVarValue("K:HYDRAULIC_SWITCH_TOGGLE", "Number", 1); //DO NOT USE, JUST FOR TESTING, LOGIC IN WT TEMPLATE/FMC
            //SimVar.SetSimVarValue("K:HYDRAULIC_SWITCH_TOGGLE", "Number", 1);
            //SimVar.SetSimVarValue("K:HYDRAULIC_SWITCH_TOGGLE", "Number", 2);  //DON'T USE :)
            //SimVar.SetSimVarValue("K:HYDRAULIC_SWITCH_TOGGLE", "Number", 1);

            //handles OFF position
            //SimVar.SetSimVarValue("K:HYDRAULIC_SWITCH_TOGGLE", "Number", 1);
            //SimVar.SetSimVarValue("K:HYDRAULIC_SWITCH_TOGGLE", "Number", 1);
            this.drawPump("L_ELEC", "DEM_1", this.lineL_ELEC);
            this.drawPump("R_ELEC", "DEM_2", this.lineR_ELEC);
            this.drawPump("C1_AIR", "DEM_3");
            this.drawPump("C2_AIR", "DEM_4");

            //handle share elements
            for (const side of ["L", "C", "R"]) {
                const psi = SimVar.GetSimVarValue("L:B777_HYD_PRESS_" + side, "psi");
                const flow = psi >= 2600 ? "visible" : "hidden";
                if (side === "C") {
                    this.querySelector("#C_SHARE").setAttribute("visibility", flow);
                } else {
                    this.querySelector("#" + side + "_SHARE1").setAttribute("visibility", flow);
                    this.querySelector("#" + side + "_SHARE2").setAttribute("visibility", flow);
                }
            }
        }

    }

    B777_LowerEICAS_HYD.Display = Display;
})(B777_LowerEICAS_HYD || (B777_LowerEICAS_HYD = {}));
customElements.define("b777-lower-eicas-hyd", B777_LowerEICAS_HYD.Display);