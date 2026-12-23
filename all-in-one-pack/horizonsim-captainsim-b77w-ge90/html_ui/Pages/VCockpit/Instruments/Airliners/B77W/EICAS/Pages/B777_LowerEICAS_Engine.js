var B777_LowerEICAS_Engine;
(function (B777_LowerEICAS_Engine) {
    class Display extends Airliners.EICASTemplateElement {
        constructor() {
            super();
            this.isInitialised = false;
            this.allEngineInfos = new Array();
            this.N2Infos = new Array();
            this.barDisplays = new Array();
            this.oilQDisplays = new Array();
            this.ffValues = new Array();
            this.ffUnitLabel = null;
        }
        get templateID() { return "B777LowerEICASEngineTemplate"; }
        connectedCallback() {
            super.connectedCallback();
        }
        init(_eicas) {
            this.eicas = _eicas;
            var stateParent = this.querySelector("#EngineStates");
            this.allEngineInfos.push(new EngineInfo(this.eicas, 1, stateParent));
            this.allEngineInfos.push(new EngineInfo(this.eicas, 2, stateParent));

            this.ffValues.push(this.querySelector("#FFValue1"));
            this.ffValues.push(this.querySelector("#FFValue2"));
            this.ffUnitLabel = this.querySelector("#FFUnitLabel");

            this.barDisplays.push(new SecondaryBarDisplay(
                this.querySelector("#OilP1_Value"), this.querySelector("#OilP1_Pointer"),
                this.allEngineInfos[0].getOilPValue.bind(this.allEngineInfos[0]),
                { min: 0, max: 100, bottomY: 336, topY: 256, precision: 0, dangerLow: 10, amberLow: 25 }
            ));
            this.barDisplays.push(new SecondaryBarDisplay(
                this.querySelector("#OilP2_Value"), this.querySelector("#OilP2_Pointer"),
                this.allEngineInfos[1].getOilPValue.bind(this.allEngineInfos[1]),
                { min: 0, max: 100, bottomY: 336, topY: 256, precision: 0, dangerLow: 10, amberLow: 25 }
            ));

            this.barDisplays.push(new SecondaryBarDisplay(
                this.querySelector("#OilT1_Value"), this.querySelector("#OilT1_Pointer"),
                this.allEngineInfos[0].getOilTValue.bind(this.allEngineInfos[0]),
                { min: 0, max: 160, bottomY: 442, topY: 362, precision: 0, amberHigh: 132, dangerHigh: 143 }
            ));
            this.barDisplays.push(new SecondaryBarDisplay(
                this.querySelector("#OilT2_Value"), this.querySelector("#OilT2_Pointer"),
                this.allEngineInfos[1].getOilTValue.bind(this.allEngineInfos[1]),
                { min: 0, max: 160, bottomY: 442, topY: 362, precision: 0, amberHigh: 132, dangerHigh: 143 }
            ));

            this.oilQDisplays.push(new OilQuantityDisplay(
                this.querySelector("#OilQ1_Value"), this.querySelector("#OilQ1_Box"), this.querySelector("#OilQ1_Lo"),
                this.allEngineInfos[0].getOilQValue.bind(this.allEngineInfos[0]), 5
            ));
            this.oilQDisplays.push(new OilQuantityDisplay(
                this.querySelector("#OilQ2_Value"), this.querySelector("#OilQ2_Box"), this.querySelector("#OilQ2_Lo"),
                this.allEngineInfos[1].getOilQValue.bind(this.allEngineInfos[1]), 5
            ));

            this.barDisplays.push(new SecondaryBarDisplay(
                this.querySelector("#VIB1_Value"), this.querySelector("#VIB1_Pointer"),
                this.allEngineInfos[0].getVIBValue.bind(this.allEngineInfos[0]),
                { min: 0, max: 5, bottomY: 582, topY: 512, precision: 1, amberHigh: 4.0 }
            ));
            this.barDisplays.push(new SecondaryBarDisplay(
                this.querySelector("#VIB2_Value"), this.querySelector("#VIB2_Pointer"),
                this.allEngineInfos[1].getVIBValue.bind(this.allEngineInfos[1]),
                { min: 0, max: 5, bottomY: 582, topY: 512, precision: 1, amberHigh: 4.0 }
            ));

            var gaugeTemplate = this.querySelector("#GaugeTemplate2");
            if (gaugeTemplate != null) {
                this.N2Infos.push(new B777_EICAS_Gauge_N2(1, this.querySelector("#N2_1_GAUGE"), gaugeTemplate, false));
                this.N2Infos.push(new B777_EICAS_Gauge_N2(2, this.querySelector("#N2_2_GAUGE"), gaugeTemplate, false));
                gaugeTemplate.remove();
            }
            this.isInitialised = true;
        }
        update(_deltaTime) {
            if (!this.isInitialised) {
                return;
            }
            for (var i = 0; i < this.allEngineInfos.length; ++i) {
                this.allEngineInfos[i].refresh(_deltaTime);   //FF
            }
            for (var j = 0; j < this.N2Infos.length; ++j) {
                if (this.N2Infos[j] != null) {
                    this.N2Infos[j].update(_deltaTime); //N2
                }
            }
            for (var k = 0; k < this.barDisplays.length; ++k) {
                this.barDisplays[k].refresh(); //all except N2 and FF
            }
            for (var m = 0; m < this.oilQDisplays.length; ++m) {
                this.oilQDisplays[m].refresh();
            }
            this.updateFuelFlow();
        }
        //for FF
        // Former scale: definition.maxValue = 100;  //500
        updateFuelFlow() {
            var isKg = (typeof WTDataStore === "undefined") || WTDataStore.get("OPTIONS_UNITS", "KG") === "KG";
            if (this.ffUnitLabel != null) {
                this.ffUnitLabel.textContent = isKg ? "KG/HR X1000" : "LB/HR X1000";
            }
            var weightPerGallon = SimVar.GetSimVarValue("FUEL WEIGHT PER GALLON", isKg ? "kilogram" : "pounds");
            for (var i = 0; i < 2; i++) {
                var el = this.ffValues[i];
                if (el == null) {
                    continue;
                }
                var gph = SimVar.GetSimVarValue("ENG FUEL FLOW GPH:" + (i + 1), "gallons per hour");
                if (Number.isFinite(gph) && Number.isFinite(weightPerGallon) && weightPerGallon > 0) {
                    // Boeing 777 EICAS displays fuel flow in x1000 kg/hr or lb/hr.
                    var flow = Math.max(0, gph) * weightPerGallon / 1000;
                    el.textContent = flow.toFixed(1);
                } else {
                    el.textContent = "---";
                }
            }
        }
    }
    B777_LowerEICAS_Engine.Display = Display;

    class SecondaryBarDisplay {
        constructor(_textEl, _pointerEl, _getValue, _config) {
            this.textEl = _textEl;
            this.pointerEl = _pointerEl;
            this.getValue = _getValue;
            this.config = _config;
            this.baseTextClass = _textEl ? (_textEl.getAttribute("class") || "") : "";
            this.currentValue = null;
            this.currentStatus = "";
            this.refresh(true);
        }
        refresh(_force) {
            if (!this.getValue) {
                return;
            }
            var raw = this.getValue();
            var valid = Number.isFinite(raw);
            var status = "normal";
            if (valid) {
                if (this.config.dangerLow !== undefined && raw <= this.config.dangerLow) {
                    status = "danger";
                } else if (this.config.dangerHigh !== undefined && raw >= this.config.dangerHigh) {
                    status = "danger";
                } else if (this.config.amberLow !== undefined && raw <= this.config.amberLow) {
                    status = "warning";
                } else if (this.config.amberHigh !== undefined && raw >= this.config.amberHigh) {
                    status = "warning";
                }
            }
            if (!_force && raw === this.currentValue && status === this.currentStatus) {
                return;
            }
            this.currentValue = raw;
            this.currentStatus = status;

            if (this.textEl != null) {
                this.textEl.textContent = valid ? raw.toFixed(this.config.precision) : "---";
                var textCls = this.baseTextClass;
                if (status === "warning" || status === "danger") {
                    textCls = textCls ? (textCls + " " + status) : status;
                }
                this.textEl.setAttribute("class", textCls);
            }
            if (this.pointerEl != null) {
                if (!valid) {
                    this.pointerEl.style.display = "none";
                } else {
                    var clamped = Utils.Clamp(raw, this.config.min, this.config.max);
                    var ratio = (clamped - this.config.min) / (this.config.max - this.config.min);
                    var y = this.config.bottomY - ratio * (this.config.bottomY - this.config.topY);
                    this.pointerEl.style.display = "";
                    this.pointerEl.setAttribute("transform", "translate(0, " + y.toFixed(2) + ")");
                    var ptrCls = "barPointer";
                    if (status === "warning" || status === "danger") {
                        ptrCls += " " + status;
                    }
                    this.pointerEl.setAttribute("class", ptrCls);
                }
            }
        }
    }

    class OilQuantityDisplay {
        constructor(_textEl, _boxEl, _loEl, _getValue, _lowThreshold) {
            this.textEl = _textEl;
            this.boxEl = _boxEl;
            this.loEl = _loEl;
            this.getValue = _getValue;
            this.lowThreshold = _lowThreshold;
            this.baseTextClass = _textEl ? (_textEl.getAttribute("class") || "") : "";
            this.currentValue = null;
            this.currentLow = null;
            this.refresh(true);
        }
        refresh(_force) {
            if (!this.getValue) {
                return;
            }
            var raw = this.getValue();
            var valid = Number.isFinite(raw);
            var isLow = valid && raw >= 0 && raw <= this.lowThreshold;
            if (!_force && raw === this.currentValue && isLow === this.currentLow) {
                return;
            }
            this.currentValue = raw;
            this.currentLow = isLow;
            if (this.textEl != null) {
                this.textEl.textContent = valid ? Math.max(0, raw).toFixed(0) : "---";
                var cls = this.baseTextClass + (isLow ? " low" : "");
                this.textEl.setAttribute("class", cls);
            }
            if (this.boxEl != null) {
                this.boxEl.setAttribute("class", isLow ? "oilQtyBox low" : "oilQtyBox");
            }
            if (this.loEl != null) {
                this.loEl.setAttribute("class", isLow ? "oilQtyLo low" : "oilQtyLo");
            }
        }
    }

    class B777_EICAS_Gauge {
    }

    class B777_EICAS_CircleGauge extends B777_EICAS_Gauge {
        constructor(_engineIndex, _root, _template, _hideIfN1IsZero) {
            super();
            this.engineIndex = 0;
            this.currentValue = null;
            this.gaugeNode = null;
            this.valueText = null;
            this.fill = null;
            this.fillPathD = "";
            this.fillCenter = new Vec2();
            this.fillRadius = 0;
            this.defaultMarkerTransform = "";
            this.whiteMarker = null;
            this.redMarker = null;
            this.hideIfN1IsZero = false;
            this.engineIndex = _engineIndex;
            this.root = _root;
            this.hideIfN1IsZero = _hideIfN1IsZero;

            if ((this.root != null) && (_template != null)) {
                var clone = _template.cloneNode(true);
                clone.removeAttribute("id");
                this.root.appendChild(clone);
                this.gaugeNode = clone;
                this.valueText = this.root.querySelector(".valueText");
                this.fill = this.root.querySelector(".fill");
                this.whiteMarker = this.root.querySelector(".normalMarker");
                this.redMarker = this.root.querySelector(".dangerMarker");

                if (this.fill != null) {
                    var fillPathDSplit = this.fill.getAttribute("d").split(" ");
                    for (var i = 0; i < fillPathDSplit.length; i++) {
                        if (this.fillRadius > 0) {
                            if (fillPathDSplit[i].charAt(0) == "L") {
                                this.fillCenter.x = parseInt(fillPathDSplit[i].replace("L", ""), 10);
                                this.fillCenter.y = parseInt(fillPathDSplit[i + 1], 10);
                            }
                            this.fillPathD += " " + fillPathDSplit[i];
                        } else if (fillPathDSplit[i].charAt(0) == "A") {
                            this.fillRadius = parseInt(fillPathDSplit[i].replace("A", ""), 10);
                            this.fillPathD = fillPathDSplit[i];
                        }
                    }
                }
                if (this.whiteMarker != null) {
                    this.defaultMarkerTransform = this.whiteMarker.getAttribute("transform");
                }
                if (this.redMarker != null) {
                    var redAngle = (this.getRedlineValue() / this.getMaxScaleValue()) * B777_EICAS_CircleGauge.MAX_ANGLE;
                    this.redMarker.setAttribute("transform", this.defaultMarkerTransform + " rotate(" + redAngle.toFixed(2) + ")");
                }
            }
            this.refresh(0, true);
        }
        getMaxScaleValue() {
            return 125;
        }
        getRedlineValue() {
            return 121;
        }
        update(_deltaTime) {
            this.refresh(this.getCurrentValue());
        }
        refresh(_value, _force) {
            if ((_value !== this.currentValue) || _force) {
                this.currentValue = _value;
                var valid = Number.isFinite(_value);
                var hide = false;
                if (this.hideIfN1IsZero && SimVar.GetSimVarValue("ENG N1 RPM:" + this.engineIndex, "percent") < 0.1) {
                    hide = true;
                }
                if (this.valueText != null) {
                    if (hide) {
                        this.valueText.textContent = "";
                    } else if (!valid) {
                        this.valueText.textContent = "---";
                    } else {
                        this.valueText.textContent = Math.max(0, _value).toFixed(1);
                    }
                }
                var isDanger = valid && _value >= this.getRedlineValue();
                if (this.gaugeNode != null) {
                    this.gaugeNode.setAttribute("class", isDanger ? "gauge danger" : "gauge");
                }
                if (!valid || hide) {
                    if (this.whiteMarker != null) {
                        this.whiteMarker.style.display = "none";
                    }
                    if (this.fill != null) {
                        this.fill.setAttribute("d", "");
                    }
                    return;
                }
                var clamped = Utils.Clamp(_value, 0, this.getMaxScaleValue());
                var angle = (clamped / this.getMaxScaleValue()) * B777_EICAS_CircleGauge.MAX_ANGLE;
                if (this.whiteMarker != null) {
                    this.whiteMarker.style.display = "";
                    this.whiteMarker.setAttribute("transform", this.defaultMarkerTransform + " rotate(" + Math.max(angle, 0.001).toFixed(2) + ")");
                }
                if (this.fill != null) {
                    if (clamped <= 0.05) {
                        this.fill.setAttribute("d", "");
                    } else {
                        var rad = angle * B777_EICAS_CircleGauge.DEG_TO_RAD;
                        var x = (Math.cos(rad) * this.fillRadius) + this.fillCenter.x;
                        var y = (Math.sin(rad) * this.fillRadius) + this.fillCenter.y;
                        this.fill.setAttribute("d", "M" + x.toFixed(2) + " " + y.toFixed(2) + " " + this.fillPathD.replace("0 0 0", (angle <= 180) ? "0 0 0" : "0 1 0"));
                    }
                }
            }
        }
    }

    B777_EICAS_CircleGauge.MAX_ANGLE = 210;
    B777_EICAS_CircleGauge.WARNING_ANGLE = 202;
    B777_EICAS_CircleGauge.DEG_TO_RAD = (Math.PI / 180);

    class B777_EICAS_Gauge_N2 extends B777_EICAS_CircleGauge {
        getCurrentValue() {
            return SimVar.GetSimVarValue("ENG N2 RPM:" + this.engineIndex, "percent");
        }
        getMaxScaleValue() {
            return 125;
        }
        getRedlineValue() {
            // GE90-115B maximum N2 operating limit (TCDS E00049EN / FCOM).
            return 121.0;
        }
        valueToPercentage(_value) {
            return Utils.Clamp(_value, 0, 125);
        }
    }

    class EngineInfo {
        constructor(_eicas, _engineId, _engineStateParent) {
            this.eicas = _eicas;
            this.engineId = _engineId;
            if (_engineStateParent != null) {
                this.stateText = _engineStateParent.querySelector("#Engine" + this.engineId + "_State");
            }
        }

        getOilPValue() {
            return SimVar.GetSimVarValue("ENG OIL PRESSURE:" + this.engineId, "psi");
        }
        getOilTValue() {
            return SimVar.GetSimVarValue("ENG OIL TEMPERATURE:" + this.engineId, "celsius");
        }
        getOilQValue() {
            return SimVar.GetSimVarValue("ENG OIL QUANTITY:" + this.engineId, "percent scaler 16k") * 0.001;
        }
        getVIBValue() {
            var vib = SimVar.GetSimVarValue("ENG VIBRATION:" + this.engineId, "Number");
            return Number.isFinite(vib) ? Math.abs(vib) : NaN;
        }
        refresh(_deltaTime) {
            if (this.stateText == null || !this.eicas || typeof this.eicas.getEngineState !== "function") {
                return;
            }
            var state = this.eicas.getEngineState(this.engineId);
            switch (state) {
                case B777_EngineState.AUTOSTART:
                    this.stateText.textContent = "AUTOSTART";
                    this.stateText.setAttribute("class", "white");
                    break;
                case B777_EngineState.RUNNING:
                    this.stateText.textContent = "RUNNING";
                    this.stateText.setAttribute("class", "");
                    break;
                default:
                    this.stateText.textContent = "";
                    this.stateText.setAttribute("class", "");
                    break;
            }
        }
    }

})(B777_LowerEICAS_Engine || (B777_LowerEICAS_Engine = {}));
customElements.define("b777-lower-eicas-engine", B777_LowerEICAS_Engine.Display);
