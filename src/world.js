import {
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  RedFormat,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  StaticDrawUsage,
  TorusGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const ROAD_COLORS = {
  motorway: 0x4b4f5c,
  trunk: 0x4b4f5c,
  primary: 0x454a57,
  secondary: 0x404552,
  tertiary: 0x3b404c,
  residential: 0x363b46,
  unclassified: 0x333842,
  road: 0x333842,
  service: 0x30343d,
  living_street: 0x3d493f,
  pedestrian: 0x4b5647,
}

const PRIORITY = {
  motorway: 6,
  trunk: 6,
  primary: 5,
  secondary: 4,
  tertiary: 3,
  residential: 2,
  unclassified: 1,
  road: 1,
  service: 1,
  living_street: 1,
  pedestrian: 1,
}

// Warm Abuja rooftops: terracotta, sand, mint, paper white, ochre.
const BUILDING_COLORS = [
  0xe9a45f, 0xf0c98b, 0xd76f4f, 0xf2e3c4, 0xcfe0bd, 0xa9cdb7,
  0xe8b6a0, 0xf5d9a0, 0xd9c7a6, 0xbcd3df, 0xe2b96f, 0xf4e7cd,
]

const PALM_GREEN = 0x2f8a4c
const LEAF_GREEN = 0x3f9d54
const INK = 0x0b0d10

const DAY_SKY = { top: 0x4f95d8, horizon: 0xffb168, sun: 0xffe0a8 }
const NIGHT_SKY = { top: 0x090d24, horizon: 0x233a6b, sun: 0x9ab6ff }

function toonGradient() {
  const data = new Uint8Array([84, 150, 210, 255])
  const texture = new DataTexture(data, 4, 1, RedFormat)
  texture.minFilter = NearestFilter
  texture.magFilter = NearestFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return texture
}

const sharedGradient = toonGradient()
const inkMaterial = new MeshBasicMaterial({ color: INK, side: BackSide })

export function toonMaterial(color, extra = {}) {
  return new MeshToonMaterial({
    color,
    gradientMap: sharedGradient,
    flatShading: true,
    ...extra,
  })
}

export async function loadWorldData(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`world data: HTTP ${response.status}`)
  return response.json()
}

function hash01(x, z) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
  return s - Math.floor(s)
}

function inkClone(mesh, scale = 1.05) {
  const outline = new Mesh(mesh.geometry, inkMaterial)
  outline.position.copy(mesh.position)
  outline.rotation.copy(mesh.rotation)
  outline.scale.copy(mesh.scale).multiplyScalar(scale)
  return outline
}

function solidBox(
  group,
  w,
  h,
  d,
  color,
  x,
  y,
  z,
  ry = 0,
  ink = 0.35,
) {
  const geometry = new BoxGeometry(w, h, d)
  geometry.translate(0, h / 2, 0)
  const mesh = new Mesh(geometry, toonMaterial(color))
  mesh.position.set(x, y, z)
  mesh.rotation.y = ry
  group.add(mesh)

  const outline = new Mesh(geometry, inkMaterial)
  outline.position.set(x, y - 0.02, z)
  outline.rotation.y = ry
  outline.scale.set(1 + ink / w, 1 + ink / h, 1 + ink / d)
  group.add(outline)
  return mesh
}

function signTexture(text, { bg = '#f7f3e3', fg = '#141a13', sub = '' } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 192
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 512, 192)
  ctx.strokeStyle = '#141a13'
  ctx.lineWidth = 16
  ctx.strokeRect(8, 8, 496, 176)
  ctx.fillStyle = fg
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 88px "Arial Black", Impact, sans-serif'
  ctx.fillText(text, 262, 94)
  ctx.fillStyle = '#141a13'
  ctx.font = '700 26px "Arial Black", Impact, sans-serif'
  ctx.fillText(text, 256, 88)
  if (sub) {
    ctx.font = '700 24px ui-monospace, Consolas, monospace'
    ctx.fillStyle = '#141a13'
    ctx.fillText(sub, 256, 156)
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 2
  return texture
}

function signBoard(group, text, x, y, z, w, h, ry = 0, opts = {}) {
  const board = new Mesh(
    new PlaneGeometry(w, h),
    new MeshBasicMaterial({
      map: signTexture(text, opts),
      side: DoubleSide,
    }),
  )
  board.position.set(
    x + Math.sin(ry) * 0.2,
    y,
    z + Math.cos(ry) * 0.2,
  )
  board.rotation.y = ry
  group.add(board)

  const frame = new Mesh(new BoxGeometry(w + 0.7, h + 0.7, 0.3), inkMaterial)
  frame.position.set(x, y, z)
  frame.rotation.y = ry
  group.add(frame)
  return board
}

function palm(group, x, z, scale = 1, spin = 0) {
  const trunk = new Mesh(
    new CylinderGeometry(0.32 * scale, 0.55 * scale, 7.2 * scale, 6),
    toonMaterial(0x9a6437),
  )
  trunk.position.set(x, 3.6 * scale, z)
  group.add(trunk)

  const crown = new Group()
  crown.position.set(x, 7.1 * scale, z)
  crown.rotation.y = spin
  for (let i = 0; i < 7; i++) {
    const frond = new Mesh(
      new BoxGeometry(3.6 * scale, 0.2 * scale, 0.72 * scale),
      toonMaterial(i % 2 ? PALM_GREEN : LEAF_GREEN),
    )
    frond.position.set(1.6 * scale, 0.35 * scale, 0)
    frond.rotation.z = -0.36
    const pivot = new Group()
    pivot.rotation.y = (i / 7) * Math.PI * 2
    pivot.add(frond)
    crown.add(pivot)
  }
  const coconut = new Mesh(
    new IcosahedronGeometry(0.9 * scale, 0),
    toonMaterial(0x6b4226),
  )
  crown.add(coconut)
  group.add(crown)
}

/* ---------------------------------------------------------------- */
/* landmarks                                                        */
/* ---------------------------------------------------------------- */

