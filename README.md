# Weather Zeewientje – meteogram voor de wijngaard

Een meteogram voor het WeatherXM-station op wijngaard Zeewientje. Het toont de metingen van de afgelopen 24 uur en de verwachting voor de komende 48 uur. Daarbij komen agro-signalen: vorst, hittestress, valse meeldauw (3-10-regel en sporulatienachten), echte meeldauw (UC Davis-index van Gubler-Thomas), botrytis, bladnat, spuit- en snoeivensters, een waterbalans voor jonge aanplant en de betrouwbaarheid van de verwachting. Met een knop naast de datum kies je de verwachting van WeatherXM, het KNMI (HARMONIE AROME, via Open-Meteo) of het KMI (ALARO, open data). Per seizoen berekent de app ook de Huglin-index en de biologisch effectieve graaddagen van Gladstones (BEDD).

## Opbouw

| Pad | Wat |
|---|---|
| `apps-script/WeatherXM.gs` | Haalt elk uur de meting en elke nacht de verwachting op bij WeatherXM en schrijft ze naar de Google Sheet |
| `apps-script/Api.gs` | Levert de data als JSON (`/exec?format=json`), inclusief dagwaarden per seizoen (aangevuld met ERA5 via Open-Meteo) |
| `index.html` | De app zelf, via GitHub Pages: https://gaviota418.github.io/Weather_Zeewientje/ |
| `config.js` | De `/exec`-link van je Apps Script voor de GitHub Pages-versie |
| `sw.js` | Service worker: de app opent ook zonder netwerk |
| `manifest.webmanifest`, `icons/` | App-icoon en gegevens voor beginscherm (iPad) en Dock (Mac) |
| `docs/installatie.md` | Installatie- en bijwerkhandleiding |

## Snel starten

1. Maak in je Google Sheet een Apps Script-project met `apps-script/WeatherXM.gs` en `apps-script/Api.gs`.
2. Projectinstellingen → Scripteigenschappen → `WXM_KEY` = je WeatherXM-API-key.
3. Voer één keer `installTriggers` uit.
4. Deploy als web-app (Execute as **Me**, toegang **Anyone**) en zet de `/exec`-link in `config.js`.
5. Zet GitHub Pages aan (branch `main`, root) en open de app op https://gaviota418.github.io/Weather_Zeewientje/

Zie [docs/installatie.md](docs/installatie.md) voor de volledige handleiding.

## Geheimen

De WeatherXM-API-key staat **nooit** in de code. Hij staat alleen in de Scripteigenschappen van het Apps Script-project. Zet hem niet in een commit.

## Let op

De agro-signalen zijn vuistregels om op te letten, geen landbouwadvies.
