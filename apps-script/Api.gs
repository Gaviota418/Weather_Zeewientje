/**
 * Api.gs – levert de data voor de meteogram-app op GitHub Pages.
 *
 *  /exec?format=json    → data als JSON
 *       &van=ISO&tot=ISO   optioneel tijdvenster (standaard: -24 u tot +48 u)
 *  /exec                → korte pagina met een link naar de app
 *
 * Ook: de KMI-verwachting (ALARO), zie onderaan. Eenmalig installKMITrigger uitvoeren.
 *
 * De app zelf staat op https://gaviota418.github.io/Weather_Zeewientje/ (Index.html is niet meer nodig).
 */

const APP_URL = "https://gaviota418.github.io/Weather_Zeewientje/";

const API_FIELDS = [
  "record_type", "source_timestamp", "chart_timestamp",
  "temperature", "dew_point", "humidity",
  "precipitation_period", "precipitation_probability",
  "wind_speed", "wind_speed_kmh", "wind_gust", "wind_gust_kmh", "wind_direction",
  "solar_irradiance", "uv_index", "icon", "pressure"
];

function doGet(e) {
  const p = (e && e.parameter) || {};

  if (p.format === "json" || (e && e.pathInfo === "json")) {
    let body;
    try {
      body = getMeteogramData(p.van, p.tot);
    } catch (err) {
      body = { error: String(err && err.message || err) };
    }
    return ContentService
      .createTextOutput(JSON.stringify(body))
      .setMimeType(ContentService.MimeType.JSON);
  }

  return HtmlService.createHtmlOutput(
    '<p style="font:16px sans-serif">De meteogram staat nu op ' +
    '<a href="' + APP_URL + '" target="_top">' + APP_URL + '</a>.</p>'
  ).setTitle("Meteogram Wijngaard");
}