function buildBanex() {
  const group = new Group()
  const cream = 0xf2e2c2
  const rust = 0xc8613f

  solidBox(group, 58, 12, 22, cream, -18, 0, 0)
  solidBox(group, 58, 12, 22, rust, 18, 0, 0)
  solidBox(group, 24, 8, 8, 0xdfc79e, 0, 12, 0)
  // shopfront band
  solidBox(group, 54, 3.4, 0.7, 0x1f7a52, -18, 0.1, 11.4)
  solidBox(group, 54, 3.4, 0.7, 0xd8a63b, 18, 0.1, 11.4)
  signBoard(group, 'BANEX', 0, 17, 0.5, 26, 7.4, 0, {
    bg: '#f7f3e3',
    fg: '#c2452f',
    sub: 'WUSE II',
  })

  // front parking bays and low walls
  for (let i = 0; i < 6; i++) {
    solidBox(group, 1.1, 0.55, 0.35, 0xf6f1e2, -44 + i * 17, 0, 24)
  }
  solidBox(group, 4, 4.2, 4, 0xe5cfa6, 52, 0, 16)
  for (let i = 0; i < 5; i++) palm(group, -64 + i * 32, 30, 1, i)

  return {
    group,
    colliders: [
      { x: -18, z: 0, w: 58, d: 22 },
      { x: 18, z: 0, w: 58, d: 22 },
    ],
  }
}

function buildMarket() {
  const group = new Group()
  const sheds = [
    [-40, -22, 34, 13, 0.15],
    [14, -22, 30, 13, 0.15],
    [-44, 6, 28, 12, -0.1],
    [10, 8, 38, 14, 0.05],
  ]
  for (const [x, z, w, d, ry] of sheds) {
    solidBox(group, w, 5.6, d, 0xe4c48c, x, 0, z, ry)
    // corrugated striped roof
    solidBox(group, w + 1.4, 0.5, d + 1.4, 0xb14f38, x, 5.6, z, ry)
    solidBox(group, w * 0.8, 1.5, 0.4, 0x1a5f43, x, 3.2, z + d / 2 + 0.3, ry)
  }
  for (let i = 0; i < 9; i++) {
    const x = -58 + i * 14
    const z = 26 + (i % 2) * 5
    const umbrella = new Mesh(
      new CylinderGeometry(4.4, 4.4, 0.5, 8, 1),
      toonMaterial(i % 2 ? 0xf2e6c9 : 0xc84a36),
    )
    umbrella.position.set(x, 3.5, z)
    group.add(umbrella)
    const pole = new Mesh(
      new CylinderGeometry(0.14, 0.14, 3.6, 4),
      inkMaterial,
    )
    pole.position.set(x, 1.8, z)
    group.add(pole)
  }
  signBoard(group, 'WUSE MARKET', 0, 8.5, 26, 34, 9, 0, {
    bg: '#e8a33f',
    fg: '#122019',
    sub: 'FRESH · FOOD · FABRIC',
  })
  for (let i = 0; i < 7; i++) palm(group, -70 + i * 23, -38, 0.95, i * 1.3)

  return { group, colliders: sheds.map(([x, z, w, d]) => ({ x, z, w, d })) }
}

function buildMinistersHill() {
  const group = new Group()
  const hill = new Mesh(
    new CylinderGeometry(28, 72, 34, 9, 1),
    toonMaterial(0x5f9e4f),
  )
  hill.position.y = 17
  group.add(hill)
  group.add(inkClone(hill, 1.035))

  // white government blocks stepping up the hill
  solidBox(group, 22, 11, 16, 0xf3ead7, -8, 33, 4, 0.15)
  solidBox(group, 14, 9, 12, 0xffffff, 22, 31, -8, -0.2)
  solidBox(group, 10, 16, 10, 0xe7ddc8, 2, 42, -6)

  const mast = new Mesh(
    new CylinderGeometry(0.22, 0.3, 16, 4),
    inkMaterial,
  )
  mast.position.set(2, 86, -6)
  group.add(mast)
  const tip = new Mesh(
    new OctahedronGeometry(1.2),
    new MeshBasicMaterial({ color: 0xd8382f }),
  )
  tip.position.set(2, 95, -6)
  group.add(tip)

  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2
    palm(group, Math.cos(angle) * 62, Math.sin(angle) * 62, 0.9, i)
  }

  return {
    group,
    colliders: [
      { x: -8, z: 4, w: 22, d: 16 },
      { x: 22, z: -8, w: 14, d: 12 },
    ],
  }
}

function buildAsoRock() {
  const group = new Group()
  const rock = new Mesh(
    new IcosahedronGeometry(170, 1),
    toonMaterial(0x8f8577, { flatShading: true }),
  )
  rock.scale.set(1.5, 1.05, 0.85)
  rock.rotation.y = 0.5
  rock.position.y = 70
  group.add(rock)
  group.add(inkClone(rock, 1.02))

  const shoulder = new Mesh(
    new IcosahedronGeometry(110, 0),
    toonMaterial(0x7c7568),
  )
  shoulder.scale.set(1.6, 0.55, 1)
  shoulder.position.set(-170, 40, 40)
  group.add(shoulder)

  // green scrub skirt
  const base = new Mesh(
    new CylinderGeometry(230, 300, 16, 8),
    toonMaterial(0x4c7c44),
  )
  base.position.y = 2
  group.add(base)
  for (let i = 0; i < 14; i++) {
    palm(group, Math.cos(i * 2.4) * 210, Math.sin(i * 2.4) * 180, 1.2, i)
  }

  return { group, colliders: [{ x: 0, z: 0, w: 420, d: 300 }] }
}

