# Abuja Rush

Arcade driving through Wuse 2 and the western Central Area, Abuja — Vite + Three.js,
cel-shaded with a green/white comic HUD.

## Run

```bash
npm install
npm run data   # fetch roads + buildings from Overpass (cached in scripts/.cache)
npm run dev
```

## Controls

- **Drive:** arrow keys / WASD, or the on-screen touch pads. The car starts at the
  checkered gate; drive at least 70 m away then return within 24 m to bank a lap.
- **Free-fly camera:** `C` or the FLY CAM button. Drag to look; arrows/WASD move,
  `Space` / `Shift` rise and descend.
- **Reset:** `R` or the RESET button.

## Map data

`scripts/fetch-osm.mjs` pulls a ~2.1 × 2.1 km extract around Wuse 2 / Central Area
from the Overpass API and normalizes it to local metre coordinates in
`public/data/abuja-world.json`. Building heights use OSM `height` / `building:levels`
tags where present, with a deterministic guess otherwise. Re-fetch with `npm run data
-- --fresh`.

Data © OpenStreetMap contributors, available under the
[Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