/** De data voor de app (ook bruikbaar vanuit de editor om te testen). */
function getMeteogramData(vanIso, totIso) {
  const nu = Date.now();
  const van = vanIso ? new Date(vanIso) : new Date(nu - 24 * 3600e3);
  const tot = totIso ? new Date(totIso) : new Date(nu + 48 * 3600e3);

  const cache = CacheService.getScriptCache();
  const cacheKey = "mg_" + Math.floor(van.getTime() / 6e5) + "_" + Math.floor(tot.getTime() / 6e5);
  const hit = cache.get(cacheKey);
  if (hit) return JSON.parse(hit);

  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Weather_Combined");
  if (!sh || sh.getLastRow() < 2) {
    return { bijgewerkt: new Date().toISOString(), station: "", laatste: null, data: [] };
  }

  const values = sh.getDataRange().getValues();
  const headers = values.shift();
  const idx = {};
  headers.forEach((h, i) => (idx[h] = i));

  const tijd = r => {
    const s = r[idx.source_timestamp];
    const d = s ? new Date(s) : new Date(r[idx.chart_timestamp]);
    return d;
  };
  const schoon = v => (v instanceof Date ? v.toISOString() : v === "" ? null : v);
  const naarObject = r => {
    const o = {};
    API_FIELDS.forEach(f => (o[f] = idx[f] === undefined ? null : schoon(r[idx[f]])));
    if (!o.source_timestamp) o.source_timestamp = tijd(r).toISOString();
    return o;
  };

  const data = [];
  let laatste = null;
  let station = "";
  const vandaag = Utilities.formatDate(new Date(), "Europe/Brussels", "yyyy-MM-dd");
  let regenVandaag = 0;
  /* dagwaarden van de laatste 35 dagen (voor de waterbalans): min/max temperatuur en regen */
  const sinds = new Date(nu - 35 * 24 * 3600e3);
  const dagen = {};
  /* metingen per uur (laatste 31 dagen) om met de gearchiveerde verwachting te vergelijken */
  const gemetenPerUur = {};
  /* seizoensdagen (meeldauwmodellen, Huglin, BEDD): uurgemiddelden sinds 1 januari vorig jaar */
  const seizoenVan = new Date(new Date().getFullYear() - 1, 0, 1);
  const seizoenUren = {};   // "jjjj-MM-dd HH" → [som T, aantal T, regen]
  const seizoenMinMax = {}; // dag → { tmin, tmax, n35 }

  values.forEach(r => {
    const t = tijd(r);
    if (isNaN(t)) return;
    const isCurrent = r[idx.record_type] === "current";

    if (isCurrent) {
      if (!laatste || t > new Date(laatste.source_timestamp)) laatste = naarObject(r);
      if (idx.station_name !== undefined && r[idx.station_name]) station = r[idx.station_name];
      const dag = Utilities.formatDate(t, "Europe/Brussels", "yyyy-MM-dd");
      if (dag === vandaag) {
        regenVandaag += Number(r[idx.precipitation_period]) || 0;
      }
      if (t >= sinds) {
        const uur = Math.round(t.getTime() / 3600e3);
        if (!gemetenPerUur[uur]) gemetenPerUur[uur] = {
          T: r[idx.temperature] === "" ? null : Number(r[idx.temperature]),
          P: r[idx.precipitation_period] === "" ? null : Number(r[idx.precipitation_period]),
          W: r[idx.wind_speed_kmh] === "" ? null : Number(r[idx.wind_speed_kmh])
        };
        const T = Number(r[idx.temperature]);
        const d = dagen[dag] || (dagen[dag] = { dag: dag, tmin: null, tmax: null, regen: 0, n: 0 });
        if (r[idx.temperature] !== "" && !isNaN(T)) {
          d.tmin = d.tmin == null ? T : Math.min(d.tmin, T);
          d.tmax = d.tmax == null ? T : Math.max(d.tmax, T);
          d.n++;
        }
        d.regen += Number(r[idx.precipitation_period]) || 0;
      }
      if (t >= seizoenVan) {
        const sleutel = Utilities.formatDate(t, "Europe/Brussels", "yyyy-MM-dd HH");
        const u = seizoenUren[sleutel] || (seizoenUren[sleutel] = [0, 0, 0]);
        const Ts = Number(r[idx.temperature]);
        if (r[idx.temperature] !== "" && !isNaN(Ts)) {
          u[0] += Ts; u[1]++;
          const sd = sleutel.slice(0, 10);
          const mm = seizoenMinMax[sd] || (seizoenMinMax[sd] = { tmin: Ts, tmax: Ts, n35: 0 });
          mm.tmin = Math.min(mm.tmin, Ts); mm.tmax = Math.max(mm.tmax, Ts);
          if (Ts >= 35) mm.n35++;
        }
        u[2] += Number(r[idx.precipitation_period]) || 0;
      }
    }
    if (t >= van && t <= tot) data.push(naarObject(r));
  });

  const loc = stationLocation_();
  const seizoen = seizoenDagen_(seizoenUren, seizoenMinMax);
  seizoen.aangevuld = vulSeizoenAan_(seizoen.dagen, loc);
  const result = {
    bijgewerkt: new Date().toISOString(),
    lat: loc ? loc.lat : null,
    lon: loc ? loc.lon : null,
    station: station,
    van: van.toISOString(),
    tot: tot.toISOString(),
    regen_vandaag: Math.round(regenVandaag * 10) / 10,
    laatste: laatste,
    dagen: Object.keys(dagen).sort().map(k => dagen[k]),
    vergelijking: forecastPairs_(gemetenPerUur, nu),
    vergelijking_kmi: forecastPairs_(gemetenPerUur, nu, "KMI_archief"),
    seizoen: seizoen,
    kmi: kmiRows_(van, tot),
    data: data
  };

  try { cache.put(cacheKey, JSON.stringify(result), 600); } catch (err) { /* te groot voor cache: geen probleem */ }
  return result;
}

/** Leeg de cache na een nieuwe meting, zodat de app meteen de nieuwste data toont. */
function clearMeteogramCache_() {
  // CacheService kan niet op patroon wissen; we wissen de sleutels van het standaardvenster.
  const nu = Date.now();
  const keys = [];
  for (let off = -1; off <= 1; off++) {
    const base = Math.floor(nu / 3600e3) * 3600e3 + off * 3600e3;
    keys.push("mg_" + Math.floor((base - 24 * 3600e3) / 6e5) + "_" + Math.floor((base + 48 * 3600e3) / 6e5));
  }
  CacheService.getScriptCache().removeAll(keys);
}

/** Coördinaten van het station (voor zonsopgang/-ondergang). Eén keer opgehaald en bewaard in
 *  Scripteigenschappen STATION_LAT / STATION_LON. Je kunt ze daar ook zelf invullen. */
