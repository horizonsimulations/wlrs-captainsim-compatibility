const msgSep = "---------------------------[color]white";
const srcMap = {
    FAA: "faa",
    IVAO: "ivao",
    MSFS: "ms",
    NOAA: "aviationweather",
    PILOTEDGE: "pilotedge",
    VATSIM: "vatsim",
};

function wordWrapToStringList(text, maxLength) {
    const result = [];
    let line = [];
    let length = 0;
    text.split(" ").forEach(function (word) {
        if (length + word.length >= maxLength) {
            result.push(line.join(" "));
            line = [];
            length = 0;
        }
        length += word.length + 1;
        line.push(word);
    });
    if (line.length > 0) {
        result.push(line.join(" "));
    }
    return result;
}

function fetchTimeValue() {
    let timeValue = SimVar.GetGlobalVarValue("ZULU TIME", "seconds");
    if (timeValue) {
        const seconds = Number.parseInt(timeValue);
        const displayTime = Utils.SecondsToDisplayTime(seconds, true, true, false);
        timeValue = displayTime.toString();
        timeValue = timeValue.replace(":", "");
        return timeValue.substring(0, 4);
    }
    return null;
}

const getMETAR = async (icaos, lines, store, updateView) => {
    const storedMetarSrc = WTDataStore.get("OPTIONS_METAR_SRC", "MSFS");
    for (const icao of icaos) {
        if (icao !== "") {
            await NXApi.getMetar(icao, srcMap[storedMetarSrc])
                .then((data) => {
                    lines.push(`METAR ${icao}`);
                    const newLines = wordWrapToStringList(data.metar, 25);
                    newLines.forEach((l) => lines.push(l.concat("")));
                    lines.push("");
                    lines.push(msgSep);
                    lines.push("");
                })
                .catch(() => {
                    lines.push(`${icao}`);
                    lines.push("STATION NOT AVAILABLE[color]yellow");
                    lines.push(msgSep);
                });
        }
    }
};

const getTAF = async (icaos, lines, store, updateView) => {
    const storedTafSrc = WTDataStore.get("OPTIONS_TAF_SRC", "NOAA");
    for (const icao of icaos) {
        if (icao !== "") {
            await NXApi.getTaf(icao, srcMap[storedTafSrc])
                .then((data) => {
                    lines.push(`TAF ${icao}`);
                    const newLines = wordWrapToStringList(data.taf, 25);
                    newLines.forEach((l) => lines.push(l.concat("")));
                    lines.push("");
                    lines.push(msgSep);
                    lines.push("");
                })
                .catch(() => {
                    lines.push(`TAF ${icao}`);
                    lines.push("STATION NOT AVAILABLE[color]yellow");
                    lines.push(msgSep);
                });
        }
    }
};

const getATIS = async (icao, lines, type, store, updateView) => {
    const storedAtisSrc = WTDataStore.get("OPTIONS_ATIS_SRC", "FAA");
    if (icao !== "") {
        await NXApi.getAtis(icao, srcMap[storedAtisSrc])
            .then((data) => {
                let atisData;
                switch (type) {
                    case 0:
                        if ("arr" in data) {
                            atisData = data.arr;
                        } else {
                            atisData = data.combined;
                        }
                        break;
                    case 1:
                        if ("dep" in data) {
                            atisData = data.dep;
                        } else {
                            atisData = data.combined;
                        }
                        break;
                    default:
                        atisData = data.combined;
                }
                lines.push(`ATIS ${icao}[color]white`);
                const newLines = wordWrapToStringList(atisData, 25);
                newLines.forEach((l) => lines.push(l.concat("")));
                lines.push("");
                lines.push(msgSep);
                lines.push("");
            })
            .catch(() => {
                lines.push(`ATIS ${icao}[color]white`);
                lines.push("D-ATIS NOT AVAILABLE[color]yellow");
                lines.push(msgSep);
            });
    }
};

