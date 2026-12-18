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

			

		}
		update(_deltaTime) {
			if (!this.isInitialised) {
				return;
			}

			this.updateBattInfo();
			this.updateGen();
			this.updateDrive();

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