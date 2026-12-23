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
			// Share one set of readings between the generator boxes and their bus paths.
			const apu = this.apuGenOnline();
			const left = this.busPowered(4);
			const right = this.busPowered(5);
			this.updateGen(apu, left, right);
			this.updateDrive();
			this.updateDistribution(apu, left, right);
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
			// HS-DISP: ELEC-01. A missing or non-finite reading shows dashes and no CHG/DISCH (FCOM 10.40.2), never "NaN".
			// Sign: a negative ELECTRICAL BATTERY LOAD is current into the battery (the WT G1000 ammeter shows 0 - LOAD as charge).
			const loadValid = Number.isFinite(load);
			const voltsValid = Number.isFinite(volts);
			this.querySelector("#" + prefix + "Volts").textContent = voltsValid ? volts.toFixed(0) : "--";
			this.querySelector("#" + prefix + "Amps").textContent = loadValid ? amps.toString() : "--";
			this.querySelector("#" + prefix + "Charge").textContent = !loadValid || amps === 0 ? "" : load < 0 ? "CHG" : "DISCH";
			this.cls(prefix + "Box", "Off", !voltsValid || volts < 20);
		}

		// HS-DISP: ELEC-01. One generator test for the boxes and the distribution, the same one
		// HorizonSimBase.updateHydraulics uses: switch on, running, and its GENALT bus at 26 V or more.
		// The batteries top out at 25.4 V (systems.cfg curve.1), so only a working generator reaches 26 V.
		apuGenOnline() {
			return !!(SimVar.GetSimVarValue("APU GENERATOR SWITCH:1", "Bool") &&
				SimVar.GetSimVarValue("APU GENERATOR ACTIVE:1", "Bool") &&
				SimVar.GetSimVarValue("ELECTRICAL GENALT BUS VOLTAGE:3", "volts") >= 26);
		}
		engGenOnline(index) {
			return !!(SimVar.GetSimVarValue("GENERAL ENG MASTER ALTERNATOR:" + index, "Bool") &&
				SimVar.GetSimVarValue("GENERAL ENG COMBUSTION:" + index, "Bool") &&
				SimVar.GetSimVarValue("ELECTRICAL GENALT BUS VOLTAGE:" + index, "volts") >= 26);
		}
		// HS-DISP: ELEC-01. Index 1 is primary (externalpower.1, R MAIN bus.5), index 2 is secondary
		// (externalpower.2, L MAIN bus.4). The overhead switch passes the same index to TOGGLE_EXTERNAL_POWER.
		// AVAIL and ON follow its lights: AVAIL = available and not on, ON = on and available.
		extPower(index) {
			const avail = !!SimVar.GetSimVarValue("EXTERNAL POWER AVAILABLE:" + index, "Bool");
			const on = avail && !!SimVar.GetSimVarValue("EXTERNAL POWER ON:" + index, "Bool");
			return { avail: avail && !on, on: on };
		}

		busPowered(bus) {
			const volts = SimVar.GetSimVarValue("ELECTRICAL MAIN BUS VOLTAGE:" + bus, "volts");
			return Number.isFinite(volts) && volts >= 26;
		}
		updateGen(apuOnline, left, right) {
			this.querySelector("#apuGen").style.stroke = apuOnline ? "lime" : "white";
			this.updateMainBus("left", 1, left);
			this.updateMainBus("right", 2, right);
		}

		updateMainBus(side, index, powered) {
			const online = this.engGenOnline(index);
			const line = side === "left" ? "#leftGenToLeftMain" : "#rightGenToRightMain";
			this.querySelector("#" + side + "Gen").style.stroke = online ? "lime" : "white";
			this.querySelector("#" + side + "Main").style.stroke = powered ? "lime" : "white";
			const feed = this.querySelector(line);
			feed.style.stroke = online && powered ? "lime" : "white";
			feed.style.strokeWidth = online && powered ? "4px" : "2px";
			// CS has no separate utility contactors. Show supply at each main, independent of its IDG.
			const branch = side === "left" ? "#leftMainToLeftUtils" : "#rightMainToRightUtils";
			for (const segment of [1, 2]) {
				const wire = this.querySelector(branch + segment);
				wire.style.stroke = powered ? "lime" : "white";
				wire.style.strokeWidth = powered ? "4px" : "2px";
			}
		}

		// HS-DISP: tie bus, bus tie breakers (auto mode, closed whenever the tie bus is energised),
		// external power, transfer and DC bus status. Bus names are green when powered, amber when not.
		cls(id, name, on) {
			const e = this.distCache[id] || (this.distCache[id] = this.querySelector("#" + id));
			if (e && e.classList.contains(name) !== !!on) // SimVar Bools arrive as 0/1
				e.classList.toggle(name, !!on);
		}
		updateTie(side, mainPowered, tiePowered) {
			const left = side === "left";
			const connection = SimVar.GetSimVarValue(left ? "L:XMLVAR_BusLeftToMain_Connected" :
				"L:XMLVAR_BusRightToMain_Connected", "Bool");
			// The first XML sample distinguishes a real OFF selection from an unset LVar.
			const status = SimVar.GetSimVarValue(left ? "L:B777_BUS_TIE_L_STATUS" : "L:B777_BUS_TIE_R_STATUS", "Number");
			const isolated = status === 2 || status === 3;
			const closed = status === 1 && (connection === 1 || connection === true);
			const conducting = closed && tiePowered && mainPowered;
			this.cls(side + "TieArm", "On", conducting);
			this.cls(side + "TieDrop", "On", conducting);
			this.cls(side + "BTB", "On", conducting);
			this.cls(side + "BTB", "Closed", closed && !conducting);
			this.cls(side + "BTB", "Isolated", isolated);
			this.cls(side + "Isln", "Isolated", isolated);
			return conducting;
		}
		updateDistribution(apuGen, lMain, rMain) {
			// HS-DISP: ELEC-01. Same generator tests as the GEN boxes (GENALT 26 V check included).
			const priExt = this.extPower(1);
			const secExt = this.extPower(2);
			// Tie bus is fed by APU gen or external power, or by one engine gen feeding the other side.
			const tieFed = this.busPowered(1);
			// HS-DISP: ELEC-01. Every source reaches bus 1 (the tie) and both mains through bus connections,
			// so a fed tie cannot leave a main bus dead through a closed breaker (BUS TIE off opens it).
			// A breaker shows closed only when its main bus has power. The tie logic above is unchanged.
			// ELEC-02B supersedes the source-count inference above. Only measured
			// bus voltage lights the center, and each drop needs its own connection.
			const leftConducting = this.updateTie("left", lMain, tieFed);
			this.updateTie("right", rMain, tieFed);
			this.cls("tieBus", "On", tieFed);
			this.cls("apuToTie", "On", apuGen && tieFed);
			this.cls("priExtToTie", "On", priExt.on && rMain);
			this.cls("secExtToTie", "On", secExt.on && leftConducting);
			this.cls("priExt", "On", priExt.on);
			this.cls("priExt", "Avail", priExt.avail);
			this.cls("secExt", "On", secExt.on);
			this.cls("secExt", "Avail", secExt.avail);
			const battOk = SimVar.GetSimVarValue("ELECTRICAL BATTERY VOLTAGE:1", "volts") >= 20;
			const anyAc = lMain || rMain;
			const set = (id, on) => {
				this.cls(id, "On", on);
				this.cls(id, "Off", !on);
				this.cls(id + "Box", "On", on);
				this.cls(id + "Box", "Off", !on);
			};
			// The package has no independent XFR or rectifier buses. Use each
			// measured main as its own side's proxy, including genuine crossfeed.
			set("leftXfr", lMain);
			set("rightXfr", rMain);
			set("leftDc", lMain);
			set("rightDc", rMain);
			set("hotBatt", battOk);
			set("captFlt", anyAc || battOk);
			set("foFlt", anyAc || battOk);
			this.cls("leftMainToXfr", "On", lMain);
			this.cls("rightMainToXfr", "On", rMain);
			this.cls("leftXfrToDc", "On", lMain);
			this.cls("rightXfrToDc", "On", rMain);
			this.cls("leftDcToCaptFlt", "On", lMain);
			this.cls("rightDcToFoFlt", "On", rMain);
			this.cls("mainBattToHotBatt", "On", battOk);
			this.cls("hotBattToFlt", "On", battOk);
			this.cls("hotBattToCaptFlt", "On", battOk);
			this.cls("hotBattToFoFlt", "On", battOk);
		}
		updateDrive() {
			//Drive btn is inop, so just watch the engine RPM to determine. Follows the panel.cfg
			this.updateDriveSide("left", 1);
			this.updateDriveSide("right", 2);
		}
		updateDriveSide(side, index) {
			const n2 = SimVar.GetSimVarValue("TURB ENG N2:" + index, "Percent");
			const running = Number.isFinite(n2) && n2 >= 70;
			this.querySelector("#" + side + "DriveFault").style.visibility = running ? "hidden" : "visible";
			this.querySelector("#" + side + "Drive").style.stroke = running ? "lime" : "white";
			const driveShaft = this.querySelector("#" + side + "DriveToGen");
			if (driveShaft) {
				driveShaft.style.stroke = running ? "lime" : "white";
				driveShaft.style.strokeWidth = running ? "3px" : "2px";
			}
		}
	}
	B777_LowerEICAS_ELEC.Display = Display;
})
(B777_LowerEICAS_ELEC || (B777_LowerEICAS_ELEC = {}));
customElements.define("b777-lower-eicas-elec", B777_LowerEICAS_ELEC.Display);