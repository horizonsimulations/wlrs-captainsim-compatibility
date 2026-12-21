class B777_FMC_ProgPage {
    static ShowPage1(fmc) {
        fmc.clearDisplay();
        B777_FMC_ProgPage._timer = 0;
        fmc.pageUpdate = () => {
            B777_FMC_ProgPage._timer++;
            if (B777_FMC_ProgPage._timer >= 15) {
                B777_FMC_ProgPage.ShowPage1(fmc);
            }
        };
        let progressTitle = SimVar.GetSimVarValue("ATC FLIGHT NUMBER", "string") + " PROGRESS";
        let planeCoordinates = new LatLong(SimVar.GetSimVarValue("PLANE LATITUDE", "degree latitude"), SimVar.GetSimVarValue("PLANE LONGITUDE", "degree longitude"));
        let speed = Simplane.getGroundSpeed();
        let currentTime = SimVar.GetGlobalVarValue("ZULU TIME", "seconds");
        let currentFuel = SimVar.GetSimVarValue("FUEL TOTAL QUANTITY", "gallons") * SimVar.GetSimVarValue("FUEL WEIGHT PER GALLON", "pounds") / 1000;
        const currentFuelFlow = fmc.getEngineFuelFlowKlbPerHour();
        const estimateFuel = distance => Number.isFinite(currentFuelFlow) && Number.isFinite(currentFuel)
            ? fmc.computeFuelLeft(distance, speed, currentFuel, currentFuelFlow)
            : NaN;
        let machMode = Simplane.getAutoPilotMachModeActive();
        let waypointActiveCell = "";
        let waypointActiveDistanceCell = "";
        let waypointActiveFuelCell = "";
        let waypointActive = fmc.flightPlanManager.getActiveWaypoint();
        let waypointActiveDistance = NaN;
        if (waypointActive) {
            waypointActiveCell = waypointActive.ident;
            waypointActiveDistance = Avionics.Utils.computeGreatCircleDistance(planeCoordinates, waypointActive.infos.coordinates);
            if (isFinite(waypointActiveDistance)) {
                for (let i = 0; i < 4 - waypointActiveDistance.toFixed(0).length; i++) {
                    waypointActiveDistanceCell += "&nbsp";
                }
                waypointActiveDistanceCell += waypointActiveDistance.toFixed(0) + " ";
                let eta = fmc.computeETA(waypointActiveDistance, speed, currentTime);
                if (isFinite(eta)) {
                    let etaHours = Math.floor(eta / 3600);
                    let etaMinutes = Math.floor((eta - etaHours * 3600) / 60);
                    waypointActiveDistanceCell += etaHours.toFixed(0).padStart(2, "0") + etaMinutes.toFixed(0).padStart(2, "0") + "z";
                }
                else {
                    waypointActiveDistanceCell += "&nbsp&nbsp&nbsp&nbsp&nbsp";
                }
                let fuelLeft = estimateFuel(waypointActiveDistance);
                let units = fmc.useLbs;
                if (isFinite(fuelLeft)) {
                    if (!units) {
                        waypointActiveFuelCell = (fuelLeft / 2.204623).toFixed(1);
                    }
                    else {
                        waypointActiveFuelCell = fuelLeft.toFixed(1);
                    }
                }
            }
        }
        let waypointActiveNextCell = "";
        let waypointActiveNext;
        let waypointActiveNextDistanceCell = "";
        let waypointActiveNextFuelCell = "";
        let waypointActiveNextDistance = NaN;
        if (fmc.flightPlanManager.getActiveWaypointIndex() != -1) {
            waypointActiveNext = fmc.flightPlanManager.getNextActiveWaypoint();
            if (waypointActiveNext) {
                waypointActiveNextCell = waypointActiveNext.ident;
                if (waypointActive && isFinite(waypointActiveDistance)) {
                    let d = Avionics.Utils.computeGreatCircleDistance(waypointActive.infos.coordinates, waypointActiveNext.infos.coordinates);
                    if (isFinite(d)) {
                        waypointActiveNextDistance = d + waypointActiveDistance;
                        for (let i = 0; i < 4 - waypointActiveNextDistance.toFixed(0).length; i++) {
                            waypointActiveNextDistanceCell += "&nbsp";
                        }
                        waypointActiveNextDistanceCell += waypointActiveNextDistance.toFixed(0) + " ";
                        let eta = fmc.computeETA(waypointActiveNextDistance, speed, currentTime);
                        if (isFinite(eta)) {
                            let etaHours = Math.floor(eta / 3600);
                            let etaMinutes = Math.floor((eta - etaHours * 3600) / 60);
                            waypointActiveNextDistanceCell += etaHours.toFixed(0).padStart(2, "0") + etaMinutes.toFixed(0).padStart(2, "0") + "z";
                        }
                        else {
                            waypointActiveNextDistanceCell += "&nbsp&nbsp&nbsp&nbsp&nbsp";
                        }
                        let fuelLeft = estimateFuel(waypointActiveNextDistance);
                        let units = fmc.useLbs;
                        if (isFinite(fuelLeft)) {
                            if (!units) {
                                waypointActiveNextFuelCell = (fuelLeft / 2.204623).toFixed(1);
                            }
                            else {
                                waypointActiveNextFuelCell = fuelLeft.toFixed(1);
                            }
                        }
                    }
                }
            }
        }
        let destinationCell = "";
        let destination = fmc.flightPlanManager.getDestination();
        let destinationDistanceCell = "";
        let destinationFuelCell = "";
        let destinationDistance = NaN;
        if (destination) {
            let destinationIdent = destination.ident;
            let approachWaypoints = fmc.flightPlanManager.getApproachWaypoints();
            if (approachWaypoints.length > 0) {
                for (let i = 0; i < approachWaypoints.length; i++) {
                    if (approachWaypoints[i].ident.substring(0, 2) == 'RW') {
                        destination = approachWaypoints[i];
                        break;
                    }
                }
            }
            destinationCell = destinationIdent;
            destinationDistance = destination.cumulativeDistanceInFP;
            if (waypointActive) {
                destinationDistance -= waypointActive.cumulativeDistanceInFP;
                destinationDistance += fmc.flightPlanManager.getDistanceToActiveWaypoint();
                if (isFinite(destinationDistance)) {
                    for (let i = 0; i < 4 - destinationDistance.toFixed(0).length; i++) {
                        destinationDistanceCell += "&nbsp";
                    }
                    destinationDistanceCell += destinationDistance.toFixed(0) + " ";
                    let eta = fmc.computeETA(destinationDistance, speed, currentTime);
                    if (isFinite(eta)) {
                        let etaHours = Math.floor(eta / 3600);
                        let etaMinutes = Math.floor((eta - etaHours * 3600) / 60);
                        destinationDistanceCell += etaHours.toFixed(0).padStart(2, "0") + etaMinutes.toFixed(0).padStart(2, "0") + "z";
                    }
                    else {
                        destinationDistanceCell += "&nbsp&nbsp&nbsp&nbsp&nbsp";
                    }
                    let fuelLeft = estimateFuel(destinationDistance);
                    let units = fmc.useLbs;
                    if (isFinite(fuelLeft)) {
                        if (!units) {
                            destinationFuelCell = (fuelLeft / 2.204623).toFixed(1);
                        }
                        else {
                            destinationFuelCell = fuelLeft.toFixed(1);
                        }
                    }
                }
            }
        }
        //Gets current command speed/mach from FMC    
        let crzSpeedCell = "";
        if (machMode) {
            let crzMachNo = Simplane.getAutoPilotMachHoldValue().toFixed(3);
            var radixPos = crzMachNo.indexOf('.');
            crzSpeedCell = crzMachNo.slice(radixPos);
        } 
        else {
            crzSpeedCell = Simplane.getAutoPilotAirspeedHoldValue().toFixed(0);
        }
        let todTimeCell = "";
        let todDistanceCell = "";
        let toToDText = "";
        const distanceToTOD = SimVar.GetSimVarValue("L:WT_CJ4_TOD_REMAINING", "number");
        if (distanceToTOD > 0.1) {
            if (isFinite(distanceToTOD) && distanceToTOD < 201) {
                toToDText = "TO T/D";
                if (distanceToTOD < 0.5) {
                    todDistanceCell = "NOW";
                } else {
                    todDistanceCell = distanceToTOD.toFixed(0)  + "NM";
                    todTimeCell = "&nbsp&nbsp&nbsp&nbsp&nbsp&nbsp&nbsp";
                    const eta = fmc.computeETA(distanceToTOD, speed, currentTime);
                    if (isFinite(eta)) {
                        let etaHours = Math.floor(eta / 3600);
                        let etaMinutes = Math.floor((eta - etaHours * 3600) / 60);
                        todTimeCell += etaHours.toFixed(0).padStart(2, '0') + etaMinutes.toFixed(0).padStart(2, '0') + "z&nbsp/";
                    }
                }   
            }
        }
        fmc.setTemplate([
            [progressTitle],
            ["\xa0TO", "FUEL", "DTG\xa0\xa0ETA"],
            [waypointActiveCell + "[color]magenta", waypointActiveFuelCell, waypointActiveDistanceCell],
            ["\xa0NEXT", "", ""],
            [waypointActiveNextCell, waypointActiveNextFuelCell, waypointActiveNextDistanceCell],
            ["\xa0DEST"],
            [destinationCell, destinationFuelCell, destinationDistanceCell],
            ["\xa0SEL SPD", toToDText, ""],
            [crzSpeedCell + "[color]magenta", todDistanceCell, todTimeCell],
            ["", "", ""],
            ["", "", ""],
            ["__FMCSEPARATOR"],
            ["<POS REPORT", "POS REF>"]
        ]);
    }
}
B777_FMC_ProgPage._timer = 0;