class PayloadConstructor {
    constructor() {
        //based on https://www.seatguru.com/airlines/Air_New_Zealand/Air_New_Zealand_Boeing_777-200_NL.php
        //this works? yes:D
        this.paxStations = {
            rearEconomy: {
                name: 'Rear Economy',
                seats: 122,
                weight: 22593,      //10248kg
                pax: 0,
                paxTarget: 0,
                stationIndex: 6 + 1,
                position: -65.75,
                seatsRange: [281, 402],
                simVar: "PAYLOAD STATION WEIGHT:7"
            },
            forwardEconomy: {
                name: 'Forward Economy',
                seats: 202,
                weight: 37408,  //16968kg
                pax: 0,
                paxTarget: 0,
                stationIndex: 5 + 1,
                position: -11.75,
                seatsRange: [79, 280],
                simVar: "PAYLOAD STATION WEIGHT:6"
            },
            premiumEconomy: {
                name: 'Premium Economy',
                seats: 48,
                weight: 8889,   //4032kg
                pax: 0,
                paxTarget: 0,
                stationIndex: 4 + 1,
                position: 34.7,
                seatsRange: [31, 78],
                simVar: "PAYLOAD STATION WEIGHT:5"
            },
            businessClass: {
                name: 'Business Class',
                seats: 30,
                weight: 5556,       //2520kg does it matters?
                pax: 0,
                paxTarget: 0,
                stationIndex: 3 + 1,
                position: 70.01,
                seatsRange: [1, 30],
                simVar: "PAYLOAD STATION WEIGHT:4"
            }
        };

        this.cargoStations = {
            fwdBag: {
                name: 'Forward baggage',
                weight: 22225,  //update this, don't even matter
                load: 0,
                stationIndex: 7 + 1,
                position: 46,
                visible: true,
                simVar: 'PAYLOAD STATION WEIGHT:8',
            },
            aftBag: {
                name: 'Rear baggage',
                weight: 15875,      //update this
                load: 0,
                stationIndex: 8 + 1,
                position: -55.41,
                visible: true,
                simVar: 'PAYLOAD STATION WEIGHT:9',
            },
            bulkBag: {
                name: 'Bulk baggage',
                weight: 5800,       //update this
                load: 0,
                stationIndex: 9 + 1,
                position: -85.53,
                visible: true,
                simVar: 'PAYLOAD STATION WEIGHT:10',
            }
        };
    }
}

const payloadConstruct = new PayloadConstructor();
const paxStations = payloadConstruct.paxStations;
const cargoStations = payloadConstruct.cargoStations;

const MAX_SEAT_AVAILABLE = Object.values(paxStations).reduce((sum, station) => sum + station.seats, 0);
const B77W_CARGO_CAPACITY = Object.values(cargoStations).reduce((sum, station) => sum + station.weight, 0);
const B77W_KG_PER_LB = 0.45359237;
const B77W_EMPTY_KG = 370000 * B77W_KG_PER_LB; // Value from flight_model.cfg to kgs
const B77W_MZFW_KG = 524000 * B77W_KG_PER_LB;
const PAX_WEIGHT = 84;  //kg
const BAG_WEIGHT = 22;  //kg

function getBoardingPaxWeight() {
    const kg = Number(WTDataStore.get("PAYLOAD PAX WEIGHT", PAX_WEIGHT));
    return kg >= 60 && kg <= 100 ? kg : PAX_WEIGHT;
}

function getCrewWeight() {
    return SimVar.GetSimVarValue("PAYLOAD STATION WEIGHT:1", "KG")
        + SimVar.GetSimVarValue("PAYLOAD STATION WEIGHT:2", "KG")
        + SimVar.GetSimVarValue("PAYLOAD STATION WEIGHT:3", "KG");
}

/**
 * Calculate %MAC ZWFCG of all stations
 */
function getZfwcg() {
    const leMacZ = -1.31; // Value from Debug Weight
    const macSize = 44; // Value from Debug Aircraft Sim Tunning??   % MAC?
    const emptyPosition = -10.44; // Value from flight_model.cfg
    let totalMass = B77W_EMPTY_KG;
    let totalMoment = emptyPosition * totalMass;
    const stations = [
        { simVar: "PAYLOAD STATION WEIGHT:1", position: 95.5 },
        { simVar: "PAYLOAD STATION WEIGHT:2", position: 95.5 },
        { simVar: "PAYLOAD STATION WEIGHT:3", position: 80 },
        ...Object.values(paxStations), ...Object.values(cargoStations)
    ];
    for (const station of stations) {
        const mass = SimVar.GetSimVarValue(station.simVar, "KG");
        totalMass += mass;
        totalMoment += mass * station.position;
    }
    return 100 * (leMacZ - totalMoment / totalMass) / macSize;
}

/* Get total cargo weight */
function getTotalCargo() {
    return Object.values(cargoStations).reduce((sum, station) =>
        sum + SimVar.GetSimVarValue(station.simVar, "KG"), 0);
}

/* Get total payload weight (pax + cargo) */
function getTotalPayload(cargo = getTotalCargo()) {
    return Object.values(paxStations).reduce((sum, station) =>
        sum + SimVar.GetSimVarValue(station.simVar, "KG"), cargo);
}

/* Get ZFW */
function getZfw(payload = getTotalPayload()) {
    const emptyWeight = B77W_EMPTY_KG; // Value from flight_model.cfg to kgs
    return emptyWeight + getCrewWeight() + payload;
}