function buildMosque() {
  const group = new Group()
  const cream = 0xf5e8cd
  solidBox(group, 64, 22, 54, cream, 0, 0, 0)
  solidBox(group, 46, 5, 36, 0xe7d6b4, 0, 22, 0)

  const dome = new Mesh(
    new SphereGeometry(19, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    toonMaterial(0xe8b53c),
  )
  dome.position.set(0, 26, 0)
  group.add(dome)
  group.add(inkClone(dome, 1.03))

  const drum = new Mesh(
    new CylinderGeometry(19, 19, 6, 16),
    toonMaterial(cream),
  )
  drum.position.set(0, 26, 0)
  group.add(drum)

  const crescent = new Mesh(
    new TorusGeometry(2.4, 0.55, 6, 12, Math.PI * 1.3),
    new MeshBasicMaterial({ color: 0xf2cf62 }),
  )
  crescent.position.set(0, 48, 0)
  crescent.rotation.z = -0.5
  group.add(crescent)

  const archMaterial = new MeshBasicMaterial({ color: 0x27352f })
  for (let i = -2; i <= 2; i++) {
    const arch = new Mesh(new BoxGeometry(3.4, 9, 0.5), archMaterial)
    arch.position.set(i * 9, 5.4, 27.2)
    group.add(arch)
  }

  for (const [x, z] of [
    [-34, -30],
    [34, -30],
    [-34, 30],
    [34, 30],
  ]) {
    const minaret = new Mesh(
      new CylinderGeometry(2.4, 3.4, 54, 8),
      toonMaterial(cream),
    )
    minaret.position.set(x, 27, z)
    group.add(minaret)
    group.add(inkClone(minaret, 1.04))
    const cap = new Mesh(
      new SphereGeometry(3.6, 8, 6),
      toonMaterial(0xe8b53c),
    )
    cap.position.set(x, 55.5, z)
    group.add(cap)
    const spire = new Mesh(
      new CylinderGeometry(0.12, 0.3, 7, 4),
      new MeshBasicMaterial({ color: 0xf2cf62 }),
    )
    spire.position.set(x, 62, z)
    group.add(spire)
  }

  for (let i = 0; i < 8; i++) {
    palm(group, -60 + i * 17, 42, 0.9, i * 0.8)
  }

  return { group, colliders: [{ x: 0, z: 0, w: 70, d: 60 }] }
}

function buildPlaza() {
  const group = new Group()
  // cyan glass tower over a deep podium, Wuse 2 plaza style
  solidBox(group, 52, 9, 44, 0xded5c4, 0, 0, 0)
  solidBox(group, 30, 58, 30, 0xbfe6ea, 0, 9, 0)
  solidBox(group, 21, 46, 21, 0x9fd8e6, 0, 67, 0)
  solidBox(group, 32, 1.4, 32, 0x273b45, 0, 65.4, 0)
  solidBox(group, 8, 8, 8, 0x5ec7d8, 0, 113, 0)

  const glass = new MeshBasicMaterial({ color: 0x1d5e6e })
  for (let i = 0; i < 10; i++) {
    const band = new Mesh(new BoxGeometry(30.4, 1.5, 0.4), glass)
    band.position.set(0, 15 + i * 5.5, 15.2)
    group.add(band)
  }
  signBoard(group, 'WUSE 2 PLAZA', 0, 20, 22.3, 32, 8, 0, {
    bg: '#e9f7f4',
    fg: '#0c6d79',
    sub: 'SHOPS · OFFICES',
  })
  for (let i = 0; i < 6; i++) palm(group, -34 + i * 14, 27, 1, i * 0.9)
  return { group, colliders: [{ x: 0, z: 0, w: 54, d: 46 }] }
}

function buildSheraton() {
  const group = new Group()
  solidBox(group, 34, 74, 24, 0xf3ede0, 0, 0, 0)
  solidBox(group, 22, 18, 18, 0xd9c8ab, 0, 74, 0)
  const glass = new MeshBasicMaterial({ color: 0x3c4c58 })
  for (let i = 0; i < 18; i++) {
    const band = new Mesh(new BoxGeometry(34.3, 1.2, 0.35), glass)
    band.position.set(0, 4 + i * 3.6, 12.2)
    group.add(band)
    const back = band.clone()
    back.position.z = -12.2
    group.add(back)
  }
  signBoard(group, 'SHERATON', 0, 70, 12.6, 24, 6, 0, {
    bg: '#17211b',
    fg: '#e8c465',
  })
  for (let i = 0; i < 5; i++) palm(group, -26 + i * 13, 20, 0.85, i)
  return { group, colliders: [{ x: 0, z: 0, w: 36, d: 26 }] }
}

function buildRoundabout(name) {
  const group = new Group()
  const island = new Mesh(
    new CylinderGeometry(15, 15.5, 0.6, 24),
    toonMaterial(0x5da24f),
  )
  island.position.y = 0.3
  group.add(island)
  const kerb = new Mesh(
    new CylinderGeometry(16, 16, 0.5, 24),
    toonMaterial(0xe4dcc4),
  )
  kerb.position.y = 0.25
  group.add(kerb)

  const plinth = new Mesh(
    new CylinderGeometry(3.2, 4.2, 6, 8),
    toonMaterial(0xcfc5a8),
  )
  plinth.position.y = 3
  group.add(plinth)
  const monument = new Mesh(
    new OctahedronGeometry(3.4, 0),
    toonMaterial(0x2f9e66),
  )
  monument.position.y = 9.5
  group.add(monument)
  const wingMaterial = new MeshBasicMaterial({ color: 0xf3e7c6, side: DoubleSide })
  for (const side of [-1, 1]) {
    const wing = new Mesh(new PlaneGeometry(6, 2.4), wingMaterial)
    wing.position.set(side * 4, 9.5, 0)
    wing.rotation.z = side * 0.45
    group.add(wing)
  }

  const ring = new Mesh(
    new RingGeometry(17.4, 18.6, 32),
    new MeshBasicMaterial({ color: 0xf3ecd4 }),
  )
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.26
  group.add(ring)

  signBoard(group, name, 0, 6.2, 17.3, 22, 5, 0, {
    bg: '#e9f0d9',
    fg: '#17452f',
  })
  return { group, colliders: [] }
}

/**
 * Landmarks from OpenStreetMap. Banex Plaza, Wuse Market, Sheraton and Aso
 * Rock are outside the 2.1 km driving extract, so they are pulled in to the
 * playable rim at their true bearing from Wuse 2 (see README).
 */
export const LANDMARKS = [
  { id: 'banex', name: 'Banex Plaza', x: -700, z: -980, r: 105, build: buildBanex },
  { id: 'market', name: 'Wuse Market', x: -1000, z: -280, r: 115, build: buildMarket },
  {
    id: 'ministers',
    name: 'Ministers Hill',
    x: -560,
    z: -900,
    r: 125,
    build: buildMinistersHill,
  },
  { id: 'aso', name: 'Aso Rock', x: 1100, z: -1550, r: 300, build: buildAsoRock },
  {
    id: 'mosque',
    name: 'Golden Mosque',
    x: 1300,
    z: 680,
    r: 125,
    build: buildMosque,
  },
  { id: 'plaza', name: 'Wuse 2 Plaza', x: 470, z: -700, r: 95, build: buildPlaza },
  {
    id: 'sheraton',
    name: 'Sheraton',
    x: 497,
    z: 302,
    r: 85,
    build: buildSheraton,
  },
  {
    id: 'roundabout-sani',
    name: 'Berger Roundabout',
    x: -369,
    z: -269,
    r: 40,
    build: () => buildRoundabout('BERGER'),
  },
  {
    id: 'roundabout-memorial',
    name: 'Wuse 2 Roundabout',
    x: 594,
    z: 183,
    r: 40,
    build: () => buildRoundabout('WUSE 2'),
  },
  {
    id: 'roundabout-macaulay',
    name: 'Macaulay Roundabout',
    x: -611,
    z: 279,
    r: 40,
    build: () => buildRoundabout('MACAULAY'),
  },
]

/* ---------------------------------------------------------------- */
/* roads                                                            */
/* ---------------------------------------------------------------- */

function pushRoadRibbon(positions, colors, points, width, y, hex) {
  const count = points.length
  if (count < 2) return

  const half = width / 2
  const offset = []

  for (let i = 0; i < count; i++) {
    const prev = points[Math.max(0, i - 1)]
    const next = points[Math.min(count - 1, i + 1)]
    let dx = next[0] - prev[0]
    let dz = next[1] - prev[1]
    const len = Math.hypot(dx, dz)
    if (len < 0.0001) {
      offset.push([0, 0])
      continue
    }
    dx /= len
    dz /= len

    let nx = -dz
    let nz = dx
    const inDx = points[i][0] - prev[0]
    const inDz = points[i][1] - prev[1]
    const inLen = Math.hypot(inDx, inDz) || 1
    const perpX = -inDz / inLen
    const perpZ = inDx / inLen
    const cos = Math.max(0.35, nx * perpX + nz * perpZ)
    const scale = Math.min(half / cos, half * 2.6)
    offset.push([nx * scale, nz * scale])
  }

  const color = new Color(hex)

  for (let i = 0; i < count - 1; i++) {
    const [x0, z0] = points[i]
    const [x1, z1] = points[i + 1]
    const [ox0, oz0] = offset[i]
    const [ox1, oz1] = offset[i + 1]

    const l0x = x0 + ox0
    const l0z = z0 + oz0
    const r0x = x0 - ox0
    const r0z = z0 - oz0
    const l1x = x1 + ox1
    const l1z = z1 + oz1
    const r1x = x1 - ox1
    const r1z = z1 - oz1

    positions.push(l0x, y, l0z, l1x, y, l1z, r0x, y, r0z)
    positions.push(r0x, y, r0z, l1x, y, l1z, r1x, y, r1z)
    for (let k = 0; k < 6; k++) colors.push(color.r, color.g, color.b)
  }
}

function pushDash(positions, colors, ax, az, bx, bz, width, y, hex) {
  const dx = bx - ax
  const dz = bz - az
  const len = Math.hypot(dx, dz)
  if (len < 0.001) return
  const nx = (-dz / len) * (width / 2)
  const nz = (dx / len) * (width / 2)
  const color = new Color(hex)
  const l0x = ax + nx
  const l0z = az + nz
  const r0x = ax - nx
  const r0z = az - nz
  const l1x = bx + nx
  const l1z = bz + nz
  const r1x = bx - nx
  const r1z = bz - nz

  positions.push(l0x, y, l0z, l1x, y, l1z, r0x, y, r0z)
  positions.push(r0x, y, r0z, l1x, y, l1z, r1x, y, r1z)
  for (let k = 0; k < 6; k++) colors.push(color.r, color.g, color.b)
}

function ribbonMesh(positions, colors, renderOrder) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeBoundingSphere()
  const material = new MeshBasicMaterial({ vertexColors: true })
  const mesh = new Mesh(geometry, material)
  mesh.renderOrder = renderOrder
  return mesh
}