/*
    GETS SIMBIREF OFP AND SAVES DATA TO FMC MEMORY
*/
const getSimBriefPlan = async (fmc, store, updateView) => {
    const userid = String(WTDataStore.get("OPTIONS_SIMBRIEF_ID", "") || "").trim();
    const username = String(WTDataStore.get("OPTIONS_SIMBRIEF_USER", "") || "").trim();
    const account = username ? "USER:" + username : "ID:" + userid;
    if (fmc._ofpRequest && fmc._ofpRequest.account === account) return fmc._ofpRequest.promise;
    const request = { account };
    fmc._ofpRequest = request;
    fmc._ofpStatus = "CHECKING";
    fmc.simbrief.rteUplinkReady = false;
    fmc.simbrief.perfUplinkReady = false;

    const handleData = (data) => {
        if (request !== fmc._ofpRequest) return;
        if (!data || !data.origin || !data.destination || !data.origin.icao_code || !data.destination.icao_code ||
            !data.general || !data.aircraft || !data.params || !data.fuel || !data.weights || !data.times) {
            throw new Error("NO OFP");
        }
        const plan = {};
        // SimBrief json=v2 returns the fixes directly. Older OFPs wrap them in navlog.fix.
        const fixes = Array.isArray(data.navlog) ? data.navlog : data.navlog && data.navlog.fix;
        const alternate = Array.isArray(data.alternate) ? data.alternate[0] : data.alternate;
        plan["aircraftICAO"] = data.aircraft.icaocode;
        plan["aircraftBaseType"] = data.aircraft.base_type;
        plan["units"] = data.params.units;
        plan["route"] = String(data.general.route || "");
        plan["cruiseAltitude"] = String(data.general.initial_altitude || "");
        plan["originIcao"] = data.origin.icao_code;
        plan["destinationIcao"] = data.destination.icao_code;
        plan["originPlanRwy"] = data.origin.plan_rwy;
        plan["destinationPlanRwy"] = data.destination.plan_rwy;
        plan["blockFuel"] = data.fuel.plan_ramp;
        plan["estZfw"] = data.weights.est_zfw;
        plan["costIndex"] = data.general.costindex == null ? "" : String(data.general.costindex);
        plan["navlog"] = fixes ? [].concat(fixes).filter(fix => fix && fix.ident) : [];
        plan["icao_airline"] = typeof data.general.icao_airline === 'string' ? data.general.icao_airline : "";
        plan["flight_number"] = data.general.flight_number;
        plan["alternateIcao"] = (alternate || {}).icao_code; // under work, this can be multiple alternates
        plan["alternatePlanRwy"] = (alternate || {}).plan_rwy;
        plan["avgTropopause"] = data.general.avg_tropopause;
        /* TIMES */
        plan["ete"] = data.times.est_time_enroute;
        plan["blockTime"] = data.times.est_block;
        plan["outTime"] = data.times.est_out;
        plan["onTime"] = data.times.est_on;
        plan["inTime"] = data.times.est_in;
        plan["offTime"] = data.times.est_off;
        /* FUEL */
        plan["taxiFuel"] = data.fuel.taxi;
        plan["tripFuel"] = data.fuel.enroute_burn;
        plan["altnFuel"] = data.fuel.alternate_burn;
        plan["finResFuel"] = data.fuel.reserve;
        plan["contFuel"] = data.fuel.contingency;
        /* DISTANCE */
        plan["route_distance"] = data.general.route_distance;
        /* PASSENGER */
        plan["paxCount"] = data.general.passengers;
        /* WEIGHT */
        plan["payload"] = data.weights.payload;
        plan["cargoLoad"] = data.weights.cargo;

        /* FIND THE TAKEOFF PLAN RUNWAY */
        plan["takeOffPlanRunway"] = findRunway(data, plan["originPlanRwy"]);

        plan.rteUplinkReady = true;
        plan.perfUplinkReady = true;
        fmc._ofpStatus = username ? "USER VALID" : "ID VALID";
        return Object.assign(fmc.simbrief, plan);
    };

    const handleError = (_err) => {
        // wrong pilot id is the most obvious error here, so lets show that
        if (request !== fmc._ofpRequest) return;
        const status = _err && _err.status;
        const reason = _err && _err.message;
        const message = reason === "API MISSING" ? "API NOT LOADED" :
            reason === "TIMEOUT" ? "SIMBRIEF TIMEOUT" :
            reason === "NO OFP" || status === 404 ? "NO OFP FOUND" :
            reason === "NO ACCOUNT" ? "ENTER ID OR USER" :
            reason === "BAD ID" || status === 400 ? (username ? "CHECK USERNAME" : "CHECK PILOT ID") :
            status ? "SIMBRIEF HTTP " + status : "SIMBRIEF UNAVAILABLE";
        fmc._ofpStatus = message;
        fmc.showErrorMessage(message);
    };

    request.promise = Promise.resolve().then(() => {
        if (!userid && !username) throw new Error("NO ACCOUNT");
        if (!username && !/^\d{1,7}$/.test(userid)) throw new Error("BAD ID");
        if (typeof SimBriefApi === "undefined") throw new Error("API MISSING");
        return username ? SimBriefApi.getFltPlanUsername(username) : SimBriefApi.getFltPlanUserID(userid);
    }).then(handleData).catch(handleError);
    try {
        return await request.promise;
    } finally {
        if (request === fmc._ofpRequest) fmc._ofpRequest = undefined;
    }

    // Define the findRunway function
    function findRunway(data, plannedRunway) {
        if (!data.tlr || !data.tlr.takeoff || !data.tlr.takeoff.runway) return null;
        const runways = [].concat(data.tlr.takeoff.runway);
        return runways.find(runway => runway && runway.identifier === plannedRunway) || null;
    }
};


