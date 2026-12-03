/**
 * Fetch roads and building footprints around Wuse 2 / Central Area, Abuja
 * from the Overpass API and write a compact, game-ready JSON file.
 *
 * Usage: npm run data
 *
 * Source: © OpenStreetMap contributors, ODbL 1.0.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const OUT_FILE = resolve(SCRIPT_DIR, '../public/data/abuja-world.json')
const CACHE_DIR = resolve(SCRIPT_DIR, '.cache')
const USE_CACHE = !process.argv.includes('--fresh')

// ~2.1 km north-south x ~2.1 km east-west, covering Wuse 2 and the
// western edge of the Central Area.
const BBOX = {
  south: 9.0565,
  west: 7.4700,
  north: 9.0755,
  east: 7.4895,
}

const ROAD_CLASSES = [
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'unclassified',
  'residential',
  'living_street',
  'service',
  'road',
  'motorway_link',
  'trunk_link',
  'primary_link',
  'secondary_link',
  'tertiary_link',
  'pedestrian',
]

const HIGHWAY_RE = ROAD_CLASSES.join('|')

const WIDTHS = {
  motorway: 24,
  trunk: 22,
  primary: 18,
  secondary: 14,
  tertiary: 12,
  unclassified: 8,
  residential: 9,
  living_street: 7,
  service: 6,
  road: 7,
  motorway_link: 9,
  trunk_link: 9,
  primary_link: 8,
  secondary_link: 8,
  tertiary_link: 8,
  pedestrian: 6,
}

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.osm.ch/api/interpreter',
]

// Whole metres keep the payload small; sub-metre detail is invisible here.
const roundMeters = (n) => Math.round(n)
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Deterministic 0..1 hash from a pair of coordinates. */
function hash01(x, z) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
  return s - Math.floor(s)
}

function shoelaceArea(points) {
  let sum = 0
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [x1, z1] = points[j]
    const [x2, z2] = points[i]
    sum += x1 * z2 - x2 * z1
  }
  return Math.abs(sum) / 2
}

function buildingHeight(tags, cx, cz, area) {
  const explicit = Number.parseFloat(tags.height)
  if (Number.isFinite(explicit) && explicit > 0) return clamp(explicit, 3, 120)

  const levels = Number.parseFloat(tags['building:levels'])
  if (Number.isFinite(levels) && levels > 0) return clamp(levels * 3.2, 3, 120)

  // Deterministic two-to-eight storey guess so the skyline has variety
  // without needing offline tags.
  const base = 6 + Math.floor(hash01(cx, cz) * 7) * 3.2
  return clamp(area > 1200 ? base + 9 : base, 4, 60)
}

function boxString({ south, west, north, east }) {
  return `${south},${west},${north},${east}`
}

function roadsQuery() {
  return `[out:json][timeout:120];
way["highway"~"^(${HIGHWAY_RE})$"](${boxString(BBOX)});
out geom;`
}

function buildingsQuery(box) {
  return `[out:json][timeout:120];
way["building"](${boxString(box)});
out geom;`
}

/** Two-by-two tiles keep each Overpass request small enough to answer. */
function buildingTiles() {
  const midLat = (BBOX.south + BBOX.north) / 2
  const midLon = (BBOX.west + BBOX.east) / 2
  return [
    { south: BBOX.south, west: BBOX.west, north: midLat, east: midLon },
    { south: BBOX.south, west: midLon, north: midLat, east: BBOX.east },
    { south: midLat, west: BBOX.west, north: BBOX.north, east: midLon },
    { south: midLat, west: midLon, north: BBOX.north, east: BBOX.east },
  ]
}

async function cachedElements(label, query) {
  const file = resolve(CACHE_DIR, `${label.replace(/\s+/g, '-')}.json`)
  if (USE_CACHE) {
    try {
      const cached = JSON.parse(await readFile(file, 'utf8'))
      if (Array.isArray(cached)) {
        process.stdout.write(`↺ ${label}: cached (${cached.length} elements)\n`)
        return cached
      }
    } catch {
      /* no cache yet */
    }
  }
  const elements = await fetchOverpass(query, label)
  await mkdir(CACHE_DIR, { recursive: true })
  await writeFile(file, JSON.stringify(elements))
  return elements
}

