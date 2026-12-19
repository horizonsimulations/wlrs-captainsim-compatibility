var B777_LowerEICAS_ELEC;
(function(B777_LowerEICAS_ELEC) {
	class Display extends Airliners.EICASTemplateElement {
		constructor() {
			super();
			this.isInitialised = false;
		}
		get templateID() {
			return "B777LowerEICASELECTemplate"
		}
		connectedCallback() {
			super.connectedCallback();
			TemplateElement.call(this, this.init.bind(this));
		}
		init() {
			this.isInitialised = true;
			this.distCache = {}; // HS-DISP: distribution element lookups, refreshed when init() runs again
			

		}
		update(_deltaTime) {
			if (!this.isInitialised) {
				return;
			}

			this.updateBattInfo();
			this.updateGen();
			this.updateDrive();
			this.updateDistribution();

		}

		updateBattInfo() {
			// Capacity in Ah is separate from the current shown on the AMPS line.
			// const maxMainBattCapacity = 28; //modify with system.cfg
			// const maxAPUBattCapacity = 24; //modify with system.cfg
			this.updateBattery("mainBatt", 1);
			this.updateBattery("apuBatt", 2);
		}

		updateBattery(prefix, index) {
			const volts = SimVar.GetSimVarValue("ELECTRICAL BATTERY VOLTAGE:" + index, "volts");
			const load = SimVar.GetSimVarValue("ELECTRICAL BATTERY LOAD:" + index, "amperes");
			const amps = Math.round(Math.abs(load));
			this.querySelector("#" + prefix + "Volts").textContent = volts.toFixed(0);
			this.querySelector("#" + prefix + "Amps").textContent = amps.toString();
			this.querySelector("#" + prefix + "Charge").textContent = amps === 0 ? "" : load < 0 ? "CHG" : "DISCH";
		}

		updateGen() {
			const apuOnline = SimVar.GetSimVarValue("APU GENERATOR SWITCH:1", "Bool") &&
				SimVar.GetSimVarValue("APU GENERATOR ACTIVE:1", "Bool") &&
				SimVar.GetSimVarValue("ELECTRICAL GENALT BUS VOLTAGE:3", "volts") >= 26;
			this.querySelector("#apuGen").style.stroke = apuOnline ? "lime" : "white";
			this.updateMainBus("left", 1, 4);
			this.updateMainBus("right", 2, 5);
		}

		updateMainBus(side, index, bus) {
			const online = SimVar.GetSimVarValue("GENERAL ENG MASTER ALTERNATOR:" + index, "Bool") &&
				SimVar.GetSimVarValue("GENERAL ENG COMBUSTION:" + index, "Bool") &&
				SimVar.GetSimVarValue("ELECTRICAL GENALT BUS VOLTAGE:" + index, "volts") >= 26;
			const powered = SimVar.GetSimVarValue("ELECTRICAL MAIN BUS VOLTAGE:" + bus, "volts") >= 26;
			const line = side === "left" ? "#leftGenToLeftMain" : "#rightGenToRightMain";
			this.querySelector("#" + side + "Gen").style.stroke = online ? "lime" : "white";
			this.querySelector("#" + side + "Main").style.stroke = powered ? "lime" : "white";
			this.querySelector(line).style.stroke = online && powered ? "lime" : "white";
		}

		// HS-DISP: tie bus, bus tie breakers (auto mode, closed whenever the tie bus is energised),
		// external power, transfer and DC bus status. Bus names are green when powered, amber when not.
		cls(id, name, on) {
			const e = this.distCache[id] || (this.distCache[id] = this.querySelector("#" + id));
			if (e && e.classList.contains(name) !== !!on) // SimVar Bools arrive as 0/1
				e.classList.toggle(name, !!on);
		}
		updateDistribution() {
			const v = (n) => SimVar.GetSimVarValue(n, "volts");
			const apuGen = SimVar.GetSimVarValue("APU GENERATOR SWITCH:1", "Bool") && SimVar.GetSimVarValue("APU GENERATOR ACTIVE:1", "Bool");
			const extAvail = SimVar.GetSimVarValue("EXTERNAL POWER AVAILABLE:1", "Bool");
			const extOn = SimVar.GetSimVarValue("EXTERNAL POWER ON:1", "Bool");
			const lGen = SimVar.GetSimVarValue("GENERAL ENG MASTER ALTERNATOR:1", "Bool") && SimVar.GetSimVarValue("GENERAL ENG COMBUSTION:1", "Bool");
			const rGen = SimVar.GetSimVarValue("GENERAL ENG MASTER ALTERNATOR:2", "Bool") && SimVar.GetSimVarValue("GENERAL ENG COMBUSTION:2", "Bool");
			const lMain = v("ELECTRICAL MAIN BUS VOLTAGE:4") >= 26;
			const rMain = v("ELECTRICAL MAIN BUS VOLTAGE:5") >= 26;
			// Tie bus is fed by APU gen or external power, or by one engine gen feeding the other side.
			const tieFed = apuGen || extOn || (lGen !== rGen && (lGen || rGen));
			const lBtb = tieFed && (lMain || !lGen);
			const rBtb = tieFed && (rMain || !rGen);
			this.cls("tieBus", "On", tieFed);
			this.cls("apuToTie", "On", apuGen);
			this.cls("priExtToTie", "On", extOn);
			this.cls("secExtToTie", "On", false);
			this.cls("leftTieDrop", "On", lBtb);
			this.cls("rightTieDrop", "On", rBtb);
			this.cls("leftBTB", "On", lBtb);
			this.cls("rightBTB", "On", rBtb);
			this.cls("priExt", "On", extOn);
			this.cls("priExt", "Avail", extAvail && !extOn);
			this.cls("secExt", "Avail", extAvail);
			const battOk = v("ELECTRICAL BATTERY VOLTAGE:1") >= 20;
			const anyAc = lMain || rMain;
			const set = (id, on) => { this.cls(id, "On", on); this.cls(id, "Off", !on); };
			set("leftXfr", anyAc);
			set("rightXfr", anyAc);
			set("leftDc", anyAc);
			set("rightDc", anyAc);
			set("hotBatt", battOk);
			set("captFlt", anyAc || battOk);
			set("foFlt", anyAc || battOk);
		}
		updateDrive() {
			//Drive btn is inop, so just watch the engine RPM to determine. Follows the panel.cfg
			if (SimVar.GetSimVarValue("TURB ENG N2:1", "Percent") < 70) {
				this.querySelector("#leftDriveFault").style.visibility = "visible";
				this.querySelector("#leftDrive").style.stroke = "white";
			}
			else {
				this.querySelector("#leftDriveFault").style.visibility = "hidden";
				this.querySelector("#leftDrive").style.stroke = "lime";
			}

			if (SimVar.GetSimVarValue("TURB ENG N2:2", "Percent") < 70) {
				this.querySelector("#rightDriveFault").style.visibility = "visible";
				this.querySelector("#rightDrive").style.stroke = "white";
			}
			else {
				this.querySelector("#rightDriveFault").style.visibility = "hidden";
				this.querySelector("#rightDrive").style.stroke = "lime";
			}
		}
	}
	B777_LowerEICAS_ELEC.Display = Display;
})
(B777_LowerEICAS_ELEC || (B777_LowerEICAS_ELEC = {}));
customElements.define("b777-lower-eicas-elec", B777_LowerEICAS_ELEC.Display);