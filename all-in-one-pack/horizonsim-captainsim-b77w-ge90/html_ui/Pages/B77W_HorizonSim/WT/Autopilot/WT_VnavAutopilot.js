class WT_VerticalAutopilot {
	constructor(vnav, modeSelector) {

		/**
        * The instance of the base vnav class
        * @type {WT_BaseVnav}
        */
        this._vnav = vnav;

        /**
        * The nav mode selector
        * @type {CJ4NavModeSelector}
        */
        this._navModeSelector = modeSelector;

        /**
        * Current Path Status
        * @type {VnavPathStatus}
        */
        this._vnavPathStatus = VnavPathStatus.NONE;

        /**
        * Current Path Intercept Status
        * @type {PathInterceptStatus}
        */
        this._pathInterceptStatus = PathInterceptStatus.NONE;

        /**
        * Tracked Vnav State
        * @type {VnavState}
        */
        this._vnavState = undefined;

        /**
        * Tracked Glidepath State
        * @type {GlidepathStatus}
        */
        this._glidepathStatus = GlidepathStatus.NONE;

        /**
        * Tracked Glideslope State
        * @type {GlideslopeStatus}
        */
        this._glideslopeStatus = GlideslopeStatus.NONE;

        /**
        * Tracked Constraint State
        * @type {ConstraintStatus}
        */
        this._constraintStatus = ConstraintStatus.NONE;

        /**
        * Update Time for intercept logic
        * @type {number}
        */
        this._lastUpdateTime = undefined;

        /**
        * The index of the waypoint we are continuing a descent through.
        * @type {number}
        */
        this._continuousIndex = undefined;

        /**
        * The index of the current constraint being observed, if any.
        * @type {number}
        */
		this._activeConstraintIndex = undefined;

		this._altInterceptValues = false;

		this._priorVerticalModeState = undefined;

		/** Shared single-receiver ILS glideslope capture/tracking state (APP-01). */
		this._gsReceiverKey = undefined;
		this._gsErrorSign = 1;
		this._gsCurrentSnap = null;
		this._gsLastErrorDeg = null;
		this._gsPrevErrorDeg = undefined;
		this._gsPrevVertErrorFt = undefined;
		this._gsPrevTime = undefined;
		this._gsSmoothedVs = undefined;
		this._gsLastCmdVs = undefined;
		this._gsActiveFlagsCleared = false;
	}

    get vnavState() {
        return this._vnav._vnavState;
    }

    get distanceToTod() {
		return SimVar.GetSimVarValue('L:WT_CJ4_TOD_REMAINING', 'number');
    }

    get groundSpeed() {
        return Math.round(Simplane.getGroundSpeed());
    }

    get verticalSpeed() {
        return Math.round(Simplane.getVerticalSpeed());
    }

    get path() {
        return this._vnav.trackPath();
    }

    get nextPath() {
        return this._vnav.trackPath(true);
    }

    get glidepath() {
        return this._vnav.trackApproachGlidepath();
    }

    get verticalMode() {
        return this._navModeSelector.currentVerticalActiveState;
    }

    get lateralMode() {
        return this._navModeSelector.currentLateralActiveState;
    }

    set verticalMode(value) {
        this._navModeSelector.currentVerticalActiveState = value;
    }

    get altitudeArmedState() {
        return this._navModeSelector.currentArmedAltitudeState;
    }

    set altitudeArmedState(value) {
        this._navModeSelector.currentArmedAltitudeState = value;
    }

    get isVNAVOn() {
        return this._navModeSelector.isVNAVOn;
    }

	set isVNAVOn(value) {
		this._navModeSelector.isVNAVOn = value;
	}

    get constraint() {
		return this._vnav._activeConstraint;
	}

	get altSlot() {
		switch (this._navModeSelector.currentAltSlotIndex) {
			case 1:
				return SimAltitudeSlot.SELECTED;
			case 2:
				return SimAltitudeSlot.MANAGED;
			case 3:
				return SimAltitudeSlot.LOCK;
		}
	}

	get vsSlot() {
		return SimVar.GetSimVarValue('AUTOPILOT VS SLOT INDEX', 'number');
	}

	set vsSlot(value) {
		SimVar.SetSimVarValue('K:VS_SLOT_INDEX_SET', 'number', value);
	}

	get vsSlot2Value() {
		return SimVar.GetSimVarValue('AUTOPILOT VERTICAL HOLD VAR:2', 'feet per minute');
	}

	get vsSlot1Value() {
		return SimVar.GetSimVarValue('AUTOPILOT VERTICAL HOLD VAR:1', 'feet per minute');
	}

	set vsSlot2Value(value) {
		Coherent.call('AP_VS_VAR_SET_ENGLISH', 2, value);
	}

	set vsSlot3Value(value) {
		Coherent.call('AP_VS_VAR_SET_ENGLISH', 3, value);
	}

	get vsSlot3Value() {
		return SimVar.GetSimVarValue('AUTOPILOT VERTICAL HOLD VAR:3', 'feet per minute');
	}

	get selectedAltitude() {
		return Math.floor(this._navModeSelector.selectedAlt1);
	}

	get simAltSet() {
		return this._navModeSelector.selectedAlt2;
	}

	set simAltSet(value) {
		this._navModeSelector.setSimAltitude(2, value);
	}

	get managedAltitude() {
		return this._navModeSelector.managedAltitudeTarget;
	}

	set managedAltitude(value) {
		this._navModeSelector.managedAltitudeTarget = value;
	}

	get indicatedAltitude() {
		return this._vnav.indicatedAltitude;
	}

	get lockedAltitude() {
		return this._navModeSelector.pressureAltitudeTarget;
	}

	get snowflake() {
		let snowflake = SimVar.GetSimVarValue('L:WT_CJ4_SNOWFLAKE', 'number') == 1;
		return snowflake;
	}

	set snowflake(value) {
		let setValue = value === true ? 1 : 0;
		SimVar.SetSimVarValue('L:WT_CJ4_SNOWFLAKE', 'number', setValue);
	}

	get donut() {
		return SimVar.GetSimVarValue('L:WT_CJ4_DONUT', 'number');
	}

	set donut(value) {
		let donutValue = Math.round(value);
		SimVar.SetSimVarValue('L:WT_CJ4_DONUT', 'number', donutValue);
	}

	get currentSegment() {
		const currentIndex = this._vnav.flightplan.activeWaypointIndex;
		const currentSegmentIndex = this._vnav._verticalFlightPlan[currentIndex].segment;
		let segment = this._vnav._verticalFlightPlanSegments.length - 1;
		if (currentSegmentIndex >= 0) {
			segment = currentSegmentIndex;
		}
		return this._vnav._verticalFlightPlanSegments[segment];
	}

    get navMode() {
        const navMode = this._navModeSelector.lNavModeState;    //const navSource = 3;
		const navSource = navMode == LNavModeState.NAV2 ? 2 : navMode == LNavModeState.NAV1 ? 1 : 0;
		return navSource;
    }

    get ilsReceiverIndex() {
        if (this._gsCurrentSnap && this._gsCurrentSnap.index > 0) {
            return this._gsCurrentSnap.index;
        }
        if (this._navModeSelector && typeof this._navModeSelector.resolveIlsReceiver === 'function') {
            const snap = this._navModeSelector.resolveIlsReceiver();
            return snap ? snap.index : 0;
        }
        return this.navMode === 0 ? 3 : this.navMode;
    }

    get modeSelectorPathStatus() {
        return this._navModeSelector.vPathState;
    }

    set modeSelectorPathStatus(value) {
        this._navModeSelector.vPathState = value;
    }

    get modeSelectorGlidepathStatus() {
        return this._navModeSelector.glidepathState;
    }

    set modeSelectorGlidepathStatus(value) {
        this._navModeSelector.glidepathState = value;
    }

    get modeSelectorGlideslopeStatus() {
        return this._navModeSelector.glideslopeState;
    }

    set modeSelectorGlideslopeStatus(value) {
        this._navModeSelector.glideslopeState = value;
    }

    get glideslopeFpa() {
        const raw = this._gsCurrentSnap && Number.isFinite(this._gsCurrentSnap.rawGsAngle)
            ? this._gsCurrentSnap.rawGsAngle
            : SimVar.GetSimVarValue(`NAV RAW GLIDE SLOPE:${this.ilsReceiverIndex || 3}`, "Degree");
        return Number.isFinite(raw) && raw >= 1.5 && raw <= 6.0 ? raw : 3.0;
    }

    get approachMode() {
        return this._navModeSelector.approachMode;
    }

    get currentAltitudeTracking() {
        return this._navModeSelector.currentAltitudeTracking;
    }

    set currentAltitudeTracking(value) {
        this._navModeSelector.currentAltitudeTracking = value;
    }

    get firstPossibleDescentIndex() {
        return this._vnav._firstPossibleDescentIndex;
    }

    /**
     * Run on first activation.
     */
    activate() {
        this.update();
    }

    /**
     * Update data if needed.
     */
    update() {
        if (!this.isVNAVOn || (this.verticalMode !== VerticalNavModeState.FLC && this.verticalMode !== VerticalNavModeState.PATH)) {
            this._lastMcpSample = undefined;
        }
        if (this._approachExitRevision !== this._navModeSelector.approachExitRevision) {
            this._approachExitRevision = this._navModeSelector.approachExitRevision;
            this.cancelGlideslope();
            this.cancelGlidepath();
            this._vnavPathStatus = VnavPathStatus.NONE;
            this._pathInterceptStatus = PathInterceptStatus.NONE;
            this._constraintStatus = ConstraintStatus.NONE;
            this._altInterceptValues = false;
            this._priorVerticalModeState = undefined;
        }
        if (this.verticalMode === VerticalNavModeState.NONE) {
            this.resetGlideslopeTracking();
            this._glideslopeStatus = GlideslopeStatus.NONE;
            this._glidepathStatus = GlidepathStatus.NONE;
            this._vnavPathStatus = VnavPathStatus.NONE;
            this._pathInterceptStatus = PathInterceptStatus.NONE;
            this._constraintStatus = ConstraintStatus.NONE;
            this._altInterceptValues = false;
            this._priorVerticalModeState = undefined;
            return;
        }
        //to force all of the other mode to stop
        if (this.verticalMode === VerticalNavModeState.GA) {
            if (this._glideslopeStatus !== GlideslopeStatus.NONE) {
                this.cancelGlideslope();
            }
            if (this._glidepathStatus !== GlidepathStatus.NONE) {
                this.cancelGlidepath();
            }
            this._vnavPathStatus = VnavPathStatus.NONE;
            this._pathInterceptStatus = PathInterceptStatus.NONE;
            this.setArmedApproachVerticalState();
            this.wtAltituteManager();
            return;
        }
        if (this._navModeSelector.altIntervention) {
			this._navModeSelector.altIntervention = false;
			this._constraintStatus = ConstraintStatus.OBSERVING_CLIMB;
			this.setConstraintAltitude(true);
		}
        this._vnavState = this.checkVnavState();
        this._glidepathStatus = this.checkGlidepathStatus();
        this._glideslopeStatus = this.checkGlideslopeStatus();
        // A captured MCP level must not be re-entered as PATH on the next update.
        if (this.isVNAVOn && (this.verticalMode === VerticalNavModeState.ALTSCAP ||
            this.verticalMode === VerticalNavModeState.ALTS)) {
            this._vnavPathStatus = VnavPathStatus.NONE;
            this._pathInterceptStatus = PathInterceptStatus.NONE;
        }
        const gsOwnsVertical = this._glideslopeStatus === GlideslopeStatus.GS_CAPTURE || this._glideslopeStatus === GlideslopeStatus.GS_ACTIVE;
        switch (gsOwnsVertical ? VnavPathStatus.NONE : this._vnavPathStatus) {
            case VnavPathStatus.NONE:
                break;
            case VnavPathStatus.PATH_EXISTS:
                if (this.canPathArm()) {
					console.log("path arm");
                    this._vnavPathStatus = VnavPathStatus.PATH_ARMED;
                } else {
                    this.checkPreselector();
                }
                break;
            case VnavPathStatus.PATH_ARMED:
                if (!this.isVNAVOn) {
                    this._vnavPathStatus = VnavPathStatus.NONE;
                    break;
                }
                if (this.canPathActivate()) {
					console.log("path activate");
                    SimVar.SetSimVarValue("L:AP_FLCH_ACTIVE", "number", 0); //fix bug
                    this._vnavPathStatus = VnavPathStatus.PATH_ACTIVE;
                    this.verticalMode = VerticalNavModeState.PATH;
                    this._pathInterceptStatus = PathInterceptStatus.NONE;
                    if (this._glidepathStatus === GlidepathStatus.GP_ACTIVE) {
                        this._glidepathStatus = GlidepathStatus.NONE;
                    }
                }
                if (!this.canPathArm()) {
                    this.setArmedVnavVerticalState(VerticalNavModeState.NONE);
                    this._vnavPathStatus = VnavPathStatus.PATH_EXISTS;
                    break;
                }
                if (this._pathInterceptStatus === PathInterceptStatus.LEVELED) {
                    this.manageAltitude();
                }
                break;
            case VnavPathStatus.PATH_ACTIVE:
                if (!this.isVNAVOn) {
                    this._vnavPathStatus = VnavPathStatus.NONE;
                    break;
                }
                if (this.verticalMode !== VerticalNavModeState.PATH && this._pathInterceptStatus !== PathInterceptStatus.LEVELING
                    && this._pathInterceptStatus !== PathInterceptStatus.LEVELED) {
                    this._vnavPathStatus = VnavPathStatus.NONE;
                    this._pathInterceptStatus = PathInterceptStatus.NONE;
                    break;
                }
                if (!this.canPathActivate(true) && this._pathInterceptStatus !== PathInterceptStatus.LEVELING && this._pathInterceptStatus !== PathInterceptStatus.LEVELED) {
                    this._vnavPathStatus = VnavPathStatus.NONE;
                    this.vsSlot = 1;
                    this.currentAltitudeTracking = AltitudeState.SELECTED;

                    if (this.verticalMode !== VerticalNavModeState.FLC) {
                        this._navModeSelector.engageFlightLevelChange();
                    }
                    break;
                }
                this.checkAndSetTrackedAltitude(this._vnavPathStatus);
                this.followPath();
                break;
        }

        switch (this._glidepathStatus) {
            case GlidepathStatus.NONE:
                break;
            case GlidepathStatus.GP_CAN_ARM:
                if (this.lateralMode === LateralNavModeState.APPR && this.approachMode === WT_ApproachType.RNAV && SimVar.GetSimVarValue("L:AP_APP_ARMED", "bool") === 1) {
                    this._glidepathStatus = GlidepathStatus.GP_ARMED;
                }
                break;
            case GlidepathStatus.GP_ARMED:
                if (this.lateralMode !== LateralNavModeState.APPR || this.approachMode !== WT_ApproachType.RNAV) {
                    this.cancelGlidepath();
                    break;
                }
                if (this.canGlidepathActivate()) {
                    this.isVNAVOn = false;
                    this._glidepathStatus = GlidepathStatus.GP_ACTIVE;
                    this._vnavPathStatus = VnavPathStatus.NONE;
                    this._pathInterceptStatus = PathInterceptStatus.NONE;
                }
                break;
            case GlidepathStatus.GP_ACTIVE:
                if (this.lateralMode !== LateralNavModeState.APPR || this.approachMode !== WT_ApproachType.RNAV) {
                    this.cancelGlidepath();
                    break;
                }
                this.followGlidepath();
                break;
        }

        const appIntent = SimVar.GetSimVarValue("L:AP_APP_ARMED", "bool") === 1;
        const locArmedOrActive = this.lateralMode === LateralNavModeState.APPR
            || this._navModeSelector.currentLateralArmedState === LateralNavModeState.APPR;
        switch (this._glideslopeStatus) {
            case GlideslopeStatus.NONE:
                break;
            case GlideslopeStatus.GS_CAN_ARM:
                if (appIntent && locArmedOrActive && this.approachMode !== WT_ApproachType.RNAV) {
                    this._glideslopeStatus = GlideslopeStatus.GS_ARMED;
                }
                break;
            case GlideslopeStatus.GS_ARMED:
                if (!appIntent || !locArmedOrActive || this.approachMode === WT_ApproachType.RNAV) {
                    console.log("GS Canceled");
                    this.cancelGlideslope();
                    break;
                }
                if (this.canGlideslopeActivate()) {
                    console.log("GS Activated");
                    this.isVNAVOn = false;
                    this._glideslopeStatus = GlideslopeStatus.GS_CAPTURE;
                    this.modeSelectorGlideslopeStatus = GlideslopeStatus.GS_ACTIVE;
                    this._vnavPathStatus = VnavPathStatus.NONE;
                    this._pathInterceptStatus = PathInterceptStatus.NONE;
                    this._altInterceptValues = false;
                    this._priorVerticalModeState = undefined;
                    this._gsActiveFlagsCleared = false;
                    this._gsSmoothedVs = Number.isFinite(this.verticalSpeed) ? this.verticalSpeed : 0;
                    this._gsLastCmdVs = undefined;
                    this.currentAltitudeTracking = AltitudeState.NONE;
                    this.altitudeArmedState = VerticalNavModeState.NONE;
                    this.verticalMode = VerticalNavModeState.GS;
                    this._navModeSelector.queueEvent(NavModeEvent.GS_ACTIVE);
                    this.clearCompetingVerticalFlagsForGs();
                    this.setDonut(0);
                    this.followGlideslope();
                }
                break;
            case GlideslopeStatus.GS_CAPTURE:
            case GlideslopeStatus.GS_ACTIVE:
                if (!appIntent || this.lateralMode !== LateralNavModeState.APPR || this.approachMode === WT_ApproachType.RNAV) {
                    this.cancelGlideslope();
                    break;
                }
                if (!this._gsCurrentSnap || !this._gsCurrentSnap.hasGs || this._gsLastErrorDeg === null) {
                    this.handleGlideslopeLost();
                    break;
                }
                this.modeSelectorGlideslopeStatus = GlideslopeStatus.GS_ACTIVE;
                this.verticalMode = VerticalNavModeState.GS;
                this.currentAltitudeTracking = AltitudeState.NONE;
                this.altitudeArmedState = VerticalNavModeState.NONE;
                this.clearCompetingVerticalFlagsForGs();
                this.setDonut(0);
                this.followGlideslope();
                break;
            case GlideslopeStatus.GS_LOST:
                if (appIntent && locArmedOrActive && this.approachMode !== WT_ApproachType.RNAV
                    && this._gsCurrentSnap && this._gsCurrentSnap.hasGs && this._gsLastErrorDeg !== null) {
                    this._glideslopeStatus = GlideslopeStatus.GS_ARMED;
                }
                break;
        }

        // Keep sample history aligned to the active single-receiver ILS snapshot.
        if (this._gsLastErrorDeg !== null) {
            this._gsPrevErrorDeg = this._gsLastErrorDeg;
        }

        switch (this.isVNAVOn) {
            case false:
                if (this._glidepathStatus === GlidepathStatus.GP_ACTIVE
                    || this._glideslopeStatus === GlideslopeStatus.GS_CAPTURE
                    || this._glideslopeStatus === GlideslopeStatus.GS_ACTIVE) {
                    break;
                }
                if (this.currentAltitudeTracking === AltitudeState.MANAGED) {
                    this.currentAltitudeTracking = AltitudeState.SELECTED;
                    this._navModeSelector.setProperAltitudeArmedState();
                }
                if (this.donut != 0) {
                    this.setDonut(0);
                }
                break;
            case true:
                if (this._vnavPathStatus !== VnavPathStatus.PATH_ACTIVE) {
                    if (this._vnavPathStatus === VnavPathStatus.PATH_ARMED && this.path.fpa == 0) {
                        break;
                    }
                    this.observeConstraints();
                }
        }
        this.setArmedApproachVerticalState();
        this.setArmedVnavVerticalState();
        this.setSnowflake();
        this.fmsTextValues();
        this.wtAltituteManager();
        /* reactivated, seems like this recalc the descend distance*/
        if (this._vnavPathStatus !== VnavPathStatus.PATH_ACTIVE && this.distanceToTod > 0.1 && this.vnavState !== VnavState.NONE) {
            const todAlertDistance = AutopilotMath.calculateDescentDistance(this.path.fpa, 250) + (0.017 * this.groundSpeed);
            if (todAlertDistance > this.distanceToTod) {
                MessageService.getInstance().post(FMS_MESSAGE_ID.TOD, () => {
                    return this._vnavPathStatus === VnavPathStatus.PATH_ACTIVE || (todAlertDistance < this.distanceToTod - 0.2) || this.distanceToTod < 0.1;
                }, () => {
                    const todBlinkDistance = AutopilotMath.calculateDescentDistance(this.path.fpa, 250) + (0.0014 * this.groundSpeed);
                    return todBlinkDistance > this.distanceToTod;
                });
            }
        }/**/
    }

    setArmedApproachVerticalState() {
        if (this._glidepathStatus === GlidepathStatus.GP_ARMED) {
            this._navModeSelector.setArmedApproachVerticalState(VerticalNavModeState.GP);
        } else if (this._glideslopeStatus === GlideslopeStatus.GS_ARMED) {
            this._navModeSelector.setArmedApproachVerticalState(VerticalNavModeState.GS);
        } else {
            if (this._navModeSelector.currentArmedApproachVerticalState !== VerticalNavModeState.NONE) {
                this._navModeSelector.setArmedApproachVerticalState();
            }
        }
    }

    setArmedVnavVerticalState(nopath = false) {
        if (nopath === VerticalNavModeState.NOPATH) {
            this._navModeSelector.setArmedVnavState(VerticalNavModeState.NOPATH);
        } else if (this._vnavPathStatus === VnavPathStatus.PATH_ARMED) {
            this._navModeSelector.setArmedVnavState(VerticalNavModeState.PATH);
        } else {
            if (this._navModeSelector.currentArmedVnavState === VerticalNavModeState.PATH) {
                this._navModeSelector.setArmedVnavState();
            }
            if (this._navModeSelector.currentArmedVnavState === VerticalNavModeState.FLC && 
                this._constraintStatus !== ConstraintStatus.LEVEL_CLIMB && this._constraintStatus !== ConstraintStatus.PASSED) {
                this._navModeSelector.setArmedVnavState();
            }
            if (this._navModeSelector.currentArmedVnavState === VerticalNavModeState.NOPATH && this._vnavPathStatus !== VnavPathStatus.PATH_EXISTS) {
                this._navModeSelector.setArmedVnavState();
            }
        }
    }

    canPathArm() {
        switch (this.isVNAVOn) {
            case false:
                break;
            case true:
                if (this._pathInterceptStatus === PathInterceptStatus.LEVELED || this._pathInterceptStatus === PathInterceptStatus.LEVELING 
                    || this.verticalMode === VerticalNavModeState.ALTVCAP || this.verticalMode === VerticalNavModeState.ALTSCAP) {
                    break;
                }
                if (this.path.fpa !== undefined && this.path.fpa == 0 && this.nextPath.fpa !== undefined && this.nextPath.fpa != 0) {
                    if (this.nextPath.deviation <= 1000 && this.selectedAltitude < this.indicatedAltitude - 100) {                  //return true;
                        return true;
                    }
                }
                if (this.firstPossibleDescentIndex && this._vnav.flightplan.activeWaypointIndex >= this.firstPossibleDescentIndex) {
                    const distance = this._vnav.getDistanceToTarget();
                    const altitudeDifference = this.indicatedAltitude - this._vnav.getTargetAltitude();
                    const requiredFpa = AutopilotMath.calculateFPA(altitudeDifference, distance);
                    const reqVs = AutopilotMath.calculateVerticaSpeed(requiredFpa, this.groundSpeed);
                    if (this.path.deviation <= 1000 && altitudeDifference > 100 && this.distanceToTod < 20
                        && this.selectedAltitude < this.indicatedAltitude - 100 && (this.selectedAltitude < this.lockedAltitude - 100 || this.lockedAltitude === undefined)) {                      //return true;
                        return true;
                    } else if (this.path.deviation > 1000 && this.selectedAltitude < this.indicatedAltitude - 100) {
                        if (this.verticalSpeed < reqVs) {
                            return true;
                        } else {
                            if (this._navModeSelector.currentArmedVnavState !== VerticalNavModeState.NOPATH) {
                                this.setArmedVnavVerticalState(VerticalNavModeState.NOPATH);
                            }
                        }
                    }
                }
        }
        return false;
    }

    canPathActivate(alreadyActive = false) {
        if (!alreadyActive) {
            const gsBasedDeviation = -1 * (((this.groundSpeed && this.groundSpeed > 100 ? this.groundSpeed : 200) * (4 / 11)) + (750/11));
            if (this.path.fpa != 0 && this.path.deviation < 1000 && this.path.deviation > gsBasedDeviation) {   //-350
                return true;
            }
            return false;
        } else {
            if (this.path.fpa != 0 && this.path.deviation < 1000 && this.path.deviation > -1000) {  //-350
                return true;
            }
            return false;
        }
        
    }

    canGlidepathActivate() {
        const gsBasedDeviation = -1 * (((this.groundSpeed && this.groundSpeed > 100 ? this.groundSpeed : 200) * (4 / 11)) + (750 / 11));
        if (this.glidepath.deviation < 100 && this.glidepath.deviation > gsBasedDeviation) {
            return true;
        }
        return false;
    }

    resolveGlideslopeSnapshot() {
        if (this._navModeSelector && typeof this._navModeSelector.resolveIlsReceiver === 'function') {
            return this._navModeSelector.resolveIlsReceiver();
        }
        const navIndex = this.navMode === 0 ? 3 : this.navMode;
        const hasNav = SimVar.GetSimVarValue(`NAV HAS NAV:${navIndex}`, "bool") !== 0;
        const hasLoc = hasNav && SimVar.GetSimVarValue(`NAV HAS LOCALIZER:${navIndex}`, "bool") !== 0;
        const hasGs = hasLoc && SimVar.GetSimVarValue(`NAV HAS GLIDE SLOPE:${navIndex}`, "bool") !== 0;
        if (!hasLoc) return null;
        return {
            index: navIndex,
            frequency: SimVar.GetSimVarValue(`NAV ACTIVE FREQUENCY:${navIndex}`, "MHz"),
            ident: "",
            hasNav,
            hasLoc,
            hasGs,
            rawGsAngle: hasGs ? SimVar.GetSimVarValue(`NAV RAW GLIDE SLOPE:${navIndex}`, "Degree") : NaN,
            gsi: hasGs ? SimVar.GetSimVarValue(`NAV GSI:${navIndex}`, "number") : NaN,
            gsErrorDeg: hasGs ? SimVar.GetSimVarValue(`NAV GLIDE SLOPE ERROR:${navIndex}`, "Degrees") : NaN,
            gsLatLonAlt: hasGs ? SimVar.GetSimVarValue(`NAV GS LATLONALT:${navIndex}`, "latlonalt") : null
        };
    }

    /**
     * Converts receiver glideslope error to canonical degrees (positive = above GS, negative = below GS).
     * Accepts valid 0.0 and rejects missing/non-finite samples.
     */
    computeCanonicalGsErrorDeg(snap) {
        if (!snap || !snap.hasLoc || !snap.hasGs) return null;
        const err = snap.gsErrorDeg;
        const gsi = snap.gsi;
        const hasErr = Number.isFinite(err);
        const hasGsi = Number.isFinite(gsi);
        // Learn sign alignment from clear non-zero GSI samples (in this repo's ILSIndicator, GSI < 0 means below GS).
        if (hasGsi && Math.abs(gsi) >= 5 && hasErr && Math.abs(err) > 0.01) {
            this._gsErrorSign = Math.sign(err) === Math.sign(gsi) ? 1 : -1;
        }
        let errorDeg = null;
        if (hasErr && !(Math.abs(err) < 0.005 && hasGsi && Math.abs(gsi) >= 10)) {
            errorDeg = err * this._gsErrorSign;
        } else if (hasGsi) {
            errorDeg = (gsi / 119) * 0.7;
        }
        if (errorDeg === null || !Number.isFinite(errorDeg) || Math.abs(errorDeg) > 5.0) {
            return null;
        }
        return errorDeg;
    }

    resetGlideslopeTracking() {
        this._gsReceiverKey = undefined;
        this._gsErrorSign = 1;
        this._gsCurrentSnap = null;
        this._gsLastErrorDeg = null;
        this._gsPrevErrorDeg = undefined;
        this._gsPrevVertErrorFt = undefined;
        this._gsPrevTime = undefined;
        this._gsSmoothedVs = undefined;
        this._gsLastCmdVs = undefined;
        this._gsActiveFlagsCleared = false;
    }

    clearCompetingVerticalFlagsForGs() {
        if (this._gsActiveFlagsCleared) return;
        this._gsActiveFlagsCleared = true;
        SimVar.SetSimVarValue("L:AP_VNAV_ARMED", "number", 0);
        SimVar.SetSimVarValue("L:WT_CJ4_VNAV_ON", "number", 0);
        SimVar.SetSimVarValue("L:AP_VNAV_ACTIVE", "number", 0);
        SimVar.SetSimVarValue("L:AP_FLCH_ACTIVE", "number", 0);
        SimVar.SetSimVarValue("L:WT_CJ4_FLC_ON", "number", 0);
        SimVar.SetSimVarValue("L:AP_VS_ACTIVE", "number", 0);
        SimVar.SetSimVarValue("L:WT_CJ4_VS_ON", "number", 0);
        SimVar.SetSimVarValue("L:AP_ALT_HOLD_ACTIVE", "number", 0);
        SimVar.SetSimVarValue("L:WT_CJ4_ALT_HOLD", "number", 0);
    }

    canGlideslopeActivate() {
        // Boeing FCOM 4.20.14-16: require valid localizer capture before glideslope activation.
        if (this.lateralMode !== LateralNavModeState.APPR) return false;
        const snap = this._gsCurrentSnap;
        const errorDeg = this._gsLastErrorDeg;
        if (!snap || !snap.hasLoc || !snap.hasGs || errorDeg === null) return false;

        const gs = Number.isFinite(this.groundSpeed) && this.groundSpeed > 60 ? this.groundSpeed : 150;
        const captureThresholdDeg = Math.min(0.22, Math.max(0.10, 0.10 * (gs / 150)));
        if (Math.abs(errorDeg) <= captureThresholdDeg) {
            return true;
        }
        // Detect clean beam crossing between updates (direction and jump-bounded).
        const prev = this._gsPrevErrorDeg;
        if (Number.isFinite(prev) && prev * errorDeg < 0 && Math.abs(errorDeg - prev) <= 1.2) {
            if ((prev < 0 && errorDeg >= 0 && errorDeg <= 0.5) || (prev > 0 && errorDeg <= 0 && errorDeg >= -0.35)) {
                return true;
            }
        }
        return false;
    }

    handleGlideslopeLost() {
        this._glideslopeStatus = GlideslopeStatus.GS_LOST;
        this.modeSelectorGlideslopeStatus = GlideslopeStatus.NONE;
        this.setArmedApproachVerticalState();
        this._gsPrevErrorDeg = undefined;
        this._gsPrevVertErrorFt = undefined;
        this._gsPrevTime = undefined;
        this._gsSmoothedVs = undefined;
        this._gsLastCmdVs = undefined;
        this._gsActiveFlagsCleared = false;
        // Arrest descent safely instead of chasing a missing glideslope beam.
        if (!SimVar.GetSimVarValue("AUTOPILOT GLIDESLOPE ACTIVE", "bool")) {
            const alt = this.indicatedAltitude;
            if (Number.isFinite(alt)) {
                this._navModeSelector.pressureAltitudeTarget = alt;
                this.verticalMode = VerticalNavModeState.ALT;
                SimVar.SetSimVarValue("L:AP_ALT_HOLD_ACTIVE", "number", 1);
            } else {
                this.verticalMode = VerticalNavModeState.PTCH;
                this._navModeSelector.engagePitch();
            }
            this.vsSlot = 2;
            this.vsSlot2Value = 0;
        }
    }

    cancelGlidepath() {
        this._glidepathStatus = GlidepathStatus.NONE;
        this.setArmedApproachVerticalState(this._glidepathStatus);
        this.snowflake = false;
    }

    cancelGlideslope() {
        this._glideslopeStatus = GlideslopeStatus.NONE;
        this.modeSelectorGlideslopeStatus = GlideslopeStatus.NONE;
        this.resetGlideslopeTracking();
        this.setArmedApproachVerticalState();
        this._navModeSelector.currentArmedVnavState = VerticalNavModeState.NONE;
    }

    checkVnavState() {
        switch (this.vnavState) {
            case this._vnavState:
                if ((this._vnavState === VnavState.PATH || this._vnavState === VnavState.DIRECT) && this._vnavPathStatus === VnavPathStatus.NONE) {
                    this._vnavPathStatus = VnavPathStatus.PATH_EXISTS;
                }
                break;
            case VnavState.PATH:
            case VnavState.DIRECT:
                if (this._vnavPathStatus === VnavPathStatus.NONE) {
                    this._vnavPathStatus = VnavPathStatus.PATH_EXISTS;
                }
                this._vnavState = this.vnavState;
                break;
            case VnavState.NONE:
                this._vnavPathStatus = VnavPathStatus.NONE;
                this._vnavState = this.vnavState;
        }
        return this._vnavState;
    }

    checkGlidepathStatus() {
        const gp = this.glidepath && this.glidepath.fpa !== undefined && this.glidepath.fpa > 0;
        switch (this._glidepathStatus) {
            case GlidepathStatus.NONE:
                if (gp) {
                    return GlidepathStatus.GP_CAN_ARM;
                }
                break;
            case GlidepathStatus.GP_CAN_ARM:
            case GlidepathStatus.GP_ARMED:
            case GlidepathStatus.GP_ACTIVE:
                if (!gp) {
                    return GlidepathStatus.NONE;
                }
        }
        return this._glidepathStatus;
    }

    checkGlideslopeStatus(activeNavIndex = false) {
        const snap = this.resolveGlideslopeSnapshot();
        this._gsCurrentSnap = snap;
        const gs = !!(snap && snap.hasLoc && snap.hasGs);
        const key = snap ? `${snap.index}:${Number.isFinite(snap.frequency) ? snap.frequency.toFixed(2) : 'NaN'}:${snap.ident || ''}` : undefined;

        // Invalidate stale cached glideslope state whenever the receiver or tuned frequency changes.
        if (key !== this._gsReceiverKey) {
            const wasActive = this._glideslopeStatus === GlideslopeStatus.GS_CAPTURE || this._glideslopeStatus === GlideslopeStatus.GS_ACTIVE;
            this._gsReceiverKey = key;
            this._gsErrorSign = 1;
            this._gsPrevErrorDeg = undefined;
            this._gsPrevVertErrorFt = undefined;
            this._gsPrevTime = undefined;
            this._gsSmoothedVs = undefined;
            this._gsLastCmdVs = undefined;
            this._gsActiveFlagsCleared = false;
            if (wasActive) {
                this._gsLastErrorDeg = this.computeCanonicalGsErrorDeg(snap);
                return gs ? GlideslopeStatus.GS_CAN_ARM : GlideslopeStatus.GS_LOST;
            }
        }

        this._gsLastErrorDeg = gs ? this.computeCanonicalGsErrorDeg(snap) : null;
        const valid = gs && this._gsLastErrorDeg !== null;

        switch (this._glideslopeStatus) {
            case GlideslopeStatus.NONE:
                if (valid) {
                    return GlideslopeStatus.GS_CAN_ARM;
                }
                break;
            case GlideslopeStatus.GS_CAN_ARM:
            case GlideslopeStatus.GS_ARMED:
                if (!valid) {
                    return GlideslopeStatus.NONE;
                }
                break;
            case GlideslopeStatus.GS_CAPTURE:
            case GlideslopeStatus.GS_ACTIVE:
                if (!valid) {
                    return this._glideslopeStatus; // Transition to GS_LOST handled in update().
                }
                break;
            case GlideslopeStatus.GS_LOST:
                return GlideslopeStatus.GS_LOST;
        }
        return this._glideslopeStatus;
    }

    trackGlideslope() {
        const errorDeg = this._gsLastErrorDeg;
        if (errorDeg === null || !Number.isFinite(errorDeg)) return null;
        const snap = this._gsCurrentSnap;
        let distanceNm = 5.0;
        if (snap && snap.gsLatLonAlt && this._vnav && this._vnav._currPos && typeof Avionics !== 'undefined' && Avionics.Utils && typeof Avionics.Utils.computeDistance === 'function') {
            const d = Avionics.Utils.computeDistance(this._vnav._currPos, snap.gsLatLonAlt);
            if (Number.isFinite(d) && d > 0) {
                distanceNm = d;
            }
        }
        distanceNm = Math.max(0.5, Math.min(15, distanceNm));
        return distanceNm * 6076.12 * Math.tan(errorDeg * (Math.PI / 180));
    }

    setVerticalNavModeState(state) {
        if (this._navModeSelector.currentVerticalActiveState !== state) {
            this._navModeSelector.currentVerticalActiveState = state;
        }
    }

    manageAltitude() {
        switch (this._pathInterceptStatus) {
            case PathInterceptStatus.NONE:
            case PathInterceptStatus.INTERCEPTING:
                this.managedAltitude = this.path.fpta;
            case PathInterceptStatus.INTERCEPTED:
                if (this._glidepathStatus === GlidepathStatus.GP_ACTIVE) {
                    this.setVerticalNavModeState(VerticalNavModeState.GP);
                    this._navModeSelector.setProperAltitudeArmedState();
                    if (this.currentAltitudeTracking !== AltitudeState.NONE) {
                        this.currentAltitudeTracking = AltitudeState.NONE;
                    }
                } else if (this._glideslopeStatus === GlideslopeStatus.GS_ACTIVE) {
                    this.setVerticalNavModeState(VerticalNavModeState.GS);
                    this._navModeSelector.setProperAltitudeArmedState();
                    if (this.currentAltitudeTracking !== AltitudeState.NONE) {
                        this.currentAltitudeTracking = AltitudeState.NONE;
                    }
                } else if (this._vnavPathStatus === VnavPathStatus.PATH_ACTIVE) {
                    if (this.indicatedAltitude < this.managedAltitude + 1000 && this.path.endsLevel) {
                        this._pathInterceptStatus = PathInterceptStatus.LEVELING;
                        break;
                    } else if (!this.path.endsLevel && this._pathInterceptStatus === PathInterceptStatus.INTERCEPTED
                        && this.indicatedAltitude < this.managedAltitude + 1000 && this.nextPath && this.nextPath.fpta) {
                        this._pathInterceptStatus = PathInterceptStatus.CONTINUOUS;
                        this._continuousIndex = this._vnav.flightplan.activeWaypointIndex;
                    } else {
                        this.setVerticalNavModeState(VerticalNavModeState.PATH);
                    }
                } else {
                    this._pathInterceptStatus = PathInterceptStatus.NONE;
                }
                break;
            case PathInterceptStatus.CONTINUOUS:
                this.setVerticalNavModeState(VerticalNavModeState.PATH);
                if (this._continuousIndex != this._vnav.flightplan.activeWaypointIndex) {
                    this._pathInterceptStatus = PathInterceptStatus.NONE;
                    this._continuousIndex = undefined;
                }
                break;
            case PathInterceptStatus.LEVELING:
                if (this._navModeSelector.isAltitudeLocked) {
                    this._pathInterceptStatus = PathInterceptStatus.LEVELED;
                    this.setDonut(0);
                } else if (this.path.fpta && this.managedAltitude !== this.path.fpta) {
                    this._pathInterceptStatus = PathInterceptStatus.NONE;
                    this._navModeSelector.currentArmedVnavState = VerticalNavModeState.PATH;
                    this._vnavPathStatus = VnavPathStatus.NONE;
                }
                break;
            case PathInterceptStatus.LEVELED:
                if (!this.path.fpta || this.managedAltitude !== this.path.fpta || this.vnavState === VnavState.NONE || this.path.fpa == 0) {
                    this._pathInterceptStatus = PathInterceptStatus.NONE;
                    this._vnavPathStatus = VnavPathStatus.NONE;
                    this._navModeSelector.currentArmedVnavState = VerticalNavModeState.NONE;
                    this.vsSlot2Value = 0;
                    console.log("RESETTING FROM LEVELED");
                }
                break;
        }
    }

    interceptPath(fpa) {
        switch (this._pathInterceptStatus) {
            case PathInterceptStatus.NONE:
                const desiredVerticalSpeed = AutopilotMath.calculateVerticaSpeed(fpa, this.groundSpeed);
                this.setDonut(desiredVerticalSpeed);
                const deltaVS = desiredVerticalSpeed - this.verticalSpeed;
                const intercept = {
                    verticalSpeed: 100 * Math.floor(this.verticalSpeed / 100),
                    increments: Math.floor(deltaVS / 100)
                };
                this._pathInterceptValues = intercept;
                this._pathInterceptStatus = PathInterceptStatus.INTERCEPTING;
                this.vsSlot2Value = intercept.verticalSpeed;
                this.vsSlot = 2;
                if (this._vnavPathStatus === VnavPathStatus.PATH_ACTIVE) {
                    this.modeSelectorPathStatus = VnavPathStatus.PATH_ACTIVE;
                    this._navModeSelector.queueEvent(NavModeEvent.PATH_ACTIVE);
                    console.log("switched to PATH");
                } else if (this._glidepathStatus === GlidepathStatus.GP_ACTIVE) {
                    this.modeSelectorGlidepathStatus = GlidepathStatus.GP_ACTIVE;
                    this.currentAltitudeTracking = AltitudeState.NONE;
                    this._navModeSelector.queueEvent(NavModeEvent.GP_ACTIVE);
                    console.log("switched to GP");
                } else if (this._glideslopeStatus === GlideslopeStatus.GS_ACTIVE) {
                    this.modeSelectorGlideslopeStatus = GlideslopeStatus.GS_ACTIVE;
                    this.currentAltitudeTracking = AltitudeState.NONE;
                    this._navModeSelector.queueEvent(NavModeEvent.GS_ACTIVE);
                    console.log("switched to GS");
                }
                break;
            case PathInterceptStatus.INTERCEPTING:
                let now = performance.now();
                let dt = this._lastUpdateTime != undefined ? now - this._lastUpdateTime : 101;
                if (dt > 100 && this._pathInterceptValues.increments !== 0) {
                    this._lastUpdateTime = now;
                    if (this._pathInterceptValues.increments > 0) {
                        this._pathInterceptValues.verticalSpeed += 100;
                        this._pathInterceptValues.increments -= 1;
                    } else {
                        this._pathInterceptValues.verticalSpeed -= 100;
                        this._pathInterceptValues.increments += 1;
                    }
                    this.vsSlot2Value = this._pathInterceptValues.verticalSpeed;
                }
                if (this._pathInterceptValues.increments == 0) {
                    this._pathInterceptStatus = PathInterceptStatus.INTERCEPTED;
                    this._pathInterceptValues = undefined;
                }
                break;
        }
    }

    followPath() {
        switch (this._pathInterceptStatus) {
            case PathInterceptStatus.NONE:
                console.log("starting intercept");
                this.managedAltitude = this.path.fpta;
                this.manageAltitude();
            case PathInterceptStatus.INTERCEPTING:
                console.log("sending fpa for intercept " + this.path.fpa);
                this.interceptPath(this.path.fpa);
                break;
            case PathInterceptStatus.INTERCEPTED:
            case PathInterceptStatus.CONTINUOUS:
                this.manageAltitude();
                this.commandVerticalSpeed(this.path.fpa, this.path.deviation);
                break;
            case PathInterceptStatus.LEVELING:
            case PathInterceptStatus.LEVELED:
                this.manageAltitude();
                break;
        }
    }

    followGlidepath() {
        switch (this._pathInterceptStatus) {
            case PathInterceptStatus.NONE:
                this.managedAltitude = this.glidepath.fpta;
                this.manageAltitude();
            case PathInterceptStatus.INTERCEPTING:
                this.interceptPath(this.glidepath.fpa);
                break;
            case PathInterceptStatus.INTERCEPTED:
                this.manageAltitude();
                this.commandVerticalSpeed(this.glidepath.fpa, this.glidepath.deviation);
        }
    }

    followGlideslope() {
        // Yield vertical command if native MSFS glideslope is actively engaged externally (single pitch owner).
        if (SimVar.GetSimVarValue("AUTOPILOT GLIDESLOPE ACTIVE", "bool")) {
            return;
        }
        const verticalErrorFt = this.trackGlideslope();
        const errorDeg = this._gsLastErrorDeg;
        if (verticalErrorFt === null || errorDeg === null) {
            this.handleGlideslopeLost();
            return;
        }
        const gs = Number.isFinite(this.groundSpeed) && this.groundSpeed > 60 ? this.groundSpeed : 150;
        const fpa = this.glideslopeFpa;
        const nominalVs = AutopilotMath.calculateVerticaSpeed(fpa, gs);
        const now = performance.now();
        let dtSec = this._gsPrevTime !== undefined ? (now - this._gsPrevTime) / 1000 : 0.5;
        const validDt = Number.isFinite(dtSec) && dtSec >= 0.05 && dtSec <= 2.5;
        // A next-frame MCP update must not look like half a second of elapsed time.
        if (!Number.isFinite(dtSec) || dtSec < 0 || dtSec > 2.5) dtSec = 0.5;
        this._gsPrevTime = now;

        // Error rate damping (ft/s): negative feedback resists overshooting the beam from below or above.
        let errRateFtPerSec = 0;
        if (validDt && Number.isFinite(this._gsPrevVertErrorFt)) {
            errRateFtPerSec = (verticalErrorFt - this._gsPrevVertErrorFt) / dtSec;
            errRateFtPerSec = Math.max(-40, Math.min(40, errRateFtPerSec));
        }
        this._gsPrevVertErrorFt = verticalErrorFt;

        const kP = 3.0; // fpm per foot of vertical error
        const kD = 12.0; // fpm per ft/s of closure rate (0.2 fpm/fpm)
        const maxDownExtra = Math.min(900, Math.abs(AutopilotMath.calculateVerticaSpeed(2.0, gs)));
        const maxUpRelief = Math.abs(nominalVs) + 200;
        const minVs = Math.max(-2000, nominalVs - maxDownExtra);
        const maxVs = Math.min(200, nominalVs + maxUpRelief);
        const rawTargetVs = nominalVs - kP * verticalErrorFt - kD * errRateFtPerSec;
        const targetVs = Math.max(minVs, Math.min(maxVs, rawTargetVs));

        if (!Number.isFinite(this._gsSmoothedVs)) {
            this._gsSmoothedVs = Number.isFinite(this.verticalSpeed) ? this.verticalSpeed : nominalVs;
        }
        const tau = this._glideslopeStatus === GlideslopeStatus.GS_CAPTURE ? 1.6 : 0.8;
        const alpha = 1 - Math.exp(-dtSec / tau);
        this._gsSmoothedVs += alpha * (targetVs - this._gsSmoothedVs);

        if (this._glideslopeStatus === GlideslopeStatus.GS_CAPTURE
            && Math.abs(errorDeg) <= 0.08
            && Math.abs(this._gsSmoothedVs - targetVs) <= 150) {
            this._glideslopeStatus = GlideslopeStatus.GS_ACTIVE;
        }

        // V/S can still capture the previous native altitude even with VNAV off.
        // Use the existing descent guard in slot 2. Leave the MCP target in slot 3.
        const guard = SimVar.GetSimVarValue("AUTOPILOT ALTITUDE LOCK VAR:2", "feet");
        const slot = SimVar.GetSimVarValue("AUTOPILOT ALTITUDE SLOT INDEX", "number");
        if (guard !== -5000 && guard !== -2000) {
            this._navModeSelector.setSimAltitude(2, -5000);
        }
        if (slot !== 2) {
            this._navModeSelector.setSimAltSlot(2);
        }
        if (this.vsSlot != 2) {
            this.vsSlot = 2;
        }
        // AP_PANEL_VS_HOLD toggles. A delayed second toggle can silently cancel
        // tracking while the FMA still shows G/S. ON is safe to retry.
        const vsActive = !!SimVar.GetSimVarValue("AUTOPILOT VERTICAL HOLD", "bool");
        if (!vsActive) {
            SimVar.SetSimVarValue("K:AP_PANEL_VS_ON", "number", 1);
        }
        const commandVs = Math.round(this._gsSmoothedVs / 10) * 10;
        // Native mode changes can replace the target with the current descent rate.
        // Check actual slot feedback even when the calculated demand is unchanged.
        const appliedVs = this.vsSlot2Value;
        if (!vsActive || !Number.isFinite(appliedVs) || Math.abs(commandVs - appliedVs) >= 5 ||
            this._gsLastCmdVs === undefined || Math.abs(commandVs - this._gsLastCmdVs) >= 10) {
            this._gsLastCmdVs = commandVs;
            this.vsSlot2Value = commandVs;
        }
    }

    commandVerticalSpeed(fpa, deviation) {
        let setVerticalSpeed = 0;
        const desiredVerticalSpeed = AutopilotMath.calculateVerticaSpeed(fpa, this.groundSpeed);
        const maxVerticalSpeed = -1 * AutopilotMath.calculateVerticaSpeed(6, this.groundSpeed);
        const maxCorrection = maxVerticalSpeed + desiredVerticalSpeed;
        if (this._glideslopeStatus !== GlideslopeStatus.GS_ACTIVE) {
            this.setDonut(desiredVerticalSpeed);
        }

        if (deviation > 10) {
            const correction = Math.min(Math.max((2.1 * deviation), 100), maxCorrection);
            setVerticalSpeed = desiredVerticalSpeed - correction;
        } else if (deviation < -10) {
            const correction = Math.min(Math.max((-2.1 * deviation), 100), (-1 * desiredVerticalSpeed));
            setVerticalSpeed = desiredVerticalSpeed + correction;
        } else {
            setVerticalSpeed = desiredVerticalSpeed;
        }
        setVerticalSpeed = 100 * Math.ceil(setVerticalSpeed / 100);
        this.vsSlot2Value = setVerticalSpeed;
    }

    /**
     * Shared method to set Alt Slot and Alt Slot values for slots 1 (selected) and 2 (managed).
     * @param {SimAltitudeSlot} activeSlot is requested active slot.
     * @param {number} altitude is the altitude, if any, requested for slot 2.
     * @param {boolean} forceSlot is to force the slot set in navModeSelector
     */
    setAltitudeAndSlot(activeSlot = SimAltitudeSlot.MANAGED, altitude = false, forceSlot = false) {
        if (altitude) {
            this._navModeSelector.setSimAltitude(SimAltitudeSlot.MANAGED, altitude);
        }
        if (this.altSlot !== activeSlot) {
            switch (activeSlot) {
                case SimAltitudeSlot.SELECTED:
                    if (forceSlot) {
                        console.log("forcing alt slot 1");
                        this._navModeSelector.handleVnavRequestSlot1(true);
                    } else {
                        this._navModeSelector.queueEvent(NavModeEvent.VNAV_REQUEST_SLOT_1);
                    }
                    break;
                case SimAltitudeSlot.MANAGED:
                    if (forceSlot) {
                        this._navModeSelector.handleVnavRequestSlot2(true);
                    } else {
                        this._navModeSelector.queueEvent(NavModeEvent.VNAV_REQUEST_SLOT_2);
                    }
                    break;
                case SimAltitudeSlot.LOCK:
                    if (forceSlot) {
                        this._navModeSelector.handleVnavRequestSlot3(true);
                    } else {
                        this._navModeSelector.handleVnavRequestSlot3();
                    }
                    break;
            }
        }
    }
    //completely new
    checkAndSetManagedAltitude(isClimb = false) {
		if (this.managedAltitude !== this.constraint.altitude) {
			this.managedAltitude = this.constraint.altitude;
		}
		if (isClimb) {
			if (this.indicatedAltitude > this.managedAltitude - 1000) {
				return true;
			}
			if (this.indicatedAltitude > this.selectedAltitude - 1000) {
				return true;
			}
		} else {
			if (this.indicatedAltitude < this.managedAltitude + 500) {
				return true;
			}
			if (this.indicatedAltitude < this.selectedAltitude + 500) {
				return true;
			}
		}
		return false;
	}

    checkAndSetTrackedAltitude(status) {
        switch (status) {
            case ConstraintStatus.OBSERVING_CLIMB:
                if (this.managedAltitude >= this.selectedAltitude) {
                    if (this.currentAltitudeTracking !== AltitudeState.SELECTED) {
                        this.currentAltitudeTracking = AltitudeState.SELECTED;
                    }
                } else {
                    if (this.currentAltitudeTracking !== AltitudeState.MANAGED) {
                        this.currentAltitudeTracking = AltitudeState.MANAGED;
                    }
                }
                break;
            case ConstraintStatus.OBSERVING_DESCENT:
            case VnavPathStatus.PATH_ACTIVE:
                if (this.managedAltitude <= this.selectedAltitude) {
                    if (this.currentAltitudeTracking !== AltitudeState.SELECTED) {
                        this.currentAltitudeTracking = AltitudeState.SELECTED;
                    }
                } else {
                    if (this.currentAltitudeTracking !== AltitudeState.MANAGED) {
                        this.currentAltitudeTracking = AltitudeState.MANAGED;
                    }
                }
                break;
            default:
                this.currentAltitudeTracking = AltitudeState.SELECTED;
        }
    }

    observeConstraints() {
        switch (this._constraintStatus) {
            case ConstraintStatus.NONE:
                if (this.constraint.index !== undefined && this.constraint.index >= this._vnav.flightplan.activeWaypointIndex) {
                    this.setConstraintAltitude();       //used to be no param
                }
                break;
            case ConstraintStatus.OBSERVING_CLIMB:
                if (this._activeConstraintIndex < this._vnav.flightplan.activeWaypointIndex) {
                    this._constraintStatus = ConstraintStatus.PASSED;
                } else if (this.checkAndSetManagedAltitude(true)) {
                    this._constraintStatus = ConstraintStatus.LEVEL_CLIMB;
                    this.setDonut(0);
                } else {
                    this.checkAndSetTrackedAltitude(ConstraintStatus.OBSERVING_CLIMB);
                    this.setDonut(0, true);
                }
                // Keep the TOGA workaround only while takeoff reference is actually commanded.
                if (!this._navModeSelector._servoOverride && this._navModeSelector._usingTakeoffReference &&
                    this._navModeSelector.currentAutoThrottleStatus === AutoThrottleModeState.THRREF &&
                    Simplane.getAutoPilotThrottleArmed() && !this._navModeSelector._togaAdvance) {
                    Coherent.call('GENERAL_ENG_THROTTLE_MANAGED_MODE_SET', ThrottleMode.TOGA);  //used to be nothing
                }
                break;
            case ConstraintStatus.LEVEL_CLIMB:
                if (this._activeConstraintIndex < this._vnav.flightplan.activeWaypointIndex) {
                    this._constraintStatus = ConstraintStatus.PASSED;
                } else if (this._navModeSelector.currentVerticalActiveState === VerticalNavModeState.ALTVCAP
                    || this._navModeSelector.currentVerticalActiveState === VerticalNavModeState.ALTV) {
                    if (this.managedAltitude + 100 < this.selectedAltitude) {
                        this._navModeSelector.setArmedVnavState(VerticalNavModeState.FLC);
                    } else {
                        if (this._navModeSelector.currentArmedVnavState === VerticalNavModeState.FLC) {
                            this._navModeSelector.setArmedVnavState();
                        }
                    }
                }
                //Coherent.call('GENERAL_ENG_THROTTLE_MANAGED_MODE_SET', ThrottleMode.AUTO);  //used to be nothing //idle on climb?
                break;
            case ConstraintStatus.OBSERVING_DESCENT:
                if (this._activeConstraintIndex < this._vnav.flightplan.activeWaypointIndex) {
                    this._constraintStatus = ConstraintStatus.PASSED;
                } else if (this.checkAndSetManagedAltitude(false)) {
                    this._constraintStatus = ConstraintStatus.LEVEL_DESCENT;
                    this.setDonut(0);
                } else {
                    this.checkAndSetTrackedAltitude(ConstraintStatus.OBSERVING_DESCENT);
                    this.setDonut(0, true);
                }
                break;
            case ConstraintStatus.LEVEL_DESCENT:
                if (this._activeConstraintIndex < this._vnav.flightplan.activeWaypointIndex) {
                    this._constraintStatus = ConstraintStatus.PASSED;
                }
                break;
            case ConstraintStatus.PASSED:
                this.setDonut(0);
                this._activeConstraintIndex = undefined;
                if (this.constraint.index !== undefined && this.constraint.index >= this._vnav.flightplan.activeWaypointIndex) {
                    if (this.constraint.isClimb) {
                        this._constraintStatus = ConstraintStatus.OBSERVING_CLIMB;
                        this.setConstraintAltitude(this.selectedAltitude > this.indicatedAltitude + 100);
                        break;
                    } else if (this._navModeSelector.currentArmedVnavState === VerticalNavModeState.FLC && this.constraint.isClimb === false && this.selectedAltitude > this.indicatedAltitude + 500) {
                        this.setConstraintAltitude(true, true);
                    }
                    this._constraintStatus = ConstraintStatus.NONE;
                    break;
                } else {
                    this.currentAltitudeTracking = AltitudeState.SELECTED;
                    if (this.selectedAltitude > this.indicatedAltitude + 100) {
                        this.setConstraintAltitude(true, true);
                    }
                }
                this._constraintStatus = ConstraintStatus.NONE;
                this._navModeSelector.setProperAltitudeArmedState();
                break;
        }
    }
    //PAUSE HEREEEHREEEEHEREEEHREEEEHEREEEHREEEEHEREEEHREEEEHEREEEHREEEEHEREEEHREEEEHEREEEHREEEEHEREEEHREEEEHEREEEHREEEEHEREEEHREEEEHEREEEHREEEEHEREEEHREEEEHEREEEHREEEEHEREEEHREEEEHEREEEHREEEEHEREEEHREEEEHEREEEHREEEE
    /**
     * Shared method to set and fly between altitude constraints.
     * @param {boolean} resumeClimb is a flag to resume a climb after a constraint.
     * @param {number} unrestricted is a flag to when there is no next constraint to resume climb to the selected altitude.
     *///               A LOT OF CHANGES
    setConstraintAltitude(resumeClimb = false, unrestricted = false) {
        if (resumeClimb && unrestricted) {
			this.managedAltitude = undefined;
			this._navModeSelector.engageFlightLevelChange(WTDataStore.get('CJ4_vnavClimbIas', 240));
			this.currentAltitudeTracking = AltitudeState.SELECTED;
			this._navModeSelector.setProperAltitudeArmedState();
			return;
		}
        this.managedAltitude = this.constraint.altitude;
        this._activeConstraintIndex = this.constraint.index;

        if (resumeClimb) {
			if (this.selectedAltitude > this.managedAltitude + 100) {
				this.currentAltitudeTracking = AltitudeState.MANAGED;
			} else {
				this.currentAltitudeTracking = AltitudeState.SELECTED;
			}
			this._navModeSelector.engageFlightLevelChange(WTDataStore.get('CJ4_vnavClimbIas', 240));
        } else {
            if (this.constraint.isClimb) {
                this._constraintStatus = ConstraintStatus.OBSERVING_CLIMB;
                if (this.selectedAltitude > this.managedAltitude + 100) {
                    this.currentAltitudeTracking = AltitudeState.MANAGED;
                } else {
                    this.currentAltitudeTracking = AltitudeState.SELECTED;
                }
            } else if (this.indicatedAltitude + 100 < this.selectedAltitude) {
                this.currentAltitudeTracking = AltitudeState.SELECTED;
                this._constraintStatus = ConstraintStatus.NONE;
            } else {
                this._constraintStatus = ConstraintStatus.OBSERVING_DESCENT;
                if (this.selectedAltitude < this.managedAltitude - 100) {
                    this.currentAltitudeTracking = AltitudeState.MANAGED;
                } else {
                    this.currentAltitudeTracking = AltitudeState.SELECTED;
                }
            }
        }
        this._navModeSelector.setProperAltitudeArmedState();
    }

    setManagedAltitude(altitude = -1000) {
        if (Math.round(this.managedAltitude) != altitude) {
			Coherent.call('AP_ALT_VAR_SET_ENGLISH', 2, altitude, true);
        }
    }

    setSnowflake(value = undefined) {
        if (value !== undefined && (value === true || value === false)) {
            this.snowflake = value;
            return;
        }
        const isGlidepathActive = this._glidepathStatus === GlidepathStatus.GP_ARMED || this._glidepathStatus === GlidepathStatus.GP_ACTIVE ? true : false;
        const isPathActive = this._vnavPathStatus === VnavPathStatus.PATH_EXISTS || this._vnavPathStatus === VnavPathStatus.PATH_ARMED || this._vnavPathStatus === VnavPathStatus.PATH_ACTIVE ? true : false;
        let newSnowflakeStatus = false;
        if (isGlidepathActive || isPathActive) {
            if (this._pathInterceptStatus === PathInterceptStatus.LEVELED) {
                newSnowflakeStatus = false;
            } else if (this.path.deviation && Math.abs(this.path.deviation) < 1000) {                   //} else if (this.path.deviation) {
                newSnowflakeStatus = true;
            } else {
                newSnowflakeStatus = false;
            }
        }
        if (isGlidepathActive) {
            newSnowflakeStatus = true;
        }
        if (this.snowflake !== newSnowflakeStatus) {
            this.snowflake = newSnowflakeStatus;
        }
        if (this.snowflake) {
            if (isGlidepathActive) {
                SimVar.SetSimVarValue("L:WT_CJ4_VPATH_ALT_DEV", "feet", this.glidepath.deviation);
            } else if (this.path.fpa == 0) {
                console.log("this.path.fpa == 0 ; this.nextPath.deviation: " + this.nextPath.deviation);
                SimVar.SetSimVarValue("L:WT_CJ4_VPATH_ALT_DEV", "feet", this.nextPath.deviation);
            } else {
                SimVar.SetSimVarValue("L:WT_CJ4_VPATH_ALT_DEV", "feet", this.path.deviation);
            }
        } else {
            if (SimVar.GetSimVarValue("L:WT_CJ4_VPATH_ALT_DEV", "feet") != 0) {
                SimVar.SetSimVarValue("L:WT_CJ4_VPATH_ALT_DEV", "feet", 0);
            }
        }
    }

    setDonut(donutValue = 0, calculate = false) {
        if (calculate) {
            if (this.constraint.index !== undefined && this._glideslopeStatus !== GlideslopeStatus.GS_ACTIVE && this.distanceToTod < 50) {
                const index = this.constraint.index;
                const lDistance = this._vnav.allWaypoints[index].cumulativeDistanceInFP - this._vnav._currentDistanceInFP;
                const vDistance = this.indicatedAltitude - this.managedAltitude;
                const fpa = AutopilotMath.calculateFPA(vDistance, lDistance);
                const donut = Math.round(AutopilotMath.calculateVerticaSpeed(fpa, this.groundSpeed));
                this.donut = vDistance < 0 ? -1 * donut : donut;
            } else {
                this.donut = 0;
            }
        } else if (Math.round(this.donut) != donutValue) {
            this.donut = donutValue;
        }
    }
    //REACTIVE
    checkPreselector() {
		const approachingTodDistance = 0.0125 * this.groundSpeed;
		const distanceToTod = this.distanceToTod;
		if (distanceToTod < approachingTodDistance && distanceToTod > 0 && this.selectedAltitude >= this._vnav.indicatedAltitude - 50) {
			MessageService.getInstance().post(FMS_MESSAGE_ID.CHK_ALT_SEL, () => {
				return (this.selectedAltitude + 100) < this._vnav.indicatedAltitude || !this.isVNAVOn;
			});
		}
	}

    isClimb() {
        switch (this.verticalMode) {
            case VerticalNavModeState.VS:
                if (this.vsSlot1Value > 0) {
                    return true;
                }
                break;
            case VerticalNavModeState.FLC:
                if (this.selectedAltitude > this.indicatedAltitude) {
                    return true;
                }
                break;
            case VerticalNavModeState.PTCH:
            case VerticalNavModeState.ALTSCAP:
            case VerticalNavModeState.ALTVCAP:
            case VerticalNavModeState.ALTCAP:
                if (this.verticalSpeed > 0) {
                    return true;
                }
                break;
            case VerticalNavModeState.PATH:
            case VerticalNavModeState.GP:
            case VerticalNavModeState.GS:
                return false;
            case VerticalNavModeState.GA:
            case VerticalNavModeState.TO:
                return true;
        }
        return false;
    }

    altCapArm(isClimb) {
        const managedAltitude = this.isVNAVOn ? this.managedAltitude : false;
        // console.log("managedAltitude " + managedAltitude);
        // console.log("this.currentAltitudeTracking " + this.currentAltitudeTracking);
        let targetAltitude = this.selectedAltitude;
        let mode = AltitudeState.SELECTED;
        // A continuous segment crosses its endpoint without leveling. Keep
        // the MCP stop armed even while a through constraint is still cached.
        const continuous = this.verticalMode === VerticalNavModeState.PATH &&
            this._pathInterceptStatus === PathInterceptStatus.CONTINUOUS;
        const direction = isClimb ? 1 : -1;
        const ahead = direction * (managedAltitude - this.indicatedAltitude) >= 0;
        const beforeMcp = direction * (this.selectedAltitude - managedAltitude) > 0;
        if (!continuous && this.currentAltitudeTracking === AltitudeState.MANAGED &&
            Number.isFinite(managedAltitude) && managedAltitude > 0 && ahead && beforeMcp) {
            targetAltitude = managedAltitude;
            mode = AltitudeState.MANAGED;
        }
        const altCap = {
            altitude: targetAltitude,
            mode: mode
        };
        // console.log("isClimb && this.indicatedAltitude < targetAltitude " + this.indicatedAltitude + " " + targetAltitude);
        // console.log("isClimb " + isClimb);
        // console.log("this.verticalMode " + this.verticalMode);

        switch (this.verticalMode) {
            case VerticalNavModeState.VS:
            case VerticalNavModeState.FLC:
            case VerticalNavModeState.PTCH:
                if (isClimb && this.indicatedAltitude < targetAltitude) {
                    return altCap;
                } else if (!isClimb && this.indicatedAltitude > targetAltitude) {
                    return altCap;
                }
                break;
            case VerticalNavModeState.PATH:
                return altCap;
            case VerticalNavModeState.GA:
            case VerticalNavModeState.TO:
                if (isClimb && this.indicatedAltitude < targetAltitude) {
                    return altCap;
                }
                break;
            case VerticalNavModeState.ALTCAP:
            case VerticalNavModeState.ALTSCAP:
            case VerticalNavModeState.ALTVCAP:
                if (isClimb && this.indicatedAltitude < targetAltitude) {
                    return altCap;
                } else if (!isClimb && this.indicatedAltitude > targetAltitude) {
                    return altCap;
                }
                break;
        }
        return false;
    }

    get levelOffGain() { return 4; } // ft/min per foot
    get levelOffLeadSeconds() { return 4; }

    captureDistance() {
        // Match the taper at entry and allow one second for mode and VS feedback.
        const rate = Math.abs(this.verticalSpeed);
        if (!Number.isFinite(rate) || rate === 0) return 0;
        return Math.max(20, 10 + rate * (1 / this.levelOffGain + (this.levelOffLeadSeconds + 1) / 60));
    }

    levelOffRate(error, ceiling) {
        const distance = Math.abs(error);
        if (distance <= 10) return 0;
        // Previous damping:
        // Allow 1.5 seconds for the aircraft to shed its closing rate.
        // Never ask for a reversal before crossing the target.
        const vs = this.verticalSpeed;
        const closing = Number.isFinite(vs) ? Math.max(0, Math.sign(error) * vs) : 0;
        // Use the same lead through capture and hold to avoid a step at the transition.
        const remaining = distance - 10 - closing * this.levelOffLeadSeconds / 60;
        if (remaining <= 0) return 0;
        // Fade smoothly from the entry rate into exponential decay of altitude error.
        // The derivative at the entry ceiling is zero. The sign always follows the target.
        const fraction = Math.min(1, this.levelOffGain * remaining / ceiling);
        const gap = 1 - fraction;
        const rate = ceiling * (1 - gap * (1 - Math.exp(-6 * gap)) / (1 - Math.exp(-6)));
        return Math.sign(error) * Math.round(rate);
    }

    holdAltitude(targetAltitude = this._navModeSelector.pressureAltitudeTarget) {
        const indicatedAltitude = this.indicatedAltitude;
        if (!Number.isFinite(targetAltitude) || !Number.isFinite(indicatedAltitude)) return;
        if (this.vsSlot != 2) {
            this.vsSlot = 2;
        }
        this._navModeSelector.checkVerticalSpeedActive();
        const deltaAlt = indicatedAltitude - targetAltitude;
        this.vsSlot2Value = this.levelOffRate(-deltaAlt, 1000);
    }

    captureAltitude(altitude) {
        const indicatedAltitude = this.indicatedAltitude;
        if (!Number.isFinite(altitude) || !Number.isFinite(indicatedAltitude)) return;
        if (this._altInterceptValues === false) {
            const verticalSpeed = this.verticalSpeed;
            if (!Number.isFinite(verticalSpeed)) return;
            this._altInterceptValues = {
                verticalSpeed: 100 * Math.trunc(verticalSpeed / 100),
                altitude: altitude
            };
            this._lastUpdateTime = undefined;
            this._navModeSelector.engageVerticalSpeed(2, this._altInterceptValues.verticalSpeed, false);
        }
        if (this.vsSlot != 2) {
            this.vsSlot = 2;
        }
        this._navModeSelector.checkVerticalSpeedActive();
        let now = performance.now();
        let dt = this._lastUpdateTime != undefined ? now - this._lastUpdateTime : 251;
        if (dt >= 250) {
            this._lastUpdateTime = now;
            const deltaAlt = indicatedAltitude - altitude;
            let setVerticalSpeed = 0;
            // Taper at 10 ft/min per foot of error, with one 100 ft/min step available after rounding.
            // The original taper above is superseded by the same damping used in hold.
            const max = Math.max(100, Math.abs(this._altInterceptValues.verticalSpeed));
            setVerticalSpeed = this.levelOffRate(-deltaAlt, max);
            //setVerticalSpeed = 100 * Math.ceil(setVerticalSpeed / 100);
            this.vsSlot2Value = setVerticalSpeed;
            if (Math.abs(deltaAlt) < 20) {
                this._altInterceptValues = false;
                this._lastUpdateTime = undefined;
                this._navModeSelector.pressureAltitudeTarget = altitude;
                switch (this.verticalMode) {
                    case VerticalNavModeState.ALTCAP:
                        this.verticalMode = VerticalNavModeState.ALT;
                        SimVar.SetSimVarValue("L:AP_ALT_HOLD_ACTIVE", "number", 1);     //ROBSIM TEMPLATE COMPATIBLITY
                        break;
                    case VerticalNavModeState.ALTSCAP:
                        this.verticalMode = VerticalNavModeState.ALTS;
                        SimVar.SetSimVarValue("L:AP_ALT_HOLD_ACTIVE", "number", 1);     //ROBSIM TEMPLATE COMPATIBLITY
                        break;
                    case VerticalNavModeState.ALTVCAP:
                        this.verticalMode = VerticalNavModeState.ALTV;
                        break;
                }
            }
        }
        //this._navModeSelector.activateSpeedMode(); //DEACTIVATE
    }

    storePriorVerticalModeState(mode, altitude) {
        const priorVerticalModeState = {
            mode: mode,
            value: undefined,
            altitude: altitude
        };
        switch (mode) {
            case VerticalNavModeState.VS:
                priorVerticalModeState.value = this.vsSlot1Value;
                break;
            case VerticalNavModeState.FLC:
                if (Simplane.getAutoPilotMachModeActive()) {
                    priorVerticalModeState.value = Simplane.getAutoPilotMachHoldValue();
                } else {
                    priorVerticalModeState.value = Simplane.getAutoPilotAirspeedHoldValue();
                }
                break;
            case VerticalNavModeState.PTCH:
                priorVerticalModeState.value = -1;
                break;
            case VerticalNavModeState.PATH:
                priorVerticalModeState.mode = VerticalNavModeState.PTCH;
                priorVerticalModeState.value = -1;
                break;
        }
        this._priorVerticalModeState = priorVerticalModeState;
    }
    //completely new
    setPriorVerticalModeState() {
        if (this._priorVerticalModeState === undefined || this._priorVerticalModeState.mode === undefined) {
			this.verticalMode = VerticalNavModeState.PTCH;
			this._navModeSelector.engagePitch();
        } else {
			switch (this._priorVerticalModeState.mode) {
                case VerticalNavModeState.TO:
                case VerticalNavModeState.GA: {
                    // Capture took over native pitch via VS slot 2. Resume a higher climb
                    // through the existing speed window without sending another TO/GA.
                    const target = this.verticalMode === VerticalNavModeState.ALTVCAP
                        ? this.managedAltitude : this.selectedAltitude;
                    const current = this.indicatedAltitude;
                    if (!Number.isFinite(current) || !Number.isFinite(target)) return;
                    if (target > current && target - current <= Math.max(20, this.captureDistance())) {
                        // Stay on the capture taper when the new level is already in range.
                        this._priorVerticalModeState.altitude = target;
                        this._altInterceptValues = false;
                        this.captureAltitude(target);
                        return;
                    }
                    if (target > current) {
                        this._navModeSelector.engageFlightLevelChange();
                        if (this.verticalMode !== VerticalNavModeState.FLC) return;
                    } else {
                        // A crossed selector alone must not initiate a departure descent.
                        this.verticalMode = VerticalNavModeState.ALT;
                        this._navModeSelector.pressureAltitudeTarget = current;
                        SimVar.SetSimVarValue("L:AP_ALT_HOLD_ACTIVE", "number", 1);
                        this.holdAltitude(current);
                    }
                    break;
                }
				case VerticalNavModeState.VS:
					this.verticalMode = VerticalNavModeState.VS;
					this._navModeSelector.engageVerticalSpeed(1, this._priorVerticalModeState.value, true);
					break;
				case VerticalNavModeState.FLC:
					this._navModeSelector.engageFlightLevelChange(this._priorVerticalModeState.value);
					break;
				case VerticalNavModeState.PTCH:
				case VerticalNavModeState.PATH:
					this.verticalMode = VerticalNavModeState.PTCH;
					this._navModeSelector.engagePitch();
					break;
			}
		}
        this._priorVerticalModeState = undefined;
        this._altInterceptValues = false;
        this._lastUpdateTime = undefined;
    }

    /**
     * Working Title custom altitude manager that tracks selected/managed/locked status and handles intercepts.
     */
    wtAltituteManager() {
        // Active G/S or G/P owns vertical guidance; leave MCP missed-approach altitude and VS untouched.
        if (this.verticalMode === VerticalNavModeState.GS
            || this.verticalMode === VerticalNavModeState.GP
            || this._glideslopeStatus === GlideslopeStatus.GS_CAPTURE
            || this._glideslopeStatus === GlideslopeStatus.GS_ACTIVE) {
            if (this.altitudeArmedState !== VerticalNavModeState.NONE) {
                this.altitudeArmedState = VerticalNavModeState.NONE;
            }
            return;
        }
        if (this.altSlot !== SimAltitudeSlot.MANAGED) {
            this._navModeSelector.setSimAltSlot(2);
        }
        const vnavSegment = this.isVNAVOn && (this.verticalMode === VerticalNavModeState.FLC ||
            this.verticalMode === VerticalNavModeState.PATH);
        const previous = this._lastMcpSample;
        const current = this.indicatedAltitude;
        const target = this.selectedAltitude;
        const crossed = vnavSegment && previous && previous.mode === this.verticalMode && previous.target === target &&
            (previous.altitude - target) * (current - target) <= 0 &&
            Math.abs(current - target) <= Math.max(20, this.captureDistance());
        this._lastMcpSample = vnavSegment ? { altitude: current, target, mode: this.verticalMode } : undefined;
        const isClimb = crossed ? previous.altitude < target : this.isClimb();
        // Keep the native guard altitude on the original side through capture
        // and hold, even when measured vertical speed changes sign.
        const holding = [VerticalNavModeState.ALT, VerticalNavModeState.ALTS, VerticalNavModeState.ALTV,
            VerticalNavModeState.ALTCAP, VerticalNavModeState.ALTSCAP, VerticalNavModeState.ALTVCAP].includes(this.verticalMode);
        if (!holding || this._upperAltitudeGuard === undefined) this._upperAltitudeGuard = isClimb === true;
        const useUpperGuard = this._upperAltitudeGuard;
        if (useUpperGuard) {
            if (this.simAltSet != 60000) {
                this.simAltSet = 60000;
            }
        } else {
            if (this.simAltSet != -5000) {
                this.simAltSet = -5000;
            }
        }
        switch (this.verticalMode) {
            case VerticalNavModeState.ALT:
            case VerticalNavModeState.ALTS:
            case VerticalNavModeState.ALTV:
                if (this._altInterceptValues !== false) {
                    this._altInterceptValues = false;
                }
                if (this._priorVerticalModeState !== undefined) {
                    this._priorVerticalModeState = undefined;
                }
                if (this.altitudeArmedState !== VerticalNavModeState.NONE) {
                    this.altitudeArmedState = VerticalNavModeState.NONE;
                }
                if (!this._navModeSelector.isAltitudeLocked) {
                    SimVar.SetSimVarValue("L:WT_CJ4_ALT_HOLD", "number", 1);
                }
                this.holdAltitude();
                break;
            case VerticalNavModeState.ALTCAP:
            case VerticalNavModeState.ALTSCAP:
            case VerticalNavModeState.ALTVCAP:
                if (!this._priorVerticalModeState) {
                    this.setPriorVerticalModeState();
                    break;
                }
                // A closer MCP clearance during managed capture takes priority.
                if (this.isVNAVOn && this.verticalMode === VerticalNavModeState.ALTVCAP &&
                    Number.isFinite(target) && (target - current) * (target - this._priorVerticalModeState.altitude) <= 0) {
                    this._priorVerticalModeState.altitude = target;
                    this.verticalMode = VerticalNavModeState.ALTSCAP;
                    this._altInterceptValues = false;
                }
                if (this.verticalMode === VerticalNavModeState.ALTSCAP && Number.isFinite(this.selectedAltitude) &&
                    Math.abs(this._priorVerticalModeState.altitude - this.selectedAltitude) >= 2) {
                    console.log("altS cap booken");
                    this.setPriorVerticalModeState();
                    break;
                } else if (this.verticalMode === VerticalNavModeState.ALTVCAP && Number.isFinite(this.managedAltitude) &&
                    Math.abs(this._priorVerticalModeState.altitude - this.managedAltitude) >= 2) {
                    console.log("altV cap booken");
                    this.setPriorVerticalModeState();
                    break;
                }
                if (this.altitudeArmedState !== VerticalNavModeState.NONE) {
                    this.altitudeArmedState = VerticalNavModeState.NONE;
                }
                if (this._navModeSelector.isAltitudeLocked) {
                    SimVar.SetSimVarValue("L:WT_CJ4_ALT_HOLD", "number", 0);
                }
                SimVar.SetSimVarValue("L:AP_FLCH_ACTIVE", "number", 0);
                SimVar.SetSimVarValue("L:AP_VS_ACTIVE", "number", 0);
                SimVar.SetSimVarValue("L:AP_SPD_ACTIVE", "number", 1);
                SimVar.SetSimVarValue("L:AP_ALT_HOLD_ACTIVE", "number", 1);
                this.captureAltitude(this._priorVerticalModeState.altitude);
                break;
            case VerticalNavModeState.VS:
            case VerticalNavModeState.FLC:
            case VerticalNavModeState.PTCH:
            case VerticalNavModeState.TO:
            case VerticalNavModeState.GA:
            case VerticalNavModeState.PATH:
                if (this._navModeSelector.pressureAltitudeTarget !== undefined) {
                    this._navModeSelector.pressureAltitudeTarget = undefined;
                }
                if (this._navModeSelector.isAltitudeLocked) {
                    SimVar.SetSimVarValue("L:WT_CJ4_ALT_HOLD", "number", 0);
                }
                if (this._altInterceptValues !== false) {
                    this._altInterceptValues = false;
                }
                //const interceptMargin = Math.abs(this.verticalSpeed) / 100;
                //const interceptMargin = 1.2 * ((Math.abs(this.verticalSpeed) / 2) * ((Math.abs(this.verticalSpeed) / 100)/60));
                //const temp = 60 * SimVar.GetSimVarValue("VELOCITY WORLD Y", "feet per second");
                const interceptMargin = this.captureDistance();
                if (crossed || (vnavSegment && current === target)) {
                    this.storePriorVerticalModeState(this.verticalMode, target);
                    this.verticalMode = VerticalNavModeState.ALTSCAP;
                    this.captureAltitude(target);
                    break;
                }
                const altCaptureArmed = this.altCapArm(isClimb);
                if (altCaptureArmed) {
                    switch (altCaptureArmed.mode) {
                        case AltitudeState.SELECTED:
                            if (this.altitudeArmedState !== VerticalNavModeState.ALTS) {
                                this.altitudeArmedState = VerticalNavModeState.ALTS;
                            }
                            if (isClimb && Math.abs(altCaptureArmed.altitude - this.indicatedAltitude) < interceptMargin) {
                                this.storePriorVerticalModeState(this.verticalMode, altCaptureArmed.altitude);
                                this.verticalMode = VerticalNavModeState.ALTSCAP;
                            } else if (!isClimb && Math.abs(this.indicatedAltitude - altCaptureArmed.altitude) < interceptMargin) {
                                this.storePriorVerticalModeState(this.verticalMode, altCaptureArmed.altitude);
                                this.verticalMode = VerticalNavModeState.ALTSCAP;
                            }
                            break;
                        case AltitudeState.MANAGED:
                            if (this.altitudeArmedState !== VerticalNavModeState.ALTV) {
                                this.altitudeArmedState = VerticalNavModeState.ALTV;
                            }
                            if (isClimb && Math.abs(altCaptureArmed.altitude - this.indicatedAltitude) < interceptMargin) {
                                this.storePriorVerticalModeState(this.verticalMode, altCaptureArmed.altitude);
                                this.verticalMode = VerticalNavModeState.ALTVCAP;
                            } else if (!isClimb && Math.abs(this.indicatedAltitude - altCaptureArmed.altitude) < interceptMargin) {
                                this.storePriorVerticalModeState(this.verticalMode, altCaptureArmed.altitude);
                                this.verticalMode = VerticalNavModeState.ALTVCAP;
                            }
                            break;
                    }
                } else {
                    this.altitudeArmedState = VerticalNavModeState.NONE;
                }
                break;
            case VerticalNavModeState.GS:
            case VerticalNavModeState.GP:
                this.altitudeArmedState = VerticalNavModeState.NONE;
                break;
        }
    }

    /////////////////////////////////////////////////////

    cancelConstraint() {
        //method to reset after adhereing to a constraint when no more constraints exist
        this._vnavAltSlot = 1;
        this._navModeSelector.queueEvent(NavModeEvent.VNAV_REQUEST_SLOT_1);
        this._obeyingConstraint = false;
    }

    vnavAltSlotRequest() {
        const altSlot = this._navModeSelector.currentAltSlotIndex;
        if (this._vnavAltSlot == 1 && altSlot == 2) {
            this._navModeSelector.queueEvent(NavModeEvent.VNAV_REQUEST_SLOT_1);
        } else if (this._vnavAltSlot == 2 && altSlot == 1) {
            this._navModeSelector.queueEvent(NavModeEvent.VNAV_REQUEST_SLOT_2);
        }
    }

    recalculate() {
        this._pathArm = false;
        this._pathArmAbove = false;
        this._pathActive = false;
        this._pathActivate = false;
        this.vnavAltSlotRequest();
        return;
    }

    buildConstraintText(waypoint) {
        let constraintText = undefined;
        switch (waypoint.legAltitudeDescription) {
            case 1:
                constraintText = Math.floor(waypoint.legAltitude1).toFixed(0);
                break;
            case 2:
                constraintText = Math.floor(waypoint.legAltitude1).toFixed(0) + "A";
                break;
            case 3:
                constraintText = Math.floor(waypoint.legAltitude1).toFixed(0) + "B";
                break;
            case 4:
                constraintText = Math.floor(waypoint.legAltitude2).toFixed(0) + "A" + Math.floor(waypoint.legAltitude1).toFixed(0) + "B";
                break;
        }
        return constraintText;
    }

    fmsTextValues() {
        //Datastore for VNAV Window in FMS TEXT
        let vnavWindowData = {};
        const vnavstate = this.checkVnavState();
        let vnavDirectTo = (vnavstate == VnavState.DIRECT) ? true : false;
        let constraintIndex = undefined;
        let isClimb = false;
        if (vnavstate == VnavState.PATH || vnavstate == VnavState.DIRECT) {
            const distanceToTod = this.distanceToTod;
            if (this._vnav._activeConstraint.index === undefined && distanceToTod > 0) {
                for (let i = this._vnav._firstPossibleDescentIndex; i < this._vnav.allWaypoints.length; i++) {
                    if (this._vnav._verticalFlightPlan[i].hasConstraint) {
                        constraintIndex = this._vnav._verticalFlightPlan[i].indexInFlightPlan;
                        break;
                    }
                }
            } else {
                constraintIndex = this._vnav._activeConstraint.index;
                isClimb = this._vnav._activeConstraint.isClimb;
            }

            vnavWindowData = {
                toddistance: distanceToTod,
                fpa: this.path.fpa,
                descentrate: this.donut,
                constraintreal: constraintIndex ? this._vnav.allWaypoints[constraintIndex].ident : "",
                constraintrealaltitude: constraintIndex ? this.buildConstraintText(this._vnav.allWaypoints[constraintIndex]) : "",
                fptaDistance: constraintIndex ? this._vnav.allWaypoints[constraintIndex].cumulativeDistanceInFP - this._vnav._currentDistanceInFP : "",
                isdirect: vnavDirectTo,
                isclimb: isClimb
            };
        } else if (this._vnav._currentFlightSegment.type === SegmentType.Departure && this._vnav._activeConstraint && this._vnav._activeConstraint.index) {
            constraintIndex = this._vnav._activeConstraint.index;
            isClimb = true;
            vnavWindowData = {
                toddistance: undefined,
                fpa: 0,
                descentrate: 0,
                constraintreal: constraintIndex ? this._vnav.allWaypoints[constraintIndex].ident : "",
                constraintrealaltitude: constraintIndex ? this.buildConstraintText(this._vnav.allWaypoints[constraintIndex]) : "",
                fptaDistance: constraintIndex ? this._vnav.allWaypoints[constraintIndex].cumulativeDistanceInFP - this._vnav._currentDistanceInFP : "",
                isdirect: false,
                isclimb: isClimb
            };
        }
        localStorage.setItem("VNAVWINDOWDATA", JSON.stringify(vnavWindowData));
    }
}

