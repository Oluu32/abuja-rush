import './style.css'
import { formatTime } from './format.js'

const DATA_URL = `${import.meta.env.BASE_URL}data/abuja-world.json`
const BEST_KEY = 'abuja-rush-best-lap'

const startScreen = document.querySelector('#start-screen')
const startButton = document.querySelector('#start-btn')
const startStatus = document.querySelector('#start-status')
const startBest = document.querySelector('#start-best')

try {
  const best = Number(localStorage.getItem(BEST_KEY)) || 0
  if (best) startBest.textContent = formatTime(best)
} catch {
  /* private mode: no stored best */
}

let game = null
let launching = false

async function launch() {
  if (game) {
    startScreen.classList.add('done')
    game.start()
    return
  }
  if (launching) return

  launching = true
  startButton.disabled = true
  startButton.textContent = 'BUILDING WUSE 2…'
  startStatus.textContent = 'LOADING ENGINE + MAP'
  startStatus.classList.remove('error')

  try {
    // Three.js stays out of the first paint: cheap phones download it only
    // after the player has actually tapped start.
    const { createGame } = await import('./game.js')
    game = await createGame(DATA_URL)
    document.body.classList.add('playing')
    startScreen.classList.add('done')
    game.start()
  } catch (error) {
    console.error(error)
    launching = false
    startButton.disabled = false
    startButton.textContent = 'TAP TO RETRY'
    startStatus.textContent = `COULD NOT LOAD · ${error.message ?? error}`
    startStatus.classList.add('error')
  }
}

startScreen.addEventListener('click', (event) => {
  if (event.target.closest('button') && event.target !== startButton) return
  launch()
})

window.addEventListener('keydown', (event) => {
  if (game) return
  if (event.code === 'Enter' || event.code === 'Space') {
    event.preventDefault()
    launch()
  }
})

startScreen.dataset.ready = 'true'
