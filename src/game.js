import {
  MathUtils,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { Car } from './car.js'
import { createWorld, loadWorldData } from './world.js'
import { createComicPipeline } from './comic.js'
import { LapTimer } from './lap.js'
import { formatLap } from './format.js'

const BEST_KEY = 'abuja-rush-best-lap'
const BOARD_KEY = 'abuja-rush-board'

export async function createGame(
  dataUrl,
  { mode = 'day', paint: initialPaint = 'cyan' } = {},
) {
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches

  const stage = document.querySelector('#stage')
  const lapTimeEl = document.querySelector('#lap-time')
  const bestTimeEl = document.querySelector('#best-time')
  const lapCountEl = document.querySelector('#lap-count')
  const speedEl = document.querySelector('#speed')
  const modeLabelEl = document.querySelector('#mode-label')
  const modeToggle = document.querySelector('#mode-toggle')
  const pauseButton = document.querySelector('#pause-btn')
  const pauseScreen = document.querySelector('#pause-screen')
  const pauseTime = document.querySelector('#pause-time')
  const resumeButton = document.querySelector('#resume-btn')
  const restartButton = document.querySelector('#restart-btn')
  const lapHint = document.querySelector('#lap-hint')
  const lapHintText = document.querySelector('#lap-hint-text')
  const startBest = document.querySelector('#start-best')
  const toastEl = document.querySelector('#toast')
  const boostFill = document.querySelector('#boost-fill')
  const boostBar = document.querySelector('#boost-bar')

  const renderer = new WebGLRenderer({
    antialias: !coarsePointer,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio || 1, coarsePointer ? 1.5 : 2),
  )
  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.domElement.id = 'scene'
  stage.appendChild(renderer.domElement)

  const scene = new Scene()
  const camera = new PerspectiveCamera(
    68,
    window.innerWidth / window.innerHeight,
    0.4,
    2600,
  )
  camera.rotation.order = 'YXZ'

  const comic = createComicPipeline(renderer, scene, camera)

  const data = await loadWorldData(dataUrl)
  const world = createWorld(scene, data)
  world.setMode(mode)
  document.body.dataset.race = mode
  const spawn = world.spawn
  const gate = world.gate

  const car = new Car(initialPaint)
  scene.add(car.group)
  car.reset(spawn.x, spawn.z, spawn.heading)

  let best = 0
  try {
    best = Number(localStorage.getItem(BEST_KEY)) || 0
  } catch {
    best = 0
  }

  const lap = new LapTimer({
    x: gate.x,
    z: gate.z,
    armRadius: 60,
    finishRadius: 28,
    minLapSeconds: 3,
    best,
  })

  bestTimeEl.textContent = best ? formatLap(best) : '--:--.---'

  /* ---------- input ---------- */

  const keys = new Set()
  const touch = {
    gas: false,
    brake: false,
    left: false,
    right: false,
    boost: false,
  }

  function inputs() {
    const forward =
      keys.has('ArrowUp') || keys.has('KeyW') || touch.gas ? 1 : 0
    const backward =
      keys.has('ArrowDown') || keys.has('KeyS') || touch.brake ? 1 : 0
    const left = keys.has('ArrowLeft') || keys.has('KeyA') || touch.left ? 1 : 0
    const right =
      keys.has('ArrowRight') || keys.has('KeyD') || touch.right ? 1 : 0
    const boost =
      keys.has('ShiftLeft') ||
      keys.has('ShiftRight') ||
      keys.has('Space') ||
      touch.boost
    return { throttle: forward - backward, steer: right - left, boost }
  }

  function clearInput() {
    keys.clear()
    touch.gas = false
    touch.brake = false
    touch.left = false
    touch.right = false
    touch.boost = false
    document
      .querySelectorAll('.pad button.pressed')
      .forEach((button) => button.classList.remove('pressed'))
    drag = null
  }

  window.addEventListener('keydown', (event) => {
    const code = event.code

    if (code === 'KeyP' || code === 'Escape') {
      event.preventDefault()
      if (paused) resume()
      else pause()
      return
    }
    if (paused) return

    if (
      code.startsWith('Arrow') ||
      code === 'Space' ||
      code === 'ShiftLeft' ||
      code === 'ShiftRight' ||
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD'
    ) {
      event.preventDefault()
    }
    if (code === 'KeyC') {
      setCameraMode(cameraMode === 'drive' ? 'fly' : 'drive')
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

  let cameraMode = 'drive'
  let flyYaw = 0
  let flyPitch = -0.25
  const flyPosition = new Vector3()

  function snapDriveCamera() {
    const fx = Math.sin(car.heading)
    const fz = Math.cos(car.heading)
    camera.position.set(car.x - fx * 11, 6.2, car.z - fz * 11)
    camera.lookAt(car.x + fx * 6, 2.1, car.z + fz * 6)
  }

  function setCameraMode(next) {
    if (next === cameraMode) return
    cameraMode = next
    document.body.dataset.mode = cameraMode

    if (cameraMode === 'fly') {
      flyPosition.copy(camera.position)
      const direction = new Vector3()
      camera.getWorldDirection(direction)
      flyYaw = Math.atan2(-direction.x, -direction.z)
      flyPitch = Math.asin(MathUtils.clamp(direction.y, -1, 1))
      modeToggle.textContent = 'DRIVE'
      modeLabelEl.textContent = 'FLY'
    } else {
      modeToggle.textContent = 'FLY'
      modeLabelEl.textContent = 'DRIVE'
      snapDriveCamera()
    }
  }

  modeToggle.addEventListener('click', () =>
    setCameraMode(cameraMode === 'drive' ? 'fly' : 'drive'),
  )

  /* drag-to-look while flying */
  let drag = null
  renderer.domElement.addEventListener('pointerdown', (event) => {
    if (paused || cameraMode !== 'fly') return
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
    flyPitch = MathUtils.clamp(flyPitch - dy * 0.0035, -1.35, 1.35)
  })
  const endDrag = (event) => {
    if (drag && drag.id === event.pointerId) drag = null
  }
  renderer.domElement.addEventListener('pointerup', endDrag)
  renderer.domElement.addEventListener('pointercancel', endDrag)

  /* ---------- pause / restart ---------- */

  let paused = true
  let toastTimer = 0

  function showToast(text) {
    toastEl.textContent = text
    toastEl.classList.add('show')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600)
  }

  function pause() {
    if (paused) return
    paused = true
    clearInput()
    pauseTime.textContent = `LAP ${formatLap(lap.elapsed)}`
    pauseScreen.hidden = false
    document.body.classList.remove('running')
  }

  function resume() {
    if (!paused) return
    paused = false
    pauseScreen.hidden = true
    lap.start()
    lastFrame = performance.now()
    document.body.classList.add('running')
  }

  function start() {
    pauseScreen.hidden = true
    paused = false
    lap.start()
    lastFrame = performance.now()
    document.body.classList.add('playing', 'running')
  }

  function restart() {
    car.reset(spawn.x, spawn.z, spawn.heading)
    lap.restart()
    setCameraMode('drive')
    snapDriveCamera()
    clearTimeout(toastTimer)
    toastEl.classList.remove('show')
    pauseScreen.hidden = true
    paused = false
    lastFrame = performance.now()
    document.body.classList.add('playing', 'running')
    speedEl.textContent = '0'
    lapTimeEl.textContent = '00:00.000'
    lapCountEl.textContent = '0'
  }

  pauseButton.addEventListener('click', pause)
  resumeButton.addEventListener('click', resume)
  restartButton.addEventListener('click', restart)

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !paused) pause()
  })

  /* ---------- lap ---------- */

  function recordBoard(result) {
    try {
      const raw = JSON.parse(localStorage.getItem(BOARD_KEY) ?? '[]')
      const board = Array.isArray(raw)
        ? raw.filter((entry) => Number.isFinite(entry?.time))
        : []
      board.push({
        time: result.time,
        mode: world.getMode(),
        paint: car.paint.id,
      })
      board.sort((a, b) => a.time - b.time)
      localStorage.setItem(BOARD_KEY, JSON.stringify(board.slice(0, 10)))
    } catch {
      /* private mode: the board lives for the session */
    }
  }

  function onLap(result) {
    recordBoard(result)
    car.addBoost(0.4)
    flash = 0.55
    best = result.best
    bestTimeEl.textContent = formatLap(best)
    if (startBest) startBest.textContent = formatLap(best)
    try {
      localStorage.setItem(BEST_KEY, String(best))
    } catch {
      /* private mode: best lives for the session */
    }
    showToast(
      result.isBest
        ? `LAP ${result.count} · ${formatLap(result.time)} · NEW BEST!`
        : `LAP ${result.count} · ${formatLap(result.time)}`,
    )
  }

  /* ---------- loop ---------- */

  const forwardVector = new Vector3()
  const rightVector = new Vector3()
  const desiredPosition = new Vector3()
  const lookTarget = new Vector3()

  function updateDriveCamera(dt) {
    const fx = Math.sin(car.heading)
    const fz = Math.cos(car.heading)
    const boosting = car.boosting ? 1 : 0
    const distance =
      10.5 + Math.min(car.kmh, 130) * 0.03 + boosting * 1.8
    desiredPosition.set(
      car.x - fx * distance,
      5.4 + Math.min(car.kmh, 130) * 0.012 + boosting * 0.5,
      car.z - fz * distance,
    )
    camera.position.lerp(desiredPosition, 1 - Math.exp(-dt * 6))
    lookTarget.set(car.x + fx * 6.5, 1.9, car.z + fz * 6.5)
    camera.lookAt(lookTarget)

    const targetFov = 68 + boosting * 11
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 7)
    camera.updateProjectionMatrix()

    if (boosting) {
      const shake = 0.06 + Math.random() * 0.08
      camera.position.x += (Math.random() - 0.5) * shake
      camera.position.y += (Math.random() - 0.5) * shake
    }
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
    flyPosition.y = MathUtils.clamp(flyPosition.y, 1.5, 400)

    camera.position.copy(flyPosition)
    camera.rotation.set(flyPitch, flyYaw, 0, 'YXZ')
  }

  let lastHudUpdate = 0
  let lastFrame = performance.now()
  let flash = 0

  function updateHud(now) {
    if (now - lastHudUpdate < 70) return
    lastHudUpdate = now

    speedEl.textContent = String(Math.round(car.kmh))
    lapTimeEl.textContent = formatLap(lap.elapsed)
    lapCountEl.textContent = String(lap.count)
    bestTimeEl.textContent = best ? formatLap(best) : '--:--.---'

    const showHint = lap.armed && cameraMode === 'drive' && !paused
    lapHint.classList.toggle('show', showHint)
    if (showHint) {
      lapHintText.textContent = `RETURN TO GATE · ${Math.round(lap.distance)} M`
    }

    const boostPct = `${Math.round(car.boost * 100)}%`
    if (boostFill) boostFill.style.width = boostPct
    if (boostBar) {
      boostBar.classList.toggle('hot', car.boosting)
      boostBar.setAttribute('aria-valuenow', String(Math.round(car.boost * 100)))
    }
    document.body.classList.toggle('boosting', car.boosting)
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000)
    lastFrame = now

    if (!paused) {
      const input = inputs()
      if (cameraMode === 'drive') {
        car.update(dt, input, world.collider)
        updateDriveCamera(dt)
        const result = lap.update(dt, car.x, car.z)
        if (result) onLap(result)
      } else {
        car.update(
          dt,
          { throttle: 0, steer: 0, boost: false },
          world.collider,
        )
        updateFlyCamera(dt, input)
      }
    }

    if (world.marker) {
      world.marker.rotation.y += dt * 1.4
      world.marker.position.y = 24 + Math.sin(now / 650) * 1.1
    }

    flash = Math.max(0, flash - dt * 2.2)
    updateHud(now)
    comic.render(now / 1000, {
      boost: car.boosting ? Math.min(1, 0.5 + car.kmh / 200) : 0,
      night: world.getMode() === 'night' ? 1 : 0,
      flash,
    })
    requestAnimationFrame(frame)
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, coarsePointer ? 1.5 : 2),
    )
    renderer.setSize(window.innerWidth, window.innerHeight)
    comic.setSize(window.innerWidth, window.innerHeight)
  })

  snapDriveCamera()
  document.body.dataset.mode = 'drive'
  requestAnimationFrame(frame)

  return {
    start,
    pause,
    resume,
    restart,
    isPaused: () => paused,
    setMode(next) {
      world.setMode(next)
      document.body.dataset.race = next
    },
    setPaint(id) {
      car.setPaint(id)
    },
    getMode: () => world.getMode(),
  }
}
