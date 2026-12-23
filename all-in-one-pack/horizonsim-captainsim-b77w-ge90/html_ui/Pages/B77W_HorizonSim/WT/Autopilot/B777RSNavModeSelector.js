/**
 * A class that handles state transitions to the different autopilot modes of
 * the CJ4.
 */
 class B777RSNavModeSelector {

  /**
   * Creates a new instance of the CJ4NavModeSelector.
   * @param {FlightPlanManager} flightPlanManager The flight plan manager to use with this instance.
   */
  constructor(flightPlanManager, fmc) {
    this._fmc = fmc;
    this._pendingHoldFrom = undefined;

    /** The current flight plan manager. */
    this.flightPlanManager = flightPlanManager;
    this.togaPushedForTO = false;

    /** The current flight plan version. */
    this.currentPlanVersion = 0;

    /** The current loaded approach index. */
    this.currentApproachIndex = undefined;

    /** The current loaded destination runway index. */
    this.currentDestinationRunwayIndex = undefined;

    /** The current active lateral nav mode. */
    this.currentLateralActiveState = LateralNavModeState.TO;

    /** The current armed lateral nav mode. */
    this.currentLateralArmedState = LateralNavModeState.NONE;

    /** The current active vertical nav mode. */
    this.currentVerticalActiveState = VerticalNavModeState.TO;

    /** The current armed altitude mode. */
    this.currentArmedAltitudeState = VerticalNavModeState.NONE;

    /** The current armed vnav mode. */
    this.currentArmedVnavState = VerticalNavModeState.NONE;

    /** The current armed approach mode. */
    this.currentArmedApproachVerticalState = VerticalNavModeState.NONE;

    /** The current autothrottle mode. */
    this.currentAutoThrottleStatus = AutoThrottleModeState.NONE;

    /** Whether or not VNAV is on. */
    this.isVNAVOn = false;

    /** The current VPath state. */
    this.vPathState = VnavPathStatus.NONE;

    /** The current RNAV Glidepath state. */
    this.glidepathState = GlidepathStatus.NONE;

    /** The current ILS Glideslope state. */
    this.glideslopeState = GlideslopeStatus.NONE;

    /** The current LNav mode state. */
    this.lNavModeState = LNavModeState.FMS;

    /** The current altitude slot index. */
    this.currentAltSlotIndex = 0;

    /** Whether or not altitude lock is currently active. */
    this.isAltitudeLocked = false;

    /** The selected altitude in altitude lock slot 1. */
    this.selectedAlt1 = 0;

    /** The selected altitude in altitude lock slot 2. */
    this.selectedAlt2 = 0;

    /** The currently selected approach type. */
    this.approachMode = WT_ApproachType.NONE;

    /** Last published ILS receiver index for PFD/AP alignment. */
    this._publishedIlsIndex = 0;

    /** The vnav requested slot. */
    this.vnavRequestedSlot = undefined;

    /** The vnav managed altitude target. */
    this.managedAltitudeTarget = undefined;

    /** The current AP target altitude type. */
    this.currentAltitudeTracking = AltitudeState.SELECTED;

    /** The pressure/locked altitude value for WT Vertical AP. */
    this.pressureAltitudeTarget = undefined;

    /** Flag for Early VNAV Descent */
    this.isEarlyDescent = false;

    /**
     * The queue of state change events to process.
     * @type {string[]}
     */
    this._eventQueue = [];
    this._guidanceActive = false;
    this._basicModesPending = false;
    this._headingRolloutPending = false;

    /** The current states of the input data. */
    this._inputDataStates = {
      altLocked: new ValueStateTracker(() => SimVar.GetSimVarValue("L:WT_CJ4_ALT_HOLD", "number") == 1, () => NavModeEvent.ALT_LOCK_CHANGED),
      simAltLocked: new ValueStateTracker(() => SimVar.GetSimVarValue("AUTOPILOT ALTITUDE LOCK", "Boolean"), () => NavModeEvent.SIM_ALT_LOCK_CHANGED),
      altSlot: new ValueStateTracker(() => SimVar.GetSimVarValue("AUTOPILOT ALTITUDE SLOT INDEX", "number"), () => NavModeEvent.ALT_SLOT_CHANGED),
      selectedAlt1: new ValueStateTracker(() => SimVar.GetSimVarValue("AUTOPILOT ALTITUDE LOCK VAR:3", "feet"), () => NavModeEvent.SELECTED_ALT1_CHANGED),
      selectedAlt2: new ValueStateTracker(() => SimVar.GetSimVarValue("AUTOPILOT ALTITUDE LOCK VAR:2", "feet"), () => NavModeEvent.SELECTED_ALT2_CHANGED),
      navmode: new ValueStateTracker(() => SimVar.GetSimVarValue("L:WT_CJ4_LNAV_MODE", "number"), () => NavModeEvent.NAV_MODE_CHANGED),
      hdg_lock: new ValueStateTracker(() => SimVar.GetSimVarValue("AUTOPILOT HEADING LOCK", "Boolean"), () => NavModeEvent.HDG_LOCK_CHANGED),
      toga: new ValueStateTracker(() => Number(!!Simplane.getAutoPilotTOGAActive()), () => NavModeEvent.TOGA_CHANGED),
      grounded: new ValueStateTracker(() => Simplane.getIsGrounded(), () => NavModeEvent.GROUNDED),
      autopilot: new ValueStateTracker(() => Number(!!Simplane.getAutoPilotActive()), () => NavModeEvent.AP_CHANGED),
      directors: new ValueStateTracker(() => Number(this.flightDirectorsActive()), () => NavModeEvent.AP_CHANGED),
      autothrottle: new ValueStateTracker(() => SimVar.GetSimVarValue("L:XMLVAR_AUTO_THROTTLE_ARM_0_STATE", "bool"), () => NavModeEvent.AT_CHANGED)
    };

    /** The event handlers for each event type. */
    this._handlers = {
      [`${NavModeEvent.VS_PRESSED}`]: this.handleVSPressed.bind(this),
      [`${NavModeEvent.NAV_PRESSED}`]: this.handleNAVPressed.bind(this),
      [`${NavModeEvent.NAV_MODE_CHANGED}`]: this.handleNAVModeChanged.bind(this),
      [`${NavModeEvent.HDG_PRESSED}`]: this.handleHDGPressed.bind(this),
      [`${NavModeEvent.HDG_HOLD_PRESSED}`]: this.handleHDGHOLDPressed.bind(this),
      [`${NavModeEvent.LOC_PRESSED}`]: this.handleLOCPressed.bind(this),
      [`${NavModeEvent.FLC_PRESSED}`]: this.handleFLCPressed.bind(this),
      [`${NavModeEvent.ALT_INT_PRESSED}`]: this.handleAltIntPressed.bind(this),
      [`${NavModeEvent.ALT_HOLD_PRESSED}`]: this.handleAltHoldPressed.bind(this),
      [`${NavModeEvent.VNAV_PRESSED}`]: this.handleVNAVPressed.bind(this),
      [`${NavModeEvent.ALT_LOCK_CHANGED}`]: this.handleAltLockChanged.bind(this),
      [`${NavModeEvent.SIM_ALT_LOCK_CHANGED}`]: this.handleSimAltLockChanged.bind(this),
      [`${NavModeEvent.ALT_CAPTURED}`]: this.handleAltCaptured.bind(this),
      [`${NavModeEvent.PATH_ACTIVE}`]: this.handleVPathActivate.bind(this),
      [`${NavModeEvent.GP_ACTIVE}`]: this.handleGPGSActivate.bind(this),
      [`${NavModeEvent.GS_ACTIVE}`]: this.handleGPGSActivate.bind(this),
      [`${NavModeEvent.ALT_SLOT_CHANGED}`]: this.handleAltSlotChanged.bind(this),
      [`${NavModeEvent.SELECTED_ALT1_CHANGED}`]: this.handleAlt1Changed.bind(this),
      [`${NavModeEvent.SELECTED_ALT2_CHANGED}`]: this.handleAlt2Changed.bind(this),
      [`${NavModeEvent.APPROACH_CHANGED}`]: this.handleApproachChanged.bind(this),
      [`${NavModeEvent.VNAV_REQUEST_SLOT_1}`]: this.handleVnavRequestSlot1.bind(this),
      [`${NavModeEvent.VNAV_REQUEST_SLOT_2}`]: this.handleVnavRequestSlot2.bind(this),
      [`${NavModeEvent.HDG_LOCK_CHANGED}`]: this.handleHeadingLockChanged.bind(this),
      [`${NavModeEvent.TOGA_CHANGED}`]: this.handleTogaChanged.bind(this),
      [`${NavModeEvent.GROUNDED}`]: this.handleGrounded.bind(this),
      [`${NavModeEvent.AP_CHANGED}`]: this.handleAPChanged.bind(this),
      [`${NavModeEvent.AT_CHANGED}`]: this.handleATChanged.bind(this),
      [`${NavModeEvent.LOC_ACTIVE}`]: this.handleLocActive.bind(this),
      [`${NavModeEvent.LNAV_ACTIVE}`]: this.handleLNAVActive.bind(this),
      [`${NavModeEvent.FD_TOGGLE}`]: this.handleFdToggle.bind(this),
      [`${NavModeEvent.ALT_PRESSED}`]: this.handleAltPressed.bind(this),
      [`${NavModeEvent.THROTTLE_TO_HOLD}`]: this.handleThrottleToHold.bind(this)
    };

    this.initialize();
  }

  /**
   * Initializes the nav mode selector and resets all autopilot modes to default.
   */
  initialize() {
    if (Simplane.getAutoPilotActive()) return;
    if (SimVar.GetSimVarValue("AUTOPILOT HEADING LOCK", "number") == 1) {
      SimVar.SetSimVarValue("K:AP_HDG_HOLD_OFF", "number", 0);
    }

    if (SimVar.GetSimVarValue("AUTOPILOT NAV1 LOCK", "number") == 1) {
      SimVar.SetSimVarValue("K:AP_NAV1_HOLD", "number", 0);
    }

    if (SimVar.GetSimVarValue("AUTOPILOT VERTICAL HOLD", "number") == 1) {
      SimVar.SetSimVarValue("K:AP_PANEL_VS_HOLD", "number", 0);
    }

    if (SimVar.GetSimVarValue("AUTOPILOT FLIGHT LEVEL CHANGE", "number") == 1) {
      SimVar.SetSimVarValue("K:FLIGHT_LEVEL_CHANGE_OFF", "number", 0);
      this._groundFlcOffRequested = true;
    }

    if (SimVar.GetSimVarValue("AUTOPILOT APPROACH HOLD", "number") == 1 || SimVar.GetSimVarValue("AUTOPILOT GLIDESLOPE ARM", "number") == 1) {
      SimVar.SetSimVarValue("K:AP_APR_HOLD", "number", 0);
    }

    if (SimVar.GetSimVarValue("AUTOPILOT BACKCOURSE HOLD", "number") == 1) {
      SimVar.SetSimVarValue("K:AP_BC_HOLD", "number", 0);
    }

  }

  /**
   * Called when a AP button is pressed.
   * @param {string} evt
   */
  onNavChangedEvent(evt) {
    this.guidanceRequested = true;
    this.queueEvent(evt);
    this.processEvents();
  }

  /**
   * Geneates events from the changing of input data from various sources.
   */
  generateInputDataEvents() {
    // A failed first sample produces no new AP/FD edge when it recovers.
    if (this._basicModesPending && !this._eventQueue.includes(NavModeEvent.AP_CHANGED)) {
      this.queueEvent(NavModeEvent.AP_CHANGED);
    }
    for (var key in this._inputDataStates) {
      const event = this._inputDataStates[key].updateState();

      if (event !== undefined && (event !== NavModeEvent.AP_CHANGED || !this._eventQueue.includes(event))) {
        this.queueEvent(event);
      }
    }

    if (this.currentVerticalActiveState === VerticalNavModeState.ALTCAP ||
      this.currentVerticalActiveState === VerticalNavModeState.ALTSCAP || this.currentVerticalActiveState === VerticalNavModeState.ALTVCAP) {
      const currentAltitude = SimVar.GetSimVarValue("INDICATED ALTITUDE", "feet");
      const targetAltitude = SimVar.GetSimVarValue("AUTOPILOT ALTITUDE LOCK VAR:3", "feet");

      if (Math.abs(currentAltitude - targetAltitude) < 50) {
        this.queueEvent(NavModeEvent.ALT_CAPTURED);
      }
    }

    // Native FLC can also arrive after initialization from a saved flight or external control.
    const groundFlc = this._inputDataStates.grounded.state &&
      SimVar.GetSimVarValue("AUTOPILOT FLIGHT LEVEL CHANGE", "bool");
    if (groundFlc && !this._groundFlcOffRequested) {
      SimVar.SetSimVarValue("K:FLIGHT_LEVEL_CHANGE_OFF", "number", 0);
    }
    this._groundFlcOffRequested = groundFlc;

    const planVersion = SimVar.GetSimVarValue("L:WT.FlightPlan.Version", "number");
    const flightPlan = this.flightPlanManager && typeof this.flightPlanManager.getFlightPlan === "function"
      ? this.flightPlanManager.getFlightPlan(0)
      : null;
    const procedureDetails = flightPlan && flightPlan.procedureDetails ? flightPlan.procedureDetails : null;
    const approachIndex = procedureDetails ? procedureDetails.approachIndex : -1;
    const destinationRunwayIndex = procedureDetails ? procedureDetails.destinationRunwayIndex : -1;
    const destination = flightPlan && flightPlan.destinationAirfield;
    const approaches = destination && destination.infos && destination.infos.approaches;
    const approach = Array.isArray(approaches) && approachIndex >= 0 ? approaches[approachIndex] : null;
    const approachName = approach && typeof approach.name === "string" ? approach.name : "";
    const isClassifiableApproach = approachName.startsWith("RN")
      || approachName.startsWith("NDB")
      || approachName.startsWith("LOC")
      || approachName.startsWith("VOR")
      || approachName.startsWith("ILS")
      || approachName.startsWith("LDA")
      || approachName.startsWith("IGS");
    const retryMissingApproach = flightPlan !== null && this.approachMode === WT_ApproachType.NONE && isClassifiableApproach;
    if (planVersion != this.currentPlanVersion || retryMissingApproach) {
      this.currentPlanVersion = planVersion;

      if (flightPlan !== null) {
        if (approachIndex !== this.currentApproachIndex || retryMissingApproach) {
          this.currentApproachIndex = approachIndex;
          this.queueEvent(NavModeEvent.APPROACH_CHANGED);
        } else if (approachIndex === -1 && this.currentDestinationRunwayIndex !== destinationRunwayIndex) {
          this.currentDestinationRunwayIndex = destinationRunwayIndex;
          this.queueEvent(NavModeEvent.APPROACH_CHANGED);
        }
      }
    }

    // Retry arming LOC/APP when APP was pressed before entering ILS range or before approach data loaded.
    if (this._appPendingLocArm) {
      const appArmed = SimVar.GetSimVarValue("L:AP_APP_ARMED", "bool") === 1;
      if (!appArmed
        || this.currentLateralActiveState === LateralNavModeState.APPR
        || this.currentLateralArmedState === LateralNavModeState.APPR) {
        this._appPendingLocArm = false;
      } else if (this.approachMode === WT_ApproachType.ILS
        || this.approachMode === WT_ApproachType.RNAV
        || (this.resolveIlsReceiver() !== null)) {
        this._appPendingLocArm = false;
        this.queueEvent(NavModeEvent.LOC_PRESSED);
      }
    }
  }

  /**
   * Processes queued state changes.
   */
  dispatchModeEvents() {
    while (this._eventQueue.length > 0) {
      const event = this._eventQueue.shift();
      this._handlers[event]();
    }
  }

  processEvents(publish = true) {
    this.dispatchModeEvents();
    this.updateHeadingRollout();
    this.updateFlchHold();
    // A delayed VNAV write can restore managed speed after the capture event.
    if (this.currentAutoThrottleStatus === AutoThrottleModeState.SPD && this.approachUsesMcpSpeed()) {
      this.selectApproachSpeed();
    }
    if (publish) this.publishModes();
  }

  publishModes() {
    const getLateralAnnunciation = (mode, armed = false) => {
      if (mode === LateralNavModeState.APPR) {
        if (this.approachMode === WT_ApproachType.RNAV && this.lNavModeState === LNavModeState.FMS) {
          mode = "LNV1";
        } else {
          mode = "LOC1";
        }
        mode = "APPR " + mode;
      }

      return mode;
    };

    const fmaValues = {
      approachActive: this.currentLateralActiveState === LateralNavModeState.APPR ? "APPR" : "",
      lateralMode: getLateralAnnunciation(this.currentLateralActiveState),
      lateralArmed: this.currentLateralArmedState !== LateralNavModeState.NONE ? getLateralAnnunciation(this.currentLateralArmedState, true) : "",
      verticalMode: `${this.isVNAVOn && this.currentVerticalActiveState != 'TO' ? "V" : ""}${this.currentVerticalActiveState}`,
      altitudeArmed: this.currentArmedAltitudeState !== VerticalNavModeState.NONE ? this.currentArmedAltitudeState : "",
      vnavArmed: this.currentArmedVnavState !== VerticalNavModeState.NONE ? this.currentArmedVnavState : "",
      approachVerticalArmed: this.currentArmedApproachVerticalState !== VerticalNavModeState.NONE ? this.currentArmedApproachVerticalState : "",
      autoThrottle: this.currentAutoThrottleStatus !== AutoThrottleModeState.NONE ? this.currentAutoThrottleStatus : "",
      approachType: this.approachMode !== WT_ApproachType.NONE ? this.approachMode : ""
    };
    //WTDataStore.set('CJ4_fmaValues', JSON.stringify(fmaValues));
    const serialized = JSON.stringify(fmaValues);
    if (serialized !== this._publishedModes || performance.now() - this._publishedModesAt >= 1000) {
      localStorage.setItem("CJ4_fmaValues", serialized);
      this._publishedModes = serialized;
      this._publishedModesAt = performance.now();
    }
  }

  /**
   * Queues an event with the mode selector state machine.
   * @param {string} event The event type to queue.
   */
  queueEvent(event) {
    this._eventQueue.push(event);
  }

  /**
   * Handles when the autopilot turns on or off.
   */
  handleAPChanged() {
    this._basicModesPending = false;
    const apOn = this._inputDataStates.autopilot.state;
    const fdOn = this._inputDataStates.directors.state;
    const grounded = this._inputDataStates.grounded.state;
    // External AP commands can bypass the MCP button inhibit.
    if (apOn && (SimVar.GetSimVarValue("AUTOPILOT DISENGAGED", "bool") ||
        (grounded && SimVar.GetSimVarValue("FLAPS HANDLE INDEX", "number") > 0))) {
      SimVar.SetSimVarValue("K:AUTOPILOT_OFF", "number", 0);
      return;
    }
    //SimVar.SetSimVarValue("K:AUTO_THROTTLE_TO_GA", "number", 0);
    // Only the first guidance source selects modes. The last one off releases them.
    if (!apOn && !fdOn) {
      if (this._guidanceActive) this.releaseFlightModes();
      this._guidanceActive = false;
      return;
    }
    if (this._guidanceActive) return;
    if (grounded) {
      const selected = this._inputDataStates.selectedAlt1.state;
      const indicated = SimVar.GetSimVarValue("INDICATED ALTITUDE:1", "feet");
      const hold = fdOn && Math.abs(selected - indicated) <= 20;
      this.currentLateralActiveState = LateralNavModeState.TO;
      this.currentVerticalActiveState = hold ? VerticalNavModeState.ALT : VerticalNavModeState.TO;
      this.pressureAltitudeTarget = hold ? indicated : undefined;
      SimVar.SetSimVarValue("L:AP_ALT_HOLD_ACTIVE", "number", hold ? 1 : 0);
    } else if (this.currentVerticalActiveState !== VerticalNavModeState.GA) {
      if (!this.engageBasicFlightModes()) {
        this._basicModesPending = true;
        return;
      }
    }
    this._guidanceActive = true;
  }

  flightDirectorsActive() {
    return !!(SimVar.GetSimVarValue("AUTOPILOT FLIGHT DIRECTOR ACTIVE:1", "bool") ||
              SimVar.GetSimVarValue("AUTOPILOT FLIGHT DIRECTOR ACTIVE:2", "bool"));
  }

  engageBasicFlightModes() {
    const radians = SimVar.GetSimVarValue("PLANE BANK DEGREES", "radians");
    if (!Number.isFinite(radians)) return false;
    const bank = radians * Avionics.Utils.RAD2DEG;
    const heading = Simplane.getHeadingMagnetic();
    const verticalSpeed = Simplane.getVerticalSpeed();
    if (!Number.isFinite(bank) || !Number.isFinite(heading) || !Number.isFinite(verticalSpeed)) return false;

    this.vnavOff();
    this.cancelLnavForHeading();
    this.currentLateralArmedState = LateralNavModeState.NONE;
    this.currentArmedAltitudeState = VerticalNavModeState.NONE;
    this.currentArmedVnavState = VerticalNavModeState.NONE;
    this.currentArmedApproachVerticalState = VerticalNavModeState.NONE;
    this.currentAltitudeTracking = AltitudeState.SELECTED;
    const bankHold = Math.abs(bank) > 5;
    if (bankHold) {
      this.currentLateralActiveState = LateralNavModeState.ATT;
      SimVar.SetSimVarValue("K:AP_BANK_HOLD_ON", "number", 1);
    } else {
      this.startHeadingHold(bank, heading);
    }
    SimVar.SetSimVarValue("L:WT_CJ4_HDG_ON", "number", bankHold ? 0 : 1);
    SimVar.SetSimVarValue("L:AP_HEADING_HOLD_ACTIVE", "number", bankHold ? 0 : 1);

    // Capture present V/S without commanding a change to the autothrottle.
    const vs = Math.max(-9900, Math.min(9900, Math.round(verticalSpeed / 100) * 100));
    this.currentVerticalActiveState = VerticalNavModeState.VS;
    Coherent.call("AP_VS_VAR_SET_ENGLISH", 1, vs);
    SimVar.SetSimVarValue("K:VS_SLOT_INDEX_SET", "number", 1);
    SimVar.SetSimVarValue("K:AP_PANEL_VS_ON", "number", 1);
    SimVar.SetSimVarValue("L:WT_CJ4_VS_ON", "number", 1);
    SimVar.SetSimVarValue("L:AP_VS_ACTIVE", "number", 1);
    SimVar.SetSimVarValue("L:WT_CJ4_FLC_ON", "number", 0);
    SimVar.SetSimVarValue("L:AP_FLCH_ACTIVE", "number", 0);
    SimVar.SetSimVarValue("L:AP_ALT_HOLD_ACTIVE", "number", 0);
    return true;
  }

  /**
   * Handles when the autothrottle turns on or off.
   */
  handleATChanged() {
    if (!SimVar.GetSimVarValue("L:XMLVAR_AUTO_THROTTLE_ARM_0_STATE", "bool")) {
      this.disconnectAutoThrottle();
      return;
    }
    if (!Simplane.getIsGrounded()) {
      switch (this.currentAutoThrottleStatus)  {
        case AutoThrottleModeState.IDLE:
          this.activateIdleMode();
          break;
        case AutoThrottleModeState.THRREF:
          if (this._togaAdvance) break;
          this.activateThrustRefMode(this.currentVerticalActiveState === VerticalNavModeState.TO ||
            this.currentVerticalActiveState === VerticalNavModeState.GA);
          break;
        case AutoThrottleModeState.THR:
          this.activateThrustMode();
          break;
        case AutoThrottleModeState.HOLD:
          this.handleThrottleToHold();
          break;
        case AutoThrottleModeState.SPD:
          this.activateSpeedMode();
          break;
      }
    }
  }

  /**
   * Reads a consistent single-receiver ILS snapshot without mixing receivers.
   * @param {number} index MSFS NAV receiver index (1..4).
   */
  readIlsReceiverSnapshot(index) {
    const frequency = SimVar.GetSimVarValue(`NAV ACTIVE FREQUENCY:${index}`, "MHz");
    const rawIdent = SimVar.GetSimVarValue(`NAV IDENT:${index}`, "string");
    const ident = typeof rawIdent === "string" ? rawIdent.trim() : "";
    const hasNav = SimVar.GetSimVarValue(`NAV HAS NAV:${index}`, "Bool") !== 0;
    const hasLoc = hasNav && SimVar.GetSimVarValue(`NAV HAS LOCALIZER:${index}`, "Bool") !== 0;
    const hasGs = hasLoc && SimVar.GetSimVarValue(`NAV HAS GLIDE SLOPE:${index}`, "Bool") !== 0;
    return {
      index,
      frequency: Number.isFinite(frequency) ? frequency : NaN,
      ident,
      hasNav,
      hasLoc,
      hasGs,
      course: hasLoc ? SimVar.GetSimVarValue(`NAV LOCALIZER:${index}`, "Degrees") : NaN,
      cdi: hasLoc ? SimVar.GetSimVarValue(`NAV CDI:${index}`, "Number") : NaN,
      rawGsAngle: hasGs ? SimVar.GetSimVarValue(`NAV RAW GLIDE SLOPE:${index}`, "Degree") : NaN,
      gsi: hasGs ? SimVar.GetSimVarValue(`NAV GSI:${index}`, "number") : NaN,
      gsErrorDeg: hasGs ? SimVar.GetSimVarValue(`NAV GLIDE SLOPE ERROR:${index}`, "Degrees") : NaN,
      gsLatLonAlt: hasGs ? SimVar.GetSimVarValue(`NAV GS LATLONALT:${index}`, "latlonalt") : null
    };
  }

  /**
   * Resolves a single valid ILS/LOC receiver.
   * Preserves Captain Sim's FOUR_SLOTS convention (NAV3 = ILS1, NAV4 = ILS2)
   * when FMS is selected, and strictly honors explicit NAV1/NAV2 selection.
   */
  resolveIlsReceiver() {
    let candidates;
    if (this.lNavModeState === LNavModeState.NAV1) {
      candidates = [1];
    } else if (this.lNavModeState === LNavModeState.NAV2) {
      candidates = [2];
    } else {
      candidates = [3, 4, 1, 2];
    }

    let selected = null;
    for (const idx of candidates) {
      const snap = this.readIlsReceiverSnapshot(idx);
      if (snap.hasLoc) {
        selected = snap;
        break;
      }
    }

    const published = selected ? selected.index : 0;
    if (published !== this._publishedIlsIndex) {
      this._publishedIlsIndex = published;
      SimVar.SetSimVarValue("L:WT_B777_ILS_NAV_INDEX", "number", published);
    }
    return selected;
  }

  /**
   * Handles when APPR LOC mode goes active.
   */
  handleLocActive() {
    this._appPendingLocArm = false;
    if (this.currentLateralArmedState === LateralNavModeState.APPR) {
      this.currentLateralArmedState = LateralNavModeState.NONE;
      this.currentLateralActiveState = LateralNavModeState.APPR;

      if (SimVar.GetSimVarValue("AUTOPILOT APPROACH HOLD", "number") != 1) {
        SimVar.SetSimVarValue("K:AP_LOC_HOLD_ON", "number", 1);
      }
      SimVar.SetSimVarValue("K:HEADING_SLOT_INDEX_SET", "number", 2);
      SimVar.SetSimVarValue("AUTOPILOT APPROACH ACTIVE", "bool", 1);
      SimVar.SetSimVarValue("L:WT_CJ4_LNAV_ON", "number", 0);
      SimVar.SetSimVarValue("L:AP_LNAV_ARMED", "number", 0);
      SimVar.SetSimVarValue("L:AP_HEADING_HOLD_ACTIVE", "number", 0);
      const ils = this.resolveIlsReceiver();
      const locCourse = ils && Number.isFinite(ils.course)
        ? ils.course
        : SimVar.GetSimVarValue(`NAV LOCALIZER:3`, 'Degrees');
      if (Number.isFinite(locCourse)) {
        Coherent.call("HEADING_BUG_SET", 1, locCourse);
      }
    }
  }

  /**
   * Handles when LNV1 or APPR LNV1 mode goes active.
   */
  handleLNAVActive() {
    if (this.currentLateralArmedState === LateralNavModeState.LNAV) {
      switch (this.currentLateralActiveState) {
        case LateralNavModeState.ATT:
        case LateralNavModeState.ROLL:
          SimVar.SetSimVarValue("L:WT_CJ4_NAV_ON", "number", 1);
          SimVar.SetSimVarValue("L:AP_LNAV_ACTIVE", "number", 1);
          this.changeToCorrectLNavForMode(true, false);
          break;
        case LateralNavModeState.LNAV:
        case LateralNavModeState.HDG:
        case LateralNavModeState.HDGHOLD:
        case LateralNavModeState.TO:
        case LateralNavModeState.GA:
          SimVar.SetSimVarValue("L:WT_CJ4_NAV_ON", "number", 1);
          SimVar.SetSimVarValue("L:AP_LNAV_ACTIVE", "number", 1);
          SimVar.SetSimVarValue("L:WT_CJ4_HDG_ON", "number", 0);
          this.changeToCorrectLNavForMode(true, false);
          break;
      }
      this.currentLateralArmedState = LateralNavModeState.NONE;
    }

    /*SimVar.SetSimVarValue("L:WT_CJ4_NAV_ON", "number", 1);
    SimVar.SetSimVarValue("L:WT_CJ4_HDG_ON", "number", 0);
    this.changeToCorrectLNavForMode(false, true);
    SimVar.SetSimVarValue("L:AP_LNAV_ARMED", "number", 1);
    SimVar.SetSimVarValue("L:AP_HEADING_HOLD_ACTIVE", "number", 0);
    break;*/

    if (this.currentLateralArmedState === LateralNavModeState.APPR) {
      SimVar.SetSimVarValue("K:HEADING_SLOT_INDEX_SET", "number", 2);
      if (SimVar.GetSimVarValue("AUTOPILOT HEADING LOCK", "number") == 0) {
        SimVar.SetSimVarValue("K:AP_HDG_HOLD_ON", "number", 1);
      }

      this.currentLateralArmedState = LateralNavModeState.NONE;
      this.currentLateralActiveState = LateralNavModeState.APPR;
    }
  }

  /**
   * Handles when the plane changes from on ground to in air or in air to on ground.
   */
  handleGrounded() {
    if (this._inputDataStates.grounded.state) {
      this._pendingHoldFrom = undefined;
      this._appPendingLocArm = false;
      this.currentLateralArmedState = LateralNavModeState.NONE;
      this.currentArmedApproachVerticalState = VerticalNavModeState.NONE;
      this.currentArmedAltitudeState = VerticalNavModeState.NONE;
      this.currentArmedVnavState = VerticalNavModeState.NONE;
      SimVar.SetSimVarValue("L:AP_FLCH_ACTIVE", "number", 0);
      SimVar.SetSimVarValue("L:WT_CJ4_FLC_ON", "number", 0);
      SimVar.SetSimVarValue("L:AP_VNAV_ARMED", "number", 0);

      // Preserve active autoland LOC + G/S so FLARE/ROLLOUT remain annunciated until A/P disconnect.
      const autolandActive = Simplane.getAutoPilotActive()
        && this.currentLateralActiveState === LateralNavModeState.APPR
        && this.currentVerticalActiveState === VerticalNavModeState.GS;
      if (!autolandActive) {
        this.vnavOff();
        this.cancelLnavForHeading();
        this.endHeadingRollout();
        this.currentLateralActiveState = this._guidanceActive ? LateralNavModeState.TO : LateralNavModeState.ROLL;
        this.currentVerticalActiveState = this._guidanceActive ? VerticalNavModeState.TO : VerticalNavModeState.NONE;
        SimVar.SetSimVarValue("L:AP_APP_ARMED", "number", 0);
        SimVar.SetSimVarValue("L:AP_LOC_ARMED", "number", 0);
        SimVar.SetSimVarValue("L:WT_CJ4_HDG_ON", "number", 0);
        SimVar.SetSimVarValue("L:AP_HEADING_HOLD_ACTIVE", "number", 0);
        SimVar.SetSimVarValue("L:WT_CJ4_VS_ON", "number", 0);
        SimVar.SetSimVarValue("L:AP_VS_ACTIVE", "number", 0);
        SimVar.SetSimVarValue("L:AP_ALT_HOLD_ACTIVE", "number", 0);
      }
    }
    // if (this._inputDataStates.grounded.state) {
    //   switch (this.currentLateralActiveState) {
    //     case LateralNavModeState.NAV:
    //       SimVar.SetSimVarValue("L:WT_CJ4_NAV_ON", "number", 0);
    //       SimVar.SetSimVarValue("K:AP_NAV1_HOLD", "number", 0);
    //       break;
    //     case LateralNavModeState.LNAV:
    //     case LateralNavModeState.HDG:
    //     case LateralNavModeState.TO:
    //     case LateralNavModeState.GA:
    //       SimVar.SetSimVarValue("L:WT_CJ4_HDG_ON", "number", 0);
    //       SimVar.SetSimVarValue("K:HEADING_SLOT_INDEX_SET", "number", 1);
    //       SimVar.SetSimVarValue("K:AP_PANEL_HEADING_HOLD", "number", 0);
    //       break;
    //     case LateralNavModeState.APPR:
    //       this.cancelApproachMode(true);
    //       SimVar.SetSimVarValue("K:HEADING_SLOT_INDEX_SET", "number", 1);
    //       SimVar.SetSimVarValue("L:WT_CJ4_HDG_ON", "number", 0);
    //       break;
    //     case LateralNavModeState.ROLL:
    //       break;
    //   }
    //   this.currentLateralActiveState = LateralNavModeState.ROLL;

    //   switch (this.currentVerticalActiveState) {
    //     case VerticalNavModeState.FLC:
    //       SimVar.SetSimVarValue("K:FLIGHT_LEVEL_CHANGE", "number", 0);
    //       break;
    //     case VerticalNavModeState.ALTCAP:
    //     case VerticalNavModeState.ALTVCAP:
    //     case VerticalNavModeState.ALTSCAP:
    //     case VerticalNavModeState.ALTV:
    //     case VerticalNavModeState.ALTS:
    //     case VerticalNavModeState.ALT:
    //       SimVar.SetSimVarValue("K:AP_PANEL_VS_HOLD", "number", 1);
    //       SimVar.SetSimVarValue("L:WT_CJ4_VS_ON", "number", 0);
    //       Coherent.call("AP_VS_VAR_SET_ENGLISH", 1, 0);
    //       SimVar.SetSimVarValue("K:AP_PANEL_VS_HOLD", "number", 0);
    //       break;
    //     case VerticalNavModeState.VS:
    //     case VerticalNavModeState.PATH:
    //     case VerticalNavModeState.GP:
    //       SimVar.SetSimVarValue("L:WT_CJ4_VS_ON", "number", 0);
    //       SimVar.SetSimVarValue("K:AP_PANEL_VS_HOLD", "number", 0);
    //       break;
    //     case VerticalNavModeState.PTCH:
    //       break;
    //   }
    //   this.currentVerticalActiveState = VerticalNavModeState.PTCH;
    //   if (this.isVNAVOn) {
    //     this.isVNAVOn = false;
    //     SimVar.SetSimVarValue("L:WT_CJ4_VNAV_ON", "number", 0);
    //   }
    //   SimVar.SetSimVarValue("K:VS_SLOT_INDEX_SET", "number", 1);

    // }
  }

  /**
   * Handles when the ALT button is pressed.
   */
  handleAltPressed() {
    switch (this.currentVerticalActiveState) {
      case VerticalNavModeState.TO:
      case VerticalNavModeState.GA:
        if (Simplane.getAutoPilotTOGAActive()) {
          SimVar.SetSimVarValue("K:AUTO_THROTTLE_TO_GA", "number", 0);
        }
      case VerticalNavModeState.PTCH:
      case VerticalNavModeState.FLC:
      case VerticalNavModeState.GS:
      case VerticalNavModeState.PATH:
      case VerticalNavModeState.GP:
      case VerticalNavModeState.VS:
        this.engagePitch();
        if (Simplane.getVerticalSpeed() > 500) {
          this.pressureAltitudeTarget = 100 * Math.ceil(Simplane.getAltitude() / 100);
        }
        else if (Simplane.getVerticalSpeed() < -500) {
          this.pressureAltitudeTarget = 100 * Math.floor(Simplane.getAltitude() / 100);
        }
        else {
          this.pressureAltitudeTarget = 100 * Math.round(Simplane.getAltitude() / 100);
        }
        this.currentVerticalActiveState = VerticalNavModeState.ALT;
        SimVar.SetSimVarValue("L:AP_ALT_HOLD_ACTIVE", "number", 1);
        Coherent.call("AP_ALT_VAR_SET_ENGLISH", 1, this.pressureAltitudeTarget, true);
        SimVar.SetSimVarValue("L:AP_FLCH_ACTIVE", "number", 0);
        SimVar.SetSimVarValue("L:AP_VNAV_ARMED", "number", 0);
        break;
      case VerticalNavModeState.ALTCAP:
      case VerticalNavModeState.ALTVCAP:
      case VerticalNavModeState.ALTSCAP:
      case VerticalNavModeState.ALTV:
      case VerticalNavModeState.ALTS:
      case VerticalNavModeState.ALT:
        this.currentVerticalActiveState = VerticalNavModeState.PTCH;
        this.engagePitch();
                SimVar.SetSimVarValue("L:AP_VNAV_ARMED", "number", 0);
        break;
    }
    this.activateSpeedMode();
  }

  /**
   * Handles when the VS button is pressed.
   */
  handleVSPressed() {
    if (this.currentVerticalActiveState === VerticalNavModeState.GS) {
      return;
    }
    switch (this.currentVerticalActiveState) {
      case VerticalNavModeState.TO:
      case VerticalNavModeState.GA:
        if (Simplane.getAutoPilotTOGAActive()) {
          SimVar.SetSimVarValue("K:AUTO_THROTTLE_TO_GA", "number", 0);
        }
      case VerticalNavModeState.PTCH:
      case VerticalNavModeState.FLC:
      case VerticalNavModeState.ALTCAP:
      case VerticalNavModeState.ALTVCAP:
      case VerticalNavModeState.ALTSCAP:
      case VerticalNavModeState.ALTV:
      case VerticalNavModeState.ALTS:
      case VerticalNavModeState.ALT:
      case VerticalNavModeState.PATH:
      case VerticalNavModeState.GP:
        this.currentVerticalActiveState = VerticalNavModeState.VS;
        this.vnavOff();
        this.engageVerticalSpeed();
        SimVar.SetSimVarValue("L:AP_VS_ACTIVE", "number", 1);
        SimVar.SetSimVarValue("K:SPEED_SLOT_INDEX_SET", "number", 1);
        SimVar.SetSimVarValue("K:AP_MANAGED_SPEED_IN_MACH_OFF", "number", 1);
        SimVar.SetSimVarValue("L:XMLVAR_AirSpeedIsInMach", "bool", 0);
        break;
      case VerticalNavModeState.VS:
      case VerticalNavModeState.GS:
        break;
    }
    this.setProperAltitudeArmedState();
  }

  /**
 * Handles when the FLC button is pressed.
 */
  handleFLCPressed() {
    if (Simplane.getIsGrounded()) return;
    const mode = this.currentVerticalActiveState;
    if (mode === VerticalNavModeState.GS || mode === VerticalNavModeState.GP || mode === VerticalNavModeState.NONE) return;
    //SimVar.SetSimVarValue("K:AUTO_THROTTLE_TO_GA", "number", 0);
    const target = this.getFLCHSpeed(mode === VerticalNavModeState.TO || mode === VerticalNavModeState.GA);
    if (!target) return;

    this.vnavOff();
    this.togaPushedForTO = false;
    this.isEarlyDescent = false;
    this.currentAltitudeTracking = AltitudeState.SELECTED;
    Coherent.call(target.mach ? "AP_MACH_VAR_SET" : "AP_SPD_VAR_SET", 1, target.value);
    SimVar.SetSimVarValue("K:SPEED_SLOT_INDEX_SET", "number", 1);
    SimVar.SetSimVarValue(target.mach ? "K:AP_MANAGED_SPEED_IN_MACH_ON" : "K:AP_MANAGED_SPEED_IN_MACH_OFF", "number", 1);
    SimVar.SetSimVarValue("L:XMLVAR_AirSpeedIsInMach", "bool", target.mach ? 1 : 0);
    this.engageFlightLevelChange();
    this.setProperAltitudeArmedState();
  }

 /**
  * Determines speed that FLCH should engage with when pushed.
  */
   getFLCHSpeed(fromToga) {
     const mach = !!Simplane.getAutoPilotMachModeActive();
     const managed = this.isVNAVOn && !SimVar.GetSimVarValue("L:AP_SPEED_INTERVENTION_ACTIVE", "number");
     const slot = managed ? 2 : 1;
     const selected = mach
       ? SimVar.GetSimVarValue("AUTOPILOT MACH HOLD VAR:" + slot, "mach")
       : SimVar.GetSimVarValue("AUTOPILOT AIRSPEED HOLD VAR:" + slot, "knots");
     const valid = value => Number.isFinite(value) && value > 0 && (!mach || value < 1);
     if (valid(selected) && !fromToga) return { mach, value: selected };

     const actual = mach ? SimVar.GetSimVarValue("AIRSPEED MACH", "mach") : Simplane.getIndicatedSpeed();
     if (!valid(actual)) return valid(selected) ? { mach, value: selected } : undefined;
     return { mach, value: valid(selected) ? Math.max(selected, actual) : actual };
   }

 /**
  * Switches off VNAV Vars.
  */
   vnavOff() {
     this.isVNAVOn = false;
     SimVar.SetSimVarValue("L:WT_CJ4_VNAV_ON", "number", 0);
     SimVar.SetSimVarValue("L:AP_VNAV_ACTIVE", "number", 0);
     SimVar.SetSimVarValue("L:AP_VNAV_ARMED", "number", 0);
     SimVar.SetSimVarValue("L:AP_SPEED_INTERVENTION_ACTIVE", "number", 0);
   }

 /**
  * Handles when the Altitude Intervention Knob is pressed.
  */
   handleAltIntPressed() {
     switch (this.currentVerticalActiveState) {
       case VerticalNavModeState.ALTCAP:
       case VerticalNavModeState.ALTVCAP:
       case VerticalNavModeState.ALTSCAP:
       case VerticalNavModeState.ALTV:
       case VerticalNavModeState.ALTS:
       case VerticalNavModeState.ALT:
       case VerticalNavModeState.PATH:
        if (this.isVNAVOn) {
          this.engageFlightLevelChange();
         }
        break;
       case VerticalNavModeState.FLC:
        break;
     }
     this.setProperAltitudeArmedState();
   }

    /**
  * Handles when the Altitude Intervention Knob is pressed.
  */
     handleAltHoldPressed() {
      if (this.currentVerticalActiveState === VerticalNavModeState.GS) {
        return;
      }
      switch (this.currentVerticalActiveState) {
        case VerticalNavModeState.TO:
        case VerticalNavModeState.GA:
        case VerticalNavModeState.PTCH:
        case VerticalNavModeState.VS:
        case VerticalNavModeState.ALTCAP:
        case VerticalNavModeState.ALTVCAP:
        case VerticalNavModeState.ALTSCAP:
        case VerticalNavModeState.ALTV:
        case VerticalNavModeState.ALTS:
        case VerticalNavModeState.ALT:
        case VerticalNavModeState.PATH:
        case VerticalNavModeState.FLC:
          const altitude = SimVar.GetSimVarValue("INDICATED ALTITUDE:1", "feet");
          if (!Number.isFinite(altitude)) return;
          this.pressureAltitudeTarget = altitude;
          this.vnavOff();
          SimVar.SetSimVarValue("L:WT_CJ4_VS_ON", "number", 0);
          SimVar.SetSimVarValue("L:WT_CJ4_FLC_ON", "number", 0);
          SimVar.SetSimVarValue("L:AP_FLCH_ACTIVE", "number", 0);
          SimVar.SetSimVarValue("L:AP_VS_ACTIVE", "number", 0);
          SimVar.SetSimVarValue("L:AP_ALT_HOLD_ACTIVE", "number", 1);
          SimVar.SetSimVarValue("K:SPEED_SLOT_INDEX_SET", "number", 1);
          SimVar.SetSimVarValue("K:ALTITUDE_SLOT_INDEX_SET", "number", 1);
          Coherent.call("AP_ALT_VAR_SET_ENGLISH", 1, altitude, this._forceNextAltitudeUpdate);
          this.currentVerticalActiveState = VerticalNavModeState.ALT;
          this.activateSpeedMode();
          break;
        case VerticalNavModeState.GS:
        case VerticalNavModeState.GP:
          break;
      }
    }

  /**
   * Check that VS is active.
   */
   checkVerticalSpeedActive() {
    if (SimVar.GetSimVarValue("AUTOPILOT VERTICAL HOLD", "number") != 1) {
      SimVar.SetSimVarValue("K:AP_PANEL_VS_HOLD", "number", 1);
    }
  }

  /**
   * Engage VS to Slot.
   * @param {number} vsslot is the slot to engage VS with.
   * @param {number} vs is the starting VS value to set.
   */
  engageVerticalSpeed(vsslot = 1, vs = Math.round(Simplane.getVerticalSpeed() / 100) * 100, annunciate = true) {
    if (annunciate) {
      SimVar.SetSimVarValue("L:WT_CJ4_VS_ON", "number", 1);
    } else {
      SimVar.SetSimVarValue("L:WT_CJ4_VS_ON", "number", 0);
    }
    SimVar.SetSimVarValue("L:WT_CJ4_FLC_ON", "number", 0);
    SimVar.SetSimVarValue("K:VS_SLOT_INDEX_SET", "number", vsslot);
    Coherent.call("AP_VS_VAR_SET_ENGLISH", vsslot, vs);
    if (!Simplane.getAutoPilotMachModeActive()) {
      if (!SimVar.GetSimVarValue("AUTOPILOT AIRSPEED HOLD", "Boolean")) {
        SimVar.SetSimVarValue("K:AP_PANEL_SPEED_HOLD", "Number", 1);
      }
    }
    else {
      if (!SimVar.GetSimVarValue("AUTOPILOT MACH HOLD", "Boolean")) {
        SimVar.SetSimVarValue("K:AP_PANEL_MACH_HOLD", "Number", 1);
      }
    }
    SimVar.SetSimVarValue("L:AP_SPD_ACTIVE", "number", 1);
    // Internal VS drives the altitude taper without selecting the MCP V/S mode.
    if (annunciate) SimVar.SetSimVarValue("L:AP_ALT_HOLD_ACTIVE", "number", 0);
    SimVar.SetSimVarValue("L:AP_FLCH_ACTIVE", "number", 0);
    this.checkVerticalSpeedActive();
    this.activateSpeedMode();   
  }

  /**
   * Engage Pitch Mode (disengages all other vertical modes).
   */
  engagePitch() {
    SimVar.SetSimVarValue("L:AP_ALT_HOLD_ACTIVE", "number", 0);
    //this.checkCorrectAltSlot();
    console.log("SimVar AUTOPILOT PITCH HOLD " + SimVar.GetSimVarValue("AUTOPILOT PITCH HOLD", "Boolean"));
    if (SimVar.GetSimVarValue("AUTOPILOT PITCH HOLD", "Boolean") == 0) {
      if (SimVar.GetSimVarValue("AUTOPILOT VERTICAL HOLD", "number") == 1) {
        SimVar.SetSimVarValue("K:AP_PANEL_VS_HOLD", "number", 0);
      } else if (SimVar.GetSimVarValue("AUTOPILOT FLIGHT LEVEL CHANGE", "Boolean") == 1) {
        SimVar.SetSimVarValue("K:FLIGHT_LEVEL_CHANGE_OFF", "Number", 0);
      }
    }
    SimVar.SetSimVarValue("L:WT_CJ4_VS_ON", "number", 0);
    SimVar.SetSimVarValue("L:WT_CJ4_FLC_ON", "number", 0);

    //TODO: ADD APPR MODE AFTER WE INTEGRATE ILS WITH NEW LNAV/VNAV
  }

  ensureFlightLevelChange() {
    if (Simplane.getIsGrounded()) return false;
    if (!SimVar.GetSimVarValue("AUTOPILOT FLIGHT LEVEL CHANGE", "Boolean")) {
      SimVar.SetSimVarValue("K:FLIGHT_LEVEL_CHANGE_ON", "Number", 1);
    }
    return true;
  }

  /**
   * Engage FLC to Speed.
   * @param {number} speed is the speed to set FLC with.
   */
  engageFlightLevelChange(speed = undefined) {
    // WT recovery and managed climbs must pass the same inhibit before publishing FLCH.
    if (!this.ensureFlightLevelChange()) return;
    this.currentVerticalActiveState = VerticalNavModeState.FLC;
    this.checkCorrectAltSlot();
    SimVar.SetSimVarValue("L:WT_CJ4_FLC_ON", "number", 1);
    SimVar.SetSimVarValue("L:AP_FLCH_ACTIVE", "number", 1);
    SimVar.SetSimVarValue("L:WT_CJ4_VS_ON", "number", 0);
    SimVar.SetSimVarValue("L:AP_SPD_ACTIVE", "number", 0);
    SimVar.SetSimVarValue("L:AP_VS_ACTIVE", "number", 0);
    SimVar.SetSimVarValue("L:AP_ALT_HOLD_ACTIVE", "number", 0);

    this.activateThrustMode();
  }

  /**
   * Handles when the VNAV button is pressed.
   */
  handleVNAVPressed() {
    if (this.currentVerticalActiveState === VerticalNavModeState.GS) {
      return;
    }
    if (this.currentVerticalActiveState !== VerticalNavModeState.GP && this.currentVerticalActiveState !== VerticalNavModeState.GS) {
      if (Simplane.getIsGrounded() || this.isVNAVOn) return;
      this.isVNAVOn = true;
      SimVar.SetSimVarValue("K:SPEED_SLOT_INDEX_SET", "number", 2);
      SimVar.SetSimVarValue("L:AP_SPEED_INTERVENTION_ACTIVE", "number", 0);
      SimVar.SetSimVarValue("L:WT_CJ4_VNAV_ON", "number", this.isVNAVOn ? 1 : 0);
      SimVar.SetSimVarValue("L:AP_VNAV_ACTIVE", "number", this.isVNAVOn ? 1 : 0);
      SimVar.SetSimVarValue("L:AP_VNAV_ARMED", "number", this.isVNAVOn ? 1 : 0);
      
      if (SimVar.GetSimVarValue("L:B777_VNAV_CLB_MODE", "number") == 1) {
        SimVar.SetSimVarValue("L:B777_VNAV_CLB_MODE", "number", 0);
      }
      if (SimVar.GetSimVarValue("L:B777_VNAV_CRZ_MODE", "number") == 1) {
        SimVar.SetSimVarValue("L:B777_VNAV_CRZ_MODE", "number", 0);
      }
      if (SimVar.GetSimVarValue("L:B777_VNAV_DES_MODE", "number") == 1) {
        SimVar.SetSimVarValue("L:B777_VNAV_DES_MODE", "number", 0);
      }

      if (this.currentVerticalActiveState === VerticalNavModeState.ALTCAP || this.currentVerticalActiveState === VerticalNavModeState.ALTS
        || this.currentVerticalActiveState === VerticalNavModeState.ALTSCAP || this.currentVerticalActiveState === VerticalNavModeState.ALTV
        || this.currentVerticalActiveState === VerticalNavModeState.ALTVCAP) {
      }
      else {
        this.engageFlightLevelChange();
      }
      this.currentAltitudeTracking = AltitudeState.SELECTED;
    }
    this.setProperAltitudeArmedState();
  }

  /**
   * Handles when the active altitude slot changes in the sim.
   */
  handleAltSlotChanged() {
    this.currentAltSlotIndex = this._inputDataStates.altSlot.state;
  }

  /**
   * Handles when the selected altitude in altitude lock slot 1 changes in the sim.
   */
  handleAlt1Changed() {
    const previous = this.selectedAlt1;
    if (this._inputDataStates.selectedAlt1.state < 0) {
      this.selectedAlt1 = 0;
      Coherent.call("AP_ALT_VAR_SET_ENGLISH", 1, 0, true);
    } else if (this._inputDataStates.selectedAlt1.state > 45000) {
      this.selectedAlt1 = 45000;
      Coherent.call("AP_ALT_VAR_SET_ENGLISH", 1, 45000, true);
    } else {
      this.selectedAlt1 = this._inputDataStates.selectedAlt1.state;
    }

    switch (this.currentVerticalActiveState) {
      case VerticalNavModeState.FLC:
        if (!this.isVNAVOn && previous !== this.selectedAlt1) {
          const altitude = Simplane.getAltitude();
          if ((previous <= altitude && this.selectedAlt1 > altitude) ||
              (previous >= altitude && this.selectedAlt1 < altitude)) {
            this.activateThrustMode();
          }
        }
        break;
      case VerticalNavModeState.ALTV:
      case VerticalNavModeState.ALTS:
      case VerticalNavModeState.ALT:
        this.checkCorrectAltMode();
    }

    //this.setProperAltitudeArmedState();
  }

  /**
   * Handles when the selected altitude in altitude lock slot 2 changes in the sim.
   */
  handleAlt2Changed() {
    this.selectedAlt2 = this._inputDataStates.selectedAlt2.state;
    this.checkCorrectAltMode();
  }

  /**
   * Checks the altitude configuration to set the correct altitude hold type
   * between ALTV (MANAGED), ALTS (SELECTED) and ALT (PRESSURE).
   */
  checkCorrectAltMode() {
    if (this.currentVerticalActiveState === VerticalNavModeState.ALTS || this.currentVerticalActiveState === VerticalNavModeState.ALTV
      || this.currentVerticalActiveState === VerticalNavModeState.ALT) {
      let newValue = VerticalNavModeState.ALT;
      if (Math.abs(this.pressureAltitudeTarget - this.selectedAlt1) < 2) {
        newValue = VerticalNavModeState.ALTS;
      } else if (Math.abs(this.pressureAltitudeTarget - this.managedAltitudeTarget) < 2) {
        newValue = VerticalNavModeState.ALTV;
      }
      if (this.currentVerticalActiveState !== newValue) {
        this.currentVerticalActiveState = newValue;
      }
    }
  }

  checkCorrectAltSlot() {
    // if (this.currentVerticalActiveState === VerticalNavModeState.ALTS || this.currentVerticalActiveState === VerticalNavModeState.ALTV 
    //   || this.currentVerticalActiveState === VerticalNavModeState.ALT) {
    //   SimVar.SetSimVarValue("K:ALTITUDE_SLOT_INDEX_SET", "number", 3);
    // } else {
    //   SimVar.SetSimVarValue("K:ALTITUDE_SLOT_INDEX_SET", "number", 2);
    // }
  }

  // Observe pilot requests before native N1/speed control can erase the lever movement.
  // The 787 uses independent, decaying travel per axis and one shared servo timeout.
  static connectThrottleInputs(fmc) {
    if (fmc._throttleKeys || typeof Coherent.on !== "function") return;
    const keys = new Map();
    for (const index of [0, 1, 2]) {
      const lever = "THROTTLE" + (index || "");
      for (const key of ["AXIS_" + lever + "_SET", lever + "_AXIS_SET_EX1", lever + "_SET",
          lever + "_INCR", lever + "_DECR", lever + "_FULL", lever + "_CUT"]) {
        keys.set(key, index);
      }
    }
    for (let step = 1; step <= 9; step++) keys.set("THROTTLE_" + step + "0", 0);
    keys.set("INCREASE_THROTTLE", 0);
    keys.set("DECREASE_THROTTLE", 0);
    keys.set("THROTTLE_INCR_SMALL", 0);
    keys.set("THROTTLE_DECR_SMALL", 0);
    fmc._throttleKeys = keys;
    Coherent.on("keyIntercepted", (key, second, raw, third) => {
      if (!keys.has(key)) return;
      const selector = fmc._navModeSelector;
      // Forward the original key with bypass when the pilot owns the levers.
      // Preserve native bindings, including reverse and per-engine axes.
      let forward = true;
      try {
        if (selector) forward = selector.acceptThrottleInput(keys.get(key), key, raw, performance.now());
      } finally {
        if (forward) Coherent.call("TRIGGER_KEY_EVENT", key, true, raw || 0, second || 0, third || 0);
      }
    });
    for (const key of keys.keys()) Coherent.call("INTERCEPT_KEY_EVENT", key, 1);
  }

  acceptThrottleInput(index, key, raw, now) {
    const mode = this.currentAutoThrottleStatus;
    if (!Simplane.getAutoPilotThrottleArmed() || mode === AutoThrottleModeState.NONE) {
      this._pilotAxes = undefined;
      return true;
    }
    const isSet = key.includes("SET");
    if (isSet && !Number.isFinite(raw)) return true;
    const signed = raw | 0;
    const position = key.includes("AXIS") ? (signed + 16384) / 32768 : signed / 16384;
    // Keep the B77W's immediate idle/reverse escape for rejected takeoffs.
    if ((isSet && position < 0) || (Simplane.getIsGrounded() &&
        (key.endsWith("_CUT") || (isSet && position <= 0.02 && this._pilotAxes &&
          this._pilotAxes.some((axis, i) => (!index || i === index - 1) && axis.set > 0.05))))) {
      this.disconnectAutoThrottle();
      return true;
    }
    if (this._servoOverride) return true;
    if (!this._pilotAxes) this._pilotAxes = [{}, {}];
    let pass = false;
    for (let i = 0; i < 2; i++) {
      if (index && i !== index - 1) continue;
      const axis = this._pilotAxes[i];
      if (mode === AutoThrottleModeState.HOLD) {
        if (axis.origin === undefined) axis.origin = position;
        if (!isSet || Math.abs(position - axis.origin) >= 0.02) axis.free = true;
        axis.set = position;
        pass = pass || axis.free;
        continue;
      }
      const gap = now - axis.time;
      const recent = gap >= 0 && gap <= 200 && axis.set !== undefined;
      const change = isSet ? (recent ? position - axis.set : 0) : 0.02;
      axis.travel = (gap >= 0 ? axis.travel * Math.pow(0.5, gap / 500) : 0) + change;
      axis.time = now;
      if (isSet) axis.set = position;
      if (Math.abs(axis.travel) > 0.20) {
        this.beginServoOverride();
        return true;
      }
    }
    return pass;
  }

  beginServoOverride() {
    this._servoOverride = { start: SimVar.GetSimVarValue("E:SIMULATION TIME", "seconds") };
    this._pilotAxes = undefined;
    this._climbRamp = undefined;
    SimVar.SetSimVarValue("K:AP_N1_HOLD", "bool", 0);
    Coherent.call("GENERAL_ENG_THROTTLE_MANAGED_MODE_SET", ThrottleMode.HOLD);
  }

  updateServoOverride(now) {
    if (!this._servoOverride) return;
    const mode = this.currentAutoThrottleStatus;
    if (!Simplane.getAutoPilotThrottleArmed() || mode === AutoThrottleModeState.NONE) {
      this.disconnectAutoThrottle();
      return;
    }
    const lever = i => SimVar.GetSimVarValue("GENERAL ENG THROTTLE LEVER POSITION:" + i, "percent");
    const actual = [lever(1), lever(2)];
    if (actual.some(value => value < 0) || (Simplane.getIsGrounded() && actual.every(value => value <= 2))) {
      this.disconnectAutoThrottle();
      return;
    }
    const elapsed = SimVar.GetSimVarValue("E:SIMULATION TIME", "seconds") - this._servoOverride.start;
    if (!(elapsed >= 10)) return;
    this._servoOverride = undefined;
    const ramp = this._togaAdvance;
    if (mode === AutoThrottleModeState.THRREF && ramp && !ramp.handedOff && ramp.grounded === !!Simplane.getIsGrounded()) {
      // A fresh sweep starts at the pilot's lever positions, never at the pre-override demand.
      this.commandTogaThrust(ramp.grounded, now);
    } else if (mode === AutoThrottleModeState.THRREF) {
      this._togaAdvance = undefined;
      this.activateThrustRefMode(!!ramp || this._usingTakeoffReference);
    } else if (mode === AutoThrottleModeState.SPD) {
      Coherent.call("GENERAL_ENG_THROTTLE_MANAGED_MODE_SET", ThrottleMode.AUTO);
    } else if (mode === AutoThrottleModeState.THR || mode === AutoThrottleModeState.IDLE) {
      SimVar.SetSimVarValue("K:AP_N1_HOLD", "bool", 1);
    }
  }

  // Move both levers on the input edge. Managed N1 control trims the initial
  // lever demand to the engine reference as the engines spool up.
  commandTogaThrust(grounded, now) {
    this._pilotAxes = undefined;
    this._servoOverride = undefined;
    const limit = this._fmc && this._fmc.getThrustTakeOffLimit();
    const reference = Number.isFinite(limit) && limit > 0 ? limit : 100;
    const demand = Math.min(100, reference);
    const read = engine => SimVar.GetSimVarValue("GENERAL ENG THROTTLE LEVER POSITION:" + engine, "percent");
    const initial = [read(1), read(2)];
    if (!initial.every(value => Number.isFinite(value) && value >= 0)) {
      this.togaPushedForTO = false;
      return;
    }
    // Free the levers for the short sweep before handing off to N1 control.
    this.currentAutoThrottleStatus = AutoThrottleModeState.THRREF;
    Coherent.call("GENERAL_ENG_THROTTLE_MANAGED_MODE_SET", ThrottleMode.HOLD);
    SimVar.SetSimVarValue("K:AP_N1_HOLD", "bool", 0);
    SimVar.SetSimVarValue("K:AP_N1_REF_SET", "number", Math.round(reference));
    SimVar.SetSimVarValue("AUTOPILOT THROTTLE MAX THRUST", "number", demand / 100);
    this._togaAdvance = { grounded, demand, initial, last: initial.slice(), prevPhys: initial.slice(), read, elapsed: 0, duration: 3000, progress: 0, time: now };
    // TO-1/TO-2 are engine speed targets. Keep lever authority until takeoff HOLD.
    if (grounded && reference < 100 && this._fmc && typeof this._fmc.getThrustTakeOffMode === "function" &&
        this._fmc.getThrustTakeOffMode() > 0) {
      this._togaAdvance.trim = initial.map(position => ({ position, rate: 0 }));
      this._usingTakeoffReference = true;
      this._thrustRefN1 = reference;
    }
  }

  disconnectAutoThrottle() {
    this._climbTrim = undefined;
    this._pilotAxes = undefined;
    this._servoOverride = undefined;
    const advancing = this._togaAdvance;
    this._climbRamp = undefined;
    this._monitorTakeoffHold = false;
    const mode = this.currentAutoThrottleStatus;
    this._pendingHoldFrom = undefined;
    this._togaAdvance = undefined;
    this.togaPushedForTO = false;
    if (!advancing && mode === AutoThrottleModeState.NONE) return;
    this.currentAutoThrottleStatus = AutoThrottleModeState.NONE;
    // Leave the levers where the pilot put them. Never command idle on disconnect.
    if ((advancing && advancing.handedOff) || SimVar.GetSimVarValue("AUTOPILOT RPM HOLD", "bool")) {
      SimVar.SetSimVarValue("K:AP_N1_HOLD", "bool", 0);
    }
    if (mode !== AutoThrottleModeState.HOLD && (!advancing || advancing.handedOff)) {
      Coherent.call("GENERAL_ENG_THROTTLE_MANAGED_MODE_SET", ThrottleMode.HOLD);
    }
    if (Simplane.getIsGrounded() && Simplane.getAutoPilotTOGAActive()) {
      SimVar.SetSimVarValue("K:AUTO_THROTTLE_TO_GA", "number", 0);
    }
    SimVar.SetSimVarValue("L:AIRLINER_FMC_FORCE_NEXT_UPDATE", "number", 1);
  }

  // Integral of (1 - exp(-k*t)) * (1 - exp(-k*(1-t))), normalized to unit travel.
  // Both endpoints have zero velocity, independent of frame timing.
  static thrustProgress(t) {
    if (t <= 0 || t >= 1) return t <= 0 ? 0 : 1;
    const k = 10;
    const end = Math.exp(-k);
    return ((1 + end) * t + (Math.exp(-k * t) - Math.exp(-k * (1 - t)) - 1 + end) / k)
      / (1 + end - 2 * (1 - end) / k);
  }

  trimN1Lever(engine, n1, demand, dt, ceiling) {
    if (!Number.isFinite(n1) || n1 <= 0 || dt <= 0) {
      engine.previous = undefined;
      engine.rate = 0;
      return engine.position;
    }
    // Estimate one second of spool response. Filter individual frame samples
    // and limit trim speed so small corrections never look like a pilot pull.
    const rate = engine.previous === undefined ? 0 : (n1 - engine.previous) / dt;
    engine.previous = n1;
    engine.rate += (1 - Math.exp(-dt / 0.14)) * (rate - engine.rate);
    const error = demand - n1 - engine.rate;
    const velocity = Math.max(-12, Math.min(34, 1.4 * error));
    engine.position = Math.max(0, Math.min(ceiling, engine.position + velocity * dt));
    return engine.position;
  }

  checkTogaAdvance(now) {
    if (this._servoOverride) return;
    const r = this._togaAdvance;
    if (!r) return;
    const ground = !!Simplane.getIsGrounded();
    const ias = Simplane.getIndicatedSpeed();
    if (!Simplane.getAutoPilotThrottleArmed()) {
      this.disconnectAutoThrottle();
      return;
    }
    if (ground && r.grounded && ias >= 80 && this.togaPushedForTO) return;
    if (now < r.time || ground !== r.grounded ||
        (this._inputDataStates.toga.state && !Simplane.getAutoPilotTOGAActive()) ||
        this.currentAutoThrottleStatus !== AutoThrottleModeState.THRREF ||
        (ground ? !this.togaPushedForTO || !Number.isFinite(ias) || ias >= 80
                : this.currentVerticalActiveState !== VerticalNavModeState.GA)) {
      this._togaAdvance = undefined;
      return;
    }
    const actual = [r.read(1), r.read(2)];
    const phys = r.prevPhys || r.initial.slice();
    // Measure the motion of each lever independently. A commanded position
    // alone cannot tell us whether the simulator has applied it yet.
    // Use a short peak window so several small steps of a manual pull count
    // together, without comparing delayed feedback to a future command.
    const peak = r.observed || r.initial;
    if (r.observedAt === undefined || now - r.observedAt >= 180) {
      r.previousPeak = peak;
      r.observedAt = now;
      r.observed = actual;
    } else {
      r.observed = actual.map((value, i) => Math.max(value, peak[i]));
    }
    const observed = peak.map((value, i) => Math.max(value, r.previousPeak[i]));
    const wasPhysAdvanced = observed.some(value => value > 5) || phys.some(value => value > 5);
    if (actual.some(value => !Number.isFinite(value) || value < 0) ||
        (r.grounded && wasPhysAdvanced && actual[0] <= 2 && actual[1] <= 2)) {
      this.disconnectAutoThrottle();
      return;
    }
    const overridePullback = 8;
    const overridePush = 10;
    const overrideAfterHandoff = 10;
    const overrideRegainMs = 5000;
    // Real B777 A/T remains armed through a manual lever override (slip clutch).
    // On non-motorized sim hardware, allow slowly moving a lagging physical lever
    // forward to match A/T without triggering override (v0.8 behavior); yield on
    // deliberate pullback below the tracked hardware position or push past target,
    // then regain control after 5s without manual movement.
    if (r.override) {
      if (actual.some((value, i) => Math.abs(value - r.override.last[i]) > 1.5)) {
        r.override.last = actual.slice();
        r.override.since = now;
        return;
      }
      if (now - r.override.since < overrideRegainMs) {
        return;
      }
      r.override = undefined;
      r.prevPhys = actual.slice();
      r.observed = actual;
      r.previousPeak = actual;
      r.observedAt = now;
      if (r.trim) {
        this.commandTogaThrust(true, now);
        return;
      }
      if (r.handedOff) {
        r.last = actual.slice();
        r.time = now;
        this.activateThrustRefMode(r.grounded);
        return;
      }
      r.initial = actual.slice();
      r.last = actual.slice();
      r.elapsed = 0;
      r.progress = 0;
      r.time = now;
      return;
    }
    const enterManualOverride = () => {
      // Keep the legacy feedback-only recovery below for installations without key events.
      if (this._fmc && this._fmc._throttleKeys) {
        this.beginServoOverride();
        return;
      }
      r.override = { last: actual.slice(), since: now };
      SimVar.SetSimVarValue("K:AP_N1_HOLD", "bool", 0);
      Coherent.call("GENERAL_ENG_THROTTLE_MANAGED_MODE_SET", ThrottleMode.HOLD);
      if (r.grounded && Simplane.getIsGrounded() && Simplane.getAutoPilotTOGAActive()) {
        SimVar.SetSimVarValue("K:AUTO_THROTTLE_TO_GA", "number", 0);
      }
    };
    const isPullback = (value, i) => value < Math.max(phys[i], observed[i]) - overridePullback;
    const trackPhysicalCatchup = refPos => {
      for (let i = 0; i < 2; i++) {
        // Only advance the physical high-water mark from lagging hardware reports,
        // never from A/T servo output, so slow catch-up from idle never overrides A/T.
        if (actual[i] < refPos(i) - 2 && actual[i] > phys[i]) {
          phys[i] = actual[i];
        }
      }
      r.prevPhys = phys;
    };
    // After handoff, allow small N1 servo corrections while yielding to a
    // deliberate lever movement without requiring another TO/GA press.
    // After handoff, allow small N1 servo corrections and slow physical catch-up
    // while yielding to a deliberate pullback or push ahead of target.
    if (r.handedOff) {
      if (actual.some((value, i) => isPullback(value, i) || value > r.last[i] + overrideAfterHandoff)) {
        enterManualOverride();
      } else {
        trackPhysicalCatchup(i => r.last[i]);
        // Never pull r.last down on a lagging hardware sample, or the next A/T servo frame looks like a push override.
        if (now - r.time >= 180 && actual.every((value, i) => value >= r.last[i] - 3)) {
          r.last = actual.slice();
          r.time = now;
        }
      }
      return;
    }
    // Previous instant-write workaround:
    // A partial native write can win the first frame. Retry only the affected
    // lever, and stop permanently once it has reached demand or N1 is on target.
    // Yield both levers on a pullback or a manual push ahead of the sweep.
    // Yield both levers on a deliberate override beyond threshold (reverse disconnects above).
    const sweep = i => r.initial[i] + Math.max(0, r.demand - r.initial[i]) * r.progress;
    const expected = i => r.trim ? r.trim[i].position : sweep(i);
    if (actual.some((value, i) => isPullback(value, i) || value > expected(i) + overridePush)) {
      enterManualOverride();
      return;
    }
    trackPhysicalCatchup(expected);
    if (now === r.time) return;
    r.last = [expected(0), expected(1)];
    const dtMs = Math.min(100, now - r.time);
    r.elapsed = Math.min(r.duration, r.elapsed + dtMs);
    // Previous profile:
    // Blend linear travel with smoothstep for immediate motion and a softer handoff.
    // Integrate a quartic speed curve so travel starts and ends at rest
    // with a nearly constant speed through the middle of the sweep.
    // The normalized exponential integral replaces both earlier profiles.
    r.progress = B777RSNavModeSelector.thrustProgress(r.elapsed / r.duration);
    r.time = now;
    for (let i = 0; i < 2; i++) {
      const position = r.trim ? this.trimN1Lever(r.trim[i],
        SimVar.GetSimVarValue("ENG N1 RPM:" + (i + 1), "percent"), r.demand, dtMs / 1000,
        r.elapsed < r.duration ? sweep(i) : Math.max(r.initial[i], r.demand)) : expected(i);
      const command = Math.round(position * 16383 / 100);
      const actualRaw = Math.round(actual[i] * 16383 / 100);
      // Below the override threshold, A/T keeps control (pushing up or recovering small nudges).
      if (command > actualRaw || actual[i] > position + (r.trim ? 0.05 : 1)) {
        if (this._fmc && this._fmc._throttleKeys) {
          Coherent.call("TRIGGER_KEY_EVENT", "THROTTLE" + (i + 1) + "_SET", true, command, 0, 0);
        } else {
          SimVar.SetSimVarValue("K:THROTTLE" + (i + 1) + "_SET", "number", command);
        }
      }
    }
    if (!r.trim && r.elapsed >= r.duration) {
      r.handedOff = true;
      r.last = actual.map(value => Math.max(value, r.demand));
      this.activateThrustRefMode(true);
    }
  }

  checkTakeoffHold() {
    if (!Simplane.getIsGrounded() || this.currentAutoThrottleStatus !== AutoThrottleModeState.HOLD) {
      this._monitorTakeoffHold = false;
      return;
    }
    const lever = i => SimVar.GetSimVarValue("GENERAL ENG THROTTLE LEVER POSITION:" + i, "percent");
    if (!Simplane.getAutoPilotThrottleArmed() || (lever(1) <= 2 && lever(2) <= 2)) {
      this.disconnectAutoThrottle();
    }
  }

  needsTogaUpdate() {
    if (!!Simplane.getAutoPilotTOGAActive() !== !!this._inputDataStates.toga.state) return true;
    if (!this.togaPushedForTO) return false;
    const ias = Simplane.getIndicatedSpeed();
    return !Simplane.getAutoPilotThrottleArmed() || (Number.isFinite(ias) && ias >= 80);
  }

  /**
   * Handles when the pitch ref changes in the sim.
   */
  releaseApproachForGoAround() {
    // Invalidate queued guidance before the selector publishes GA. The vertical
    // director consumes the revision even if another pitch mode wins next tick.
    this.approachExitRevision = (this.approachExitRevision || 0) + 1;
    this._appPendingLocArm = false;
    this._eventQueue = this._eventQueue.filter(event => ![
      NavModeEvent.LOC_PRESSED, NavModeEvent.LOC_ACTIVE, NavModeEvent.GS_ACTIVE, NavModeEvent.GP_ACTIVE
    ].includes(event));
    this.currentLateralArmedState = LateralNavModeState.NONE;
    this.currentArmedApproachVerticalState = VerticalNavModeState.NONE;
    this.currentArmedVnavState = VerticalNavModeState.NONE;
    this.glideslopeState = GlideslopeStatus.NONE;
    this.glidepathState = GlidepathStatus.NONE;
    SimVar.SetSimVarValue("K:AP_APR_HOLD_OFF", "number", 0);
    SimVar.SetSimVarValue("K:AP_LOC_HOLD_OFF", "number", 0);
    SimVar.SetSimVarValue("K:AP_PANEL_VS_OFF", "number", 0);
    SimVar.SetSimVarValue("K:VS_SLOT_INDEX_SET", "number", 1);
  }

  handleTogaChanged(pressed = false) {
    const active = !!this._inputDataStates.toga.state || pressed;
    if (!active) this._monitorTakeoffHold = false;
    const grounded = !!Simplane.getIsGrounded();
    const now = performance.now();
    // The cockpit H event and native event can arrive in either order.
    if (active && this._lastTogaGround === grounded && now - this._lastTogaTime >= 0 &&
        ((this._togaAdvance && !this._togaAdvance.handedOff) || (!pressed && now - this._lastTogaTime < 1100))) return;
    this._togaAdvance = undefined;
    this._lastTogaTime = undefined;
    this.togaPushedForTO = false;
    if (active) {
      this._pendingHoldFrom = undefined;
      //SET THROTTLE INTO THR REF
      const ias = grounded ? Simplane.getIndicatedSpeed() : undefined;
      // FCOM 4.20.11 limits initial ground A/T activation to below 50 kt.
      if (Simplane.getAutoPilotThrottleArmed() && (!grounded || (Number.isFinite(ias) && ias < 50))) {
        this.togaPushedForTO = grounded;
        this._lastTogaGround = grounded;
        this._lastTogaTime = now;
        this.commandTogaThrust(grounded, now);
      }
    }

    const leavingApproach = !grounded && (this.currentLateralActiveState === LateralNavModeState.APPR ||
        this.currentLateralArmedState === LateralNavModeState.APPR || this._appPendingLocArm ||
        this.currentVerticalActiveState === VerticalNavModeState.GS || this.currentVerticalActiveState === VerticalNavModeState.GP ||
        SimVar.GetSimVarValue("L:AP_APP_ARMED", "bool") || SimVar.GetSimVarValue("L:AP_LOC_ARMED", "bool"));
    if (!leavingApproach && SimVar.GetSimVarValue("L:AIRLINER_FLIGHT_PHASE", "number") === 2) {
      this.setProperAltitudeArmedState();
      return;
    }
    if (active) {
      const flightDirector = this.flightDirectorsActive();
      if (!flightDirector) {
        SimVar.SetSimVarValue("K:TOGGLE_FLIGHT_DIRECTOR", "number", 1);
      }
      if (grounded) { //PLANE IS ON THE GROUND?
        this.currentVerticalActiveState = VerticalNavModeState.TO;

        //SET LATERAL
        SimVar.SetSimVarValue("K:HEADING_SLOT_INDEX_SET", "number", 2);
        SimVar.SetSimVarValue("K:AP_HDG_HOLD_ON", "number", 1);
        this.currentLateralActiveState = LateralNavModeState.TO;
      } else {
        if (this.isVNAVOn) {
          this.vnavOff();
          SimVar.SetSimVarValue("K:ALTITUDE_SLOT_INDEX_SET", "number", 2);
          SimVar.SetSimVarValue("K:VS_SLOT_INDEX_SET", "number", 1);
        }
        if (leavingApproach) this.releaseApproachForGoAround();
        this.currentVerticalActiveState = VerticalNavModeState.GA;
        
        SimVar.SetSimVarValue("L:AP_APP_ARMED", "bool", 0);
        SimVar.SetSimVarValue("L:AP_LOC_ARMED", "bool", 0);
        SimVar.SetSimVarValue("L:AP_LNAV_ARMED", "bool", 0);
        SimVar.SetSimVarValue("L:AP_FLCH_ACTIVE", "bool", 0);
        SimVar.SetSimVarValue("L:AP_ALT_HOLD_ACTIVE", "number", 0);
        SimVar.SetSimVarValue("L:AP_VS_ACTIVE", "bool", 0);
        SimVar.SetSimVarValue("L:AP_SPD_ACTIVE", "bool", 0);
        SimVar.SetSimVarValue("L:AP_HEADING_HOLD_ACTIVE", "number", 0);

        //SET LATERAL
        if (SimVar.GetSimVarValue("AUTOPILOT HEADING LOCK", "number") != 1) {
          SimVar.SetSimVarValue("K:AP_HDG_HOLD_ON", "number", 1);
        }
        SimVar.SetSimVarValue("K:HEADING_SLOT_INDEX_SET", "number", 2);
        Coherent.call("HEADING_BUG_SET", 2, SimVar.GetSimVarValue('PLANE HEADING DEGREES MAGNETIC', 'Degrees'));
        this.currentLateralActiveState = LateralNavModeState.GA;

        const activeWaypoint = this.flightPlanManager.getActiveWaypoint();
        if (activeWaypoint && activeWaypoint.isRunway) {
          this.flightPlanManager.setActiveWaypointIndex(this.flightPlanManager.getActiveWaypointIndex() + 1);
        }
      }

    } else {
      // A momentary TO/GA switch release does not cancel airborne GA guidance.
      if (!grounded && this.currentLateralActiveState === LateralNavModeState.GA) return;
      //SET LATERAL
      if (this.currentLateralActiveState === LateralNavModeState.TO || this.currentLateralActiveState === LateralNavModeState.GA) {
        if (SimVar.GetSimVarValue("L:WT_CJ4_HDG_ON", "number") == 1) {
          SimVar.SetSimVarValue("L:WT_CJ4_HDG_ON", "number", 0);
        }
        if (SimVar.GetSimVarValue("AUTOPILOT HEADING LOCK", "number") == 1) {
          SimVar.SetSimVarValue("K:AP_HDG_HOLD_OFF", "number", 0);
          SimVar.SetSimVarValue("K:HEADING_SLOT_INDEX_SET", "number", 1);
        }
        this.currentLateralActiveState = LateralNavModeState.ROLL;
      }
    }
    this.setProperAltitudeArmedState();
  }

  /**
   * Sets the armed vnav state.
   */
  setArmedVnavState(state = false) {
    if (state) {
      if (this.currentArmedVnavState !== state) {
        this.currentArmedVnavState = state;
      }
    } else {
      this.currentArmedVnavState = VerticalNavModeState.NONE;
    }
  }

  /**
   * Sets the armed approach vertical state.
   */
  setArmedApproachVerticalState(state = false) {
    if (state) {
      if (this.currentArmedApproachVerticalState !== state) {
        this.currentArmedApproachVerticalState = state;
      }
    } else {
      this.currentArmedApproachVerticalState = VerticalNavModeState.NONE;
    }
  }

  /**
   * Sets the armed altitude state.
   */
  setArmedAltitudeState(state = false) {
    if (state) {
      if (this.currentArmedAltitudeState !== state) {
        this.currentArmedAltitudeState = state;
      }
    } else {
      this.currentArmedAltitudeState = VerticalNavModeState.NONE;
    }
  }

  /**
   * Sets the proper armed altitude state.
   */
  setProperAltitudeArmedState() {
    // if (this.currentVerticalActiveState === VerticalNavModeState.PATH) {
    //   switch (this.currentAltitudeTracking) {
    //     case AltitudeState.MANAGED:
    //       this.setArmedAltitudeState(VerticalNavModeState.ALTV);
    //       break;
    //     default:
    //       this.setArmedAltitudeState(VerticalNavModeState.ALTS);
    //   }
    // } else if (this.isVNAVOn && (this.currentVerticalActiveState === VerticalNavModeState.VS
    //   || this.currentVerticalActiveState === VerticalNavModeState.FLC)) {
    //   switch (this.currentAltitudeTracking) {
    //     case AltitudeState.MANAGED:
    //       this.setArmedAltitudeState(VerticalNavModeState.ALTV);
    //       break;
    //     default:
    //       this.setArmedAltitudeState(VerticalNavModeState.ALTS);
    //   }
    // } else if (this.currentVerticalActiveState === VerticalNavModeState.VS || this.currentVerticalActiveState === VerticalNavModeState.FLC) {
    //   this.setArmedAltitudeState(VerticalNavModeState.ALTS);
    // } else {
    //   this.setArmedAltitudeState();
    // }
  }

  cancelLnavForHeading() {
    // Leave independently armed LOC/APP guidance intact.
    if (this.currentLateralArmedState === LateralNavModeState.LNAV) {
      this.currentLateralArmedState = LateralNavModeState.NONE;
    }
    SimVar.SetSimVarValue("L:WT_CJ4_NAV_ON", "number", 0);
    SimVar.SetSimVarValue("L:AP_LNAV_ARMED", "number", 0);
    SimVar.SetSimVarValue("L:AP_LNAV_ACTIVE", "number", 0);
  }

  /**
   * Handles when the HDG button is pressed.
   */
  handleHDGPressed() {
    if (!this.canSelectHeading()) return;
    this._appPendingLocArm = false;
    this.endHeadingRollout();
    this.currentLateralActiveState = LateralNavModeState.HDG;
    this.cancelLnavForHeading();
    SimVar.SetSimVarValue("L:AP_HEADING_HOLD_ACTIVE", "number", 0);
    SimVar.SetSimVarValue("L:WT_CJ4_HDG_ON", "number", 1);
    this.selectHeadingSlot(1);
  }

  canSelectHeading() {
    if (this.currentVerticalActiveState === VerticalNavModeState.GS) return false;
    if (this.currentLateralActiveState === LateralNavModeState.APPR) {
      if (this.approachMode === WT_ApproachType.ILS) return false;
      this.cancelApproachMode(false);
    }
    return true;
  }

  selectHeadingSlot(slot, force = false) {
    SimVar.SetSimVarValue("K:HEADING_SLOT_INDEX_SET", "number", slot);
    if (force || !SimVar.GetSimVarValue("AUTOPILOT HEADING LOCK", "bool")) {
      SimVar.SetSimVarValue("K:AP_HDG_HOLD_ON", "number", 1);
    }
  }

  handleHDGHOLDPressed() {
    const bank = SimVar.GetSimVarValue("PLANE BANK DEGREES", "radians") * Avionics.Utils.RAD2DEG;
    const heading = Simplane.getHeadingMagnetic();
    if (!Number.isFinite(bank) || !Number.isFinite(heading) || !this.canSelectHeading()) return;
    this.cancelLnavForHeading();
    SimVar.SetSimVarValue("L:WT_CJ4_HDG_ON", "number", 1);
    SimVar.SetSimVarValue("L:AP_HEADING_HOLD_ACTIVE", "number", 1);
    this.startHeadingHold(bank, heading);
  }

  startHeadingHold(bank, heading) {
    this.currentLateralActiveState = LateralNavModeState.HDGHOLD;
    // Wait for actual rollout before latching slot 3. Keep the MCP selection in slot 1.
    if (Math.abs(bank) > 0.5 && !Simplane.getIsGrounded()) {
      if (!this._headingRolloutPending) {
        this._headingRolloutPending = true;
        SimVar.SetSimVarValue("K:AP_HDG_HOLD_OFF", "number", 0);
        SimVar.SetSimVarValue("K:AP_WING_LEVELER_ON", "number", 1);
      }
      return;
    }
    this.captureHoldHeading(heading);
  }

  captureHoldHeading(heading) {
    this.endHeadingRollout();
    this._headingHoldValue = (heading % 360 + 360) % 360;
    Coherent.call("HEADING_BUG_SET", 3, this._headingHoldValue);
    this.selectHeadingSlot(3, true);
  }

  endHeadingRollout() {
    if (!this._headingRolloutPending) return;
    this._headingRolloutPending = false;
    SimVar.SetSimVarValue("K:AP_WING_LEVELER_OFF", "number", 0);
  }

  updateHeadingRollout() {
    if (!this._headingRolloutPending) return;
    if (this.currentLateralActiveState !== LateralNavModeState.HDGHOLD) {
      this.endHeadingRollout();
      return;
    }
    const bank = SimVar.GetSimVarValue("PLANE BANK DEGREES", "radians") * Avionics.Utils.RAD2DEG;
    if (!Number.isFinite(bank) || Math.abs(bank) > 0.5) return;
    const heading = Simplane.getHeadingMagnetic();
    if (Number.isFinite(heading)) this.captureHoldHeading(heading);
  }

  /**
   * Handles when the NAV button is pressed.
   */
  handleNAVPressed() {
    if (this.currentVerticalActiveState === VerticalNavModeState.GS) {
      return;
    }
    this._appPendingLocArm = false;
    if (this.currentLateralArmedState !== LateralNavModeState.LNAV) {
      switch (this.currentLateralActiveState) {
        case LateralNavModeState.ATT:
        case LateralNavModeState.ROLL:
          SimVar.SetSimVarValue("L:WT_CJ4_NAV_ON", "number", 1);
          this.changeToCorrectLNavForMode(true, true);
          SimVar.SetSimVarValue("L:AP_LNAV_ARMED", "number", 1);
          break;
        case LateralNavModeState.HDG:
        case LateralNavModeState.HDGHOLD:
        case LateralNavModeState.TO:
        case LateralNavModeState.GA:
        case LateralNavModeState.LNAV:
          SimVar.SetSimVarValue("L:WT_CJ4_NAV_ON", "number", 1);
          SimVar.SetSimVarValue("L:WT_CJ4_HDG_ON", "number", 0);
          this.changeToCorrectLNavForMode(false, true);
          SimVar.SetSimVarValue("L:AP_LNAV_ARMED", "number", 1);
          SimVar.SetSimVarValue("L:AP_HEADING_HOLD_ACTIVE", "number", 0);
          break;
        case LateralNavModeState.NAV:
          SimVar.SetSimVarValue("L:AP_LNAV_ARMED", "number", 0);
          break;
        case LateralNavModeState.APPR:
          break;
      }
    } else {
      this.currentLateralArmedState = LateralNavModeState.NONE;
      SimVar.SetSimVarValue("L:AP_LNAV_ARMED", "number", 0);
    }
  }

  /**
   * Handles when the active nav source changes to follow the nav radio.
   */
  handleNAVModeChanged() {
    const value = this._inputDataStates.navmode.state;
    switch (value) {
      case 0:
        this.lNavModeState = LNavModeState.FMS;
        break;
      case 1:
        this.lNavModeState = LNavModeState.NAV1;
        break;
      case 2:
        this.lNavModeState = LNavModeState.NAV2;
        break;
    }

    if (this.currentLateralActiveState === LateralNavModeState.NAV || this.currentLateralActiveState === LateralNavModeState.LNAV) {
      this.changeToCorrectLNavForMode(true, false);
    }
  }

  /**
   * Changes to the correct nav mode given the current LNAV mode state.
   * @param {boolean} activateHeadingHold Whether or not to toggle the heading hold when switching modes.
   * @param {boolean} arm Whether or not to arm LNV1 only.
   */
  changeToCorrectLNavForMode(activateHeadingHold, arm) {
    if (this.lNavModeState === LNavModeState.FMS) {
      if (!arm) {
        SimVar.SetSimVarValue("K:HEADING_SLOT_INDEX_SET", "number", 2);
        if (activateHeadingHold) {
          SimVar.SetSimVarValue("K:AP_HDG_HOLD_ON", "number", 1);
        }
        this.currentLateralActiveState = LateralNavModeState.LNAV;
      } else {
        this.currentLateralArmedState = LateralNavModeState.LNAV;
      }
    } else {
      SimVar.SetSimVarValue("K:HEADING_SLOT_INDEX_SET", "number", 1);
      if (this.lNavModeState === LNavModeState.NAV1) {
        SimVar.SetSimVarValue('K:AP_NAV_SELECT_SET', 'number', 1);
      } else {
        SimVar.SetSimVarValue('K:AP_NAV_SELECT_SET', 'number', 2);
      }

      if (this.currentLateralActiveState !== LateralNavModeState.NAV) {
        const apOnGPS = SimVar.GetSimVarValue('GPS DRIVES NAV1', 'Bool');
        if (apOnGPS) {
          SimVar.SetSimVarValue('K:TOGGLE_GPS_DRIVES_NAV1', 'number', 0);
        }

        SimVar.SetSimVarValue("K:AP_NAV1_HOLD", "number", 1);
      }

      this.currentLateralActiveState = LateralNavModeState.NAV;
    }
  }

  /**
   * Handles when the LOC button is pressed.
   */
  handleLOCPressed() {

    const setProperApprState = () => {
      if (this.approachMode === WT_ApproachType.NONE || this.approachMode === WT_ApproachType.VISUAL) {
        this.handleApproachChanged();
      }
      switch (this.approachMode) {
        case WT_ApproachType.ILS:
        case WT_ApproachType.RNAV:
          this._appPendingLocArm = false;
          this.currentLateralArmedState = this.currentLateralArmedState !== LateralNavModeState.APPR ? LateralNavModeState.APPR : LateralNavModeState.NONE;
          break;
        case WT_ApproachType.NONE:
        case WT_ApproachType.VISUAL:
            const ils = this.resolveIlsReceiver();
            if (ils && ils.hasLoc) {
              this._appPendingLocArm = false;
              this.currentLateralArmedState = this.currentLateralArmedState !== LateralNavModeState.APPR ? LateralNavModeState.APPR : LateralNavModeState.NONE;
            } else if (SimVar.GetSimVarValue("L:AP_APP_ARMED", "bool") === 1) {
              this._appPendingLocArm = true;
            }
          break;
      }
    };

    switch (this.currentLateralActiveState) {
      case LateralNavModeState.ATT:
      case LateralNavModeState.ROLL:
        setProperApprState();
        break;
      case LateralNavModeState.HDG:
      case LateralNavModeState.HDGHOLD:
      case LateralNavModeState.handleFLCPressed:
      case LateralNavModeState.TO:
      case LateralNavModeState.GA:
        SimVar.SetSimVarValue("L:WT_CJ4_HDG_ON", "number", 0);
        SimVar.SetSimVarValue("L:AP_HEADING_HOLD_ACTIVE", "number", 0);
        setProperApprState();
        break;
      case LateralNavModeState.NAV:
        SimVar.SetSimVarValue("L:WT_CJ4_NAV_ON", "number", 0);
        setProperApprState();
        break;
      case LateralNavModeState.LNAV:
        SimVar.SetSimVarValue("L:WT_CJ4_NAV_ON", "number", 0);
        setProperApprState();
        break;
      case LateralNavModeState.APPR:
        break;
    }
  }

  /**
   * Cancels approach mode.
   * @param {boolean} cancelHeadingHold Whether or not to cancel heading mode while disabling approach mode.
   */
  cancelApproachMode(cancelHeadingHold) {
    SimVar.SetSimVarValue("K:HEADING_SLOT_INDEX_SET", "number", 1);

    if ((this.approachMode === WT_ApproachType.RNAV && this.currentVerticalActiveState === VerticalNavModeState.GP) ||
        (this.approachMode === WT_ApproachType.ILS && this.currentVerticalActiveState === VerticalNavModeState.GS)) {
      this.isVNAVOn = false;
      this.currentVerticalActiveState = VerticalNavModeState.PTCH;

      if (this.glidepathState === GlidepathStatus.GP_ACTIVE || this.glideslopeState === GlideslopeStatus.GS_ACTIVE) {
        SimVar.SetSimVarValue("K:VS_SLOT_INDEX_SET", "number", 1);
        SimVar.SetSimVarValue("K:AP_PANEL_VS_HOLD", "number", 0);
      }

      if (cancelHeadingHold) {
        SimVar.SetSimVarValue("K:AP_HDG_HOLD_OFF", "number", 0);
      }
    }
  }

  /**
 * Handles when the altitude lock state has changed.
 */
    handleAltLockChanged() {
    this.isAltitudeLocked = this._inputDataStates.altLocked.state;
    console.log("this.isAltitudeLocked " + this.isAltitudeLocked);

    if (this.isAltitudeLocked) {
      if (this.currentVerticalActiveState === VerticalNavModeState.GA) return;

      if (!Simplane.getIsGrounded() && this._inputDataStates.toga.state &&
          (this.currentVerticalActiveState === VerticalNavModeState.TO || this.currentVerticalActiveState === VerticalNavModeState.GA)) {
        SimVar.SetSimVarValue("K:AUTO_THROTTLE_TO_GA", "number", 0);
      }
      if (this.currentLateralActiveState === LateralNavModeState.TO || this.currentLateralActiveState === LateralNavModeState.GA) {
        SimVar.SetSimVarValue("K:AP_HDG_HOLD_OFF", "number", 0);
        SimVar.SetSimVarValue("L:WT_CJ4_NAV_ON", "number", 0);
        SimVar.SetSimVarValue("L:WT_CJ4_HDG_ON", "number", 0);
        SimVar.SetSimVarValue("K:HEADING_SLOT_INDEX_SET", "number", 1);
        this.currentLateralActiveState = LateralNavModeState.ROLL;
      }

      // switch (this.currentAltitudeTracking) {
      //   case AltitudeState.SELECTED:
      //     this.currentVerticalActiveState = VerticalNavModeState.ALTSCAP;
      //     break;
      //   case AltitudeState.MANAGED:
      //     this.currentVerticalActiveState = VerticalNavModeState.ALTVCAP;
      //     break;
      //   default:
      //     this.currentVerticalActiveState = VerticalNavModeState.ALTCAP;
      //     break;
      // }
    }
  }

  /**
   * Handles when the altitude lock state has changed.
   */
  handleSimAltLockChanged() {
    if (this._inputDataStates.simAltLocked.state === true) {
      console.log("simAltLocked.state === true ");
      switch (this.currentVerticalActiveState) {
        case VerticalNavModeState.TO:
        case VerticalNavModeState.GA:
          // Altitude-lock feedback is not a pilot TO/GA command.
          break;
        case VerticalNavModeState.PTCH:
          this.engagePitch();
          break;
        case VerticalNavModeState.VS:
          this.engageVerticalSpeed(1);
          break;
        case VerticalNavModeState.ALTCAP:
        case VerticalNavModeState.ALTVCAP:
        case VerticalNavModeState.ALTSCAP:
        case VerticalNavModeState.ALTV:
        case VerticalNavModeState.ALTS:
        case VerticalNavModeState.ALT:
          // WT owns slot 2 here. Native altitude feedback must not select MCP V/S.
          break;
        case VerticalNavModeState.GS:
          // Active G/S owns vertical guidance; native altitude-lock feedback must not switch to V/S.
          break;
        case VerticalNavModeState.PATH:
        case VerticalNavModeState.GP:
          this.engageVerticalSpeed(2);
          break;
        case VerticalNavModeState.FLC:
          // Keep native FLC active without re-running activateThrustMode() on altitude-lock feedback.
          this.ensureFlightLevelChange();
          break;
        }
    }
  }

  /**
   * Handles when the plane has fully captured the assigned lock altitude.
   */
  handleAltCaptured() {
    // if (this.isAltitudeLocked) {

    //   if (this.currentVerticalActiveState === VerticalNavModeState.ALTSCAP || this.currentVerticalActiveState === VerticalNavModeState.ALTVCAP
    //     || this.currentVerticalActiveState === VerticalNavModeState.ALTCAP) {
    //     const altLockValue = Math.floor(Simplane.getAutoPilotDisplayedAltitudeLockValue());
    //     if (altLockValue == Math.floor(this.selectedAlt1)) {
    //       this.currentVerticalActiveState = VerticalNavModeState.ALTS;
    //     } else if (altLockValue == Math.floor(this.selectedAlt2) || altLockValue == Math.floor(this.managedAltitudeTarget)) {
    //       this.currentVerticalActiveState = VerticalNavModeState.ALTV;
    //     } else {
    //       this.currentVerticalActiveState = VerticalNavModeState.ALT;
    //     }
    //   }

    //   if (SimVar.GetSimVarValue("AUTOPILOT VS SLOT INDEX", "number") != 1) {
    //     SimVar.SetSimVarValue("K:VS_SLOT_INDEX_SET", "number", 1);
    //   }
    //   if (SimVar.GetSimVarValue("AUTOPILOT ALTITUDE SLOT INDEX", "number") != 3) {
    //     SimVar.SetSimVarValue("K:ALTITUDE_SLOT_INDEX_SET", "number", 3);
    //   }

    //   //MOVED SETTING 0 VS rates from ALT CAP TO ALT CAPTURED
    //   if (SimVar.GetSimVarValue("AUTOPILOT VERTICAL HOLD VAR:1", "feet per minute") != 0) {
    //     Coherent.call("AP_VS_VAR_SET_ENGLISH", 1, 0);
    //   }
    //   if (SimVar.GetSimVarValue("AUTOPILOT VERTICAL HOLD VAR:2", "feet per minute") != 0) {
    //     Coherent.call("AP_VS_VAR_SET_ENGLISH", 2, 0);
    //   }
    // }
  }

  /**
   * Handles when autopilot heading lock changes.
   */
  handleHeadingLockChanged() {
    if (this._headingRolloutPending || this._inputDataStates.hdg_lock.state ||
        (!this._inputDataStates.autopilot.state && !this._inputDataStates.directors.state)) return;
    const mode = this.currentLateralActiveState;
    const approach = mode === LateralNavModeState.APPR &&
      (this.approachMode === WT_ApproachType.RNAV || this.approachMode === WT_ApproachType.VISUAL);
    if (mode !== LateralNavModeState.HDG && mode !== LateralNavModeState.HDGHOLD &&
        mode !== LateralNavModeState.LNAV && !approach) return;
    if (SimVar.GetSimVarValue("AUTOPILOT APPROACH ARM", "bool") ||
        SimVar.GetSimVarValue("AUTOPILOT APPROACH HOLD", "bool") ||
        SimVar.GetSimVarValue("AUTOPILOT GLIDESLOPE ARM", "bool")) return;
    SimVar.SetSimVarValue("K:AP_HDG_HOLD_ON", "number", 1);
  }

  /**
   * Handles when the Glidepath state changes.
   */
  handleGPGSActivate() {
    if (this.currentVerticalActiveState === VerticalNavModeState.GA ||
        (this.glidepathState !== GlidepathStatus.GP_ACTIVE && this.glideslopeState !== GlideslopeStatus.GS_ACTIVE)) return;

    // Single pitch owner: custom WT glideslope controller uses VS slot 2 rather than competing with native APR pitch.
    // followGlideslope owns V/S activation too. This event can arrive before its feedback.
    if (this.glideslopeState !== GlideslopeStatus.GS_ACTIVE &&
        this.glidepathState === GlidepathStatus.GP_ACTIVE && !SimVar.GetSimVarValue("AUTOPILOT VERTICAL HOLD", "Boolean")) {
      SimVar.SetSimVarValue("K:AP_PANEL_VS_HOLD", "number", 1);
    }
    SimVar.SetSimVarValue("L:AP_VNAV_ARMED", "number", 0);
    SimVar.SetSimVarValue("L:AP_FLCH_ACTIVE", "number", 0);
    SimVar.SetSimVarValue("L:AP_VS_ACTIVE", "number", 0);
    SimVar.SetSimVarValue("L:AP_ALT_HOLD_ACTIVE", "number", 0);
    this.activateSpeedMode();
  }

  /**
   * Handles when the VPath state changes.
   */
  handleVPathActivate() {
    if (this.currentVerticalActiveState === VerticalNavModeState.GS) return;

    switch (this.vPathState) {
      case VnavPathStatus.PATH_ACTIVE:
        if (!SimVar.GetSimVarValue("AUTOPILOT VERTICAL HOLD", "Boolean")) {
          SimVar.SetSimVarValue("K:AP_PANEL_VS_HOLD", "number", 1);
        }
        this.activateSpeedMode();
        break;
    }
  }

  /**
   * Handles when the currently loaded approach has been changed.
   */
  handleApproachChanged() {

    let approach = undefined;

    const flightPlan = this.flightPlanManager && typeof this.flightPlanManager.getFlightPlan === "function"
      ? this.flightPlanManager.getFlightPlan(0)
      : null;
    const destination = flightPlan && flightPlan.destinationAirfield;
    const approaches = destination && destination.infos && destination.infos.approaches;
    const approachIndex = flightPlan && flightPlan.procedureDetails ? flightPlan.procedureDetails.approachIndex : -1;
    if (Array.isArray(approaches) && approachIndex >= 0) {
      approach = approaches[approachIndex];
    }

    const approachName = approach && typeof approach.name === 'string' ? approach.name : '';

    if (approachName.startsWith('RN') || (approachName.startsWith('NDB') 
    || (approachName.startsWith('LOC') || (approachName.startsWith('VOR'))))) {
      this.approachMode = WT_ApproachType.RNAV;
      if (this.currentLateralActiveState === LateralNavModeState.APPR) {
        this.isVNAVOn = false;
      }

      if (this.currentVerticalActiveState === VerticalNavModeState.GS) {
        this.currentVerticalActiveState = VerticalNavModeState.GP;
      }

      // if (this.currentArmedVnavState === VerticalNavModeState.GS) {
      //   this.currentArmedVnavState = VerticalNavModeState.GP;
      // }
    } else if (approachName.startsWith('ILS') || approachName.startsWith('LDA') || approachName.startsWith('IGS')) {
      this.approachMode = WT_ApproachType.ILS;
      if (this.currentLateralActiveState === LateralNavModeState.APPR) {
        this.isVNAVOn = false;
      }

      if (this.currentVerticalActiveState === VerticalNavModeState.GP) {
        this.currentVerticalActiveState = VerticalNavModeState.GS;
      }
    } else {
      this.approachMode = WT_ApproachType.NONE;
    }
  }

  /**
   * Handles when vnav autopilot requests alt slot 1 in the sim autopilot.
   * @param {boolean} force set to true to force the slot even if in one of the protected ALT states.
   */
  handleVnavRequestSlot1(force = false) {
    this.currentAltitudeTracking = AltitudeState.SELECTED;
    if (force) {
      console.log("forcing alt slot 1");
      this.setSimAltSlot(1);
    }
  }

  /**
   * Handles when vnav autopilot requests alt slot 2 in the sim autopilot.
   * @param {boolean} force set to true to force the slot even if in one of the protected ALT states.
   */
  handleVnavRequestSlot2(force = false) {
    this.currentAltitudeTracking = AltitudeState.MANAGED;
    if (force) {
      console.log("forcing alt slot 2");
      this.setSimAltSlot(2);
    }
  }

  /**
   * Handles when vnav autopilot requests alt slot 3 in the sim autopilot.
   * @param {boolean} force set to true to force the slot even if in one of the protected ALT states.
   */
  handleVnavRequestSlot3(force = false) {
    this.currentAltitudeTracking = AltitudeState.LOCKED;
    if (force) {
      console.log("forcing alt slot 3");
      this.setSimAltSlot(3);
    }
  }

  /**
   * Method to actually set the altitude slot (added with WT Altitude Manager).
   */
  setSimAltSlot(slot) {
    SimVar.SetSimVarValue("K:ALTITUDE_SLOT_INDEX_SET", "number", slot);
  }

  /**
   * Method to actually set the altitude slot (added with WT Altitude Manager).
   */
  setSimAltitude(slot, altitude) {
    Coherent.call("AP_ALT_VAR_SET_ENGLISH", slot, altitude, true);
  }

  /**
   * Method to actually set the altitude slot (added with WT Altitude Manager).
   */
  cancelAltHold() {
    this.setSimAltitude(2, -5000);
    this.setSimAltSlot(2);
  }  

  /**
   * Handles when FD is turned off to cancel vertical and lateral modes.
   * On ground, sets TO/GA roll and pitch modes.
   * In air, sets HDG HOLD and V/S modes.
   */
   handleFdToggle() {
     // Legacy FMC H-event for external mappings. Cockpit switches use native indexed events.
     SimVar.SetSimVarValue("K:TOGGLE_FLIGHT_DIRECTOR", "number", 1);
   }

   releaseFlightModes() {
     this._pendingHoldFrom = undefined;
     this._appPendingLocArm = false;
     this.endHeadingRollout();
     switch (this.currentLateralActiveState) {
       case LateralNavModeState.ATT:
         SimVar.SetSimVarValue("K:AP_BANK_HOLD_OFF", "number", 0);
         break;
       case LateralNavModeState.NAV:
         SimVar.SetSimVarValue("K:AP_NAV1_HOLD_OFF", "number", 0);
         break;
       case LateralNavModeState.APPR:
         SimVar.SetSimVarValue("K:AP_APR_HOLD_OFF", "number", 0);
         SimVar.SetSimVarValue("K:AP_LOC_HOLD_OFF", "number", 0);
         break;
     }
     SimVar.SetSimVarValue("K:AP_HDG_HOLD_OFF", "number", 0);
     SimVar.SetSimVarValue("K:HEADING_SLOT_INDEX_SET", "number", 1);
     SimVar.SetSimVarValue("K:AP_PANEL_VS_OFF", "number", 0);
     SimVar.SetSimVarValue("K:FLIGHT_LEVEL_CHANGE_OFF", "number", 0);
     this.vnavOff();
     this.cancelLnavForHeading();
     this.currentLateralActiveState = LateralNavModeState.ROLL;
     this.currentVerticalActiveState = VerticalNavModeState.NONE;
     this.currentLateralArmedState = LateralNavModeState.NONE;
     this.currentArmedAltitudeState = VerticalNavModeState.NONE;
     this.currentArmedVnavState = VerticalNavModeState.NONE;
     this.currentArmedApproachVerticalState = VerticalNavModeState.NONE;
     this.pressureAltitudeTarget = undefined;
     this.currentAltitudeTracking = AltitudeState.SELECTED;
     this.altIntervention = false;
     for (const flag of ["AP_APP_ARMED", "AP_LOC_ARMED", "AP_HEADING_HOLD_ACTIVE", "AP_ALT_HOLD_ACTIVE",
                         "AP_FLCH_ACTIVE", "AP_VS_ACTIVE", "WT_CJ4_HDG_ON", "WT_CJ4_VS_ON", "WT_CJ4_FLC_ON", "WT_CJ4_ALT_HOLD"]) {
       SimVar.SetSimVarValue("L:" + flag, "number", 0);
     }
   }

   activateThrustMode() {
     this._pendingHoldFrom = undefined;
     if (!Simplane.getAutoPilotThrottleArmed()) {
       this.currentAutoThrottleStatus = AutoThrottleModeState.NONE;
       return;
     }

     // Slot 3 is the MCP altitude. WT uses slot 2 for its climb/descent guidance.
     const mcpAlt = SimVar.GetSimVarValue("AUTOPILOT ALTITUDE LOCK VAR:3", "feet");
     const altitude = Simplane.getAltitude();
     if (!Number.isFinite(mcpAlt) || !Number.isFinite(altitude)) return;
     const altDelta = mcpAlt - altitude;
     if (Math.abs(altDelta) <= 50) {
       // Avoid slamming THR REF / IDLE on baro jitter right at the selected altitude.
       if (!Simplane.getIsGrounded()) {
         this.activateSpeedMode();
       }
       return;
     }
     if (altDelta > 0) {
       if (this.isVNAVOn) {
         // At 400 ft VNAV restores THR REF with the limit still selected on EICAS.
         const phase = SimVar.GetSimVarValue("L:AIRLINER_FLIGHT_PHASE", "number");
         const departure = phase === FlightPhase.FLIGHT_PHASE_TAKEOFF || phase === FlightPhase.FLIGHT_PHASE_CLIMB;
         this.activateThrustRefMode(!!(departure && this._fmc && this._fmc.departureUsesTakeoffThrust()));
         return;
       }
       this.currentAutoThrottleStatus = AutoThrottleModeState.THR;
       this.setReferenceThrust(false, 80);
     } else {
       if (this.isEarlyDescent) {
         // Preserve the existing shallow VNAV descent schedule.
         this.currentAutoThrottleStatus = AutoThrottleModeState.THR;
         SimVar.SetSimVarValue("K:AP_N1_REF_SET", "number", 47.5);
         if (!this._servoOverride) SimVar.SetSimVarValue("K:AP_N1_HOLD", "bool", 1);
         this.isEarlyDescent = false;
       } else if (this.isVNAVOn) {
         this.activateIdleMode();
         this._pendingHoldFrom = AutoThrottleModeState.IDLE;
       } else {
         // FLCH descents use THR until both levers reach idle (FCOM 4.20.10).
         this.currentAutoThrottleStatus = AutoThrottleModeState.THR;
         this._pendingHoldFrom = AutoThrottleModeState.THR;
         SimVar.SetSimVarValue("K:AP_N1_REF_SET", "number", 0);
         if (!this._servoOverride) SimVar.SetSimVarValue("K:AP_N1_HOLD", "bool", 1);
       }
     }
   }

   updateFlchHold() {
     if (!this._pendingHoldFrom) return;
     const managed = this._pendingHoldFrom === AutoThrottleModeState.IDLE;
     if (this.currentVerticalActiveState !== VerticalNavModeState.FLC || this.isVNAVOn !== managed ||
         this.currentAutoThrottleStatus !== this._pendingHoldFrom ||
         !Simplane.getAutoPilotThrottleArmed() || Simplane.getIsGrounded() ||
         !(this.selectedAlt1 < Simplane.getAltitude())) {
       this._pendingHoldFrom = undefined;
       return;
     }
     const left = SimVar.GetSimVarValue("GENERAL ENG THROTTLE LEVER POSITION:1", "percent");
     const right = SimVar.GetSimVarValue("GENERAL ENG THROTTLE LEVER POSITION:2", "percent");
     if (Number.isFinite(left) && Number.isFinite(right) && left >= 0 && left <= 1 && right >= 0 && right <= 1) {
       this.handleThrottleToHold();
     }
   }

   setReferenceThrust(takeoff, fallback) {
     const limit = this._fmc && (takeoff ? this._fmc.getThrustTakeOffLimit() : this._fmc.getThrustClimbLimit());
     const reference = Number.isFinite(limit) && limit > 0 ? limit : fallback;
     SimVar.SetSimVarValue("K:AP_N1_REF_SET", "number", Math.round(reference));
     if (!this._servoOverride) SimVar.SetSimVarValue("K:AP_N1_HOLD", "bool", 1);
     return reference;
   }

   approachUsesMcpSpeed() {
     return (this.currentVerticalActiveState === VerticalNavModeState.GS && this.glideslopeState === GlideslopeStatus.GS_ACTIVE) ||
       (this.currentVerticalActiveState === VerticalNavModeState.GP && this.glidepathState === GlidepathStatus.GP_ACTIVE);
   }

   selectApproachSpeed() {
     if (SimVar.GetSimVarValue("AUTOPILOT SPEED SLOT INDEX", "number") === 1) return;
     // The MCP owns slot 1. Simplane can still report slot 2 until MSFS applies the switch.
     const mach = Simplane.getAutoPilotMachModeActive();
     const selected = mach ? SimVar.GetSimVarValue("AUTOPILOT MACH HOLD VAR:1", "mach")
       : SimVar.GetSimVarValue("AUTOPILOT AIRSPEED HOLD VAR:1", "knots");
     const valid = value => Number.isFinite(value) && value > 0 && (!mach || value < 1);
     if (!valid(selected)) {
       const current = mach ? Simplane.getAutoPilotMachHoldValue() : Simplane.getAutoPilotAirspeedHoldValue();
       if (!valid(current)) return;
       Coherent.call(mach ? "AP_MACH_VAR_SET" : "AP_SPD_VAR_SET", 1, current);
     }
     SimVar.SetSimVarValue("K:SPEED_SLOT_INDEX_SET", "number", 1);
   }

   activateSpeedMode() {
     this._pendingHoldFrom = undefined;
     let slot = 1;
     if (this.isVNAVOn) {
      slot = 2;
     }
     this.currentAutoThrottleStatus = AutoThrottleModeState.SPD;
     SimVar.SetSimVarValue("K:AP_N1_HOLD", "bool", 0);
     SimVar.SetSimVarValue("L:AP_SPD_ACTIVE", "number", 1);
     if (this.approachUsesMcpSpeed()) {
       this.selectApproachSpeed();
       SimVar.SetSimVarValue(Simplane.getAutoPilotMachModeActive() ? "K:AP_MANAGED_SPEED_IN_MACH_ON" : "K:AP_MANAGED_SPEED_IN_MACH_OFF", "number", 1);
     } else if (Simplane.getAutoPilotMachModeActive()) {
       let currentMach = Simplane.getAutoPilotMachHoldValue();
       Coherent.call("AP_MACH_VAR_SET", slot, currentMach);
       SimVar.SetSimVarValue("K:AP_MANAGED_SPEED_IN_MACH_ON", "number", 1);
     }
     else {
       let currentSpeed = Simplane.getAutoPilotAirspeedHoldValue();
       Coherent.call("AP_SPD_VAR_SET", slot, currentSpeed);
       SimVar.SetSimVarValue("K:AP_MANAGED_SPEED_IN_MACH_OFF", "number", 1);
     }
     this.setAPSpeedHoldMode();
     if (!this._servoOverride) Coherent.call("GENERAL_ENG_THROTTLE_MANAGED_MODE_SET", ThrottleMode.AUTO);
     if (Simplane.getAutoPilotMachModeActive()) {
       SimVar.SetSimVarValue("K:AP_PANEL_MACH_ON", "Number", 1);
     } else {
       SimVar.SetSimVarValue("K:AP_PANEL_SPEED_ON", "Number", 1);
     }
   }

   monitorClimbThrust(now) {
     const phase = this._fmc.currentFlightPhase;
     if (!this._fmc._throttleKeys || this._servoOverride || this._togaAdvance ||
         this._climbRamp || this._usingTakeoffReference ||
         this.currentAutoThrottleStatus !== AutoThrottleModeState.THRREF ||
         this.currentVerticalActiveState !== VerticalNavModeState.FLC ||
         (phase !== FlightPhase.FLIGHT_PHASE_CLIMB && phase !== FlightPhase.FLIGHT_PHASE_TAKEOFF) ||
         !Simplane.getAutoPilotThrottleArmed() || this._fmc.departureUsesTakeoffThrust() !== false) {
       this._climbTrim = undefined;
       return;
     }
     const target = this._thrustRefN1;
     const n1 = [1, 2].map(i => SimVar.GetSimVarValue("ENG N1 RPM:" + i, "percent"));
     const actual = [1, 2].map(i => SimVar.GetSimVarValue("GENERAL ENG THROTTLE LEVER POSITION:" + i, "percent"));
     if (!Number.isFinite(target) || target <= 0 || target > 110 ||
         !n1.every(value => Number.isFinite(value) && value > 0 && value < 125) ||
         !actual.every(value => Number.isFinite(value) && value >= 0 && value <= 100)) {
       if (this._climbTrim && this._climbTrim.engines) this.disconnectAutoThrottle();
       this._climbTrim = undefined;
       return;
     }
     // Let native CLB settle first. Only take over for sustained excess N1.
     let trim = this._climbTrim;
     if (!trim || !trim.engines) {
       if (!n1.some(value => value > target + 1.5)) {
         this._climbTrim = undefined;
         return;
       }
       if (!trim || now < trim.since || now - trim.time > 500) {
         this._climbTrim = { since: now, time: now };
         return;
       }
       trim.time = now;
       if (now - trim.since < 1000) return;
       trim.engines = actual.map(position => ({ position, rate: 0 }));
       SimVar.SetSimVarValue("K:AP_N1_HOLD", "bool", 0);
       Coherent.call("GENERAL_ENG_THROTTLE_MANAGED_MODE_SET", ThrottleMode.HOLD);
       return;
     }
     // External controls can bypass the key listener. Yield on a large
     // discrepancy rather than dragging a manually moved lever back.
     if (actual.some((value, i) => Math.abs(value - trim.engines[i].position) > 8)) {
       this._climbTrim = undefined;
       this.beginServoOverride();
       return;
     }
     const dt = Math.max(0, Math.min(100, now - trim.time)) / 1000;
     trim.time = now;
     for (let i = 0; i < 2; i++) {
       const position = this.trimN1Lever(trim.engines[i], n1[i], target, dt, 100);
       if (Math.abs(position - actual[i]) > 0.05) {
         Coherent.call("TRIGGER_KEY_EVENT", "THROTTLE" + (i + 1) + "_SET", true,
           Math.round(position * 16383 / 100), 0, 0);
       }
     }
   }

   beginClimbThrust(limit, now) {
     if (this._servoOverride) return;
     const start = this._thrustRefN1;
     if (!Number.isFinite(start) || start === limit) {
       this.activateThrustRefMode(false);
       return;
     }
     // N1 hold is already engaged. Switch the mode once and ease its reference.
     this._usingTakeoffReference = false;
     this._climbRamp = { start, limit, time: now, elapsed: 0, last: Math.round(start) };
     Coherent.call("GENERAL_ENG_THROTTLE_MANAGED_MODE_SET", ThrottleMode.CLIMB);
   }

   updateClimbThrust(now) {
     const r = this._climbRamp;
     if (!r) return;
     if (Simplane.getIsGrounded() || !Simplane.getAutoPilotThrottleArmed() ||
         this.currentVerticalActiveState !== VerticalNavModeState.FLC ||
         this.currentAutoThrottleStatus !== AutoThrottleModeState.THRREF ||
         this._togaAdvance || now < r.time) {
       this._climbRamp = undefined;
       return;
     }
     r.elapsed += Math.min(100, now - r.time);
     r.time = now;
     const progress = B777RSNavModeSelector.thrustProgress(r.elapsed / 5000);
     const reference = r.start + (r.limit - r.start) * progress;
     this._fmc.publishThrustLimit(reference / 100);
     // The SDK accepts integer N1 settings. Avoid repeating the same key event.
     if (Math.round(reference) !== r.last) {
       r.last = Math.round(reference);
       SimVar.SetSimVarValue("K:AP_N1_REF_SET", "number", r.last);
     }
     if (progress >= 1) {
       this._thrustRefN1 = r.limit;
       this._climbRamp = undefined;
     }
   }

   activateThrustRefMode(takeoff = false) {
     this._climbTrim = undefined;
     this._climbRamp = undefined;
     this._usingTakeoffReference = takeoff;
     this._pendingHoldFrom = undefined;
     this.currentAutoThrottleStatus = AutoThrottleModeState.THRREF;
     if (!this._servoOverride) Coherent.call("GENERAL_ENG_THROTTLE_MANAGED_MODE_SET", takeoff ? ThrottleMode.TOGA : ThrottleMode.CLIMB);
     this._thrustRefN1 = this.setReferenceThrust(takeoff, takeoff ? 100 : 90);
     return this._thrustRefN1;
   }

   handleThrottleToHold() {
     this._pilotAxes = undefined;
     this._servoOverride = undefined;
     this._pendingHoldFrom = undefined;
     this.currentAutoThrottleStatus = AutoThrottleModeState.HOLD;
     if (this.currentVerticalActiveState === VerticalNavModeState.FLC || SimVar.GetSimVarValue("L:AIRLINER_FLIGHT_PHASE", "number") !== 2 ||
         (this._togaAdvance && this._togaAdvance.handedOff) ||
         (Simplane.getIsGrounded() && SimVar.GetSimVarValue("AUTOPILOT RPM HOLD", "bool"))) {
        SimVar.SetSimVarValue("K:AP_N1_HOLD", "bool", 0);
     }
     Coherent.call("GENERAL_ENG_THROTTLE_MANAGED_MODE_SET", ThrottleMode.HOLD);
   }

   activateIdleMode() {
     this._pendingHoldFrom = undefined;
     this.currentAutoThrottleStatus = AutoThrottleModeState.IDLE;
     SimVar.SetSimVarValue("K:AP_N1_REF_SET", "number", 0);
     if (!this._servoOverride) SimVar.SetSimVarValue("K:AP_N1_HOLD", "bool", 1);
   }

   setAPSpeedHoldMode() {
    if (!Simplane.getAutoPilotMachModeActive()) {
        if (!SimVar.GetSimVarValue("AUTOPILOT AIRSPEED HOLD", "Boolean")) {
            SimVar.SetSimVarValue("K:AP_PANEL_SPEED_ON", "Number", 1);
        }
    }
    else {
        if (!SimVar.GetSimVarValue("AUTOPILOT MACH HOLD", "Boolean")) {
            SimVar.SetSimVarValue("K:AP_PANEL_MACH_ON", "Number", 1);
        }
    }
}
}

