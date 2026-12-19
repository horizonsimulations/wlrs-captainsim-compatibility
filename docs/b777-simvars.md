# B77W electrical signals

The ELEC display reads the aircraft state. It never commands bus connections. The overhead switches inherit the BOEING parameter from Electrical_Panel in m773_305_interior.xml. Keep the installed Asobo event mapping and both external-power indices.

| Signal | Meaning |
| --- | --- |
| `ELECTRICAL MAIN BUS VOLTAGE:1/4/5` | Center tie, left main and right main. Each requires at least 26 V for the energized indication. |
| `L:XMLVAR_BusLeftToMain_Connected`, `L:XMLVAR_BusRightToMain_Connected` | Native bus 1 to 4 and bus 1 to 5 connections sampled by XML at 1 Hz. |
| `L:B777_BUS_TIE_L_STATUS`, `L:B777_BUS_TIE_R_STATUS` | 0 before the first sample, 1 for native connected, 2 for disconnected, 3 for pulled breaker. Pulled takes precedence. |
| `EXTERNAL POWER AVAILABLE`, `EXTERNAL POWER ON` | 1 is primary on right main, 2 secondary on left main. The source box and downstream path can differ. |
| `ELECTRICAL GENALT BUS VOLTAGE:1/2/3` | Left generator, right generator and APU generator. Also check switch and combustion or APU generator active. |

The display can distinguish closed without power, conducting, open and isolated. For a normal open AUTO contact it requires an independent AUTO indication. The installed Asobo switch maps the connection itself to selection. A native automatic opening with no independent switch signal can therefore look like OFF. Verify this in MSFS with both engine generators. The XFR and DC text uses each main as a proxy. The package has no dedicated XFR or rectifier buses.

The APU battery charger uses bus 7. All eight supplied FLT presets set both incoming feeds to zero. The 10 Hz controller prioritizes bus 5 and permits bus 1 with an active APU generator. A new feed waits for an observed break. Each toggle waits for a feedback edge or ten ticks before retry. Test saved flights separately, especially if event latency exceeds one second.

See the [MSFS 2020 electrical variables](https://docs.flightsimulator.com/html/Programming_Tools/SimVars/Aircraft_SimVars/Aircraft_Electrics_Variables.htm) and the pilot's LATAM FCOM sections 6.10 and 6.20.
