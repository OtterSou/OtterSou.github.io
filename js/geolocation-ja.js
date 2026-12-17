"use strict";

// DOM
const startStopBtn = document.getElementById("start-stop-btn");
const onceBtn = document.getElementById("once-btn");
const divLatLon = document.getElementById("latlon");
const divSpeed = document.getElementById("speed");
const divAlt = document.getElementById("alt");
const divDem = document.getElementById("dem");
const divAddress = document.getElementById("address");
const divDebug = document.getElementById("debug");
const cbHighAcc = document.getElementById("highacc-cb");
const selLatLon = document.getElementById("latlon-sel");
const selSpeed = document.getElementById("speed-sel");
const selLength = document.getElementById("length-sel");
const selRef = document.getElementById("ref-sel");
const cbDem = document.getElementById("dem-cb");
const cbAddress = document.getElementById("address-cb");
const cbDebug = document.getElementById("debug-cb");
const pCredits = document.getElementById("credits");

const UNITS = {
    speed: {
        mps: { label: "m/s", scale: 1.0 },
        kph: { label: "km/h", scale: 1 / 3.6 },
        mph: { label: "mph", scale: 1.609344 / 3.6 },
        kn: { label: "knot", scale: 1.852 / 3.6 },
    },
    alt: {
        m: { label: "m", scale: 1.0 },
        ft: { label: "ft", scale: 0.3048 },
    },
};
const COMPASS = [
    "北",
    "北北東",
    "北東",
    "東北東",
    "東",
    "東南東",
    "南東",
    "南南東",
    "南",
    "南南西",
    "南西",
    "西南西",
    "西",
    "西北西",
    "北西",
    "北北西",
    "北",
];
const PROVIDERS = {
    address: {
        base: "https://cyberjapandata.gsi.go.jp/xyz/lv01_plg",
        zoom: 14,
        suffix: "geojson",
    },
    jpgeo2024: {
        base: "/tile/jpgeo2024",
        zoom: 6,
        suffix: "png",
        credits: '<a href="https://service.gsi.go.jp/kiban/app/geoid/">ジオイド2024日本とその周辺+基準面補正パラメータ</a>を<a href="https://github.com/OtterSou/tile">XYZタイルに加工</a><br>測量法に基づく国土地理院長承認(使用)R 8JHs 681'
    },
    egm2008: {
        base: "/tile/egm2008",
        zoom: 6,
        suffix: "png",
        credits: '<a href="https://earth-info.nga.mil/">EGM2008</a>を<a href="https://github.com/OtterSou/tile">XYZタイルに加工</a>',
    },
    dem1a: {
        base: "https://cyberjapandata.gsi.go.jp/xyz/dem1a_png",
        zoom: 17,
        suffix: "png",
    },
    dem5a: {
        base: "https://cyberjapandata.gsi.go.jp/xyz/dem5a_png",
        zoom: 15,
        suffix: "png",
    },
    dem5b: {
        base: "https://cyberjapandata.gsi.go.jp/xyz/dem5b_png",
        zoom: 15,
        suffix: "png",
    },
    dem5c: {
        base: "https://cyberjapandata.gsi.go.jp/xyz/dem5c_png",
        zoom: 15,
        suffix: "png",
    },
    dem10b: {
        base: "https://cyberjapandata.gsi.go.jp/xyz/dem_png",
        zoom: 14,
        suffix: "png",
    },
    demgm: {
        base: "https://cyberjapandata.gsi.go.jp/xyz/demgm_png",
        zoom: 8,
        suffix: "png",
    },
};
const DEM_SOURCES = ["dem1a", "dem5a", "dem5b", "dem5c", "dem10b", "demgm"];

function deg2d(deg) {
    return deg.toFixed(5) + "°";
}

function deg2dm(deg) {
    let x = Math.round(Math.abs(deg) * 60000);
    let dmin = x % 60000;
    deg = (x - dmin) / 60000;
    const parts = [deg, "°", dmin < 10000 ? "0" : "", (dmin / 1000).toFixed(3), "'"];
    return parts.join("");
}