function buildRoads(roads) {
  const kerbPositions = []
  const kerbColors = []
  const medianPositions = []
  const medianColors = []
  const positions = []
  const colors = []
  const dashPositions = []
  const dashColors = []
  const markings = []

  for (const road of roads) {
    const points = road.p
    const priority = PRIORITY[road.k] ?? 1
    const y = 0.11 + priority * 0.02
    const hex = ROAD_COLORS[road.k] ?? 0x30353d
    if (priority >= 2) {
      pushRoadRibbon(kerbPositions, kerbColors, points, road.w + 1.8, y - 0.035, 0xd9d0b8)
    }
    if (road.w >= 14 && !road.k.endsWith('_link')) {
      pushRoadRibbon(medianPositions, medianColors, points, 2.4, y + 0.018, 0x5aa64b)
    }
    pushRoadRibbon(positions, colors, points, road.w, y, hex)

    if (priority >= 3 && road.w < 14) {
      let carry = 0
      for (let i = 0; i < points.length - 1; i++) {
        const [ax, az] = points[i]
        const [bx, bz] = points[i + 1]
        const length = Math.hypot(bx - ax, bz - az)
        if (length < 0.5) continue
        const step = 14
        const dash = 5
        let t = carry
        while (t < length) {
          const t0 = t / length
          const t1 = Math.min(1, (t + dash) / length)
          pushDash(
            dashPositions,
            dashColors,
            ax + (bx - ax) * t0,
            az + (bz - az) * t0,
            ax + (bx - ax) * t1,
            az + (bz - az) * t1,
            0.45,
            y + 0.012,
            0xf0e7c8,
          )
          t += step
        }
        carry = t - length
      }
    }

    // zebra kerb paint at the edge of big roads
    if (priority >= 4) {
      for (let i = 0; i < points.length - 1; i += 3) {
        const [ax, az] = points[i]
        const [bx, bz] = points[i + 1]
        const len = Math.hypot(bx - ax, bz - az)
        if (len < 20) continue
        const nx = (-(bz - az) / len) * (road.w / 2 - 0.7)
        const nz = ((bx - ax) / len) * (road.w / 2 - 0.7)
        for (const side of [-1, 1]) {
          pushDash(
            markings,
            [],
            ax + nx * side,
            az + nz * side,
            bx + nx * side,
            bz + nz * side,
            0.28,
            y + 0.014,
            0xe8dfc4,
          )
        }
      }
    }
  }

  const kerbs = ribbonMesh(kerbPositions, kerbColors, 0.5)
  kerbs.material.color.setHex(0xffffff)
  const medians = ribbonMesh(medianPositions, medianColors, 2.1)
  const roadMesh = ribbonMesh(positions, colors, 1)
  const dashes = ribbonMesh(dashPositions, dashColors, 2)

  const markingGeometry = new BufferGeometry()
  markingGeometry.setAttribute(
    'position',
    new Float32BufferAttribute(markings, 3),
  )
  markingGeometry.computeBoundingSphere()
  const markingMesh = new Mesh(
    markingGeometry,
    new MeshBasicMaterial({ color: 0xe8dfc4, transparent: true, opacity: 0.75 }),
  )
  markingMesh.renderOrder = 2

  return [kerbs, medians, roadMesh, markingMesh, dashes]
}