function stationLocation_() {
  const props = PropertiesService.getScriptProperties();
  const lat = props.getProperty("STATION_LAT"), lon = props.getProperty("STATION_LON");
  if (lat && lon) return { lat: Number(lat), lon: Number(lon) };
  try {
    const res = UrlFetchApp.fetch("https://api.weatherxm.com/api/v1/cells/" + CELL_ID + "/devices", getOptions_());
    if (res.getResponseCode() !== 200) return null;
    const data = JSON.parse(res.getContentText());
    const dev = Array.isArray(data) ? data[0] : data;
    const loc = (dev && (dev.location || dev.geometry || dev.coordinates)) || dev || {};
    const la = loc.lat != null ? loc.lat : loc.latitude;
    const lo = loc.lon != null ? loc.lon : (loc.lng != null ? loc.lng : loc.longitude);
    if (la == null || lo == null) return null;
    props.setProperties({ STATION_LAT: String(la), STATION_LON: String(lo) });
    return { lat: Number(la), lon: Number(lo) };
  } catch (err) {
    return null;
  }
}

/** Paren [tijd, verwachte T, gemeten T, verwachte regen, gemeten regen, verwachte wind, gemeten wind]
 *  voor elk gearchiveerd uur van de laatste 30 dagen waarvan ook een meting bestaat. */
function forecastPairs_(gemeten, nu, tabblad) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tabblad || "Verwachting_archief");
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues();
  const van = nu - 30 * 24 * 3600e3, out = [];
  const num = x => (x === "" || x === null || isNaN(Number(x))) ? null : Math.round(Number(x) * 10) / 10;
  v.forEach(r => {
    const t = new Date(r[2]).getTime();
    if (isNaN(t) || t < van || t > nu) return;
    const m = gemeten[Math.round(t / 3600e3)];
    if (!m) return;
    out.push([new Date(t).toISOString(), num(r[3]), num(m.T), num(r[5]), num(m.P), num(r[7]), num(m.W)]);
  });
  return out;
}

/** Dagwaarden voor de seizoensmodellen. Per uur wordt eerst gemiddeld (er kunnen meerdere metingen
 *  per uur zijn), daarna per dag samengevat:
 *  n = aantal uren met data, tgem = gemiddelde van de uren, h2130 = langste reeks aaneengesloten uren
 *  van 21–30 °C (Gubler-Thomas), h35 = aantal metingen ≥ 35 °C. */
function seizoenDagen_(uren, minMax) {
  const r1 = x => (x == null || isNaN(x)) ? null : Math.round(x * 10) / 10;
  const perDag = {};
  Object.keys(uren).sort().forEach(k => {
    const dag = k.slice(0, 10), u = uren[k];
    const d = perDag[dag] || (perDag[dag] = { uren: [], regen: 0 });
    d.regen += u[2];
    if (u[1]) d.uren.push([Number(k.slice(11, 13)), u[0] / u[1]]);
  });
  const dagen = Object.keys(perDag).sort().map(dag => {
    const d = perDag[dag], mm = minMax[dag] || {};
    let run = 0, best = 0, vorig = null, som = 0;
    d.uren.forEach(([h, T]) => {
      if (vorig != null && h !== vorig + 1) run = 0;
      if (T >= 21 && T <= 30) { run++; best = Math.max(best, run); } else run = 0;
      vorig = h; som += T;
    });
    return {
      dag: dag, n: d.uren.length, tmin: r1(mm.tmin), tmax: r1(mm.tmax),
      tgem: d.uren.length ? r1(som / d.uren.length) : null, regen: r1(d.regen),
      h2130: best, h35: mm.n35 || 0
    };
  });
  return { eerste: dagen.length ? dagen[0].dag : null, dagen: dagen };
}

/** Vult ontbrekende of onvolledige dagen (minder dan 18 uur data) van 1 april tot 31 oktober aan met
 *  de ERA5-heranalyse van Open-Meteo (gratis, geen sleutel nodig). Zo kloppen Huglin en BEDD ook voor
 *  het eerste jaar, toen het station pas op 15 mei begon. Opgehaalde dagen worden per jaar bewaard in
 *  de Scripteigenschappen (ERA5_jjjj), zodat dit maar één keer gebeurt. Geeft het aantal aangevulde
 *  dagen terug. ERA5 loopt ongeveer 5 dagen achter; recentere gaten blijven open. */
