import * as THREE from 'three'
import './style.css'
import { Car } from './car.js'
import { createWorld, loadWorldData } from './world.js'

const DATA_URL = `${import.meta.env.BASE_URL}data/abuja-world.json`
const coarsePointer = window.matchMedia('(pointer: coarse)').matches
const START_RADIUS = 24
const ARM_RADIUS = 70
const BEST_KEY = 'abuja-rush-best-lap'

const stage = document.querySelector('#stage')
const loading = document.querySelector('#loading')
const loadingNote = document.querySelector('#loading-note')
const lapTimeEl = document.querySelector('#lap-time')
const bestTimeEl = document.querySelector('#best-time')
const lapCountEl = document.querySelector('#lap-count')
const speedEl = document.querySelector('#speed')
const modeLabelEl = document.querySelector('#mode-label')
const modeToggle = document.querySelector('#mode-toggle')
const resetButton = document.querySelector('#reset-btn')
const toastEl = document.querySelector('#toast')

const renderer = new THREE.WebGLRenderer({
  antialias: !coarsePointer,
  powerPreference: 'high-performance',
})
renderer.setPixelRatio(
  Math.min(window.devicePixelRatio || 1, coarsePointer ? 1.5 : 2),
)
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.domElement.id = 'scene'
stage.appendChild(renderer.domElement)

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(
  68,
  window.innerWidth / window.innerHeight,
  0.4,
  2600,
)
camera.rotation.order = 'YXZ'

const car = new Car()
scene.add(car.group)

let world = null
try {
  const data = await loadWorldData(DATA_URL)
  world = createWorld(scene, data)
  car.reset(world.spawn.x, world.spawn.z, world.spawn.heading)
  snapDriveCamera()
  loadingNote.textContent = `${world.stats.buildings.toLocaleString()} BUILDINGS · ${world.stats.roads.toLocaleString()} ROADS`
  loading.classList.add('done')
} catch (error) {
  loading.classList.add('failed')
  loading.innerHTML = `
    <div class="loading-card">
      <p class="pill">MAP MISSING</p>
      <h2>NO DATA<br />YET</h2>
      <p>Run <code>npm run data</code> to fetch Wuse 2, then reload.</p>
      <p class="error-detail">${String(error.message ?? error)}</p>
    </div>`
}

/* ---------- input ---------- */

const keys = new Set()
const touch = { gas: false, brake: false, left: false, right: false }

function inputs() {
  const forward =
    keys.has('ArrowUp') || keys.has('KeyW') || touch.gas ? 1 : 0
  const backward =
    keys.has('ArrowDown') || keys.has('KeyS') || touch.brake ? 1 : 0
  const left = keys.has('ArrowLeft') || keys.has('KeyA') || touch.left ? 1 : 0
  const right =
    keys.has('ArrowRight') || keys.has('KeyD') || touch.right ? 1 : 0
  return { throttle: forward - backward, steer: right - left }
}

window.addEventListener('keydown', (event) => {
  const code = event.code
  if (
    code.startsWith('Arrow') ||
    code === 'Space' ||
    code === 'KeyW' ||
    code === 'KeyA' ||
    code === 'KeyS' ||
    code === 'KeyD'
  ) {
    event.preventDefault()
  }
  if (code === 'KeyC') {
    setMode(mode === 'drive' ? 'fly' : 'drive')
    return
  }
  if (code === 'KeyR') {
    resetRun()
    return
  }
  keys.add(code)
})

window.addEventListener('keyup', (event) => keys.delete(event.code))
window.addEventListener('blur', () => keys.clear())

document.querySelectorAll('[data-act]').forEach((button) => {
  const act = button.dataset.act
  const press = (event) => {
    event.preventDefault()
    touch[act] = true
    button.classList.add('pressed')
    if (button.setPointerCapture) button.setPointerCapture(event.pointerId)
  }
  const release = () => {
    touch[act] = false
    button.classList.remove('pressed')
  }
  button.addEventListener('pointerdown', press)
  button.addEventListener('pointerup', release)
  button.addEventListener('pointercancel', release)
  button.addEventListener('lostpointercapture', release)
  button.addEventListener('contextmenu', (event) => event.preventDefault())
})