/* ---------------------------------------------------------------- */
/* greenery + furniture                                             */
/* ---------------------------------------------------------------- */

function roadSamples(roads, step, filter) {
  const samples = []
  for (const road of roads) {
    if (filter && !filter(road)) continue
    const points = road.p
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, az] = points[i]
      const [bx, bz] = points[i + 1]
      const length = Math.hypot(bx - ax, bz - az)
      if (length < 1) continue
      const count = Math.max(1, Math.floor(length / step))
      for (let s = 0; s < count; s++) {
        const t = (s + 0.5) / count
        samples.push({
          x: ax + (bx - ax) * t,
          z: az + (bz - az) * t,
          angle: Math.atan2(bx - ax, bz - az),
          road,
        })
      }
    }
  }
  return samples
}

function buildTrees(roads, buildings) {
  const trees = []
  const isFree = (x, z) => {
    for (const b of buildings) {
      if (
        x > b.x - b.w / 2 - 2 &&
        x < b.x + b.w / 2 + 2 &&
        z > b.z - b.d / 2 - 2 &&
        z < b.z + b.d / 2 + 2
      ) {
        return false
      }
    }
    return true
  }

  const majorRoads = roadSamples(
    roads,
    34,
    (road) => (PRIORITY[road.k] ?? 0) >= 2 && road.w >= 8,
  )
  for (let i = 0; i < majorRoads.length; i++) {
    const sample = majorRoads[i]
    const side = hash01(sample.x, sample.z) > 0.5 ? 1 : -1
    const offset = sample.road.w / 2 + 4.5 + hash01(sample.z, sample.x) * 3
    const x = sample.x + Math.cos(sample.angle) * offset * side
    const z = sample.z - Math.sin(sample.angle) * offset * side
    if (isFree(x, z)) trees.push({ x, z, s: 0.75 + hash01(x, z) * 0.65 })
    if (trees.length >= 520) break
  }

  // median palms on the big dual carriageways
  const medianSamples = roadSamples(
    roads,
    46,
    (road) => road.w >= 14 && !road.k.endsWith('_link'),
  )
  const palms = []
  for (let i = 0; i < medianSamples.length; i += 2) {
    const sample = medianSamples[i]
    if (isFree(sample.x, sample.z)) palms.push(sample)
    if (palms.length >= 40) break
  }

  const trunkGeometry = new CylinderGeometry(0.3, 0.46, 3.6, 5)
  trunkGeometry.translate(0, 1.8, 0)
  const canopyGeometry = new IcosahedronGeometry(2.7, 0)
  const canopyGeometry2 = new IcosahedronGeometry(1.8, 0)
  canopyGeometry2.translate(1.4, 1.5, -0.6)

  const trunkMaterial = toonMaterial(0x7b4e2d)
  const leafMaterial = toonMaterial(LEAF_GREEN)
  const leafMaterial2 = toonMaterial(PALM_GREEN)
  const trunk = new InstancedMesh(trunkGeometry, trunkMaterial, trees.length)
  const canopy = new InstancedMesh(canopyGeometry, leafMaterial, trees.length)
  const canopy2 = new InstancedMesh(canopyGeometry2, leafMaterial2, trees.length)
  const canopyInk = new InstancedMesh(
    canopyGeometry,
    inkMaterial,
    trees.length,
  )
  ;[trunk, canopy, canopy2, canopyInk].forEach((mesh) => {
    mesh.instanceMatrix.setUsage(StaticDrawUsage)
  })

  const dummy = new Object3D()
  trees.forEach((tree, i) => {
    const scale = tree.s
    dummy.position.set(tree.x, 0, tree.z)
    dummy.rotation.set(0, hash01(tree.z, tree.x) * 6.2, 0)
    dummy.scale.set(scale, scale, scale)
    dummy.updateMatrix()
    trunk.setMatrixAt(i, dummy.matrix)

    dummy.position.set(tree.x, 4.2 * scale, tree.z)
    dummy.scale.set(scale, scale * 0.9, scale)
    dummy.updateMatrix()
    canopy.setMatrixAt(i, dummy.matrix)
    canopy2.setMatrixAt(i, dummy.matrix)

    dummy.scale.set(scale * 1.1, scale * 1.02, scale * 1.1)
    dummy.updateMatrix()
    canopyInk.setMatrixAt(i, dummy.matrix)
  })
  ;[trunk, canopy, canopy2, canopyInk].forEach((mesh) => {
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  })

  const group = new Group()
  group.add(canopyInk, trunk, canopy, canopy2)
  for (const sample of palms) {
    palm(group, sample.x, sample.z, 0.9 + hash01(sample.x, sample.z) * 0.5, sample.angle)
  }
  return group
}