function deg2dms(deg) {
    let x = Math.round(Math.abs(deg) * 36000);
    let dsec = x % 600;
    x = (x - dsec) / 600;
    let min = x % 60;
    deg = (x - min) / 60;
    const parts = [deg, "°", min < 10 ? "0" : "", min, "'", dsec < 100 ? "0" : "", (dsec / 10).toFixed(1), '"'];
    return parts.join("");
}

const deg2x = {
    degree: deg2d,
    minute: deg2dm,
    second: deg2dms,
};

function distance(param1, param2) {
    const R = 6371009; // mean radius
    let dlat = ((param2.latitude - param1.latitude) * Math.PI) / 180;
    let mlat = ((param1.latitude + param2.latitude) * Math.PI) / 180;
    let dlon = (((param2.longitude - param1.longitude) * Math.PI) / 180) * Math.cos(mlat);
    let distance = R * Math.hypot(dlon, dlat);
    let heading = ((Math.atan2(dlon, dlat) * 180) / Math.PI + 360) % 360;
    return { distance: distance, heading: heading };
}

function latlon2tile(latlon, z) {
    let wx = (latlon.longitude / 360 + 0.5) * 2 ** z * 256;
    let wy = (0.5 - Math.asinh(Math.tan((latlon.latitude * Math.PI) / 180)) / (2 * Math.PI)) * 2 ** z * 256;
    let tx = Math.floor(wx / 256);
    let ty = Math.floor(wy / 256);
    return {
        x: tx,
        y: ty,
        px: Math.floor(wx - tx * 256),
        py: Math.floor(wy - ty * 256),
    };
}

function toggleBackground() {
    document.body.classList.toggle("dark");
}

function demDecodePixel(r, g, b) {
    const x = ((r - (r >= 128 ? 256 : 0)) * 256 + g) * 256 + b;
    return x == -8388608 ? null : x / 100;
}

function demLoader(blob) {
    return new Promise((resolve, reject) => {
        const img = new Image();

        img.onload = function () {
            try {
                const canvas = document.createElement("canvas");
                const width = img.width;
                const height = img.height;
                canvas.width = width;
                canvas.height = height;

                const ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0);
                const imageData = ctx.getImageData(0, 0, width, height);
                const data = imageData.data;

                const result = new Array(height);
                let i = 0;
                for (let y = 0; y < height; y++) {
                    const row = new Array(width);
                    for (let x = 0; x < width; x++) {
                        row[x] = demDecodePixel(data[i], data[i + 1], data[i + 2]);
                        i += 4;
                    }
                    result[y] = row;
                }
                resolve(result);
            } catch (e) {
                reject(e);
            }
        };
        img.onerror = reject;
        img.src = URL.createObjectURL(blob);
    });
}

const TileManager = {
    bytes: 0,
    cache: (() => {
        const cache = {};
        for (let key in PROVIDERS) {
            cache[key] = { x: null, y: null, data: null };
        }
        return cache;
    })(),
    fetch_xy: function (provider, x, y) {
        const meta = PROVIDERS[provider];
        if (meta === undefined) return Promise.reject(new Error(`provider '${provider}' not found`));
        if (x < 0 || x >= 2 ** meta.zoom || y < 0 || y >= 2 ** meta.zoom) {
            return Promise.reject(new Error("Tile out of range"));
        }
        const cached = this.cache[provider];
        if (x == cached.x && y == cached.y) {
            return cached.data;
        }
        const url = `${meta.base}/${meta.zoom}/${x}/${y}.${meta.suffix}`;
        const promise = fetch(url).then((res) => {
            [cached.x, cached.y] = [x, y];
            if (res.ok) {
                TileManager.bytes += Number.parseInt(res.headers.get("Content-Length"));
                if (meta.suffix == "png") {
                    // dem
                    return (cached.data = res.blob().then(demLoader));
                } else {
                    // json
                    return (cached.data = res.json());
                }
            } else {
                return (cached.data = Promise.resolve(null));
            }
        });
        return promise;
    },
    fetch_latlon_value: function (provider, latlon) {
        const meta = PROVIDERS[provider];
        if (meta === undefined || meta.suffix != "png") {
            return Promise.reject(new Error(`Provider '${provider}' is not a DEM tile`));
        }
        const txy = latlon2tile(latlon, meta.zoom);
        return this.fetch_xy(provider, txy.x, txy.y)
            .then((arr) => arr[txy.py][txy.px])
            .catch(() => null);
    },
};

