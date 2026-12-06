/**
 * TestKMI.gs – proef 2: meerdere uren en parameters van de ALARO-verwachting (KMI) in één keer.
 * Voer testKMI_ALARO uit en stuur het logboek. Daarna mag dit bestand weg.
 */
function testKMI_ALARO() {
  const props = PropertiesService.getScriptProperties();
  const lat = Number(props.getProperty("STATION_LAT")) || 50.85, lon = Number(props.getProperty("STATION_LON")) || 4.35;
  Logger.log("Locatie: " + lat + ", " + lon + (props.getProperty("STATION_LAT") ? " (Scripteigenschappen)" : " (standaard: Brussel)"));
  const basis = "https://opendata.meteo.be/service/alaro/wms";
  const d = 0.02;
  const gfi = (laag, tijd) => basis + "?service=WMS&version=1.3.0&request=GetFeatureInfo&layers=" + laag + "&query_layers=" + laag +
    "&styles=&crs=EPSG:4326&bbox=" + (lat - d) + "," + (lon - d) + "," + (lat + d) + "," + (lon + d) +
    "&width=3&height=3&i=1&j=1&info_format=application/json&feature_count=100" + (tijd ? "&time=" + encodeURIComponent(tijd) : "");
  const waarde = txt => { try { const f = JSON.parse(txt).features || []; return f.map(x => { const p = x.properties || {}; const k = Object.keys(p)[0]; return Math.round(p[k] * 1000) / 1000; }); } catch (e) { return "geen JSON: " + txt.slice(0, 200); } };

  // 1. eerste run-tijd uit de capabilities
  const cap = UrlFetchApp.fetch(basis + "?service=WMS&version=1.3.0&request=GetCapabilities").getContentText();
  const dim = (cap.match(/<Dimension[^>]*name="time"[^>]*>([^<]*)<\/Dimension>/i) || [])[1] || "";
  const start = new Date(dim.split("/")[0]);
  Logger.log("Tijdsdimensie: " + dim);
  const iso = h => new Date(start.getTime() + h * 3600e3).toISOString();

  // 2. kan één vraag meerdere uren geven?
  const lijst = [iso(1), iso(2), iso(3)].join(",");
  const r1 = UrlFetchApp.fetch(gfi("2_m_temperature", lijst), { muteHttpExceptions: true });
  Logger.log("Temperatuur, 3 uren in één vraag → " + r1.getResponseCode() + " · " + JSON.stringify(waarde(r1.getContentText())));
  const r2 = UrlFetchApp.fetch(gfi("2_m_temperature", iso(1) + "/" + iso(6)), { muteHttpExceptions: true });
  Logger.log("Temperatuur, bereik 6 uur → " + r2.getResponseCode() + " · " + JSON.stringify(waarde(r2.getContentText())));

  // 3. per uur, parallel: verschillende parameters voor uur 1–6 (om eenheden en optellen te zien)
  const lagen = ["2_m_temperature", "2_m_dewpoint_temperature", "2m_Relative_humidity", "10_m_u__wind_component", "10_m_v__wind_component",
    "SBL_Zonal_gust", "SBL_Meridian_gust", "Total_precipitation", "Mean_sea_level_pressure", "Surf_Solar_radiation", "Inst_flx_Tot_Cld_cover"];
  const verzoeken = [];
  lagen.forEach(l => { for (let h = 1; h <= 6; h++) verzoeken.push({ url: gfi(l, iso(h)), muteHttpExceptions: true }); });
  const t0 = Date.now();
  const antwoorden = UrlFetchApp.fetchAll(verzoeken);
  Logger.log(verzoeken.length + " vragen parallel in " + (Date.now() - t0) + " ms");
  lagen.forEach((l, i) => {
    const w = antwoorden.slice(i * 6, i * 6 + 6).map(a => a.getResponseCode() === 200 ? waarde(a.getContentText())[0] : "fout " + a.getResponseCode());
    Logger.log(l + " (uur 1–6): " + JSON.stringify(w));
  });
}