async function fetchOverpass(query, label, attemptOffset = 0) {
  let lastError
  for (let attempt = 0; attempt < ENDPOINTS.length; attempt++) {
    const endpoint =
      ENDPOINTS[(attempt + attemptOffset) % ENDPOINTS.length]
    process.stdout.write(`→ ${label}: ${endpoint}\n`)
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          // Overpass rejects requests without an identifying UA.
          'User-Agent': 'abuja-rush/0.2 (Vite three.js city driving demo)',
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(150_000),
      })
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`)
      }
      const json = await response.json()
      if (!Array.isArray(json.elements)) throw new Error('unexpected payload')
      process.stdout.write(`  ok: ${json.elements.length} elements\n`)
      return json.elements
    } catch (error) {
      lastError = error
      process.stdout.write(`  failed: ${error.message}\n`)
      await sleep(2500)
    }
  }
  throw new Error(`${label} unavailable: ${lastError?.message}`)
}

function normalize(roadElements, buildingElements) {
  const centerLat = (BBOX.south + BBOX.north) / 2
  const centerLon = (BBOX.west + BBOX.east) / 2
  const metersPerLon = 111_320 * Math.cos((centerLat * Math.PI) / 180)
  const metersPerLat = 110_540

  // Local metres: +x east, +z south (three.js ground plane).
  const project = ([lon, lat]) => [
    roundMeters((lon - centerLon) * metersPerLon),
    roundMeters(-(lat - centerLat) * metersPerLat),
  ]

  const geomPoints = (el) =>
    (el.geometry ?? []).map((p) => project([p.lon, p.lat]))

  const roads = []
  const buildings = []
  const seen = new Set()

  for (const el of roadElements) {
    if (el.type !== 'way' || seen.has(el.id)) continue
    const tags = el.tags ?? {}
    if (!tags.highway) continue
    const points = geomPoints(el)
    if (points.length < 2) continue
    seen.add(el.id)
    roads.push({
      id: el.id,
      name: tags.name ?? '',
      k: tags.highway,
      w: WIDTHS[tags.highway] ?? 8,
      p: points,
    })
  }

  for (const el of buildingElements) {
    if (el.type !== 'way' || seen.has(el.id)) continue
    const tags = el.tags ?? {}
    if (!tags.building) continue
    let points = geomPoints(el)
    if (points.length > 1) {
      const first = points[0]
      const last = points[points.length - 1]
      if (first[0] === last[0] && first[1] === last[1]) points.pop()
    }
    if (points.length < 3) continue

    let minX = Infinity
    let maxX = -Infinity
    let minZ = Infinity
    let maxZ = -Infinity
    for (const [x, z] of points) {
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (z < minZ) minZ = z
      if (z > maxZ) maxZ = z
    }
    const width = maxX - minX
    const depth = maxZ - minZ
    const area = shoelaceArea(points)
    if (area < 25 || width < 3 || depth < 3) continue

    seen.add(el.id)
    const cx = (minX + maxX) / 2
    const cz = (minZ + maxZ) / 2
    buildings.push({
      x: roundMeters(cx),
      z: roundMeters(cz),
      w: roundMeters(width),
      d: roundMeters(depth),
      h: roundMeters(buildingHeight(tags, cx, cz, area)),
    })
  }

  // Keep the payload light for phones: cap the skyline at the biggest
  // footprints if a dense extract ever blows past budget.
  if (buildings.length > 9000) {
    buildings.sort((a, b) => b.w * b.d - a.w * a.d)
    buildings.length = 9000
  }

  return {
    meta: {
      title: 'Abuja Rush — Wuse 2 / Central Area',
      source: 'OpenStreetMap via Overpass API',
      attribution: '© OpenStreetMap contributors (ODbL 1.0)',
      fetchedAt: new Date().toISOString(),
      bbox: BBOX,
      center: { lat: centerLat, lon: centerLon },
      metersPerLon: Math.round(metersPerLon),
      metersPerLat,
      roadCount: roads.length,
      buildingCount: buildings.length,
    },
    roads,
    buildings,
  }
}

async function fetchBuildingTile(box, label, depth = 0) {
  try {
    return await cachedElements(label, buildingsQuery(box))
  } catch (error) {
    if (depth >= 2) throw error
    process.stdout.write(`  splitting ${label} into quadrants\n`)
    const midLat = (box.south + box.north) / 2
    const midLon = (box.west + box.east) / 2
    const parts = [
      { south: box.south, west: box.west, north: midLat, east: midLon },
      { south: box.south, west: midLon, north: midLat, east: box.east },
      { south: midLat, west: box.west, north: box.north, east: midLon },
      { south: midLat, west: midLon, north: box.north, east: box.east },
    ]
    const elements = []
    for (let i = 0; i < parts.length; i++) {
      elements.push(
        ...(await fetchBuildingTile(parts[i], `${label}-${i + 1}`, depth + 1)),
      )
    }
    return elements
  }
}

const roadElements = await cachedElements('roads', roadsQuery())

const buildingElements = []
const tiles = buildingTiles()
for (let i = 0; i < tiles.length; i++) {
  buildingElements.push(...(await fetchBuildingTile(tiles[i], `buildings-${i + 1}`)))
}

const world = normalize(roadElements, buildingElements)

await mkdir(dirname(OUT_FILE), { recursive: true })
const json = JSON.stringify(world)
await writeFile(OUT_FILE, json)

process.stdout.write(
  `\nSaved ${world.roads.length} roads, ${world.buildings.length} buildings ` +
    `(${(json.length / 1024).toFixed(1)} KiB) → ${OUT_FILE}\n`,
)
