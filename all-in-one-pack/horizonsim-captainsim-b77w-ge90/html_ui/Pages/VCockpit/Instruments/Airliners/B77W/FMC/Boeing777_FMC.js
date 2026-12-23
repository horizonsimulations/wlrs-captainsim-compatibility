class Boeing_FMC extends FMCMainDisplay {
    constructor() {
        super(...arguments);
        this._forceNextAltitudeUpdate = false;
        this._lastTargetAirspeed = 200;
        this._isLNAVActive = false;
        this._pendingLNAVActivation = false;
        this._isVNAVActive = false;
        this._pendingVNAVActivation = false;
        this._isFLCHActive = false;
        this._pendingFLCHActivation = false;
        this._isSPDActive = false;
        this._pendingSPDActivation = false;
        this._isSpeedInterventionActive = false;
        this._isHeadingHoldActive = false;
        this._headingHoldValue = 0;
        this._pendingHeadingSelActivation = false;
        this._isVSpeedActive = false;
        this._isAltitudeHoldActive = false;
        this._altitudeHoldValue = 0;
        this._onAltitudeHoldDeactivate = EmptyCallback.Void;
        this._isRouteActivated = false;
        this._isStepClimbing = false;
        this.togaPushedForTO = false;
    }
    Init() {
        super.Init();
        this.maxCruiseFL = 413;
        this.cruiseFlightLevel = NaN;
        this.onExec = () => {
            if (this.onExecPage) {
                console.log("if this.onExecPage");
                this.onExecPage();
            }
            else {
                this._isRouteActivated = false;
                this._activatingDirectToExisting = false;
                this.fpHasChanged = false;
            }
        };
        this.onExecPage = undefined;
        this.onExecDefault = () => {
            if (this.getIsRouteActivated() && !this._activatingDirectTo) {
                this.insertTemporaryFlightPlan(() => {
                    this.copyAirwaySelections();
                    this._isRouteActivated = false;
                    this._activatingDirectToExisting = false;
                    this.fpHasChanged = false;
                    SimVar.SetSimVarValue("L:FMC_EXEC_ACTIVE", "number", 0);
                    if (this.refreshPageCallback) {
                        this.refreshPageCallback();
                    }
                });
            } else if (this.getIsRouteActivated() && this._activatingDirectTo) {
                const activeIndex = this.flightPlanManager.getActiveWaypointIndex();
                this.insertTemporaryFlightPlan(() => {
                    this.flightPlanManager.activateDirectToByIndex(activeIndex, () => {
                        this.synchronizeTemporaryAndActiveFlightPlanWaypoints();
                        this._isRouteActivated = false;
                        this._activatingDirectToExisting = false;
                        this._activatingDirectTo = false;
                        this.fpHasChanged = false;
                        SimVar.SetSimVarValue("L:FMC_EXEC_ACTIVE", "number", 0);
                        if (this.refreshPageCallback) {
                            this.refreshPageCallback();
                        }
                    });
                });
            } else {
                this.fpHasChanged = false;
                this._isRouteActivated = false;
                SimVar.SetSimVarValue("L:FMC_EXEC_ACTIVE", "number", 0);
                if (this.refreshPageCallback) {
                    this._activatingDirectTo = false;
                    this.fpHasChanged = false;
                    this.refreshPageCallback();
                }
            }
        };
        this.onDel = () => {
            if (this.inOut.length === 0) {
                this.inOut = "DELETE";
            }
        };
        this.onClr = () => {
            if (this.isDisplayingErrorMessage) {
                this.inOut = this.lastUserInput;
                this.isDisplayingErrorMessage = false;
            }
            else if (this.inOut.length > 0) {
                if (this.inOut === "DELETE") {
                    this.inOut = "";
                }
                else {
                    this.inOut = this.inOut.substr(0, this.inOut.length - 1);
                }
            }
        };
        let flapAngles = [0, 1, 5, 15, 20, 25, 30];
        let flapIndex = Simplane.getFlapsHandleIndex(true);
        if (flapIndex >= 1) {
            this._takeOffFlap = flapAngles[flapIndex];
        }
    }
    vnavDepartureHeight() {
        if (!Number.isFinite(this._takeoffBaro)) return Simplane.getAltitudeAboveGround();
        const height = Simplane.getAltitude() - this._takeoffBaro;
        return Number.isFinite(height) ? height : Simplane.getAltitudeAboveGround();
    }
    groundNavReady(vertical) {
        if (!Simplane.getIsGrounded()) return true;
        // Only the executed route may supply takeoff guidance. MOD is plan 1.
        const plan = this.flightPlanManager && this.flightPlanManager.getFlightPlan(0);
        if (!plan || !plan.originAirfield || !plan.destinationAirfield || plan.waypoints.length < 2) {
            this.showErrorMessage("NO ACTIVE ROUTE");
            return false;
        }
        if (vertical) {
            const weight = this.getWeight();
            if (!Number.isFinite(weight) || weight <= 0 || !(this.zeroFuelWeight > 0)) {
                this.showErrorMessage("PERF/VNAV UNAVAILABLE");
                return false;
            }
        }
        return true;
    }
    onEvent(_event) {
        super.onEvent(_event);
        console.log("B777_FMC_MainDisplay onEvent " + _event);
        if (_event.indexOf("AP_LNAV") != -1) {
            if (SimVar.GetSimVarValue("L:AP_LNAV_ARMED", "bool") || this.groundNavReady(false)) {
                this._navModeSelector.onNavChangedEvent('NAV_PRESSED');
            }
        }
        else if (_event.indexOf("AP_HEADING_HOLD") != -1) {
            this._navModeSelector.onNavChangedEvent('HDG_HOLD_PRESSED');
        }
        else if (_event.indexOf("AP_HEADING_SEL") != -1) {
            this._navModeSelector.onNavChangedEvent('HDG_PRESSED');
        }
        else if (_event.indexOf("AP_LOC_ARM") != -1) {
            const armed = SimVar.GetSimVarValue("L:AP_LOC_ARMED", "bool");
            if (armed === 0) {
                SimVar.SetSimVarValue("L:AP_LOC_ARMED", "bool", 1);
            }
            else if (armed === 1) {
                SimVar.SetSimVarValue("L:AP_LOC_ARMED", "bool", 0);
            }
            this._navModeSelector.onNavChangedEvent('LOC_PRESSED');
        }
        else if (_event.indexOf("AP_APP_ARM") != -1) {
            this.cancelPendingVNAV();
            const armed = SimVar.GetSimVarValue("L:AP_APP_ARMED", "bool");
            if (armed === 0) {
                SimVar.SetSimVarValue("L:AP_APP_ARMED", "bool", 1);
                // Support both APP-first and LOC-first: only send LOC_PRESSED when LOC is not already armed or captured.
                if (this._navModeSelector.currentLateralActiveState !== LateralNavModeState.APPR
                    && this._navModeSelector.currentLateralArmedState !== LateralNavModeState.APPR) {
                    this._navModeSelector.onNavChangedEvent('LOC_PRESSED');
                }
            }
            else if (armed === 1
            && this._navModeSelector.currentVerticalActiveState !== VerticalNavModeState.GP
            && this._navModeSelector.currentVerticalActiveState !== VerticalNavModeState.GS) {
                SimVar.SetSimVarValue("L:AP_APP_ARMED", "bool", 0);
            }
        }
        else if (_event.indexOf("AP_VNAV") != -1) {
            const altitude = this.vnavDepartureHeight();
            if (this._pendingVNAVActivation) {
                this.cancelPendingVNAV();
            }
            else if (Number.isFinite(altitude) && !this._navModeSelector.isVNAVOn) {
                if (altitude < 400 || Simplane.getIsGrounded()) {
                    if (!this.pendingVNAVBlocked() && this.groundNavReady(true)) {
                        this._pendingVNAVActivation = true;
                        SimVar.SetSimVarValue("L:AP_VNAV_ARMED", "number", 1);
                    }
                }
                else {
                    this._navModeSelector.onNavChangedEvent('VNAV_PRESSED');
                }
            }
        }
        else if (_event.indexOf("AP_FLCH") != -1) {
            if (Simplane.getIsGrounded()) return;
            this.cancelPendingVNAV();
            this._navModeSelector.onNavChangedEvent('FLC_PRESSED');
        }
        else if (_event.indexOf("AP_VSPEED") != -1) {
            this.cancelPendingVNAV();
            this._navModeSelector.onNavChangedEvent('VS_PRESSED');
            this._navModeSelector.activateSpeedMode();
        }
        else if (_event.indexOf("AP_FD_TOGGLE") != -1) {
            this._navModeSelector.onNavChangedEvent('FD_TOGGLE');
        }
        else if (_event.indexOf("AP_SPD") != -1) {
            const altitude = Simplane.getAltitudeAboveGround();
            if (altitude >= 400 || this.currentFlightPhase > FlightPhase.FLIGHT_PHASE_TAKEOFF) {
                if (this._navModeSelector.currentVerticalActiveState !== VerticalNavModeState.FLC 
                && this._navModeSelector.currentVerticalActiveState !== VerticalNavModeState.TO
                && this._navModeSelector.currentVerticalActiveState !== VerticalNavModeState.GA
                && !SimVar.GetSimVarValue("L:AP_VNAV_ACTIVE", "number")) {
                    this._navModeSelector.activateSpeedMode();
                }
            }
        }
        else if (_event.indexOf("AP_SPEED_INTERVENTION") != -1) {
            this.toggleSpeedIntervention();
        }
        else if (_event.indexOf("AP_ALT_INTERVENTION") != -1) {
            const mcpAlt = SimVar.GetSimVarValue("AUTOPILOT ALTITUDE LOCK VAR:3", "feet");
            const altitude = SimVar.GetSimVarValue("INDICATED ALTITUDE:1", "feet");
            if (this.getIsVNAVActive() && Number.isFinite(altitude) && Number.isFinite(mcpAlt) && mcpAlt >= 0 && mcpAlt <= 50000) {
                const phase = Simplane.getCurrentFlightPhase();
                const cruise = this.cruiseFlightLevel * 100;
                const climb = phase === FlightPhase.FLIGHT_PHASE_CLIMB;
                const descent = phase === FlightPhase.FLIGHT_PHASE_DESCENT || phase === FlightPhase.FLIGHT_PHASE_APPROACH;
                //Delete Constraints when pushed
                if ((climb && mcpAlt > altitude) || (descent && mcpAlt < altitude)) {
                    const removed = this.removeNextAltitudeConstraint(altitude, mcpAlt, climb);
                    if (!removed && climb && mcpAlt > cruise) {
                        this.cruiseFlightLevel = Math.floor(mcpAlt / 100);
                    }
                }
                else if (phase === FlightPhase.FLIGHT_PHASE_CRUISE) {
                    const tod = SimVar.GetSimVarValue("L:WT_CJ4_TOD_REMAINING", "number");
                    if (tod > 0 && tod <= 50 && mcpAlt < cruise && mcpAlt < altitude) {
                        this.currentFlightPhase = FlightPhase.FLIGHT_PHASE_DESCENT;
                        this._navModeSelector.isEarlyDescent = true;
                    }
                    else if (mcpAlt !== cruise) {
                        this._isStepClimbing = mcpAlt > cruise;
                        this.cruiseFlightLevel = Math.floor(mcpAlt / 100);
                    }
                }
                if (mcpAlt !== Math.round(altitude/100) * 100) {
                    this._navModeSelector.onNavChangedEvent('ALT_INT_PRESSED');
                }
            }      
        }
        else if (_event.indexOf("AP_ALT_HOLD") != -1) {
            this.cancelPendingVNAV();
            this._navModeSelector.onNavChangedEvent('ALT_HOLD_PRESSED');
        }
        else if (_event.indexOf("EXEC") != -1) {
            this.onExec();
        }
        else if (_event.indexOf("AT_DISCONNECT") != -1) {
            if (this._navModeSelector) this._navModeSelector.disconnectAutoThrottle();
        }
        else if (_event.indexOf("THROTTLE_TO_GA") != -1) {
            if (this._navModeSelector) this._navModeSelector.handleTogaChanged(true);
        }
    }
    removeNextAltitudeConstraint(altitude, mcpAlt, climb) {
        // Match WT_BaseVnav's active plan and the limiting side of an altitude window.
        const plan = this.flightPlanManager.getFlightPlan(0);
        if (!plan || !this._vnav || !Number.isInteger(plan.activeWaypointIndex) || plan.activeWaypointIndex < 0) return false;
        const legs = plan.waypoints;
        for (let i = plan.activeWaypointIndex; i < legs.length; i++) {
            const leg = legs[i];
            if (!leg || leg === plan.originAirfield || leg === plan.destinationAirfield) continue;
            if (leg.isRunway) {
                if (climb) continue;
                break;
            }
            const segment = plan.findSegmentByWaypointIndex(i);
            if (!segment || segment.type === SegmentType.Missed) break;
            if (climb && (segment.type === SegmentType.Arrival || segment.type === SegmentType.Approach)) break;
            if (!climb && segment.type === SegmentType.Departure) continue;

            const limits = this._vnav.parseConstraints(leg);
            if (!limits.hasConstraint || (climb ? leg.legAltitudeDescription === 2 : leg.legAltitudeDescription === 3)) continue;
            const limit = climb ? limits.upperConstraint : limits.lowerConstraint;
            if (!Number.isFinite(limit)) continue;
            if (climb ? (limit < altitude || limit > mcpAlt) : (limit > altitude || limit < mcpAlt)) continue;

            leg.legAltitudeDescription = -1;
            if (this._currentVerticalAutopilot) {
                this._currentVerticalAutopilot._constraintStatus = ConstraintStatus.PASSED;
            }
            this.flightPlanManager._updateFlightPlanVersion();
            return true;
        }
        return false;
    }
    setThrottleMode(_mode) {
        if (this.getIsSPDActive() && this.aircraftType == Aircraft.AS01B)
            Coherent.call("GENERAL_ENG_THROTTLE_MANAGED_MODE_SET", ThrottleMode.AUTO);
        else
            Coherent.call("GENERAL_ENG_THROTTLE_MANAGED_MODE_SET", _mode);
    }
    cancelPendingVNAV() {
        if (!this._pendingVNAVActivation) return;
        this._pendingVNAVActivation = false;
        SimVar.SetSimVarValue("L:AP_VNAV_ARMED", "number", 0);
    }
    pendingVNAVBlocked() {
        const mode = this._navModeSelector.currentVerticalActiveState;
        return SimVar.GetSimVarValue("L:AP_APP_ARMED", "bool") ||
            mode === VerticalNavModeState.GS || mode === VerticalNavModeState.GP || mode === VerticalNavModeState.GA;
    }
    getIsVNAVArmed() {
        return this._pendingVNAVActivation;
    }
    getIsVNAVActive() {
        return SimVar.GetSimVarValue("L:WT_CJ4_VNAV_ON", "bool");
    }
    getIsSPDActive() {
        return this._isSPDActive;
    }
    getIsSpeedInterventionActive() {
        return SimVar.GetSimVarValue("L:AP_SPEED_INTERVENTION_ACTIVE", "boolean");
    }
    toggleSpeedIntervention() {
        if (this.getIsSpeedInterventionActive()) {
            this.deactivateSpeedIntervention();
        }
        else {
            this.activateSpeedIntervention();
        }
    }
    activateSpeedIntervention() {
        if (!this.getIsVNAVActive()) {
            return;
        }
        this._isSpeedInterventionActive = true;
        if (Simplane.getAutoPilotMachModeActive()) {
            let currentMach = Simplane.getAutoPilotMachHoldValue();
            Coherent.call("AP_MACH_VAR_SET", 1, currentMach);
        }
        else {
            let currentSpeed = Simplane.getAutoPilotAirspeedHoldValue();
            Coherent.call("AP_SPD_VAR_SET", 1, currentSpeed);
        }
        SimVar.SetSimVarValue("L:AP_SPEED_INTERVENTION_ACTIVE", "number", 1);
        SimVar.SetSimVarValue("K:SPEED_SLOT_INDEX_SET", "number", 1);
    }
    deactivateSpeedIntervention() {
        this._isSpeedInterventionActive = false;
        SimVar.SetSimVarValue("L:AP_SPEED_INTERVENTION_ACTIVE", "number", 0);
        if (this.getIsVNAVActive()) {
            SimVar.SetSimVarValue("K:SPEED_SLOT_INDEX_SET", "number", 2);
            SimVar.SetSimVarValue("L:B777_VNAV_CLB_MODE", "Enum", 0);
            SimVar.SetSimVarValue("L:B777_VNAV_CRZ_MODE", "Enum", 0);
            SimVar.SetSimVarValue("L:B777_VNAV_DES_MODE", "Enum", 0);
        }
    }
    getIsHeadingHoldActive() {
        return !!this._navModeSelector && this._navModeSelector.currentLateralActiveState === LateralNavModeState.HDGHOLD;
    }
    toggleHeadingHold() {
        if (this.getIsHeadingHoldActive()) {
            let altitude = Simplane.getAltitudeAboveGround();
            if (altitude < 50) {
                this.deactivateHeadingHold();
            }
            else {
                this.activateHeadingHold();
            }
        }
        else {
            this.activateHeadingHold();
        }
    }
    activateHeadingHold() {
        if (this._navModeSelector) this._navModeSelector.onNavChangedEvent('HDG_HOLD_PRESSED');
    }
    deactivateHeadingHold() {
        if (this.getIsHeadingHoldActive()) this._navModeSelector.onNavChangedEvent('HDG_PRESSED');
    }
    activateAltitudeSel() {
        let displayedAltitude = Simplane.getAutoPilotDisplayedAltitudeLockValue();
        this.cruiseFlightLevel = Math.floor(displayedAltitude / 100);
    }
    getThrustTakeOffLimit() {
        return 121;
    }
    getThrustClimbLimit() {
        return 106;
    }
    getTakeOffManagedSpeed() {
        if (Number.isFinite(this.v2Speed) && this.v2Speed > 0) {
            return this.v2Speed + 25;
        }
        let takeoffSpeed = Simplane.getAutoPilotAirspeedHoldValue();
        return takeoffSpeed;
    }
    getIsRouteActivated() {
        return this._isRouteActivated;
    }
    activateRoute(directTo = false, callback = EmptyCallback.Void) {
        if (directTo) {
            this._activatingDirectTo = true;
        }
        this._isRouteActivated = true;
        this.fpHasChanged = true;
        SimVar.SetSimVarValue("L:FMC_EXEC_ACTIVE", "number", 1);
        callback();
    }
    setBoeingDirectTo(directToWaypointIdent, directToWaypointIndex, callback = EmptyCallback.Boolean) {
        let waypoints = this.flightPlanManager.getWaypoints();
        let waypointIndex = waypoints.findIndex(w => { return w.ident === directToWaypointIdent; });
        if (waypointIndex === -1) {
            waypoints = this.flightPlanManager.getApproachWaypoints();
            if (waypoints) {
                let waypoint = waypoints.find(w => { return w.ident === directToWaypointIdent; });
                if (waypoint) {
                    return this.flightPlanManager.activateDirectTo(waypoint.icao, () => {
                        return callback(true);
                    });
                }
            }
        }
        if (waypointIndex > -1) {
            this.setDepartureIndex(-1, () => {
                let i = directToWaypointIndex;
                let removeWaypointMethod = () => {
                    if (i < waypointIndex) {
                        console.log("Remove Waypoint " + this.flightPlanManager.getWaypoints()[directToWaypointIndex].ident);
                        this.flightPlanManager.removeWaypoint(directToWaypointIndex, false, () => {
                            i++;
                            removeWaypointMethod();
                        });
                    }
                    else {
                        callback(true);
                    }
                };
                removeWaypointMethod();
            });
        }
        else {
            callback(false);
        }
    }
    // Copy airway selections from temporary to active flightplan
    copyAirwaySelections() {
        const temporaryFPWaypoints = this.flightPlanManager.getWaypoints(1);
        const activeFPWaypoints = this.flightPlanManager.getWaypoints(0);
        for (let i = 0; i < activeFPWaypoints.length; i++) {
            if (activeFPWaypoints[i].infos && temporaryFPWaypoints[i] && activeFPWaypoints[i].icao === temporaryFPWaypoints[i].icao && temporaryFPWaypoints[i].infos) {
                activeFPWaypoints[i].infos.airwayIn = temporaryFPWaypoints[i].infos.airwayIn;
                activeFPWaypoints[i].infos.airwayOut = temporaryFPWaypoints[i].infos.airwayOut;
            }
        }
    }
    //function added to set departure enroute transition index
    setDepartureEnrouteTransitionIndex(departureEnrouteTransitionIndex, callback = EmptyCallback.Boolean) {
        this.ensureCurrentFlightPlanIsTemporary(() => {
            this.flightPlanManager.setDepartureEnRouteTransitionIndex(departureEnrouteTransitionIndex, () => {
                callback(true);
            });
        });
    }
    //function added to set arrival runway transition index
    setArrivalRunwayTransitionIndex(arrivalRunwayTransitionIndex, callback = EmptyCallback.Boolean) {
        this.ensureCurrentFlightPlanIsTemporary(() => {
            this.flightPlanManager.setArrivalRunwayIndex(arrivalRunwayTransitionIndex, () => {
                callback(true);
            });
        });
    }
    //function added to set arrival and runway transition
    setArrivalAndRunwayIndex(arrivalIndex, enrouteTransitionIndex, callback = EmptyCallback.Boolean) {
        this.ensureCurrentFlightPlanIsTemporary(() => {
            let landingRunway = this.vfrLandingRunway;
            if (landingRunway === undefined) {
                landingRunway = this.flightPlanManager.getApproachRunway();
            }
            this.flightPlanManager.setArrivalProcIndex(arrivalIndex, () => {
                this.flightPlanManager.setArrivalEnRouteTransitionIndex(enrouteTransitionIndex, () => {
                    if (landingRunway) {
                        const arrival = this.flightPlanManager.getArrival();
                        const arrivalRunwayIndex = arrival.runwayTransitions.findIndex(t => {
                            return t.name.indexOf(landingRunway.designation) != -1;
                        });
                        if (arrivalRunwayIndex >= -1) {
                            return this.flightPlanManager.setArrivalRunwayIndex(arrivalRunwayIndex, () => {
                                return callback(true);
                            });
                        }
                    }
                    return callback(true);
                });
            });
        });
    }
}
//# sourceMappingURL=Boeing_FMC.js.map