const DispManager = {
    state: {
        seq: 0,
        latitude: null,
        longitude: null,
        accuracy: null,
        altitudeAccuracy: null,
        altitude: null,
        speed: null,
        realSpeed: false,
        heading: null,
        realHeading: false,
        undulation: null,
        groundAltitude: null,
        demRank: DEM_SOURCES.length,
        address: "-",
    },
    event: function (pos) {
        // TODO launch promises
        if (pos.latitude == null) {
            return;
        }
        const state = DispManager.state;
        const seq = (state.seq += 1);
        const keys = [
            "latitude",
            "longitude",
            "accuracy",
            "altitudeAccuracy",
            "altitude",
            "speed",
            "realSpeed",
            "heading",
            "realHeading",
        ];
        for (let key of keys) {
            state[key] = pos[key];
        }
        if (cbAddress.checked) {
            state.address = "取得中";
            AddressFinder.findAddress(pos).then((address) => {
                state.address = address;
                if (state.seq == seq) DispManager.update();
            });
        }
        state.undulation = null;
        if (selRef.value != 'none') {
            TileManager.fetch_latlon_value(selRef.value, pos).then((und) => {
                state.undulation = und;
                if (state.seq == seq) DispManager.update();
            });
        }
        state.groundAltitude = 0;
        state.demRank = DEM_SOURCES.length;
        if (cbDem.checked) {
            for (let rank in DEM_SOURCES) {
                let source = DEM_SOURCES[rank];
                TileManager.fetch_latlon_value(source, pos).then((alt) => {
                    if (alt != null && rank <= state.demRank) {
                        state.groundAltitude = alt;
                        state.demRank = rank;
                    }
                    if (state.seq == seq) DispManager.update();
                });
            }
        }
        DispManager.update();
    },
    update: function () {
        const state = DispManager.state;
        const parts = [];
        let speedUnit = UNITS.speed[selSpeed.value];
        let lengthUnit = UNITS.alt[selLength.value];
        // latlon
        if (state.latitude != null) {
            if (selLatLon.value == "decimal") {
                parts.push(state.latitude.toFixed(5));
                parts.push(", ");
                parts.push(state.longitude.toFixed(5));
            } else {
                const f = deg2x[selLatLon.value];
                parts.push(f(state.latitude));
                parts.push(state.latitude >= 0 ? "N" : "S");
                parts.push(" ");
                parts.push(f(state.longitude));
                parts.push(state.longitude >= 0 ? "E" : "W");
            }
            parts.push(" ± ", (state.accuracy / lengthUnit.scale).toFixed(), " ", lengthUnit.label);
            divLatLon.textContent = parts.join("");
        }
        // speed
        parts.splice(0);
        parts.push("<b>速度:</b> ");
        if (state.speed == null) {
            parts.push("- ", speedUnit.label);
        } else {
            parts.push((state.speed / speedUnit.scale).toFixed(1));
            parts.push(" ", speedUnit.label);
            parts.push(state.realSpeed ? "" : "*");
            if (state.heading != null && state.speed >= 1.0) {
                parts.push(", ", state.heading.toFixed(), "°");
                let compass = COMPASS[Math.round(state.heading / 22.5)];
                parts.push(" (", compass, ")");
                parts.push(state.realHeading ? "" : "*");
            }
        }
        divSpeed.innerHTML = parts.join("");
        // alt
        parts.splice(0);
        let altitude = state.altitude;
        if (selRef.value == 'none') {
            parts.push("<b>標高:</b> ");
            if (altitude == null) {
                parts.push("-");
            } else {
                parts.push((altitude / lengthUnit.scale).toFixed());
            }
            if (state.altitudeAccuracy != null) {
                parts.push(" ± ", (state.altitudeAccuracy / lengthUnit.scale).toFixed());
            }
            parts.push(" ", lengthUnit.label);
        } else {
            parts.push("<b>楕円体高:</b> ");
            if (altitude == null) {
                parts.push("-");
            } else {
                parts.push((altitude / lengthUnit.scale).toFixed());
            }
            if (state.altitudeAccuracy != null) {
                parts.push(" ± ", (state.altitudeAccuracy / lengthUnit.scale).toFixed());
            }
            parts.push(" ", lengthUnit.label, ", <b>標高</b>: ");
            if (altitude == null || state.undulation == null) {
                altitude = null;
                parts.push("- ", lengthUnit.label);
            } else {
                altitude = altitude - state.undulation - 0.402;
                parts.push((altitude / lengthUnit.scale).toFixed(), " ", lengthUnit.label);
            }
        }
        divAlt.innerHTML = parts.join("");
        // dem
        divDem.hidden = !cbDem.checked;
        parts.splice(0);
        parts.push("<b>地表標高:</b> ");
        if (state.groundAltitude == null) {
            parts.push("-");
        } else {
            parts.push((state.groundAltitude / lengthUnit.scale).toFixed());
        }
        parts.push(" ", lengthUnit.label, ", <b>対地高度</b>: ");
        if (altitude == null || state.groundAltitude == null) {
            parts.push("-");
        } else {
            parts.push(((altitude - state.groundAltitude) / lengthUnit.scale).toFixed());
        }
        parts.push(" ", lengthUnit.label);
        divDem.innerHTML = parts.join("");
        // address
        divAddress.hidden = !cbAddress.checked;
        parts.splice(0);
        divAddress.innerHTML = "<b>住所:</b> " + state.address;
        // debug
        divDebug.hidden = !cbDebug.checked;
        parts.splice(0);
        parts.push("#", state.seq);
        parts.push(", DEM出典: ", state.demRank < DEM_SOURCES.length ? DEM_SOURCES[state.demRank] : "-");
        parts.push(", タイルサイズ: ", (TileManager.bytes / 1048576).toFixed(2), " MB");
        divDebug.innerHTML = parts.join("");
    },
    updateCredits: function () {
        const parts = [];
        if (selRef.value != 'none') {
            parts.push(`ジオイドモデル: ${PROVIDERS[selRef.value].credits}`)
        }
        if (cbDem.checked) {
            parts.push('標高データ: 国土地理院 <a href="https://maps.gsi.go.jp/development/ichiran.html#dem">標高タイル</a>')
        }
        if (cbAddress.checked) {
            parts.push('住所データ: 国土地理院 住所タイル<br>住所は正確な所属を示すとは限りません。')
        }
        pCredits.innerHTML = parts.join('<br>')
        this.update();
    },
};