/**
 * Convert unsupported coordinate formats in a waypoint ident to supported ones
 * @param {string} ident Waypoint ident
 */
const convertWaypointIdentCoords = (ident) => {
    // SimBrief formats coordinate waypoints differently to MSFS:
    //  - 60N045W = 60* 00'N 045* 00'W
    //  - 3050N12022W = 30* 50'N 120* 22'W
    // We can't represent the second format precisely enough, so leave this
    // case alone so we don't insert inaccurate waypoints, and rearrange the
    // first one into the format MSFS needs (6045N).
    let latDeg;
    let latDir;
    let lonDeg;
    let lonDir;

    if (ident.length === 7) {
        latDeg = ident.substring(0, 2);
        latDir = ident.substring(2, 3);
        lonDeg = ident.substring(3, 6);
        lonDir = ident.substring(6, 7);
    } else if (ident.length === 11) {
        latDeg = ident.substring(0, 4);
        latDir = ident.substring(4, 5);
        lonDeg = ident.substring(5, 10);
        lonDir = ident.substring(10, 11);
    } else return ident;

    if (isNaN(parseInt(latDeg)) || isNaN(parseInt(lonDeg))) {
        return ident;
    }

    // ARINC 424 format is either xxyyZ or xxZyy, where xx is 2 digit lat, yy
    // is last 2 digits of lon, and Z is N/E/S/W respectively for NW/NE/SE/SW,
    // and is at the end if lat was less than 100 or in the middle if 100 or
    // greater.
    if (ident.length === 7) {
        const largeLon = lonDeg.substring(0, 1) == "1";
        const lonSub = lonDeg.substring(1, 3);
        switch (latDir + lonDir) {
            case "NW":
                return latDeg + (largeLon ? "N" + lonSub : lonSub + "N");
            case "NE":
                return latDeg + (largeLon ? "E" + lonSub : lonSub + "E");
            case "SE":
                return latDeg + (largeLon ? "S" + lonSub : lonSub + "S");
            case "SW":
                return latDeg + (largeLon ? "W" + lonSub : lonSub + "W");
        }
    } else {
        const charArray = ident.split("");

        // Move N/E/S/W to before digits
        charArray.splice(10, 1);
        charArray.splice(4, 1);
        charArray.splice(0, 0, latDir);
        charArray.splice(5, 0, lonDir);

        return charArray.join("");
    }

    return ident;
}

