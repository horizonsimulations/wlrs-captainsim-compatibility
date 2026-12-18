# Boeing 777 research index — Horizon Simulations compatibility mod

Research snapshot: 2026-12-17. Scope: classic 777 family in Microsoft Flight Simulator, not 777X, and not real-world operational, maintenance or dispatch guidance. This is a living source register and proposed engineering backlog, not a claim to have obtained every proprietary manual or validated every aircraft parameter.

## 1. Start here

| Rank | Reference | Why it matters |
|---|---|---|
| 1 | R01–R05 certification and ACAP | Establish airframe/engine identity, weight limits, wing geometry, payload-range and ground-model targets. |
| 2 | L01–L04 licensed flight manuals and FMS guide | Define aircraft-specific behavior, especially FMC, guidance, indications, normal and non-normal logic. |
| 3 | R09–R10 MMEL and regulator evaluation | Enumerate installed equipment and variants; identify degraded-mode dependencies. |
| 4 | P01–P08 engine/performance datasets | Establish independent numerical targets for calibration and regression testing. |
| 5 | T01–T12 engineering literature | Replace inherited 747/787 approximations with documented 777 architecture and behavior. |
| 6 | S01–S08 MSFS implementation references | Translate evidence into simulator configuration, events, instrumentation and tests. |

Access categories: **Public** = regulator, OEM or openly available documentation; **Research** = published engineering article, sometimes paywalled; **Licensed** = acquire from the publisher/authorized operator; **Proxy** = inferred or non-OEM model, not certification truth. Links are source landing pages or indexed documents; full-document downloads were not performed. Verify edition, effectivity and download rights before extracting or sharing data. Do not commit proprietary PDFs, screenshots, tables, or third-party simulator assets to a public GPL repository.

## 2. Airframe and certification sources