function vulSeizoenAan_(dagen, loc) {
  if (!loc || !dagen.length) return 0;
  const tz = "Europe/Brussels";
  const volgende = d => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
  const grens = Utilities.formatDate(new Date(Date.now() - 6 * 864e5), tz, "yyyy-MM-dd");
  const opDag = {};
  dagen.forEach(d => (opDag[d.dag] = d));
  const props = PropertiesService.getScriptProperties();
  const eersteJaar = Number(dagen[0].dag.slice(0, 4));
  const ditJaar = Number(grens.slice(0, 4));
  let aantal = 0;
  for (let y = eersteJaar; y <= ditJaar; y++) {
    const ontbreekt = [];
    for (let d = y + "-04-01"; d <= y + "-10-31" && d <= grens; d = volgende(d)) {
      if (!opDag[d] || opDag[d].n < 18) ontbreekt.push(d);
    }
    if (!ontbreekt.length) continue;
    const sleutel = "ERA5_" + y;
    let bewaard = {};
    try { bewaard = JSON.parse(props.getProperty(sleutel) || "{}"); } catch (e) { bewaard = {}; }
    const nodig = ontbreekt.filter(d => !bewaard[d]);
    if (nodig.length) {
      try {
        const url = "https://archive-api.open-meteo.com/v1/archive?latitude=" + loc.lat + "&longitude=" + loc.lon +
          "&start_date=" + nodig[0] + "&end_date=" + nodig[nodig.length - 1] +
          "&daily=temperature_2m_min,temperature_2m_max,temperature_2m_mean,precipitation_sum&timezone=Europe%2FBrussels";
        const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
        if (res.getResponseCode() === 200) {
          const j = JSON.parse(res.getContentText()).daily || {};
          const r1 = x => x == null ? null : Math.round(x * 10) / 10;
          (j.time || []).forEach((d, i) => {
            const lo = j.temperature_2m_min[i], hi = j.temperature_2m_max[i];
            if (lo == null || hi == null) return;
            if (opDag[d] && opDag[d].n >= 18) return;   // eigen meting gaat voor
            bewaard[d] = [r1(lo), r1(hi), r1(j.temperature_2m_mean[i]), r1(j.precipitation_sum[i]) || 0];
          });
          props.setProperty(sleutel, JSON.stringify(bewaard));
        }
      } catch (err) { /* geen verbinding: volgende keer opnieuw */ }
    }
    ontbreekt.forEach(d => {
      const c = bewaard[d];
      if (!c) return;
      const nieuw = { dag: d, n: 24, tmin: c[0], tmax: c[1], tgem: c[2], regen: c[3], h2130: null, h35: null, bron: "era5" };
      if (opDag[d]) Object.assign(opDag[d], nieuw); else { dagen.push(nieuw); opDag[d] = nieuw; }
      aantal++;
    });
  }
  dagen.sort((a, b) => (a.dag < b.dag ? -1 : a.dag > b.dag ? 1 : 0));
  return aantal;
}

/* ===================== KMI-verwachting (ALARO) =====================
 * Het KMI stelt zijn weermodel ALARO open via een kaartdienst (WMS). Per uur en per parameter vragen we
 * de waarde op de wijngaard op (STATION_LAT / STATION_LON). Dat zijn ± 600 vragen per modelrun (± 1 minuut),
 * dus dit gebeurt niet bij het openen van de app maar via een eigen uurtrigger: alleen als er een nieuwe run
 * is (elke 6 uur), wordt alles opgehaald en in het tabblad KMI_ALARO gezet.
 * Eenmalig: voer installKMITrigger uit.
 */
const KMI_WMS = "https://opendata.meteo.be/service/alaro/wms";
const KMI_LAGEN = {
  T: "2_m_temperature", Td: "2_m_dewpoint_temperature",
  u: "10_m_u__wind_component", v: "10_m_v__wind_component",
  gu: "SBL_Zonal_gust", gv: "SBL_Meridian_gust",
  P: "Total_precipitation", p: "Mean_sea_level_pressure",
  S: "Surf_Solar_radiation", C: "Inst_flx_Tot_Cld_cover"
};
const KMI_KOLOMMEN = ["source_timestamp", "temperature", "dew_point", "humidity", "precipitation_period",
  "wind_speed_kmh", "wind_gust_kmh", "wind_direction", "solar_irradiance", "pressure", "cloud_cover", "icon", "run"];

/** Eenmalig uitvoeren: maakt de uurtrigger voor de KMI-verwachting en haalt de eerste run op. */
function installKMITrigger() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === "updateKMI")
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("updateKMI").timeBased().everyHours(1).create();
  PropertiesService.getScriptProperties().deleteProperty("KMI_RUN");
  Logger.log(updateKMI());
}

