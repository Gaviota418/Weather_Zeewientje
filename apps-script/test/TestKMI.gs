/**
 * TestKMI.gs – eenmalige proef: kan Apps Script de ALARO-verwachting van het KMI uitlezen?
 * Voer testKMI_ALARO uit en kopieer het logboek (Uitvoeringslogboek). Daarna mag dit bestand weg.
 */
function testKMI_ALARO() {
  const loc = (typeof stationLocation_ === "function" && stationLocation_()) || { lat: 50.85, lon: 4.35 };
  Logger.log("Locatie: " + loc.lat + ", " + loc.lon);
  const kandidaten = [
    "https://opendata.meteo.be/service/alaro/wms",
    "https://opendata.meteo.be/service/alaro/ows",
    "https://opendata.meteo.be/service/ows"
  ];
  let basis = null, xml = "";
  for (const u of kandidaten) {
    try {
      const r = UrlFetchApp.fetch(u + "?service=WMS&version=1.3.0&request=GetCapabilities", { muteHttpExceptions: true });
      Logger.log("WMS " + u + " → " + r.getResponseCode() + " (" + r.getContentText().length + " tekens)");
      if (r.getResponseCode() === 200 && /alaro/i.test(r.getContentText())) { basis = u; xml = r.getContentText(); break; }
    } catch (e) { Logger.log("WMS " + u + " → fout: " + e); }
  }
  if (!basis) { Logger.log("Geen ALARO-kaartdienst gevonden."); return; }

  // lagen met naam, titel en tijdsdimensie
  const lagen = [];
  const re = /<Layer[^>]*>\s*<Name>([^<]*alaro[^<]*)<\/Name>\s*<Title>([^<]*)<\/Title>([\s\S]*?)<\/Layer>/gi;
  let m;
  while ((m = re.exec(xml))) {
    const tijd = (m[3].match(/<Dimension[^>]*name="time"[^>]*>([^<]*)<\/Dimension>/i) || [])[1] || "";
    lagen.push({ naam: m[1], titel: m[2], tijd: tijd });
  }
  Logger.log("Aantal ALARO-lagen: " + lagen.length);
  lagen.forEach(l => Logger.log("• " + l.naam + " | " + l.titel + " | tijd: " + (l.tijd.length > 120 ? l.tijd.slice(0, 120) + "…" : l.tijd)));
  if (!lagen.length) { Logger.log("Begin van het antwoord: " + xml.slice(0, 1500)); return; }

  // één waarde opvragen op de locatie, voor de temperatuurlaag (of de eerste laag)
  const laag = lagen.find(l => /temp|t2m|2t/i.test(l.naam + l.titel)) || lagen[0];
  const tijden = laag.tijd.split(",").map(s => s.trim()).filter(Boolean);
  const t = tijden.length > 1 ? tijden[1] : (tijden[0] || "");
  const d = 0.02;
  const url = basis + "?service=WMS&version=1.3.0&request=GetFeatureInfo&layers=" + encodeURIComponent(laag.naam) +
    "&query_layers=" + encodeURIComponent(laag.naam) + "&styles=&crs=EPSG:4326" +
    "&bbox=" + (loc.lat - d) + "," + (loc.lon - d) + "," + (loc.lat + d) + "," + (loc.lon + d) +
    "&width=3&height=3&i=1&j=1&info_format=application/json" + (t && t.indexOf("/") < 0 ? "&time=" + encodeURIComponent(t) : "");
  try {
    const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    Logger.log("Waarde " + laag.naam + " op " + (t || "(standaardtijd)") + " → " + r.getResponseCode());
    Logger.log(r.getContentText().slice(0, 1500));
  } catch (e) { Logger.log("GetFeatureInfo fout: " + e); }

  // downloaddienst (WCS): welke rasters zijn er?
  try {
    const r = UrlFetchApp.fetch(basis.replace(/\/(wms|ows)$/, "/wcs") + "?service=WCS&version=2.0.1&request=GetCapabilities", { muteHttpExceptions: true });
    const ids = (r.getContentText().match(/<wcs:CoverageId>[^<]*<\/wcs:CoverageId>/gi) || []).slice(0, 40).map(s => s.replace(/<[^>]+>/g, ""));
    Logger.log("WCS → " + r.getResponseCode() + " · rasters: " + ids.join(", "));
  } catch (e) { Logger.log("WCS fout: " + e); }
}