const getFplnFromSimBrief = async (fmc) => {
    // Keep the whole connection script parseable by older CDU JavaScript engines.
    const plan = Object.assign({}, fmc.simbrief);
    if (!plan.originIcao || !plan.destinationIcao || !Array.isArray(plan.navlog)) {
        fmc.setMsg("NO DATA[red]");
        return;
    }
    let routeArr = (plan.route || "").trim().split(/\s+/).filter(Boolean);
    let partial = false;
    const fixCoords = new Map();

    for (const fix of plan.navlog) {
        fixCoords.set(fix.ident, new LatLongAlt(fix.pos_lat, fix.pos_long));
    }

    const isCoordinate = async (icao) => {
        if (await CJ4_FMC_PilotWaypointParser.parseInput(convertWaypointIdentCoords(icao), 0, fmc)) {
            return true;
        }
        return false;
    };

    const cleanSimBriefRoute = async () => {
        let cleanedRoute = [];

        // Inserting DCT between coordinates
        for (let i = 0; i < routeArr.length; i++) {
            if ((await isCoordinate(routeArr[i])) && routeArr[i - 1] !== "DCT") {
                cleanedRoute.push("DCT", routeArr[i]);
            } else {
                cleanedRoute.push(routeArr[i]);
            }
        }

        routeArr = cleanedRoute;
    };

    const parseAirport = (icao) => {
        if (/K.*\d.*/.test(icao)) {
            icao = icao.substring(1).padEnd(4, " ");
        }

        return icao;
    };

    // HINT: defining these methods here in the order they will be called by the callbacks
    const updateFrom = () => {
        console.log("UPDATE FROMTO");
        const from = plan.originIcao;
        // Build the uplink in MOD. Clearing the active plan here would defeat ERASE.
        fmc.eraseTemporaryFlightPlan(() => {
            fmc.ensureCurrentFlightPlanIsTemporary((ready) => {
                if (ready === false) return cancelImport();
                fmc.updateRouteOrigin(parseAirport(from), updateDestination);
            });
        });
    };

    const cancelImport = () => {
        fmc.eraseTemporaryFlightPlan(() => {
            fmc.flightPlanManager.resumeSync();
            fmc.setMsg("ROUTE UPLINK FAILED");
        });
    };
    const updateDestination = (success) => {
        if (!success) return cancelImport();
        console.log("UPDATE DESTINATION");
        const dest = plan.destinationIcao;
        fmc.updateRouteDestination(parseAirport(dest), updateFlightNumber);
    };

    const updateFlightNumber = (success) => {
        if (!success) return cancelImport();
        let flightNo = plan.flight_number;
        if (flightNo) {
            if (typeof plan.icao_airline === "string") {
                flightNo = `${plan.icao_airline}${flightNo}`;
            }
            fmc.updateFlightNo(flightNo);
            fmc.setMsg("FLT NUMBER UPLINK");
        }

        updateRoute();
    }

    const updateRoute = () => {
        console.log("UPDATE ROUTE");
        let idx = 0;

        const addWaypoint = () => insertNext().catch(cancelImport);
        const insertNext = async () => {
            if (idx >= routeArr.length - 1) {
                // DONE
                fmc.stageGroundDeparture();
                fmc.flightPlanManager.resumeSync();
                fmc.flightPlanManager.setActiveWaypointIndex(1);
                SimVar.SetSimVarValue("L:WT_CJ4_INHIBIT_SEQUENCE", "number", 0);
                if (partial) {
                    fmc.setMsg("PARTIAL ROUTE 1 UPLINK");
                }
                FMCRoutePage.ShowPage1(fmc);
                if (!partial) fmc.setMsg("ROUTE LOADED - CHECK MOD");
                return;
            }
            let icao = routeArr[idx];

            if (idx == 0 && icao !== "DCT") {
                // if first waypoint is no dct it must be a departure
                icao = "DCT";
            }

            // let isWaypoint = await fmc.dataManager.IsWaypointValid(icao);
            idx++;

            const wptIndex = fmc.flightPlanManager.getWaypointsCount() - 1;

            if (icao === "DCT") {
                icao = convertWaypointIdentCoords(routeArr[idx]);

                const userWaypoint = await CJ4_FMC_PilotWaypointParser.parseInput(icao, wptIndex, fmc);
                if (userWaypoint) {
                    console.log("adding as user waypoint " + icao);
                    fmc.ensureCurrentFlightPlanIsTemporary(() => {
                        fmc.flightPlanManager.addUserWaypoint(userWaypoint.wpt, wptIndex, () => {
                            idx++;
                            addWaypoint();
                        });
                    });

                } else {
                    // should be a normal waypoint then
                    console.log("adding as waypoint " + icao);
                    fmc.insertWaypoint(icao, wptIndex, (res) => {
                        idx++;
                        if (res) {
                            addWaypoint();
                        } else {
                            fmc.setMsg("ERROR WPT " + icao);
                            partial = true;
                            addWaypoint();
                        }
                    }, fixCoords.get(icao));
                }
            } else {
                // probably an airway
                console.log("adding as airway " + icao);
                const exitWpt = routeArr[idx];

                // try preloading data like tscharlii seems to do
                const lastWaypoint = fmc.flightPlanManager.getWaypoints()[fmc.flightPlanManager.getEnRouteWaypointsLastIndex()];
                if (lastWaypoint && lastWaypoint.infos instanceof WayPointInfo) {
                    return lastWaypoint.infos.UpdateAirway(icao).then(() => {
                        const airway = lastWaypoint.infos.airways.find((a) => {
                            return a.name === icao;
                        });
                        if (airway) {
                            // Load the fixes of the selected airway and their infos.airways
                            // set the outgoing airway of the last enroute or departure waypoint of the flightplan
                            lastWaypoint.infos.airwayOut = airway.name;
                            return FMCRoutePage.insertWaypointsAlongAirway(fmc, exitWpt, wptIndex - 1, icao, (res) => {
                                idx++;
                                if (res) {
                                    addWaypoint();
                                } else {
                                    fmc.setMsg("ERROR AIRWAY " + icao);
                                    partial = true;
                                    addWaypoint();
                                }
                            });
                        } else {
                            // TODO hmm, so if no airway found, just continue and add exit as wpt?
                            partial = true;
                            routeArr.splice(idx, 0, "DCT");
                            addWaypoint();
                        }
                    });
                } else {
                    partial = true;
                    routeArr.splice(idx, 0, "DCT");
                    addWaypoint();
                }
            }
        };
        addWaypoint();
    };

    //else if (json.indexOf("Error") > -1) {
    //    fmc.showErrorMessage("WRONG PILOTID");
    //    return;
    //}
    await cleanSimBriefRoute();
    fmc.setCruiseFlightLevelAndTemperature(plan.cruiseAltitude);
    fmc.flightPlanManager.pauseSync();
    updateFrom();
};

/*
    INSERTS ZFW, CRUISE LEVEL, COST INDEX AND RES FUEL INTO PERF INIT PAGE
*/
const insertPerfUplink = (fmc) => {
    const units = fmc.simbrief.units == "kgs" ? false : true;

    // const zfw = (fmc.simbrief.estZfw / 1000).toString();
    const crz = fmc.simbrief.cruiseAltitude;
    const costIndex = fmc.simbrief.costIndex.toString();
    const resFuel = (parseFloat(fmc.simbrief.finResFuel) + parseFloat(fmc.simbrief.altnFuel)).toFixed(1) / 1000;

    // fmc.trySetZeroFuelWeightZFWCG(zfw, units);
    fmc.tryUpdateCostIndex(costIndex, 9999);
    fmc.setFuelReserves(resFuel, units);
    fmc.setCruiseFlightLevelAndTemperature(crz);
};

const HoppieConnector = (fmc) => {
    const flightNumber = ""; 
    //const FansMode = FansMode.None;
}