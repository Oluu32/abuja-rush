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
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  RedFormat,
  SRGBColorSpace,
  StaticDrawUsage,
} from 'three'

const ROAD_COLORS = {
  motorway: 0x454b58,
  trunk: 0x454b58,
  primary: 0x3d434e,
  secondary: 0x373d47,
  tertiary: 0x333842,
  residential: 0x30353d,
  unclassified: 0x2c3138,
  road: 0x2c3138,
  service: 0x2a2e34,
  living_street: 0x36423a,
  pedestrian: 0x3d4a3f,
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

const BUILDING_COLORS = [
  0xf2e4c9, 0xe7cfa9, 0xd7e3c7, 0xc3ddcb, 0xe9d7e3, 0xd3d9ea,
  0xf0e6d2, 0xbfd9c9, 0xf5d9ad, 0xdfe7d2,
]

const GROUND_COLOR = 0xccd9c0
const SKY_COLOR = '#d5ecfa'

function toonGradient() {
  const data = new Uint8Array([70, 130, 190, 255])
  const texture = new DataTexture(data, 4, 1, RedFormat)
  texture.minFilter = NearestFilter
  texture.magFilter = NearestFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return texture
}

const sharedGradient = toonGradient()

export function toonMaterial(color, extra = {}) {
  return new MeshToonMaterial({
    color,
    gradientMap: sharedGradient,
    ...extra,
  })
}

export async function loadWorldData(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`world data: HTTP ${response.status}`)
  return response.json()
}

function inkOutline(geometry, scale = 1.06, y = 0) {
  const mesh = new Mesh(
    geometry,
    new MeshBasicMaterial({ color: 0x0b0d10, side: BackSide }),
  )
  mesh.scale.setScalar(scale)
  mesh.position.y = y
  return mesh
}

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

    // Perpendicular of the averaged direction = miter direction.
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

function buildRoads(roads) {
  const positions = []
  const colors = []
  const dashPositions = []
  const dashColors = []

  for (const road of roads) {
    const points = road.p
    const priority = PRIORITY[road.k] ?? 1
    const y = 0.11 + priority * 0.02
    const hex = ROAD_COLORS[road.k] ?? 0x30353d
    pushRoadRibbon(positions, colors, points, road.w, y, hex)

    // Centre dashes on the bigger roads help sell scale without a texture.
    if (priority >= 3) {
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
            0xf0ecd8,
          )
          t += step
        }
        carry = t - length
      }
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(positions, 3),
  )
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeBoundingSphere()

  const mesh = new Mesh(
    geometry,
    new MeshBasicMaterial({ vertexColors: true }),
  )
  mesh.renderOrder = 1

  const dashGeometry = new BufferGeometry()
  dashGeometry.setAttribute(
    'position',
    new Float32BufferAttribute(dashPositions, 3),
  )
  dashGeometry.setAttribute(
    'color',
    new Float32BufferAttribute(dashColors, 3),
  )
  dashGeometry.computeBoundingSphere()

  const dashes = new Mesh(
    dashGeometry,
    new MeshBasicMaterial({ vertexColors: true }),
  )
  dashes.renderOrder = 2

  return [mesh, dashes]
}

function buildBuildings(buildings) {
  const geometry = new BoxGeometry(1, 1, 1)
  geometry.translate(0, 0.5, 0)

  const material = toonMaterial(0xffffff)
  const mesh = new InstancedMesh(geometry, material, buildings.length)
  mesh.instanceMatrix.setUsage(StaticDrawUsage)

  const outlineGeometry = new BoxGeometry(1, 1, 1)
  outlineGeometry.translate(0, 0.5, 0)
  const outlineMaterial = new MeshBasicMaterial({
    color: 0x0b0d10,
    side: BackSide,
  })
  const outlines = new InstancedMesh(
    outlineGeometry,
    outlineMaterial,
    buildings.length,
  )
  outlines.instanceMatrix.setUsage(StaticDrawUsage)

  const dummy = new Object3D()
  const color = new Color()

  buildings.forEach((building, index) => {
    dummy.position.set(building.x, 0, building.z)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.set(building.w, building.h, building.d)
    dummy.updateMatrix()
    mesh.setMatrixAt(index, dummy.matrix)

    dummy.position.set(building.x, -0.18, building.z)
    dummy.scale.set(building.w + 0.9, building.h + 0.55, building.d + 0.9)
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
  })

  mesh.instanceMatrix.needsUpdate = true
  outlines.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.computeBoundingSphere()
  outlines.computeBoundingSphere()

  return [outlines, mesh]
}