/* ---------- camera modes ---------- */

let mode = 'drive'
let flyYaw = 0
let flyPitch = -0.25
const flyPosition = new THREE.Vector3()

function snapDriveCamera() {
  const fx = Math.sin(car.heading)
  const fz = Math.cos(car.heading)
  camera.position.set(car.x - fx * 11, 6.2, car.z - fz * 11)
  camera.lookAt(car.x + fx * 6, 2.1, car.z + fz * 6)
}

function setMode(next) {
  if (next === mode) return
  mode = next
  document.body.dataset.mode = mode

  if (mode === 'fly') {
    flyPosition.copy(camera.position)
    const direction = new THREE.Vector3()
    camera.getWorldDirection(direction)
    flyYaw = Math.atan2(-direction.x, -direction.z)
    flyPitch = Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1))
    modeToggle.textContent = 'DRIVE CAM'
    modeLabelEl.textContent = 'FLY'
  } else {
    modeToggle.textContent = 'FLY CAM'
    modeLabelEl.textContent = 'DRIVE'
    snapDriveCamera()
  }
}

modeToggle.addEventListener('click', () =>
  setMode(mode === 'drive' ? 'fly' : 'drive'),
)

resetButton.addEventListener('click', () => resetRun())

/* drag-to-look while flying */
let drag = null
renderer.domElement.addEventListener('pointerdown', (event) => {
  if (mode !== 'fly') return
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY }
  if (renderer.domElement.setPointerCapture) {
    renderer.domElement.setPointerCapture(event.pointerId)
  }
})
renderer.domElement.addEventListener('pointermove', (event) => {
  if (!drag || drag.id !== event.pointerId) return
  const dx = event.clientX - drag.x
  const dy = event.clientY - drag.y
  drag.x = event.clientX
  drag.y = event.clientY
  flyYaw -= dx * 0.0035
  flyPitch = THREE.MathUtils.clamp(flyPitch - dy * 0.0035, -1.35, 1.35)
})
const endDrag = (event) => {
  if (drag && drag.id === event.pointerId) drag = null
}
renderer.domElement.addEventListener('pointerup', endDrag)
renderer.domElement.addEventListener('pointercancel', endDrag)

/* ---------- lap timer ---------- */

const lap = {
  running: false,
  start: 0,
  elapsed: 0,
  armed: false,
  count: 0,
}

let bestLap = 0
try {
  bestLap = Number(localStorage.getItem(BEST_KEY)) || 0
} catch {
  bestLap = 0
}
bestTimeEl.textContent = bestLap ? formatTime(bestLap) : '--:--.---'

