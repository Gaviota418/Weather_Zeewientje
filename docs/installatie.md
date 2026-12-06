# Installatie

De app bestaat uit twee delen:

- **Google Apps Script** (één project bij je Google Sheet, nu "Copy of Weather") haalt de data op en levert ze aan de app. Daarin staan maar twee bestanden: `WeatherXM` en `Api`.
- **GitHub Pages** toont de app zelf: https://gaviota418.github.io/Weather_Zeewientje/

## Apps Script

1. **Script.** Open je Sheet → Extensies → Apps Script. Zorg dat er alleen deze twee bestanden staan:
   - `WeatherXM` met de inhoud van `apps-script/WeatherXM.gs`
   - `Api` met de inhoud van `apps-script/Api.gs`

   Verwijder andere .gs- of HTML-bestanden, ook een oude `Index`. Die is niet meer nodig.
2. **API-key veilig opslaan.** Projectinstellingen (tandwiel) → Scripteigenschappen → eigenschap `WXM_KEY` = je WeatherXM-key. Zet de key nooit in de code.
3. **Triggers.** Kies de functie `installTriggers` en klik Uitvoeren (eenmalig): meting elk uur, verse WeatherXM-verwachting elke 3 uur, en elke nacht om 04:00 de verwachting voor morgen in `Verwachting_archief`. Controleer bij ≡ → *Triggers* dat er in al je projecten samen maar één uurtrigger en één dagtrigger voor WeatherXM is (plus `updateKMI` als je de KMI-verwachting gebruikt).
4. **Ligging.** Scripteigenschappen → `STATION_LAT` en `STATION_LON` (de wijngaard: 51.1813 en 2.8446). Zet dezelfde waarden in `config.js`.
5. **KMI-verwachting (optioneel).** Voer één keer `installKMITrigger` uit. Elk uur kijkt het script of er een nieuwe ALARO-run van het KMI is (elke 6 uur) en zet die in het tabblad `KMI_ALARO`. De verwachting voor morgen gaat één keer per dag naar `KMI_archief`, voor de vergelijking met WeatherXM. In de app kies je dan **KMI** naast de datum.
6. **Publiceren.** Deploy → New deployment → ⚙ Web app → Execute as **Me**, Who has access **Anyone**. Zet de `/exec`-link in `config.js`.

### Bijwerken zonder nieuwe link

Maak nooit een nieuwe implementatie: Deploy → Manage deployments → potlood → Version: New version → Deploy.
Dat is alleen nodig als `Api.gs` of `WeatherXM.gs` verandert. Updates van de app zelf staan meteen op GitHub Pages.

## GitHub Pages

1. Repository → Settings → Pages → Source: *Deploy from a branch* → Branch `main` / `(root)` → Save.
2. `config.js` bevat de `/exec`-link van Apps Script. Daardoor kent elk toestel hem meteen. (Je kunt hem ook bij **Instellingen** in de app invullen, of `?api=<je /exec-URL>` achter de link zetten.)
3. Zet de app met eigen icoon op je toestel:
   - **iPad/iPhone:** Safari → Delen → *Zet op beginscherm*.
   - **Mac:** Safari → Archief → *Voeg toe aan Dock*.

Dankzij `sw.js` opent de app ook zonder netwerk, met de laatst opgehaalde data.

## Meeldauwmodellen, Huglin en BEDD

- Vul elk voorjaar in de app bij **Instellingen → Scheuten 10 cm** de datum in waarop de meeste scheuten 10 cm lang zijn. Leeg = 1 mei.
- Dagen zonder volledige meting tussen 1 april en 31 oktober (bv. vóór de eerste meting op 15 mei 2026) vult `Api.gs` aan met de ERA5-heranalyse van Open-Meteo. Dat gebeurt één keer; de dagen staan daarna in de Scripteigenschappen als `ERA5_2026` enz.

## Problemen

- "Kon je sheet niet bereiken (…)": de tekst tussen haakjes zegt waarom. Controleer of de `/exec`-link in `config.js` klopt en of de implementatie op **Anyone** staat.
- Groene status maar lege grafiek: geen recente rijen in `Weather_Combined`; voer `runWeatherXM_Hourly` uit.
- Blok "betrouwbaarheid verwachting" blijft leeg: het tabblad `Verwachting_archief` ontbreekt of is leeg.
- Kaart "Meeldauw en klimaat" ontbreekt: `Api.gs` is nog de oude versie.
- Twee metingen per uur in `Weather_Current`: er draait een uurtrigger in twee projecten. Kijk bij ≡ → *Triggers* en houd er één over.
- "Unknown error" in Apps Script: meestal ben je met meer dan één Google-account ingelogd. Gebruik een incognitotabblad of de Mac.

## Tabbladen in de Sheet

`Weather_Current`, `Weather_Forecast_Hourly`, `Weather_Combined`, `Weather_ChartData`, `Dashboard`, `Verwachting_archief`, `KMI_ALARO`, `KMI_archief`.