class VnavPathStatus {
}

VnavPathStatus.NONE = 'NONE';
VnavPathStatus.PATH_EXISTS = 'PATH_EXISTS';
VnavPathStatus.PATH_CAN_ARM = 'PATH_CAN_ARM';
VnavPathStatus.PATH_ARMED = 'PATH_ARMED';
VnavPathStatus.PATH_ACTIVE = 'PATH_ACTIVE';

class PathInterceptStatus {
}

PathInterceptStatus.NONE = 'NONE';
PathInterceptStatus.INTERCEPTING = 'INTERCEPTING';
PathInterceptStatus.INTERCEPTED = 'INTERCEPTED';
PathInterceptStatus.LEVELING = 'LEVELING';
PathInterceptStatus.CONTINUOUS = 'CONTINUOUS';
PathInterceptStatus.LEVELED = 'LEVELED';

class GlidepathStatus {
}

GlidepathStatus.NONE = 'NONE';
GlidepathStatus.GP_CAN_ARM = 'GP_CAN_ARM';
GlidepathStatus.GP_ARMED = 'GP_ARMED';
GlidepathStatus.GP_ACTIVE = 'GP_ACTIVE';

class GlideslopeStatus {
}

GlideslopeStatus.NONE = 'NONE';
GlideslopeStatus.GS_CAN_ARM = 'GS_CAN_ARM';
GlideslopeStatus.GS_ARMED = 'GS_ARMED';
GlideslopeStatus.GS_CAPTURE = 'GS_CAPTURE';
GlideslopeStatus.GS_ACTIVE = 'GS_ACTIVE';
GlideslopeStatus.GS_LOST = 'GS_LOST';

class SimAltitudeSlot {
}

SimAltitudeSlot.SELECTED = 1;
SimAltitudeSlot.MANAGED = 2;
SimAltitudeSlot.LOCK = 3;

class ConstraintStatus {
}

ConstraintStatus.NONE = 'NONE';
ConstraintStatus.OBSERVING_CLIMB = 'OBSERVING_CLIMB';
ConstraintStatus.OBSERVING_DESCENT = 'OBSERVING_DESCENT';
ConstraintStatus.LEVEL_CLIMB = 'LEVEL_CLIMB';
ConstraintStatus.LEVEL_DESCENT = 'LEVEL_DESCENT';
ConstraintStatus.PASSED = 'PASSED';

class AltitudeCaptureStatus {
}

AltitudeCaptureStatus.CAPTURING_CLIMB = 'CAPTURING_CLIMB';
AltitudeCaptureStatus.CAPTURING_DESCENT = 'CAPTURING_DESCENT';
AltitudeCaptureStatus.CAPTURED = 'CAPTURED';
AltitudeCaptureStatus.LEVEL = 'LEVEL';
AltitudeCaptureStatus.WATCHING = 'WATCHING';