function buildStreetLights(roads) {
  const poleParts = []
  const pole = new CylinderGeometry(0.15, 0.22, 8, 5)
  pole.translate(0, 4, 0)
  poleParts.push(pole)
  const arm = new BoxGeometry(2.0, 0.16, 0.2)
  arm.translate(0.9, 7.9, 0)
  poleParts.push(arm)
  const poleGeometry = mergeGeometries(poleParts)

  const headGeometry = new BoxGeometry(1.05, 0.28, 0.42)
  headGeometry.translate(1.75, 7.72, 0)

  const samples = roadSamples(
    roads,
    52,
    (road) => (PRIORITY[road.k] ?? 0) >= 3,
  )
  const poleMaterial = toonMaterial(0x3b3f46)
  const headMaterial = new MeshBasicMaterial({ color: 0xffe6a8 })
  const poles = new InstancedMesh(poleGeometry, poleMaterial, samples.length)
  const heads = new InstancedMesh(headGeometry, headMaterial, samples.length)
  poles.instanceMatrix.setUsage(StaticDrawUsage)
  heads.instanceMatrix.setUsage(StaticDrawUsage)

  const dummy = new Object3D()
  samples.forEach((sample, i) => {
    const side = i % 2 === 0 ? 1 : -1
    const offset = sample.road.w / 2 + 1.4
    dummy.position.set(
      sample.x + Math.cos(sample.angle) * offset * side,
      0,
      sample.z - Math.sin(sample.angle) * offset * side,
    )
    dummy.rotation.set(0, sample.angle + (side === 1 ? Math.PI : 0), 0)
    dummy.scale.setScalar(1)
    dummy.updateMatrix()
    poles.setMatrixAt(i, dummy.matrix)
    heads.setMatrixAt(i, dummy.matrix)
  })
  poles.instanceMatrix.needsUpdate = true
  heads.instanceMatrix.needsUpdate = true
  poles.computeBoundingSphere()
  heads.computeBoundingSphere()

  const group = new Group()
  group.add(poles, heads)
  return { group, heads }
}

/* ---------------------------------------------------------------- */
/* buildings                                                        */
/* ---------------------------------------------------------------- */

function storeyHeight(building) {
  const area = building.w * building.d
  const seed = hash01(building.x, building.z)
  let storeys
  if (area > 1500 || seed > 0.965) storeys = 7 + Math.floor(seed * 12)
  else if (area > 820 || seed > 0.74) storeys = 5 + Math.floor(seed * 4)
  else storeys = 2 + Math.floor(seed * 4) // mostly 2–5 storeys
  return storeys
}

function buildBuildings(buildings) {
  const geometry = new BoxGeometry(1, 1, 1)
  geometry.translate(0, 0.5, 0)
  const outlineGeometry = geometry.clone()

  const mesh = new InstancedMesh(
    geometry,
    toonMaterial(0xffffff),
    buildings.length,
  )
  const outlines = new InstancedMesh(
    outlineGeometry,
    inkMaterial,
    buildings.length,
  )
  mesh.instanceMatrix.setUsage(StaticDrawUsage)
  outlines.instanceMatrix.setUsage(StaticDrawUsage)

  const dummy = new Object3D()
  const color = new Color()
  const towers = []

  buildings.forEach((building, index) => {
    const storeys = storeyHeight(building)
    building.h = storeys * 3.3
    dummy.position.set(building.x, 0, building.z)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.set(building.w, building.h, building.d)
    dummy.updateMatrix()
    mesh.setMatrixAt(index, dummy.matrix)

    dummy.position.set(building.x, -0.18, building.z)
    dummy.scale.set(building.w + 0.8, building.h + 0.55, building.d + 0.8)
    dummy.updateMatrix()
    outlines.setMatrixAt(index, dummy.matrix)

    const pick =
      BUILDING_COLORS[
        Math.floor(
          Math.abs(Math.sin(building.x * 0.37 + building.z * 0.91)) *
            BUILDING_COLORS.length,
        ) % BUILDING_COLORS.length
      ]
    color.setHex(pick)
    mesh.setColorAt(index, color)

    if (building.h > 24) towers.push(building)
  })

  mesh.instanceMatrix.needsUpdate = true
  outlines.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.computeBoundingSphere()
  outlines.computeBoundingSphere()

  // Lit windows, only switched on for the night run.
  const windowGeometry = new BoxGeometry(0.42, 0.9, 0.16)
  const windowMaterial = new MeshBasicMaterial({ color: 0xffd889 })
  const windows = new InstancedMesh(
    windowGeometry,
    windowMaterial,
    towers.length * 18,
  )
  windows.instanceMatrix.setUsage(StaticDrawUsage)
  let cursor = 0
  for (const tower of towers) {
    const floors = Math.min(9, Math.floor(tower.h / 4))
    for (let f = 0; f < floors; f++) {
      for (let c = 0; c < 2; c++) {
        const side = hash01(tower.x + f, tower.z + c) > 0.5 ? 1 : -1
        dummy.position.set(
          tower.x + (c === 0 ? -tower.w * 0.22 : tower.w * 0.22),
          3 + f * 3.2,
          tower.z + side * (tower.d / 2 + 0.08),
        )
        dummy.rotation.set(0, 0, 0)
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        windows.setMatrixAt(cursor++, dummy.matrix)
      }
    }
  }
  windows.instanceMatrix.needsUpdate = true
  windows.computeBoundingSphere()
  windows.visible = false

  const group = new Group()
  group.add(outlines, mesh, windows)
  return { group, windows, towers }
}

/* ---------------------------------------------------------------- */
/* collider                                                         */
/* ---------------------------------------------------------------- */

function createCollider(buildings, landmarks) {
  const CELL = 48
  const grid = new Map()
  const key = (gx, gz) => `${gx},${gz}`

  const boxes = []
  for (const b of buildings) {
    boxes.push({ x: b.x, z: b.z, w: b.w, d: b.d })
  }
  for (const l of landmarks) {
    for (const c of l.colliders) {
      boxes.push({
        x: l.x + c.x,
        z: l.z + c.z,
        w: c.w,
        d: c.d,
      })
    }
  }

  boxes.forEach((building, index) => {
    const minX = building.x - building.w / 2
    const maxX = building.x + building.w / 2
    const minZ = building.z - building.d / 2
    const maxZ = building.z + building.d / 2
    const x0 = Math.floor(minX / CELL)
    const x1 = Math.floor(maxX / CELL)
    const z0 = Math.floor(minZ / CELL)
    const z1 = Math.floor(maxZ / CELL)
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const k = key(gx, gz)
        let bucket = grid.get(k)
        if (!bucket) {
          bucket = []
          grid.set(k, bucket)
        }
        bucket.push(index)
      }
    }
  })

  return function resolveCollision(x, z, radius) {
    const gx = Math.floor(x / CELL)
    const gz = Math.floor(z / CELL)
    let hit = false
    const seen = new Set()

    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const bucket = grid.get(key(gx + ox, gz + oz))
        if (!bucket) continue
        for (const index of bucket) {
          if (seen.has(index)) continue
          seen.add(index)
          const b = boxes[index]
          const halfW = b.w / 2
          const halfD = b.d / 2
          const closestX = Math.max(b.x - halfW, Math.min(x, b.x + halfW))
          const closestZ = Math.max(b.z - halfD, Math.min(z, b.z + halfD))
          let dx = x - closestX
          let dz = z - closestZ
          const dist = Math.hypot(dx, dz)

          if (dist >= radius) continue

          hit = true
          if (dist < 0.0001) {
            const pushX = halfW + radius - Math.abs(x - b.x)
            const pushZ = halfD + radius - Math.abs(z - b.z)
            if (pushX < pushZ) {
              x = b.x + Math.sign(x - b.x || 1) * (halfW + radius)
            } else {
              z = b.z + Math.sign(z - b.z || 1) * (halfD + radius)
            }
          } else {
            const push = (radius - dist) / dist
            x += dx * push
            z += dz * push
          }
        }
      }
    }

    return { x, z, hit }
  }
}

