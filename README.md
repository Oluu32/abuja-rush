# Abuja Rush

Arcade driving through Wuse 2 and the western Central Area, Abuja — Vite + Three.js,
cel-shaded with a green/white comic HUD.

## Run

```bash
npm install
npm run data   # fetch roads + buildings from Overpass (cached in scripts/.cache)
npm run dev
npm test       # lap state machine tests, including a simulated lap
```

## Play

Tap **TAP TO START**. The car sits just behind the start arch on Sani Abacha Way;
the lap clock runs from GO. Drive at least 60 m from the gate, then return inside
28 m to bank a lap. The lime beacon and the **RETURN TO GATE** chip (with metres)
mark the finish.

- **Drive:** arrow keys / WASD, or the on-screen touch pads.
- **Free-fly camera:** `C` or the FLY button. Drag to look; arrows/WASD move,
  `Space` / `Shift` rise and descend. The lap clock holds while flying.
- **Pause / restart:** `P` or `Esc`, the PAUSE button, or the pause menu. Restart
  returns to the gate with a fresh lap; best time is kept in `localStorage`.

Three.js is loaded only after the first tap, so the start screen paints from a
~4 KB shell. The deferred game chunk is ~554 KB minified (~140 KB gzipped); the
build warning limit is raised to 600 KB in `vite.config.js` for that vendor chunk.

## Map data

`scripts/fetch-osm.mjs` pulls a ~2.1 × 2.1 km extract around Wuse 2 / Central Area
from the Overpass API and normalizes it to whole-metre local coordinates in
`public/data/abuja-world.json` (~160 KB). Building heights use OSM `height` /
`building:levels` tags where present, with a deterministic guess otherwise.
Re-fetch with `npm run data -- --fresh`.

Data © OpenStreetMap contributors, available under the
[Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
