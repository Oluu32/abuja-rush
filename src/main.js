import './style.css'
import { formatLap } from './format.js'
import { PAINTS } from './paints.js'

const DATA_URL = `${import.meta.env.BASE_URL}data/abuja-world.json`
const BEST_KEY = 'abuja-rush-best-lap'
const BOARD_KEY = 'abuja-rush-board'
const PAINT_KEY = 'abuja-rush-paint'

const startScreen = document.querySelector('#start-screen')
const raceButton = document.querySelector('#race-btn')
const blitzButton = document.querySelector('#blitz-btn')
const garageButton = document.querySelector('#garage-btn')
const leaderboardButton = document.querySelector('#leaderboard-btn')
const startStatus = document.querySelector('#start-status')
const startBest = document.querySelector('#start-best')
const garagePanel = document.querySelector('#garage-panel')
const leaderboardPanel = document.querySelector('#leaderboard-panel')
const paintRow = document.querySelector('#paint-swatches')
const leaderboardList = document.querySelector('#leaderboard-list')
const menuPaint = document.querySelector('#menu-paint')
const menuMode = document.querySelector('#menu-mode')

let game = null
let launching = false
let paint = 'cyan'
let mode = 'day'

try {
  const stored = localStorage.getItem(PAINT_KEY)
  if (PAINTS.some((option) => option.id === stored)) paint = stored
} catch {
  /* private mode: default paint */
}

function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0
  } catch {
    return 0
  }
}

function readBoard() {
  try {
    const raw = JSON.parse(localStorage.getItem(BOARD_KEY) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw
      .filter((entry) => Number.isFinite(entry?.time))
      .sort((a, b) => a.time - b.time)
      .slice(0, 10)
  } catch {
    return []
  }
}

/* ---------- garage controls ---------- */

for (const option of PAINTS) {
  const swatch = document.createElement('button')
  swatch.type = 'button'
  swatch.className = 'paint-swatch'
  swatch.dataset.paint = option.id
  swatch.setAttribute('aria-pressed', 'false')
  swatch.style.setProperty(
    '--paint',
    `#${option.body.toString(16).padStart(6, '0')}`,
  )

  const dot = document.createElement('span')
  dot.className = 'swatch-dot'
  const label = document.createElement('b')
  label.textContent = option.name
  swatch.append(dot, label)

  swatch.addEventListener('click', () => choosePaint(option.id))
  paintRow.append(swatch)
}

function choosePaint(id) {
  if (!PAINTS.some((option) => option.id === id)) return
  paint = id
  try {
    localStorage.setItem(PAINT_KEY, id)
  } catch {
    /* private mode: paint lives for the session */
  }
  if (game) game.setPaint(id)
  renderMenu()
}

function chooseMode(next) {
  mode = next === 'night' ? 'night' : 'day'
  if (game) game.setMode(mode)
  renderMenu()
}

for (const button of document.querySelectorAll('[data-mode]')) {
  button.addEventListener('click', () => chooseMode(button.dataset.mode))
}

/* ---------- menu panels ---------- */

function setPanel(panel) {
  const opening = panel.hidden
  garagePanel.hidden = true
  leaderboardPanel.hidden = true
  if (opening) panel.hidden = false
  garageButton.setAttribute(
    'aria-expanded',
    String(!garagePanel.hidden),
  )
  leaderboardButton.setAttribute(
    'aria-expanded',
    String(!leaderboardPanel.hidden),
  )
}

garageButton.addEventListener('click', () => setPanel(garagePanel))
leaderboardButton.addEventListener('click', () => {
  setPanel(leaderboardPanel)
  renderBoard()
})

function renderBoard() {
  const board = readBoard()
  leaderboardList.replaceChildren()

  if (!board.length) {
    const empty = document.createElement('li')
    empty.className = 'empty'
    empty.textContent = 'NO LAPS YET · GO SET ONE'
    leaderboardList.append(empty)
    return
  }

  for (const [index, entry] of board.entries()) {
    const row = document.createElement('li')

    const rank = document.createElement('span')
    rank.className = 'rank'
    rank.textContent = String(index + 1).padStart(2, '0')

    const time = document.createElement('strong')
    time.textContent = formatLap(entry.time)

    const detail = document.createElement('em')
    const paintName = PAINTS.find((option) => option.id === entry.paint)
    detail.textContent = `${entry.mode === 'night' ? 'BLITZ' : 'DAY'}${
      paintName ? ` · ${paintName.name}` : ''
    }`

    row.append(rank, time, detail)
    leaderboardList.append(row)
  }
}

function renderMenu() {
  const option = PAINTS.find((entry) => entry.id === paint) ?? PAINTS[0]
  paint = option.id

  menuPaint.textContent = option.name
  menuMode.textContent = mode === 'night' ? 'NIGHT · MAITAMA' : 'DAY · WUSE 2'
  document.body.dataset.race = mode

  for (const swatch of paintRow.querySelectorAll('[data-paint]')) {
    swatch.setAttribute('aria-pressed', String(swatch.dataset.paint === paint))
  }
  for (const button of document.querySelectorAll('[data-mode]')) {
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode))
  }

  const best = readBest()
  startBest.textContent = best ? formatLap(best) : '--:--.---'
}

/* ---------- launch ---------- */

function setBusy(busy, label, status) {
  raceButton.disabled = busy
  blitzButton.disabled = busy
  raceButton.textContent = busy ? 'BUILDING…' : 'RACE'
  startStatus.textContent = status
  startStatus.classList.remove('error')
  if (label) startStatus.textContent = `${label} · ${status}`
}

async function launch(raceMode = mode, racePaint = paint) {
  if (game) {
    game.setMode(raceMode)
    game.setPaint(racePaint)
    game.restart()
    startScreen.classList.add('done')
    document.body.classList.add('playing')
    game.start()
    return
  }
  if (launching) return

  launching = true
  mode = raceMode === 'night' ? 'night' : 'day'
  paint = PAINTS.some((option) => option.id === racePaint)
    ? racePaint
    : 'cyan'
  renderMenu()

  setBusy(true, 'BUILDING WUSE 2', 'LOADING ENGINE + MAP')

  try {
    // Three.js stays out of the first paint: cheap phones download it only
    // after the player has actually tapped start.
    const { createGame } = await import('./game.js')
    game = await createGame(DATA_URL, { mode, paint })
    document.body.classList.add('playing')
    startScreen.classList.add('done')
    game.start()
  } catch (error) {
    console.error(error)
    launching = false
    raceButton.textContent = 'RACE'
    raceButton.disabled = false
    blitzButton.disabled = false
    startStatus.textContent = `COULD NOT LOAD · ${error.message ?? error}`
    startStatus.classList.add('error')
  }
}

raceButton.addEventListener('click', () => launch(mode, paint))
blitzButton.addEventListener('click', () => launch('night', paint))

window.addEventListener('keydown', (event) => {
  if (game || launching) return
  if (event.code !== 'Enter' && event.code !== 'Space') return
  if (event.target.closest?.('button, a, input, select, textarea')) return
  event.preventDefault()
  launch(mode, paint)
})

renderMenu()
renderBoard()
startScreen.dataset.ready = 'true'