/* ---------------------------------------------------------------- */
/* spawn, gate, sky                                                 */
/* ---------------------------------------------------------------- */

function pickSpawn(roads) {
  const candidates = roads.filter(
    (road) =>
      road.p.length > 1 &&
      road.w >= 9 &&
      (PRIORITY[road.k] ?? 0) >= 2 &&
      !road.k.endsWith('_link'),
  )
  const pool = candidates.length ? candidates : roads.filter((r) => r.p.length > 1)

  let best = null
  for (const road of pool) {
    for (let i = 0; i < road.p.length - 1; i++) {
      const [ax, az] = road.p[i]
      const [bx, bz] = road.p[i + 1]
      const length = Math.hypot(bx - ax, bz - az)
      if (length < 35) continue
      const x = (ax + bx) / 2
      const z = (az + bz) / 2
      const distance = Math.hypot(x, z)
      const score =
        distance -
        (PRIORITY[road.k] ?? 0) * 45 -
        (road.name ? 20 : 0) -
        road.w * 1.5
      if (!best || score < best.score) {
        best = {
          score,
          distance,
          x,
          z,
          heading: Math.atan2(bx - ax, bz - az),
          name: road.name,
          width: road.w,
        }
      }
    }
  }

  return (
    best ?? {
      x: 0,
      z: 0,
      heading: 0,
      name: '',
      width: 12,
      distance: 0,
      score: 0,
    }
  )
}

function createDayGate(spawn) {
  const group = new Group()
  const green = toonMaterial(0x119c55)
  const white = toonMaterial(0xf6f4e8)
  const half = spawn.width / 2 + 1.6

  for (const side of [-1, 1]) {
    const post = new Mesh(new BoxGeometry(0.8, 8.4, 0.8), green)
    post.position.set(side * half, 4.2, 0)
    group.add(post)
    group.add(inkClone(post, 1.1))
    const cap = new Mesh(new BoxGeometry(1.2, 0.9, 1.2), white)
    cap.position.set(side * half, 8.7, 0)
    group.add(cap)
  }

  const bar = new Mesh(new BoxGeometry(half * 2 + 0.8, 2.1, 0.5), white)
  bar.position.y = 7.8
  group.add(bar)
  group.add(inkClone(bar, 1.05))
  signBoard(group, 'WUSE 2', 0, 7.8, 0.35, 12, 2.2, 0, {
    bg: '#119c55',
    fg: '#f7f3e3',
  })

  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 16
  const ctx = canvas.getContext('2d')
  for (let x = 0; x < 8; x++) {
    for (let y = 0; y < 2; y++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#f6f4e8' : '#101410'
      ctx.fillRect(x * 8, y * 8, 8, 8)
    }
  }
  const checker = new CanvasTexture(canvas)
  checker.magFilter = NearestFilter
  checker.colorSpace = SRGBColorSpace
  const line = new Mesh(
    new PlaneGeometry(spawn.width, 3.2),
    new MeshBasicMaterial({ map: checker }),
  )
  line.rotation.x = -Math.PI / 2
  line.position.set(0, 0.24, 0)
  group.add(line)

  return group
}

function createNightGate(spawn) {
  const group = new Group()
  const half = spawn.width / 2 + 2
  const neon = new MeshBasicMaterial({ color: 0x4de7ff })
  const pink = new MeshBasicMaterial({ color: 0xff5ea8 })
  const dark = toonMaterial(0x161a2b)

  for (const side of [-1, 1]) {
    const pillar = new Mesh(new BoxGeometry(1.3, 9.5, 1.3), dark)
    pillar.position.set(side * half, 4.75, 0)
    group.add(pillar)
    const strip = new Mesh(new BoxGeometry(0.25, 8.4, 0.25), pink)
    strip.position.set(side * (half - 0.72), 4.6, 0.72)
    group.add(strip)
  }

  // rounded neon arch
  const arch = new Mesh(
    new TorusGeometry(half, 0.55, 6, 24, Math.PI),
    neon,
  )
  arch.position.y = 9.4
  group.add(arch)
  const archShadow = new Mesh(
    new TorusGeometry(half, 0.95, 6, 24, Math.PI),
    dark,
  )
  archShadow.position.set(0, 9.4, -0.2)
  group.add(archShadow)

  signBoard(group, 'MAITAMA', 0, 7.2, 0.4, 16, 3.2, 0, {
    bg: '#12162a',
    fg: '#66ecff',
    sub: 'NIGHT RUN',
  })
  for (const side of [-1, 1]) {
    const beam = new Mesh(
      new BoxGeometry(0.16, 6, 0.16),
      neon,
    )
    beam.position.set(side * half * 0.55, 3, 0.8)
    group.add(beam)
  }

  return group
}

function createBeacon(spawn) {
  const group = new Group()
  const beam = new Mesh(
    new CylinderGeometry(1.5, 1.5, 160, 6, 1, true),
    new MeshBasicMaterial({
      color: 0x53e78f,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: DoubleSide,
    }),
  )
  beam.position.set(spawn.x, 80, spawn.z)
  group.add(beam)

  const marker = new Mesh(
    new OctahedronGeometry(2.6),
    new MeshBasicMaterial({ color: 0x2be07f }),
  )
  marker.position.set(spawn.x, 24, spawn.z)
  const outline = new Mesh(
    new OctahedronGeometry(2.6),
    inkMaterial,
  )
  outline.scale.setScalar(1.22)
  marker.add(outline)
  group.add(marker)

  return { group, marker, beam }
}