class AutoThrottleModeState { }
AutoThrottleModeState.NONE = 'NONE';
AutoThrottleModeState.THRREF = 'THRREF';
AutoThrottleModeState.THR = 'THR';
AutoThrottleModeState.SPD = 'SPD';
AutoThrottleModeState.IDLE = 'IDLE';
AutoThrottleModeState.HOLD = 'HOLD';

class LateralNavModeState { }
LateralNavModeState.NONE = 'NONE';
LateralNavModeState.ROLL = 'ROLL';
LateralNavModeState.ATT = 'ATT';
LateralNavModeState.LNAV = 'LNV1';
LateralNavModeState.NAV = 'NAV';
LateralNavModeState.HDG = 'HDG';
LateralNavModeState.APPR = 'APPR';
LateralNavModeState.TO = 'TO';
LateralNavModeState.GA = 'GA';
LateralNavModeState.HDGHOLD = 'HDGHOLD';

class VerticalNavModeState { }
VerticalNavModeState.NONE = 'NONE';
VerticalNavModeState.PTCH = 'PTCH';
VerticalNavModeState.FLC = 'FLC';
VerticalNavModeState.VS = 'VS';
VerticalNavModeState.GS = 'GS';
VerticalNavModeState.GP = 'GP';
VerticalNavModeState.ALT = 'ALT';
VerticalNavModeState.ALTCAP = 'ALT CAP';
VerticalNavModeState.ALTS = 'ALTS';
VerticalNavModeState.ALTSCAP = 'ALTS CAP';
VerticalNavModeState.ALTV = 'ALTV';
VerticalNavModeState.ALTVCAP = 'ALTV CAP';
VerticalNavModeState.PATH = 'PATH';
VerticalNavModeState.NOPATH = 'NOPATH';
VerticalNavModeState.TO = 'TO';
VerticalNavModeState.GA = 'GA';