const AddressFinder = {
    isPointInPolygon: function (x, y, poly) {
        let wn = 0;
        let p1 = poly[0];
        let p2 = null;
        for (let i = 1; i < poly.length; i++) {
            p2 = poly[i];
            if (p1[1] <= y && p2[1] > y) {
                let t = (y - p1[1]) / (p2[1] - p1[1]);
                if (x < p1[0] + t * (p2[0] - p1[0])) {
                    wn++;
                }
            } else if (p1[1] > y && p2[1] <= y) {
                let t = (y - p1[1]) / (p2[1] - p1[1]);
                if (x < p1[0] + t * (p2[0] - p1[0])) {
                    wn--;
                }
            }
            p1 = p2;
        }
        return wn != 0;
    },
    isPointInFeature: function (x, y, feat) {
        let coord = feat.geometry.coordinates;
        if (feat.geometry.type != "MultiPolygon") {
            coord = [coord];
        }
        for (const hpoly of coord) {
            let hit = this.isPointInPolygon(x, y, hpoly[0]);
            for (let i = 1; hit && i < hpoly.length; i++) {
                hit = !this.isPointInPolygon(x, y, hpoly[i]);
            }
            if (hit) return true;
        }
        return false;
    },
    getFeatureInTile: function (latlon, tile) {
        if (tile == null) return null;
        for (const feat of tile.features) {
            if (this.isPointInFeature(latlon.longitude, latlon.latitude, feat)) {
                return feat;
            }
        }
        return null;
    },
    formatFeature: function (feat) {
        if (feat == null) {
            return "なし";
        } else {
            const props = feat.properties;
            return `${props.pref} \
<ruby>${props.muni}<rt>${props.muni_kana}</rt></ruby> \
<ruby>${props.LV01}<rt>${props.Lv01_kana}</rt></ruby>`;
        }
    },
    findAddress: function (latlon) {
        const txy = latlon2tile(latlon, 14);
        if (!(txy.x >= 13786 && txy.x <= 15200 && txy.y >= 5857 && txy.y <= 7242)) {
            return Promise.resolve(this.formatFeature(null));
        }
        return TileManager.fetch_xy("address", txy.x, txy.y)
            .then((tile) => this.getFeatureInTile(latlon, tile))
            .then(this.formatFeature)
            .catch(() => "取得失敗");
    },
};