/** Haalt de nieuwste ALARO-run op als die nog niet in KMI_ALARO staat. */
function updateKMI() {
  const loc = stationLocation_();
  if (!loc) throw new Error("Vul STATION_LAT en STATION_LON in bij de Scripteigenschappen.");
  const cap = UrlFetchApp.fetch(KMI_WMS + "?service=WMS&version=1.3.0&request=GetCapabilities").getContentText();
  const dim = (cap.match(/<Dimension[^>]*name="time"[^>]*>([^<]*)<\/Dimension>/i) || [])[1];
  if (!dim) throw new Error("Geen tijdsdimensie in de KMI-kaartdienst gevonden.");
  const delen = dim.split("/"), start = new Date(delen[0]).getTime(), eind = new Date(delen[1]).getTime();
  const props = PropertiesService.getScriptProperties();
  const runKey = delen[0] + "|" + loc.lat + "," + loc.lon;
  if (props.getProperty("KMI_RUN") === runKey) return "KMI: run " + delen[0] + " staat er al.";

  const d = 0.02;
  const url = (laag, t) => KMI_WMS + "?service=WMS&version=1.3.0&request=GetFeatureInfo&layers=" + laag + "&query_layers=" + laag +
    "&styles=&crs=EPSG:4326&bbox=" + (loc.lat - d) + "," + (loc.lon - d) + "," + (loc.lat + d) + "," + (loc.lon + d) +
    "&width=3&height=3&i=1&j=1&info_format=application/json&time=" + encodeURIComponent(new Date(t).toISOString());
  const uren = [];
  for (let t = start; t <= eind; t += 3600e3) uren.push(t);
  const namen = Object.keys(KMI_LAGEN), N = namen.length;
  const verzoeken = [];
  uren.forEach(t => namen.forEach(n => verzoeken.push({ url: url(KMI_LAGEN[n], t), muteHttpExceptions: true })));
  const w = uren.map(() => ({}));
  for (let i = 0; i < verzoeken.length; i += 60) {
    UrlFetchApp.fetchAll(verzoeken.slice(i, i + 60)).forEach((a, j) => {
      const k = i + j;
      let v = null;
      if (a.getResponseCode() === 200) {
        try {
          const f = JSON.parse(a.getContentText()).features;
          const pr = f && f[0] && f[0].properties;
          const x = pr ? pr[Object.keys(pr)[0]] : null;
          if (typeof x === "number" && isFinite(x) && Math.abs(x) < 1e9) v = x;
        } catch (e) { /* lege waarde */ }
      }
      w[Math.floor(k / N)][namen[k % N]] = v;
    });
  }

  const r1 = x => (x == null || !isFinite(x)) ? "" : Math.round(x * 10) / 10;
  const rijen = [];
  for (let i = 1; i < uren.length; i++) {
    const a = w[i], b = w[i - 1];
    if (a.T == null) continue;
    const T = a.T - 273.15, Td = a.Td != null ? a.Td - 273.15 : null;
    const RH = Td != null ? Math.min(100, 100 * Math.exp(17.62 * Td / (243.12 + Td)) / Math.exp(17.62 * T / (243.12 + T))) : null;
    const ws = a.u != null && a.v != null ? Math.sqrt(a.u * a.u + a.v * a.v) * 3.6 : null;
    const dir = a.u != null && a.v != null ? (Math.atan2(-a.u, -a.v) * 180 / Math.PI + 360) % 360 : null;
    const gust = a.gu != null && a.gv != null ? Math.max(ws || 0, Math.sqrt(a.gu * a.gu + a.gv * a.gv) * 3.6) : null;
    const P = a.P != null && b.P != null ? Math.max(0, a.P - b.P) : null;          // opgeteld sinds de start van de run
    const S = a.S != null && b.S != null ? Math.max(0, a.S - b.S) / 3600 : null;   // J/m² opgeteld → W/m² gemiddeld
    const C = a.C;
    const dag = S != null && S > 5;
    const icon = P != null && P >= 2 ? "heavy-rain" : P != null && P >= 0.3 ? "rain" : P != null && P >= 0.05 ? "drizzle" :
      C == null ? "" : C < 0.25 ? (dag ? "clear-day" : "clear-night") : C < 0.7 ? (dag ? "partly-cloudy-day" : "partly-cloudy-night") : "cloudy";
    rijen.push([new Date(uren[i]).toISOString(), r1(T), r1(Td), r1(RH), P == null ? "" : Math.round(P * 100) / 100,
      r1(ws), r1(gust), dir == null ? "" : Math.round(dir), r1(S), a.p != null ? r1(a.p / 100) : "", C == null ? "" : Math.round(C * 100) / 100, icon, delen[0]]);
  }
  if (!rijen.length) throw new Error("De KMI-dienst gaf geen bruikbare waarden.");

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName("KMI_ALARO") || ss.insertSheet("KMI_ALARO");
  sh.clearContents();
  sh.getRange(1, 1, 1, KMI_KOLOMMEN.length).setValues([KMI_KOLOMMEN]);
  sh.getRange(2, 1, rijen.length, KMI_KOLOMMEN.length).setValues(rijen);
  props.setProperty("KMI_RUN", runKey);
  archiveerKMI_(ss, rijen);
  return "KMI: run " + delen[0] + " opgehaald, " + rijen.length + " uren.";
}

