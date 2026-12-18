var B777_LowerEICAS_AIR;
(function (B777_LowerEICAS_AIR) {
    // HS-DISP: AIR synoptic. Bleed/pack states come from stock MSFS simvars.
    // The sim has no duct pressure or zone temperature model, so those two are approximations (see comments).
    class Display extends Airliners.EICASTemplateElement {
        constructor() {
            super();
            this.isInitialised = false;
            this.timer = 0;
        }
        get templateID() { return "B777LowerEICASAirTemplate"; }
        connectedCallback() {
            super.connectedCallback();
            TemplateElement.call(this, this.init.bind(this));
        }
        init() {
            this.el = (id) => this.querySelector("#" + id);
            this.isInitialised = true;
        }
        setValve(id, open) {
            const g = this.el(id);
            if (!g)
                return;
            g.classList.toggle("Open", open);
            const bar = g.querySelector("line");
            bar.setAttribute("transform", open ? "" : "rotate(90)");
        }
        setDuct(id, active) {
            const d = this.el(id);
            if (d)
                d.classList.toggle("Active", active);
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
            this.timer = 200;

            const engRun = [1, 2].map(i => SimVar.GetSimVarValue("GENERAL ENG COMBUSTION:" + i, "Bool"));
            const engBleed = [1, 2].map(i => SimVar.GetSimVarValue("BLEED AIR ENGINE:" + i, "Bool"));
            const n2 = [1, 2].map(i => SimVar.GetSimVarValue("ENG N2 RPM:" + i, "Percent"));
            const apuRunning = SimVar.GetSimVarValue("APU PCT RPM", "Percent") > 95;
            const apuBleed = SimVar.GetSimVarValue("BLEED AIR APU", "Bool") && apuRunning;

            const leftSrc = engRun[0] && engBleed[0];
            const rightSrc = engRun[1] && engBleed[1];
            // Isolation valves drawn open (normal auto configuration), so the manifold is shared.
            const manifold = leftSrc || rightSrc || apuBleed;

            this.setValve("VLV_ENG_L", engBleed[0]);
            this.setValve("VLV_ENG_R", engBleed[1]);
            this.setValve("VLV_APU", apuBleed);
            this.setValve("VLV_ISLN_L", true);
            this.setValve("VLV_ISLN_R", true);
            this.setDuct("DUCT_ENG_L", leftSrc);
            this.setDuct("DUCT_ENG_R", rightSrc);
            this.setDuct("DUCT_APU", apuBleed);
            ["DUCT_L", "DUCT_C", "DUCT_R", "PACK_L_IN", "PACK_R_IN", "PACK_L_OUT", "PACK_R_OUT"].forEach(d => this.setDuct(d, manifold));
            this.el("PACK_L_BOX").classList.toggle("Amber", false);
            this.el("PACK_R_BOX").classList.toggle("Amber", false);

            // Approximate duct pressure (psi): engine bleed scales with N2, APU bleed about 40 psi.
            const ductPsi = (src, idx) => {
                let p = 0;
                if (src)
                    p = 20 + 25 * Math.min(Math.max(n2[idx] - 50, 0), 50) / 50;
                if (apuBleed)
                    p = Math.max(p, 40);
                return Math.round(p);
            };
            const dl = manifold ? Math.max(ductPsi(leftSrc, 0), ductPsi(rightSrc, 1)) : 0;
            this.setText("DUCT_PRESS_L", dl.toString(), manifold && dl < 10);
            this.setText("DUCT_PRESS_R", dl.toString(), manifold && dl < 10);

            // Zone temperatures: sim has no zone model; show target temps with packs running,
            // otherwise drift toward outside air temperature.
            const oat = SimVar.GetSimVarValue("AMBIENT TEMPERATURE", "Celsius");
            const targets = [22, 24, 24, 24, 24, 24, 24, 10];
            for (let i = 0; i < targets.length; i++) {
                const t = manifold ? targets[i] : Math.round(Math.max(Math.min(oat, 40), -20));
                this.setText("ZONE_TEMP_" + i, t.toString());
            }

            const cabAlt = SimVar.GetSimVarValue("PRESSURIZATION CABIN ALTITUDE", "feet");
            const cabRate = SimVar.GetSimVarValue("PRESSURIZATION CABIN ALTITUDE RATE", "feet per minute");
            const dp = SimVar.GetSimVarValue("PRESSURIZATION PRESSURE DIFFERENTIAL", "psi");
            this.setText("CAB_ALT", (Math.round(cabAlt / 10) * 10).toString(), cabAlt > 10000);
            this.setText("CAB_RATE", (Math.round(cabRate / 50) * 50).toString());
            this.setText("CAB_DP", dp.toFixed(1), dp > 8.6 || dp < -0.5);
        }
    }
    B777_LowerEICAS_AIR.Display = Display;
})(B777_LowerEICAS_AIR || (B777_LowerEICAS_AIR = {}));
customElements.define("b777-lower-eicas-air", B777_LowerEICAS_AIR.Display);