function formatTime(ms) {
  const total = Math.max(0, ms)
  const minutes = Math.floor(total / 60_000)
  const seconds = Math.floor((total % 60_000) / 1000)
  const millis = Math.floor(total % 1000)
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(
    2,
    '0',
  )}.${String(millis).padStart(3, '0')}`
}

let toastTimer = 0
function showToast(text) {
  toastEl.textContent = text
  toastEl.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600)
}

function startLapIfNeeded() {
  if (lap.running || !world) return
  const drive = inputs()
  if (mode === 'drive' && (drive.throttle || drive.steer)) {
    lap.running = true
    lap.start = performance.now()
    lap.elapsed = 0
    lap.armed = false
  }
}

function updateLap(now) {
  if (!lap.running) return
  lap.elapsed = now - lap.start

  const dx = car.x - world.spawn.x
  const dz = car.z - world.spawn.z
  const distance = Math.hypot(dx, dz)

  if (distance > ARM_RADIUS) lap.armed = true

  if (lap.armed && distance < START_RADIUS) {
    lap.count += 1
    const finished = lap.elapsed
    if (!bestLap || finished < bestLap) {
      bestLap = finished
      bestTimeEl.textContent = formatTime(bestLap)
      try {
        localStorage.setItem(BEST_KEY, String(bestLap))
      } catch {
        /* private mode: best just lives for the session */
      }
      showToast(`LAP ${lap.count} · ${formatTime(finished)} · NEW BEST!`)
    } else {
      showToast(`LAP ${lap.count} · ${formatTime(finished)}`)
    }
    lap.start = now
    lap.elapsed = 0
    lap.armed = false
  }
}

function resetRun() {
  if (!world) return
  car.reset(world.spawn.x, world.spawn.z, world.spawn.heading)
  lap.running = false
  lap.elapsed = 0
  lap.armed = false
  lap.count = 0
  lapCountEl.textContent = '0'
  lapTimeEl.textContent = '00:00.000'
  if (mode === 'drive') snapDriveCamera()
  else {
    flyPosition.set(
      car.x - Math.sin(car.heading) * 12,
      8,
      car.z - Math.cos(car.heading) * 12,
    )
    flyYaw = car.heading + Math.PI
    flyPitch = -0.25
  }
  toastEl.classList.remove('show')
}

/* ---------- loop ---------- */

const forwardVector = new THREE.Vector3()
const rightVector = new THREE.Vector3()
const desiredPosition = new THREE.Vector3()
const lookTarget = new THREE.Vector3()

function updateDriveCamera(dt) {
  const fx = Math.sin(car.heading)
  const fz = Math.cos(car.heading)
  const distance = 10.5 + Math.min(car.kmh, 110) * 0.03
  desiredPosition.set(
    car.x - fx * distance,
    5.4 + Math.min(car.kmh, 110) * 0.012,
    car.z - fz * distance,
  )
  camera.position.lerp(desiredPosition, 1 - Math.exp(-dt * 6))
  lookTarget.set(car.x + fx * 6.5, 1.9, car.z + fz * 6.5)
  camera.lookAt(lookTarget)
}

function updateFlyCamera(dt, input) {
  const speed = 28
  forwardVector.set(
    -Math.sin(flyYaw) * Math.cos(flyPitch),
    Math.sin(flyPitch),
    -Math.cos(flyYaw) * Math.cos(flyPitch),
  )
  rightVector.set(Math.cos(flyYaw), 0, -Math.sin(flyYaw))

  flyPosition.addScaledVector(forwardVector, input.throttle * speed * dt)
  flyPosition.addScaledVector(rightVector, input.steer * speed * dt)

  if (keys.has('Space')) flyPosition.y += speed * dt
  if (keys.has('ShiftLeft') || keys.has('ShiftRight')) {
    flyPosition.y -= speed * dt
  }
  flyPosition.y = THREE.MathUtils.clamp(flyPosition.y, 1.5, 400)

  camera.position.copy(flyPosition)
  camera.rotation.set(flyPitch, flyYaw, 0, 'YXZ')
}

let lastHudUpdate = 0
let lastFrame = performance.now()

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000)
  lastFrame = now

  if (world) {
    const input = inputs()
    if (mode === 'drive') {
      startLapIfNeeded()
      car.update(dt, input, world.collider)
      updateDriveCamera(dt)
      updateLap(now)
    } else {
      car.update(dt, { throttle: 0, steer: 0 }, world.collider)
      updateFlyCamera(dt, input)
    }

    if (now - lastHudUpdate > 70) {
      lastHudUpdate = now
      speedEl.textContent = String(Math.round(car.kmh))
      lapTimeEl.textContent = formatTime(lap.elapsed)
      lapCountEl.textContent = String(lap.count)
      bestTimeEl.textContent = bestLap ? formatTime(bestLap) : '--:--.---'
    }
  }

  renderer.render(scene, camera)
  requestAnimationFrame(frame)
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio || 1, coarsePointer ? 1.5 : 2),
  )
  renderer.setSize(window.innerWidth, window.innerHeight)
})

document.body.dataset.mode = mode
requestAnimationFrame(frame)
