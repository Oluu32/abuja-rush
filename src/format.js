/** Lap timers run in seconds; formatTime works in milliseconds. */
export function formatLap(seconds) {
  return formatTime(seconds * 1000)
}

export function formatTime(ms) {
  const total = Math.max(0, ms)
  const minutes = Math.floor(total / 60_000)
  const seconds = Math.floor((total % 60_000) / 1000)
  const millis = Math.floor(total % 1000)
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(
    2,
    '0',
  )}.${String(millis).padStart(3, '0')}`
}