function createSky() {
  const geometry = new SphereGeometry(2450, 24, 16)
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new Color(DAY_SKY.top) },
      uHorizon: { value: new Color(DAY_SKY.horizon) },
      uSun: { value: new Color(DAY_SKY.sun) },
      uNight: { value: 0 },
      uSunDir: { value: new Vector3(-0.45, 0.22, 0.6).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uSun;
      uniform float uNight;
      uniform vec3 uSunDir;
      varying vec3 vDir;

      float stars(vec3 dir) {
        vec3 p = floor(dir * 340.0);
        float h = fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        return step(0.9975, h) * smoothstep(0.02, 0.25, dir.y);
      }

      void main() {
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(h, 0.72));
        float sun = pow(max(dot(normalize(vDir), uSunDir), 0.0), 7.0);
        col += uSun * sun * (1.0 - uNight * 0.85);
        col += vec3(0.35, 0.5, 0.9) * pow(max(dot(normalize(vDir), uSunDir), 0.0), 50.0) * uNight * 0.4;
        col += vec3(stars(vDir)) * uNight;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  const sky = new Mesh(geometry, material)
  sky.renderOrder = -10
  sky.frustumCulled = false
  return sky
}

/* ---------------------------------------------------------------- */
/* createWorld                                                      */
/* ---------------------------------------------------------------- */

export function createWorld(scene, data) {
  const group = new Group()

  const sky = createSky()
  scene.add(sky)
  const fog = new Fog(0xffd2a1, 420, 1900)
  scene.fog = fog

  const ground = new Mesh(
    new PlaneGeometry(5400, 5400),
    new MeshBasicMaterial({ color: 0xcbd6b4 }),
  )
  ground.rotation.x = -Math.PI / 2
  group.add(ground)

  const roads = buildRoads(data.roads)
  group.add(...roads)

  // Keep landmark clearings free of OSM boxes.
  const buildings = data.buildings.filter((b) =>
    LANDMARKS.every((landmark) => {
      const dx = b.x - landmark.x
      const dz = b.z - landmark.z
      return Math.hypot(dx, dz) > landmark.r
    }),
  )

  const built = buildBuildings(buildings)
  group.add(built.group)

  const builtLandmarks = LANDMARKS.map((landmark) => {
    const result = landmark.build()
    const wrapper = new Group()
    wrapper.position.set(landmark.x, 0, landmark.z)
    wrapper.add(result.group)
    group.add(wrapper)
    return { ...landmark, colliders: result.colliders }
  })

  // clear the ground under the landmarks of stray trees
  const treeGroup = buildTrees(data.roads, buildings)
  group.add(treeGroup)

  const lights = buildStreetLights(data.roads)
  group.add(lights.group)

  const spawn = pickSpawn(data.roads)
  const gate = {
    ...spawn,
    x: spawn.x + Math.sin(spawn.heading) * 15,
    z: spawn.z + Math.cos(spawn.heading) * 15,
  }

  const dayGate = createDayGate(gate)
  const nightGate = createNightGate(gate)
  nightGate.visible = false
  group.add(dayGate, nightGate)

  const beacon = createBeacon(gate)
  group.add(beacon.group)

  scene.add(group)

  const hemi = new HemisphereLight(0xfff1d6, 0x6f7f5e, 2.0)
  scene.add(hemi)
  const sun = new DirectionalLight(0xffd7a1, 2.2)
  sun.position.set(-320, 380, 240)
  scene.add(sun)
  const rim = new DirectionalLight(0xff8e5c, 0.7)
  rim.position.set(260, 120, -300)
  scene.add(rim)

  const nightHemi = new HemisphereLight(0x6f8fd8, 0x1b2038, 1.6)
  const nightSun = new DirectionalLight(0xa8c4ff, 1.3)
  nightSun.position.set(200, 330, -260)

  const roadMaterials = roads.map((mesh) => mesh.material)
  for (const material of roadMaterials) {
    if (material.vertexColors) material.color.setHex(0xffffff)
  }

  let mode = 'day'

  function setMode(next) {
    mode = next
    const night = mode === 'night'
    scene.fog.color.setHex(night ? 0x101a35 : 0xffd2a1)
    fog.near = night ? 300 : 420
    fog.far = night ? 1500 : 1900
    ground.material.color.setHex(night ? 0x27313c : 0xcbd6b4)
    roadMaterials.forEach((material) => {
      if (material.vertexColors) {
        material.color.setHex(night ? 0x6e7794 : 0xffffff)
      } else {
        material.color.setHex(night ? 0xb9c1d8 : 0xffffff)
      }
    })
    built.windows.visible = night
    sky.material.uniforms.uTop.value.setHex(night ? NIGHT_SKY.top : DAY_SKY.top)
    sky.material.uniforms.uHorizon.value.setHex(
      night ? NIGHT_SKY.horizon : DAY_SKY.horizon,
    )
    sky.material.uniforms.uSun.value.setHex(night ? NIGHT_SKY.sun : DAY_SKY.sun)
    sky.material.uniforms.uNight.value = night ? 1 : 0
    dayGate.visible = !night
    nightGate.visible = night
    beacon.beam.material.color.setHex(night ? 0x4de7ff : 0x53e78f)
    beacon.marker.material.color.setHex(night ? 0x4de7ff : 0x2be07f)

    if (night) {
      scene.remove(hemi)
      scene.remove(sun)
      scene.remove(rim)
      scene.add(nightHemi, nightSun)
    } else {
      scene.remove(nightHemi)
      scene.remove(nightSun)
      scene.add(hemi, sun, rim)
    }
  }

  setMode('day')

  return {
    spawn,
    gate,
    marker: beacon.marker,
    collider: createCollider(buildings, builtLandmarks),
    setMode,
    getMode: () => mode,
    stats: {
      roads: data.roads.length,
      buildings: buildings.length,
      landmarks: LANDMARKS.length,
    },
  }
}