class LNavModeState { }
LNavModeState.FMS = 'fms';
LNavModeState.NAV1 = 'nav1';
LNavModeState.NAV2 = 'nav2';

class NavModeEvent { }
NavModeEvent.ALT_LOCK_CHANGED = 'alt_lock_changed';
NavModeEvent.SIM_ALT_LOCK_CHANGED = 'sim_alt_lock_changed';
NavModeEvent.ALT_CAPTURED = 'alt_captured';
NavModeEvent.NAV_PRESSED = 'NAV_PRESSED';
NavModeEvent.NAV_MODE_CHANGED = 'nav_mode_changed_to_nav';
NavModeEvent.NAV_MODE_CHANGED_TO_FMS = 'nav_mode_changed_to_fms';
NavModeEvent.HDG_PRESSED = 'HDG_PRESSED';
NavModeEvent.HDG_HOLD_PRESSED = 'HDG_HOLD_PRESSED';
NavModeEvent.LOC_PRESSED = 'LOC_PRESSED';
NavModeEvent.FLC_PRESSED = 'FLC_PRESSED';
NavModeEvent.ALT_INT_PRESSED = 'ALT_INT_PRESSED';
NavModeEvent.ALT_HOLD_PRESSED = 'ALT_HOLD_PRESSED';
NavModeEvent.VS_PRESSED = 'VS_PRESSED';
NavModeEvent.BC_PRESSED = 'BC_PRESSED';
NavModeEvent.VNAV_PRESSED = 'VNAV_PRESSED';
NavModeEvent.ALT_SLOT_CHANGED = 'alt_slot_changed';
NavModeEvent.SELECTED_ALT1_CHANGED = 'selected_alt1_changed';
NavModeEvent.SELECTED_ALT2_CHANGED = 'selected_alt2_changed';
NavModeEvent.APPROACH_CHANGED = 'approach_changed';
NavModeEvent.VNAV_REQUEST_SLOT_1 = 'vnav_request_slot_1';
NavModeEvent.VNAV_REQUEST_SLOT_2 = 'vnav_request_slot_2';
NavModeEvent.HDG_LOCK_CHANGED = 'hdg_lock_changed';
NavModeEvent.TOGA_CHANGED = 'toga_changed';
NavModeEvent.GROUNDED = 'grounded';
NavModeEvent.PATH_NONE = 'path_none';
NavModeEvent.PATH_ARM = 'path_arm';
NavModeEvent.PATH_ACTIVE = 'path_active';
NavModeEvent.GP_NONE = 'gp_none';
NavModeEvent.GP_ARM = 'gp_arm';
NavModeEvent.GP_ACTIVE = 'gp_active';
NavModeEvent.GS_NONE = 'gs_none';
NavModeEvent.GS_ARM = 'gs_arm';
NavModeEvent.GS_ACTIVE = 'gs_active';
NavModeEvent.AP_CHANGED = 'ap_changed';
NavModeEvent.AT_CHANGED = 'at_changed';
NavModeEvent.LOC_ACTIVE = 'loc_active';
NavModeEvent.LNAV_ACTIVE = 'lnav_active';
NavModeEvent.FD_TOGGLE = 'FD_TOGGLE';
NavModeEvent.ALT_PRESSED = 'ALT_PRESSED';
NavModeEvent.THROTTLE_TO_HOLD = 'throttle_to_hold';

class WT_ApproachType { }
WT_ApproachType.NONE = 'none';
WT_ApproachType.ILS = 'ils';
WT_ApproachType.RNAV = 'rnav';
WT_ApproachType.VISUAL = 'visual';

class AltitudeState { }
AltitudeState.SELECTED = 'SELECTED';
AltitudeState.MANAGED = 'MANAGED';
AltitudeState.PRESSURE = 'PRESSURE';
AltitudeState.LOCKED = 'LOCKED';
AltitudeState.NONE = 'NONE';

class ValueStateTracker {
  constructor(valueGetter, handler) {
    this._valueGetter = valueGetter;
    this._currentState = 0;
    this._handler = handler;
  }

  /** @type {any} */
  get state() {
    return this._currentState;
  }

  updateState() {
    const value = this._valueGetter();
    const isChanged = value !== this._currentState;

    this._currentState = value;
    if (isChanged) {
      return this._handler(value);
    }
  }
}