/** Bewaart één keer per dag de KMI-verwachting voor MORGEN in "KMI_archief", in hetzelfde formaat als
 *  "Verwachting_archief" (WeatherXM), zodat de app beide met de metingen kan vergelijken. 60 dagen bewaard.
 *  Alleen als de run alle uren van morgen bevat. */
function archiveerKMI_(ss, rijen) {
  const TZ = "Europe/Brussels";
  const sheet = ss.getSheetByName("KMI_archief") || ss.insertSheet("KMI_archief");
  const HEAD = ["archived_at", "target_day", "source_timestamp", "temperature", "humidity",
                "precipitation_period", "precipitation_probability", "wind_speed_kmh"];
  if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, HEAD.length).setValues([HEAD]);
  sheet.getRange("B:C").setNumberFormat("@");
  const dagVan = v => v instanceof Date ? Utilities.formatDate(v, TZ, "yyyy-MM-dd") : String(v);
  const morgen = Utilities.formatDate(new Date(Date.now() + 24 * 3600e3), TZ, "yyyy-MM-dd");
  if (sheet.getLastRow() > 1) {
    const dagen = sheet.getRange(2, 2, sheet.getLastRow() - 1, 1).getValues().map(r => dagVan(r[0]));
    if (dagen.indexOf(morgen) >= 0) return;
  }
  const nu = new Date();
  const nieuw = rijen
    .filter(r => Utilities.formatDate(new Date(r[0]), TZ, "yyyy-MM-dd") === morgen)
    .map(r => [nu, morgen, String(r[0]), r[1], r[3], r[4], "", r[5]]);
  if (nieuw.length < 23) return;   // run dekt morgen niet volledig: volgende run proberen
  sheet.getRange(sheet.getLastRow() + 1, 1, nieuw.length, HEAD.length).setValues(nieuw);
  const grens = Utilities.formatDate(new Date(Date.now() - 60 * 24 * 3600e3), TZ, "yyyy-MM-dd");
  const n = sheet.getLastRow() - 1;
  if (n > 0) {
    const dagen = sheet.getRange(2, 2, n, 1).getValues().map(r => dagVan(r[0]));
    let oud = 0;
    while (oud < dagen.length && dagen[oud] < grens) oud++;
    if (oud > 0) sheet.deleteRows(2, oud);
  }
}

/** De KMI-verwachting uit KMI_ALARO, in hetzelfde formaat als de WeatherXM-verwachting. */
function kmiRows_(van, tot) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("KMI_ALARO");
  if (!sh || sh.getLastRow() < 2) return null;
  const v = sh.getRange(2, 1, sh.getLastRow() - 1, KMI_KOLOMMEN.length).getValues();
  const num = x => (x === "" || x === null || isNaN(Number(x))) ? null : Number(x);
  const out = [];
  v.forEach(r => {
    const t = new Date(r[0]);
    if (isNaN(t) || t < van || t > tot) return;
    out.push({
      record_type: "forecast_hourly", bron: "kmi", source_timestamp: t.toISOString(),
      temperature: num(r[1]), dew_point: num(r[2]), humidity: num(r[3]), precipitation_period: num(r[4]),
      wind_speed_kmh: num(r[5]), wind_gust_kmh: num(r[6]), wind_direction: num(r[7]), solar_irradiance: num(r[8]),
      pressure: num(r[9]), cloud_cover: num(r[10]), icon: r[11] || null, run: r[12] instanceof Date ? r[12].toISOString() : String(r[12] || "")
    });
  });
  return out;
}
