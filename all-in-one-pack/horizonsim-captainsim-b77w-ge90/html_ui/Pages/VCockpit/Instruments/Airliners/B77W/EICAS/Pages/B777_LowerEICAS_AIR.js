var B777_LowerEICAS_AIR;
(function (B777_LowerEICAS_AIR) {
    // HS-DISP: AIR synoptic. Bleed/pack states come from stock MSFS simvars.
    // The sim has no duct pressure or zone temperature model, so those two are approximations (see comments).
    //
    // DISP-02: the two approximations above no longer reach the display.
    // - Duct pressure is the native per-engine SimVar "TURB ENG BLEED AIR:n" (psi), the same signal
    //   HorizonSimBase.updateHydraulics() already uses to decide that engine bleed air exists.
    //   Where no SimVar can supply the pressure (APU bleed, or a duct fed across an isolation valve
    //   from an APU-only group) the value is dashed, per FCOM 10.40.2 (data not available).
    // - Zone temperatures: neither MSFS (2020 SDK), Captain Sim nor this mod has a zone or cabin
    //   temperature source, and the CABIN TEMP / FLT DECK TEMP selectors are dummy knobs
    //   (m773_305_interior.xml, Air_Conditioning_Panel "777 INOP"). Actual temperatures are dashed;
    //   target temperatures (FCOM 2.10.10: shown only with pack status known) stay blank.
    // Sources and the proposed pneumatic owner for Codex are in DISP-02-HANDOFF.md.

    // FCOM 2.10.11 item 8: duct pressure white at 11 psi or greater, amber below.
    const DUCT_PRESS_AMBER_BELOW = 11;
    // Kill switch for the live-check in DISP-02-HANDOFF.md: set false if TURB ENG BLEED AIR does not
    // read like a duct pressure in the sim. Engine ducts then show dashes instead of numbers.
    const USE_NATIVE_ENGINE_BLEED_PSI = true;
    const DASHES = "--";

    const finite = (v) => typeof v === "number" && isFinite(v);
    // Missing SimVar (null/undefined) or NaN must not read as "off" or as a value.
    const readBool = (name) => {
        const v = SimVar.GetSimVarValue(name, "Bool");
        return finite(v) ? v !== 0 : null;
    };
    const readNum = (name, unit) => {
        const v = SimVar.GetSimVarValue(name, unit);
        return finite(v) ? v : null;
    };

    class Display extends Airliners.EICASTemplateElement {
        constructor() {
            super();
            this.isInitialised = false;
            this.timer = 0;
            // DISP-02: last state written per element, so the DOM is touched only on change.
            this.valveState = {};
            this.ductState = {};
        }
        get templateID() { return "B777LowerEICASAirTemplate"; }
        connectedCallback() {
            super.connectedCallback();
            TemplateElement.call(this, this.init.bind(this));
        }
        init() {
            // DISP-02: cache lookups; init() may run twice (connectedCallback and EICASPage.init).
            this.cache = {};
            this.el = (id) => {
                if (!(id in this.cache))
                    this.cache[id] = this.querySelector("#" + id);
                return this.cache[id];
            };
            this.valveState = {};
            this.ductState = {};
            this.packsDrawn = false;
            this.zonesDrawn = false;
            this.isInitialised = true;
        }
        // DISP-02: state is "open", "closed", "nodata" (FCOM 2.10.12: white circle, no bars) or
        // "selclosed" (FCOM 2.10.12: APU bleed / isolation valve selected closed, amber closed + X).
        // Booleans are still accepted (true = open, false = closed), as in the original call sites.
        setValve(id, open) {
            const state = open === true ? "open" : open === false ? "closed" : open == null ? "nodata" : open;
            if (this.valveState[id] === state)
                return;
            const g = this.el(id);
            if (!g)
                return;
            this.valveState[id] = state;
            g.classList.toggle("Open", state === "open");
            g.classList.toggle("NoData", state === "nodata");
            g.classList.toggle("SelClosed", state === "selclosed");
            const bar = g.querySelector("line");
            bar.setAttribute("transform", state === "open" ? "" : "rotate(90)");
        }
        setDuct(id, active) {
            if (this.ductState[id] === active)
                return;
            const d = this.el(id);
            if (!d)
                return;
            this.ductState[id] = active;
            d.classList.toggle("Active", active);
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
        // DISP-02: pressure of a duct group. Engine pressure (native SimVar) wins over APU, as the
        // engine bleed is the higher-pressure source and engines.cfg min_n2_for_apu_bleed_air_cutoff
        // (52 % N2) makes MSFS drop APU bleed once an engine is running. null = not available.
        ductPressure(engPsi, apuInGroup) {
            const known = engPsi.filter(p => p !== null);
            if (known.length)
                return Math.max(...known);
            if (engPsi.length || apuInGroup)
                return null; // a source feeds this duct but no SimVar gives its pressure
            return 0; // no bleed source: duct genuinely unpressurised (valid zero)
        }
        update(_deltaTime) {
            if (!this.isInitialised)
                return;
            this.timer -= _deltaTime;
            if (this.timer > 0)
                return;
            this.timer = 200;

            const engRun = [1, 2].map(i => readBool("GENERAL ENG COMBUSTION:" + i));
            const engBleed = [1, 2].map(i => readBool("BLEED AIR ENGINE:" + i));
            // DISP-02: "ENG N2 RPM" was read only for the synthetic duct pressure; no longer needed.
            const apuRpm = readNum("APU PCT RPM", "Percent");
            const apuRunning = apuRpm !== null && apuRpm > 95;
            const apuSwitch = readBool("BLEED AIR APU");
            const apuBleed = apuSwitch === true && apuRunning;

            const leftSrc = engRun[0] === true && engBleed[0] === true;
            const rightSrc = engRun[1] === true && engBleed[1] === true;
            // Isolation valves drawn open (normal auto configuration), so the manifold is shared.
            // DISP-02: FCOM 2.40.2: in AUTO the left and right isolation valves are normally open and the
            // center isolation valve is normally closed, except for engine start or single bleed source
            // operation. The ISLN switches are dummies fixed in AUTO (interior XML "777 INOP"), so the
            // valves are drawn at that schedule position. There is no valve failure model.
            const starting = [1, 2].some(i => readBool("GENERAL ENG STARTER:" + i) === true);
            const sourceCount = [leftSrc, rightSrc, apuBleed].filter(Boolean).length;
            const centerOpen = starting || sourceCount === 1;

            this.setValve("VLV_ENG_L", engBleed[0]);
            this.setValve("VLV_ENG_R", engBleed[1]);
            // DISP-02: APU bleed switch selected off = amber closed valve with X (FCOM 2.10.12).
            this.setValve("VLV_APU", apuSwitch === false ? "selclosed" : apuSwitch === null ? null : apuBleed);
            this.setValve("VLV_ISLN_L", true);
            this.setValve("VLV_ISLN_C", centerOpen);
            this.setValve("VLV_ISLN_R", true);

            // Duct groups: left = L ENG + L ISLN + APU tie (APU joins left of C ISLN, FCOM 2.40.1
            // APU-to-pack: APU feeds left pack and C1 with C ISLN closed); right = R ISLN + R ENG.
            const leftGroup = leftSrc || apuBleed || (centerOpen && rightSrc);
            const rightGroup = rightSrc || (centerOpen && (leftSrc || apuBleed));
            this.setDuct("DUCT_ENG_L", leftSrc);
            this.setDuct("DUCT_ENG_R", rightSrc);
            this.setDuct("DUCT_APU", apuBleed);
            ["DUCT_L", "DUCT_C", "PACK_L_IN", "PACK_L_OUT"].forEach(d => this.setDuct(d, leftGroup));
            ["DUCT_C2", "DUCT_R", "PACK_R_IN", "PACK_R_OUT"].forEach(d => this.setDuct(d, rightGroup));
            // DISP-02: pack status has no source (pack switches are dummies), so the ovals stay white:
            // FCOM 2.10.11 item 4, "pack is not operating or pack status data is invalid - white oval".
            // Pack in/out flow keeps the original behaviour (pack assumed on when its duct has air),
            // matching the stock MSFS pressurisation, which runs whenever bleed air exists.
            if (!this.packsDrawn) {
                this.el("PACK_L_BOX").classList.toggle("Amber", false);
                this.el("PACK_R_BOX").classList.toggle("Amber", false);
                this.packsDrawn = true;
            }

            // Approximate duct pressure (psi): engine bleed scales with N2, APU bleed about 40 psi.
            // DISP-02: retired. The formula below was synthetic and is kept for reference only:
            //   p = 20 + 25 * clamp(N2 - 50, 0, 50) / 50 for an engine source, max(p, 40) with APU bleed,
            //   and one shared value for both ducts.
            const engPsi = [1, 2].map((i, idx) => {
                const src = idx === 0 ? leftSrc : rightSrc;
                if (!src)
                    return undefined;
                if (!USE_NATIVE_ENGINE_BLEED_PSI)
                    return null;
                const p = readNum("TURB ENG BLEED AIR:" + i, "psi");
                return p !== null && p >= 0 ? p : null;
            });
            const leftEng = [];
            const rightEng = [];
            if (engPsi[0] !== undefined) {
                leftEng.push(engPsi[0]);
                if (centerOpen)
                    rightEng.push(engPsi[0]);
            }
            if (engPsi[1] !== undefined) {
                rightEng.push(engPsi[1]);
                if (centerOpen)
                    leftEng.push(engPsi[1]);
            }
            const showDuct = (id, p) => {
                if (p === null)
                    this.setText(id, DASHES, false);
                else
                    this.setText(id, Math.round(p).toString(), p < DUCT_PRESS_AMBER_BELOW);
            };
            showDuct("DUCT_PRESS_L", this.ductPressure(leftEng, apuBleed));
            showDuct("DUCT_PRESS_R", this.ductPressure(rightEng, centerOpen && apuBleed));

            // Zone temperatures: sim has no zone model; show target temps with packs running,
            // otherwise drift toward outside air temperature.
            // DISP-02: retired. Fixed targets [22, 24, 24, 24, 24, 24, 24, 10] or OAT clamped to -20..40 C
            // were shown as if measured. No actual or target zone temperature exists (see header), so
            // the actual temperatures show dashes. They are static, so they are written once.
            if (!this.zonesDrawn) {
                for (let i = 0; i < 8; i++)
                    this.setText("ZONE_TEMP_" + i, DASHES);
                this.zonesDrawn = true;
            }

            // DISP-02: NaN guards; FCOM 2.10.9 shows the rate signed (+ climb, - descent).
            const cabAlt = readNum("PRESSURIZATION CABIN ALTITUDE", "feet");
            const cabRate = readNum("PRESSURIZATION CABIN ALTITUDE RATE", "feet per minute");
            const dp = readNum("PRESSURIZATION PRESSURE DIFFERENTIAL", "psi");
            if (cabAlt === null)
                this.setText("CAB_ALT", DASHES);
            else
                this.setText("CAB_ALT", (Math.round(cabAlt / 10) * 10).toString(), cabAlt > 10000);
            if (cabRate === null)
                this.setText("CAB_RATE", DASHES);
            else {
                const r = Math.round(cabRate / 50) * 50;
                this.setText("CAB_RATE", (r > 0 ? "+" : "") + r.toString());
            }
            if (dp === null)
                this.setText("CAB_DP", DASHES);
            else
                this.setText("CAB_DP", dp.toFixed(1), dp > 8.6 || dp < -0.5);
        }
    }
    B777_LowerEICAS_AIR.Display = Display;
})(B777_LowerEICAS_AIR || (B777_LowerEICAS_AIR = {}));
customElements.define("b777-lower-eicas-air", B777_LowerEICAS_AIR.Display);