function createCollider(buildings) {
  const CELL = 48
  const grid = new Map()
  const key = (gx, gz) => `${gx},${gz}`

  buildings.forEach((building, index) => {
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
          const b = buildings[index]
          const halfW = b.w / 2
          const halfD = b.d / 2
          const closestX = Math.max(b.x - halfW, Math.min(x, b.x + halfW))
          const closestZ = Math.max(b.z - halfD, Math.min(z, b.z + halfD))
          let dx = x - closestX
          let dz = z - closestZ
          let dist = Math.hypot(dx, dz)

          if (dist >= radius) continue

          hit = true
          if (dist < 0.0001) {
            // Centre ended up inside the footprint: eject on the shallow axis.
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
      // Favour a wide, named road near the middle over the nearest alley:
      // it gives the chase camera room and a recognisable start.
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

function createStartGate(spawn) {
  const group = new Group()
  const green = toonMaterial(0x119c55)
  const white = toonMaterial(0xf6f4e8)
  const ink = new MeshBasicMaterial({ color: 0x0b0d10 })
  const half = spawn.width / 2 + 1.6

  for (const side of [-1, 1]) {
    const post = new Mesh(new BoxGeometry(0.7, 7, 0.7), green)
    post.position.set(side * half, 3.5, 0)
    group.add(post)
    const outline = inkOutline(new BoxGeometry(0.7, 7, 0.7), 1.12)
    outline.position.set(side * half, 3.5, 0)
    group.add(outline)
    const cap = new Mesh(new BoxGeometry(1.1, 0.8, 1.1), white)
    cap.position.set(side * half, 7.2, 0)
    group.add(cap)
  }

  const bar = new Mesh(
    new BoxGeometry(half * 2 + 0.8, 1.7, 0.5),
    white,
  )
  bar.position.y = 6.6
  group.add(bar)
  const barOutline = inkOutline(
    new BoxGeometry(half * 2 + 0.8, 1.7, 0.5),
    1.04,
  )
  barOutline.position.y = 6.6
  group.add(barOutline)
  const stripe = new Mesh(
    new BoxGeometry(half * 2 + 0.8, 0.5, 0.56),
    green,
  )
  stripe.position.y = 6.6
  group.add(stripe)

  // Checkered start line painted flat on the tarmac.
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
  line.position.set(-half, 0.22, -2)
  // Local +x spans the road width; recenter the line under the car start.
  line.position.x = 0
  line.position.z = 0
  group.add(line)

  group.position.set(spawn.x, 0, spawn.z)
  group.rotation.y = spawn.heading
  return group
}

function createBeacon(spawn) {
  const group = new Group()

  // A tall lime column makes the finish gate findable from across Wuse 2.
  const beam = new Mesh(
    new CylinderGeometry(1.4, 1.4, 150, 6, 1, true),
    new MeshBasicMaterial({
      color: 0x53e78f,
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
      side: DoubleSide,
    }),
  )
  beam.position.set(spawn.x, 75, spawn.z)
  group.add(beam)

  const marker = new Mesh(
    new OctahedronGeometry(2.4),
    new MeshBasicMaterial({ color: 0x2be07f }),
  )
  marker.position.set(spawn.x, 22, spawn.z)
  const outline = new Mesh(
    new OctahedronGeometry(2.4),
    new MeshBasicMaterial({ color: 0x0b0d10, side: BackSide }),
  )
  outline.scale.setScalar(1.22)
  marker.add(outline)
  group.add(marker)

  return { group, marker }
}

export function createWorld(scene, data) {
  scene.background = new Color(SKY_COLOR)
  scene.fog = new Fog(SKY_COLOR, 420, 1750)

  const group = new Group()

  const ground = new Mesh(
    new PlaneGeometry(5200, 5200),
    new MeshBasicMaterial({ color: GROUND_COLOR }),
  )
  ground.rotation.x = -Math.PI / 2
  group.add(ground)

  group.add(...buildRoads(data.roads))
  group.add(...buildBuildings(data.buildings))

  const spawn = pickSpawn(data.roads)
  // Put the arch ahead of the car so it frames the road instead of sitting
  // on top of the chase camera at the first frame.
  const gate = {
    ...spawn,
    x: spawn.x + Math.sin(spawn.heading) * 14,
    z: spawn.z + Math.cos(spawn.heading) * 14,
  }
  group.add(createStartGate(gate))
  const beacon = createBeacon(gate)
  group.add(beacon.group)

  scene.add(group)

  scene.add(new HemisphereLight(0xffffff, 0x99a98a, 1.9))
  const sun = new DirectionalLight(0xfff4da, 1.7)
  sun.position.set(-240, 420, 160)
  scene.add(sun)

  return {
    spawn,
    gate,
    marker: beacon.marker,
    collider: createCollider(data.buildings),
    stats: { roads: data.roads.length, buildings: data.buildings.length },
  }
}