const GPS = {
    isActive: false,
    id: null,
    params: null,
    toggleActive: function () {
        this.isActive = !this.isActive;
        cbHighAcc.disabled = this.isActive;
        const options = {
            enableHighAccuracy: cbHighAcc.checked,
        };
        if (this.isActive) {
            this.id = navigator.geolocation.watchPosition(this.onSuccess, this.onError, options);
            startStopBtn.textContent = "停止";
            onceBtn.disabled = true;
            divLatLon.textContent = "位置取得中";
            console.log("GPS started");
        } else {
            navigator.geolocation.clearWatch(this.id);
            startStopBtn.textContent = "開始";
            onceBtn.disabled = false;
            console.log("GPS paused");
        }
    },
    once: function () {
        const options = {
            enableHighAccuracy: cbHighAcc.checked,
        };
        navigator.geolocation.getCurrentPosition(this.onSuccess, this.onerror, options);
        startStopBtn.disabled = true;
        onceBtn.disabled = true;
        divLatLon.textContent = "位置取得中";
        cbHighAcc.disabled = true;
        console.log("GPS once");
    },
    onceEnd: function () {
        if (startStopBtn.disabled) {
            startStopBtn.disabled = false;
            onceBtn.disabled = false;
            cbHighAcc.disabled = false;
        }
    },
    onSuccess: function (pos) {
        const params = pos.toJSON().coords;
        params.timestamp = pos.timestamp;
        let dh = null;
        if (GPS.params == null || params.latitude == null || GPS.params.latitude == null) {
            params.dt = null;
        } else {
            params.dt = params.timestamp - GPS.params.timestamp;
            dh = distance(GPS.params, params);
        }
        params.realSpeed = params.speed != null;
        if (params.speed == null && dh != null) {
            params.speed = dh.distance / (params.dt / 1000);
        }
        params.realHeading = params.heading != null;
        if (params.heading == null && dh != null) {
            params.heading = dh.heading;
        }
        console.log(params);
        GPS.params = params;
        DispManager.event(params);
        GPS.onceEnd();
    },
    onError: function (err) {
        console.error(err.code, err.message);
        divLatLon.textContent = "Error: " + err.message;
        GPS.moveTo();
        GPS.onceEnd();
    },
    moveTo: function (lat = null, lon = null, alt = null) {
        const params = {
            timestamp: Date.now(),
            coords: {
                latitude: lat,
                longitude: lon,
                altitude: alt,
                accuracy: 100,
                altitudeAccuracy: null,
                heading: null,
                speed: null,
            },
        };
        params.toJSON = () => params;
        this.onSuccess(params);
    },
};

for (const k in UNITS.speed) {
    const elem = document.createElement("option");
    elem.value = k;
    elem.textContent = UNITS.speed[k].label;
    selSpeed.appendChild(elem);
}
selSpeed.value = 'kph'
for (const k in UNITS.alt) {
    const elem = document.createElement("option");
    elem.value = k;
    elem.textContent = UNITS.alt[k].label;
    selLength.appendChild(elem);
}

DispManager.updateCredits();