| ID | Publication / link | Access | Application |
|---|---|---|---|
| R01 | [Boeing ACAP index](https://www.boeing.com/commercial/airports/plan-manuals): D6-58329 Rev E, Dec 2024, [777-200/-200ER/-300](https://www.boeing.com/content/dam/boeing/v2/airports/acaps/777-200-200ER-300_Rev_E.pdf) | Public | Classic airframe geometry, engine-specific range charts, landing/takeoff airport-planning curves, ground servicing and turning envelopes. |
| R02 | D6-58329-2 Rev G, Dec 2024, [777-200LR/-300ER/F](https://www.boeing.com/resources/boeingdotcom/commercial/airports/acaps/777-200LR-300ER-F_Rev_G.pdf) | Public | Long-range wing, variants, cargo, ground contact, payload-range, ground handling. Also listed on R01. |
| R03 | [EASA.IM.A.003 Boeing 777](https://www.easa.europa.eu/en/document-library/type-certificates/aircraft-cs-25-cs-22-cs-23-cs-vla-cs-lsa/easaima003-boeing-777), issue 20 | Public | Certified models, engine combinations, mass and operating limits, certification basis, approved manuals. Include annex. |
| R04 | FAA TCDS T00001SE via [FAA Dynamic Regulatory System](https://drs.faa.gov/) | Public; reference ID confirmed, exact sheet not retrieved | US counterpart for model/engine applicability and certified limits; retrieve by identifier. |
| R05 | [EASA.IM.E.002 GE90](https://www.easa.europa.eu/en/document-library/type-certificates/engine-cs-e/easaime002-general-electric-ge90-series-engines), issue 05 | Public | Full GE90 model naming, ratings, limits and certification conditions. |
| R06 | [EASA.E.047 RB211 Trent 800](https://www.easa.europa.eu/en/document-library/type-certificates/engine-cs-e/easae047-rolls-royce-deutschland-rb211-trent-800) | Public | RR-powered -300 package; ratings/limits, engine effectivity. |
| R07 | FAA E46NE PW4000-70/80/90 series, search [DRS](https://drs.faa.gov/); [EASA engine product list](https://www.easa.europa.eu/sites/default/files/dfu/EASA-PRODUCT-LIST-Engines.pdf) | Public; exact sheet not retrieved | PW4090 model certification and exact limits, including dash-number applicability. |
| R08 | [New Zealand CAA 777 Type Acceptance Report](https://www.aviation.govt.nz/assets/aircraft/type-acceptance-reports/Boeing-777.pdf) | Public | Independent certification cross-check, models and references to approved documents. |
| R09 | [FAA 777 MMEL Rev 23a](https://wwwapps2.tc.gc.ca/saf-sec-sur/2/MEL-LEM/tcbbs/mmels/B_777.pdf) and [Transport Canada supplement Rev 8](https://wwwapps2.tc.gc.ca/saf-sec-sur/2/MEL-LEM/tcbbs/tcsup/B_777.pdf), via [official index](https://wwwapps2.tc.gc.ca/Saf-Sec-Sur/2/MEL-LEM/m_e_l_s_r.aspx?lang=eng&m=Boeing) | Public | Equipment inventory by ATA chapter, configuration differences, simulator failure-state acceptance scenarios. Not a checklist or wiring design. |
| R10 | [CAAC Aircraft Evaluation Report: 777F and 777-300ER](https://aeg.caac.gov.cn/aeg/site/projectFileById/ec9aab7fe34c4bc5b83e6a8d59a6d94d), Rev 0 | Public | Operator/maintenance manual register (section 4.2), differences and operational evaluation. |
| R11 | [FAA 777 Flight Standardization Board Report Rev 12 draft](https://www.faa.gov/aircraft/draft_docs/fsb/FSBR_B777_Rev_12_Draft.pdf) | Public, draft | Differences and training categories; use final approved version if obtained. |
| R12 | [EASA OSD flight crew overview](https://www.easa.europa.eu/en/the-agency/faqs/operational-suitability-data-osd-flight-crew-fc) | Public overview; actual OSD may require access | OSD-FC and differences information; R03 references Boeing D015Z033-01. |
| R13 | [Boeing 777 family specifications](https://www.boeing.com/commercial/777) | Public | Quick cross-check of span, length and maximum takeoff weights; distinguish marketing configurations from TCDS options. |
| R14 | [Boeing commercial airplane reference guide](https://www.boeing.com/productstory/Commercial_Airplanes_Reference_Guide.pdf) | Public | Family overview, configuration and payload-range overview. |
| R15 | [Boeing freighter family](https://www.boeing.com/commercial/freighters) | Public | Freighter-specific cargo layout and payload-range sanity check. |
| R16 | [Boeing 777 design highlights](https://www.boeing.com/commercial/777/design-highlights) | Public | Airframe and engineering background; high-level context only. |

## 3. Manual acquisition register

The CAAC evaluation (R10), section 4.2, confirms a particularly useful set of Boeing document identifiers. These are acquisition targets, not claims of open availability. Boeing's [licensed training manuals service](https://services.boeing.com/training-solutions/flight-training/licensed-manuals) explicitly covers FCOM, FCTM and QRH for the 777. Consult the OEM or operator for compatible authorized revisions, rather than indiscriminately relying on older copies posted online.

| ID | Publication / document family | Priority | Simulation use |
|---|---|---|---|
| L01 | FCOM / D632W001, Vol. 1 | Essential | Procedures, checklist context, limitations, operating and performance descriptions. |
| L02 | FCOM / D632W001, Vol. 2 | Essential | System descriptions and flight-deck indications; derive original state machines and validation cases. |
| L03 | FCTM / FCT777(TM); QRH / D632W001 | Essential | Flight handling and training context; normal/non-normal scenario behavior. Verify aircraft/operator version. |
| L04 | Honeywell Boeing 777 FMS Pilot's Guide, D201201000013 (BP15 guide, Rev 1 July 2014 identified); request from [Honeywell Aerospace](https://www.honeywellaerospace.com/) | Essential | CDU logic, flight-plan edits, route/legs, VNAV, constraints, predictions, navigation, datalink and scratchpad states. Verify software blockpoint. |
| L05 | Airplane Flight Manual (AFM), effectivity-specific | Essential | Certified envelope and operating limits; compare with R03, not a freely redistributable source. |
| L06 | AMM D633W101 | High | ATA functional descriptions and system dependencies. |
| L07 | Wiring Diagram Manual D280W503, System Schematic Manual if available | High | Electrical/data-bus relationship research and virtual state dependencies, not literal wiring reproduction. |
| L08 | Fault Isolation Manual D633W103 | High | Simulator degradation and indication logic validation. |
| L09 | Dispatch Deviations Guide D630W003, operator MEL | High | Equipment effectivity and failure behavior cross-check against R09. |
| L10 | Weight and Balance Control and Loading Manual D043W522 (777F) and D043W530 (-300ER) | High | CG envelopes, station/load modeling; request equivalents for B772, B773, B77L. |
| L11 | Maintenance Planning Data D622W001 | Medium | ATA component inventory and systems boundaries. |
| L12 | Illustrated Parts Catalog (R10 gives D633W11; verify identifier), component maintenance manuals | Medium | Component naming and installed options, not geometry for copying. |
| L13 | Non-Destructive Testing Manual D634W301; Structure Repair Manual D634W201 (-200), D634W210 (-300) | Low | Structural background, little priority for this compatibility mod. |
| L14 | Task Cards D633W109; Illustrated Tool & Equipment Manual D634W501 | Low | Maintenance inventory only. |
| L15 | ETOPS Configuration, Maintenance and Procedures D044W054 | Medium | Effectivity/configuration background for virtual operational scenarios. |
| L16 | Flight Attendant Manual D611W302 | Low | Cabin control/door state context. |
| L17 | Engine OEM installation, operating, performance and control-system documentation; APU supplier documents | High | GE90, PW4090, Trent 892 engine-specific simulation and APU operating model; exact manuals/access still to be secured. |
| L18 | Boeing performance engineering data / airline dispatch performance software / FMC performance database and simulator validation data | Essential if accessible | Accurate thrust lapse, drag, cruise/climb, runway performance and speed schedules; public proxy data cannot replace this. |
| L19 | [Boeing General Familiarization training](https://services.boeing.com/training-solutions/maintenance-training/maintenance-training-courses/general-familiarization) | High | OEM course route for broad ATA systems coverage. |
| L20 | [AeroEd 777-200ER GE90/PW4000 GenFam manual](https://www.actechbooks.com/0207-AERO-E.html) / [course](https://www.actechbooks.com/0207-AERO-C.html) | High | Commercially available systems overview; older classic variants. |
| L21 | [Trans Global 777-200/-300 GE90/Trent GenFam](https://www.actechbooks.com/1309-TRAN-T.html) | High | Commercially available reference for RR/classic variant differences. |

## 4. Performance, engine and trajectory data

| ID | Reference | Status / use |
|---|---|---|
| P01 | [GE90 OEM product page](https://www.geaerospace.com/commercial/aircraft-engines/ge90) | Public: model family specs, physical dimensions and rated thrust range; cross-check with R05. |
| P02 | [Rolls-Royce Trent 800](https://www.rolls-royce.com/products-and-services/civil-aerospace/widebody/trent-800.aspx) | Public: RR -300 variant engine overview; cross-check R06. |
| P03 | [Pratt & Whitney PW4000-112 engine overview media](https://app.prattwhitney.com/multimedia?item=77) | Public: PW -300 variant engine background; confirm certified performance with R07. |
| P04 | [ICAO Aircraft Engine Emissions Databank, EASA](https://www.easa.europa.eu/en/domains/environment/icao-aircraft-engine-emissions-databank) | Public dataset: ground/static LTO fuel flow at specified thrust settings for relevant engine IDs. Not cruise fuel-flow or N1/N2 spool dynamics. |
| P05 | [OpenAP project](https://github.com/junzis/openap), [handbook](https://openap.dev/aircraft_engine.html), [methodology DOI 10.3390/aerospace7080104](https://www.mdpi.com/2226-4310/7/8/104) | Proxy/open research: drag, thrust, fuel and trajectory estimates. Handbook lists B772, B773 and B77W; it does not list independent B77L/B77F models. Check actual aircraft/engine mapping, dataset version and licenses before reuse. |
| P06 | [EUROCONTROL BADA](https://www.eurocontrol.int/model/bada) | Licensed performance model: authoritative ATM research benchmarks if access obtained; do not redistribute restricted coefficients. |
| P07 | [EUROCONTROL Aircraft Performance Database](https://learningzone.eurocontrol.int/Ilp/Customs/ATCPFDB/default.aspx) | Public: nominal climb/descent/cruise profiles for type codes where available. Coarse cross-check, not a pilot performance calculator. |
| P08 | [OpenSky data access](https://opensky-network.org/about/faq) and [OPDI](https://www.opdi.aero/data) | Proxy: flight trajectories for climb, cruise, descent, ground roll; mass, winds, configuration and thrust settings usually unknown. Validate statistically, not by fitting a single flight. |
| P09 | [WRAP kinematic model](https://www.sciencedirect.com/science/article/pii/S0968090X18306089) | Research: phase-dependent trajectory distributions; check variant coverage and data terms. |
| P10 | [EASA aircraft CO2 emissions database](https://www.easa.europa.eu/en/easa-aeroplane-co2-emissions-database) | Public: certification metric, supplementary efficiency comparison; not direct cruise burn. |
| P11 | [Open Aircraft Performance Modeling, TU Delft thesis](https://repository.tudelft.nl/record/uuid%3Aaf94d535-1853-4a6c-8b3f-77c98a52346a) | Research: detailed methods for performance parameter estimation and uncertainty. |

## 5. Technical literature (architecture and validation)

| ID | Publication | Access / value |
|---|---|---|
| T01 | Y. C. Yeh, [Triple-triple redundant 777 primary flight computer](https://scixplorer.org/abs/1996aeap....1...21Y/abstract), IEEE 1996 | Research: FBW architecture and redundant signal processing. |
| T02 | Yeh, [Primary flight computers for the Boeing 777](https://www.sciencedirect.com/science/article/pii/S0141933197011125) | Research, paywall possible: PFC architecture, not a complete control-law coefficient set. |
| T03 | [NASA 757 fly-by-wire demonstrator flight test](https://ntrs.nasa.gov/citations/19930027274) | Public: validation concept for flight control laws emulating 777 behavior. Not actual 777 aerodynamic data. |
| T04 | [NASA Investigation of Transonic Reynolds Number Scaling on a Twin-Engine Transport](https://ntrs.nasa.gov/citations/20030003815) | Public: 777 wind tunnel/flight correlation; high-value aero drag/lift trend evidence. |
| T05 | [NASA STAR model landing aeroacoustics simulation](https://ntrs.nasa.gov/citations/20210012625) | Public: 777-200 scale-model low-speed configuration; supplementary aero methodology, not full flight-model coefficients. |
| T06 | [Honeywell AIMS](https://www.honeywellaerospace.com/us/en/products-and-services/products/cabin-and-cockpit/avionics/airplane-information-management-systems/airplane-information-management-system-aims) | Public: integrated avionics data ownership, displays and diagnostics. |
| T07 | [Electric Power Generating System for the Boeing 777 Airplane](https://doi.org/10.4271/912050) | Research: generator/control architecture, EICAS electrical status. |
| T08 | [Design of Boeing 777 electric system](https://ieeexplore.ieee.org/abstract/document/149784) | Research: main and backup electrical architecture. |
| T09 | [Hydraulic System Simulator Model for Boeing 777](https://doi.org/10.4271/965606) | Research: hydraulic system modeling and dynamics. |
| T10 | [777 Wing and Engine Ice Protection System](https://doi.org/10.4271/972260) | Research: simulated ice protection control, loads and indications. |
| T11 | [Design of the Electronic Checklist on the Boeing 777 Flight Deck](https://doi.org/10.4271/951986) | Research: original ECL functional design; relevant if cockpit input constraints can be solved. |
| T12 | [Standardizing Interactive Display Functions on the 777 Flight Deck](https://doi.org/10.4271/942093) | Research: display interaction and checklist/datalink functions. |
| T13 | [FAA 777 certification special conditions, 1994](https://www.govinfo.gov/content/pkg/FR-1994-06-01/html/94-13072.htm) | Public: original FBW certification design context. |
| T14 | [AAIB AAR 1/2010 Boeing 777-236ER](https://www.gov.uk/aaib-reports/1-2010-boeing-777-236er-g-ymmm-17-january-2008) | Public: fuel-system/engine investigation and technical context; Trent-specific details must not be assumed GE90 facts. |
| T15 | [FAA Lessons Learned: 777-236ER](https://www.faa.gov/lessons_learned/transport_airplane/accidents/G-YMMM) | Public: diagrams and system context for independent cross-checking. |
| T16 | [NTSB 777 investigation DCA13MA120](https://www.ntsb.gov/investigations/Pages/DCA13MA120.aspx) | Public: flight-guidance mode awareness and human-factors findings; use to design benign simulator state-transition regression tests. |
| T17 | [ATSB AO-2013-130](https://www.atsb.gov.au/investigations/ao-2013-130) | Public: FMS data-entry and constraint-validation context. |
| T18 | [SAE ARP1270C, aircraft cabin pressurization design criteria](https://saemobilus.sae.org/standards/arp1270c-aircraft-cabin-pressurization-system-criteria) | Research/standard: generic criteria, not a 777-specific controller. |

## 6. MSFS developer references

| ID | Reference | Application |
|---|---|---|
| S01 | [MSFS 2020 flight_model.cfg](https://docs.flightsimulator.com/html/Content_Configuration/SimObjects/Aircraft_SimO/flight_model_cfg.htm) | Units, aerodynamic geometry, flap/slat parameters, weight and CG, contact points, modern fuel config. |
| S02 | [MSFS 2020 engines.cfg](https://docs.flightsimulator.com/html/Content_Configuration/SimObjects/Aircraft_SimO/engines_cfg.htm) | Turbine tables, corrected speeds, thrust, fuel flow; use SDK PlanePerformance.xlsx as an initial model only. |
| S03 | [MSFS 2020 systems.cfg](https://docs.flightsimulator.com/html/Content_Configuration/SimObjects/Aircraft_SimO/systems_cfg.htm) | Electrical, hydraulic, autopilot, pressurization and system config semantics. |
| S04 | [MSFS 2020 electrical system](https://docs.flightsimulator.com/html/Content_Configuration/SimObjects/Aircraft_SimO/system/electrical.htm) | Circuit and bus mapping, component power dependencies. |
| S05 | [MSFS fuel SimVars](https://docs.flightsimulator.com/html/Programming_Tools/SimVars/Aircraft_SimVars/Aircraft_Fuel_Variables.htm) | Modern fuel SimVars, pumps, tanks, valves, line flow. |
| S06 | [MSFS electrical SimVars](https://docs.flightsimulator.com/html/Programming_Tools/SimVars/Aircraft_SimVars/Aircraft_Electrics_Variables.htm) | Actual system power/circuit state rather than fake display state. |
| S07 | [Working Title avionics framework, MSFS 2020](https://microsoft.github.io/msfs-avionics-mirror/docs/intro/) | Event bus, autopilot, navigation and instrument framework. Compare against pinned local mirror revision. |
| S08 | [MSFS 2024 config documentation](https://docs.flightsimulator.com/msfs2024/retail/content-configuration/cfg-files/cfg-files-general-information/) and [flight-model tuning](https://docs.flightsimulator.com/msfs2024/retail/samples-tutorials/tutorials/tuning-the-flight-model/tuning-the-flight-model/) | Apply only to the 2024 target when confirmed; do not assume 2024 CFG semantics in 2020. |

## 7. Repository audit: actual packages and first discrepancies

Current checkout includes six classic 777 packages, not merely the four GE90 variants in README. Values below were read from each package's `flight_model.cfg` and `engines.cfg`, not measured in flight. `max_gross_weight` is a simulator parameter; determine precisely how the project represents taxi versus takeoff limits before changing it. Empty mass is airline/configuration-dependent, not necessarily an error.

| Package suffix | Engine identity to verify | CFG gross lb | CFG empty lb | CFG span ft | CFG static thrust lb |
|---|---|---:|---:|---:|---:|
| b772-ge90 | GE90-94B | 656000 | 320800 | 205.7 | 97300 |
| b773-pw4090 | PW4090 variant | 660000 | 353800 | 205.7 | 98000 |
| b773-trent892 | Trent 892 variant | 660000 | 353800 | 205.7 | 77000 |
| b77f-ge90 | GE90-110B1 family | 766800 | 318300 | 205.7 | 110760 |
| b77l-ge110 | GE90-110B1 family | 768000 | 346300 | 205.7 | 110760 |
| b77w-ge90 | GE90-115B family | 777000 | 370000 | 205.7 | 115540 |

Initial audit candidates:

1. **Wing geometry:** R13 lists a classic -200ER wingspan of 199 ft 11 in and -200LR/-300ER of 212 ft 7 in. The generic 205.7 ft setting is intermediate. Cross-check R01/R02 for all six packages and determine whether the sim uses an effective aerodynamic parameter or physical dimension before tuning. Wing area is also shared across five variants despite effectivity differences. Changes affect aspect ratio, lift/drag, handling and subsequent calibration.
2. **Mass semantics:** README says B772 empty 315000 lb vs CFG 320800; B77L gross 766800 vs CFG 768000, empty 318300 vs CFG 346300. R13 lists -300ER MTOW 775000 lb and -200LR MTOW 766000 lb; distinguish ramp/taxi versus takeoff limits and specific weight options instead of overriding a possibly intentional difference. Verify landing and zero-fuel values, payload stations and FMC limits in the same pass.
3. **Engine labels/rating:** README calls B772 94000 lb while CFG uses 97300 lb; TCDS may distinguish certified static/test rating from installed operating nominal rating. Audit GE90 variant suffixes, PW4090 thrust, and particularly the Trent 892 77000 lb configuration against R05–R07, with SDK definitions and calibrated effective thrust. No direct replacement proposed yet.
4. **Fuel tuning:** all four GE-powered packages use fuel_flow_scalar 0.633; PW and RR packages both 0.795. These values are an empirical sim adjustment, not OEM SFC. Verify each against P04/P05, payload-range charts and multi-weight/altitude in-sim telemetry before tuning.
5. **Variant coverage:** README omits PW and RR -300 packages; future specifications need separate effectivity and release status for both. Avoid treating them as a -300ER with different engines.

## 8. ATA-to-code mapping and priority queue

Paths refer to the `all-in-one-pack/horizonsim-captainsim-b77w-ge90` implementation as the initial reference; verify equivalent paths and shared components in every variant before propagation. Repository already contains user changes; this research does not alter them.

| Priority / ATA | Topic | Key evidence | Repository entry points | Proposed test / outcome |
|---|---|---|---|---|
| P0 / 00, 05, 06, 08 | Aircraft identity, geometry, masses, CG | R01–R08, L05/L10 | `flight_model.cfg`, aircraft configuration, FMC payload constructors, README | Variant data cards; validate empty/ramp/takeoff/landing/zero-fuel mass semantics and stations, units and CG. |
| P0 / 71–80 | Propulsion, controls, fuel flow, engine display | R05–R07, L17/L18, P01–P06 | `engines.cfg`, `B777_HorizonSim_Engines.xml`, lower EICAS engine page | Measure stable ground idle and high power, simulated spool response, climb/cruise burn at defined mass/ISA/Mach, cross-variant ratings. |
| P0 / 27 | Aerodynamics, FBW, trim, flap/slat/spoiler | R01/R02, L02/L03, T01–T05/T13 | `flight_model.cfg`, behavior XML, lower EICAS FCTL | Test response, trim, control deflection and handling by configuration; use documented normal/degraded behavior. Calibrate progressively; never derive a complete FBW law from architecture paper alone. |
| P0 / 22, 34 | AP/FD/A/T, MCP, LNAV, VNAV, FMA, FMC | L01–L04, T06/T16/T17, S07 | `B777_Autopilot.xml`, `WT_VnavAutopilot.js`, `AutopilotMath.js`, `B777_FMC*`, `B777_PFD.js`, MFD/ND | Mode-transition matrix; test armed/active modes, constraint propagation, approach capture, reversion and disengagement, indication consistency. |
| P0 / 28 | Fuel feed, quantity, refuel, jettison, payload | L02/L06/L10, R09, P04, T14/T15 | `flight_model.cfg`, `systems.cfg`, `HorizonSimFuelling.js`, `HorizonSimJettison.js`, `B777_LowerEICAS_Fuel.js`, FMC PAYLOAD | Conservation of fuel mass; compare tank totals, loading math, display state and virtual pump/valve state; cold-and-dark through cruise. |
| P0 / 24 | Electrical power, buses, backup, external/APU | L02/L06/L07, R09, T07/T08, S03/S04/S06 | `systems.cfg`, `B777_LowerEICAS_ELEC.js`, EICAS, behavior XML | Instrument availability and displayed bus state agree with actual sim system across power transitions. |
| P1 / 29 | Hydraulics and pumps | L02/L06, R09, T09 | `systems.cfg`, `B777_LowerEICAS_HYD.js`, FCTL | Pressure/availability trend and displayed state across pump and power transitions; verify actuator dependencies. |
| P1 / 31 | EICAS and synoptic state, alerts and status | L02/L04/L08, R09, T06/T11/T12 | `B777_EICAS.js`, all `B777_LowerEICAS_*` pages, XML switch interactions | All pages derive from shared aircraft state; display inhibit/priority and alert clearing tests; independent original implementation. |
| P1 / 34 | Inertial/nav sources and alignment | L02/L04/L06, T06, S07 | `HorizonSimADIRU.js`, `B777_FMC_MAINT_ADIRU_Monitor.js`, PFD/MFD/ND | Alignment-time/state, source quality, display validity, coordinate updates and power interruption tests. |
| P1 / 21, 36 | Air conditioning, bleed, pressurization | L02/L06, R09, T18 | `systems.cfg`, `B777_LowerEICAS_AIR.js`, overhead XML | Virtual source/pack/valve states and stable cabin model across ground/climb/descent; rate and indications. |
| P1 / 32 | Landing gear, steering, brake/autobrake | R01/R02, L02/L06 | `flight_model.cfg` contact points, `systems.cfg`, model XML | Taxi turning radius, gear animations, brake/temperature model, ground contact logic and landing rollout. |
| P1 / 30 | Ice protection | L02/L06, T10 | `systems.cfg`, overhead XML, engine model | Virtual anti-ice loads and status consistency; validate independent wing/engine logic per variant. |
| P2 / 23, 46 | Communications, datalink, SimBrief | L04, T06/T12 | `SimbriefApiB77W.js`, `HorizonSimConnection.js`, FMC COMM/API | Plan import/export validation, units, invalid input handling and network failures. |
| P2 / 26, 33, 35, 49, 52 | Fire protection, lights, oxygen, APU, doors | L02/L06, R09 | `systems.cfg`, cockpit/exterior XML, aircraft state and EICAS | Correct virtual availability, indications and animations for supported controls. |
| P2 / 25, 31 | Electronic checklist interaction | L01/L03, T11/T12 | `B777_LowerEICAS_ECL.js`, input templates | Evaluate alternative cursor/button interaction given Captain Sim lower display limitations documented in README; only build original checklist logic from authorized evidence. |

## 9. Proposed evidence and calibration process

- Maintain a variant/effectivity table: aircraft model, engine model, airline configuration, hardware and avionics revision, measured units, source ID and exact section/page/date, value range, uncertainty, and implementation status. Do not conflate BEW with OEW, static thrust with installed thrust, calibrated speed with indicated/true speed, or gross mass with MTOW/MTW.
- For each behavior, derive a requirement in original words, identify the responsible sim variable/state owner, and specify test preconditions, stimulus, expected outputs and observable telemetry. Keep simulator limits and unsupported controls explicit.
- Establish baseline recordings before any tuning. Suggested matrix: aircraft variant x light/mid/heavy payload x ground/low/mid/high altitude x ISA and off-ISA x clean/configured. Record IAS/Mach, altitude, vertical speed, mass, fuel flow, thrust proxy, N1/N2, control deflections, trim, flap/gear, wind, AP/FD/A/T modes and relevant system state.
- Tune in order: dimensions/weight/CG → clean drag/lift → thrust and fuel → high-lift/landing/ground → guidance/FMC → systems/failure model. Change one mechanism at a time; use holdout flight conditions and preserve fallback/known-good configurations. Define tolerances after obtaining actual data and baseline noise, not arbitrary precision claims.
- Record confidence per requirement: **A** = applicable OEM/regulator data; **B** = OEM/regulator architecture or published research; **C** = public empirical proxy; **D** = undocumented assumption. Unknown must stay unknown until supported.
- Respect software and data licensing: cite source IDs and specific references rather than copying full copyrighted text or tables. Retain independent implementation, original UI and source code. Check data license before vendoring datasets; never add operator-restricted material to the distribution.
- Before implementation, follow the project's existing conventions and GitHub Spec Kit workflow (`github/spec-kit`): scope requirements, plan implementation and specify regression tests; no new code or Spec Kit installation is required for this research-only index.

## 10. What still needs to be acquired

- Authorized variant-specific FCOM/FCTM/QRH, including revisions and software/equipment effectivity, plus Honeywell FMS guide for the implemented blockpoint.
- Complete AFM/weight-and-balance/performance data, installed-engine cruise performance and flight test validation datasets (especially PW/RR and freighter variants).
- Exact AMM/system schematic and training material for electrical, hydraulics, pneumatic, fuel, air conditioning, APU, inertial, EICAS and FBW. Many are licensed; the registry identifies the manual families, not free downloads.
- Actual simulator telemetry and regression logs, including confirmation of 2020/2024 targets and Captain Sim control availability across all six packages.

The catalog is intentionally extensible. Add source entries with stable links, edition, variant scope, exact chapters and permission status, then tie evidence to requirements and tests. Public availability is not the same as permission to redistribute or certification-grade completeness.
