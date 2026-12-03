/**
 * Lap state machine.
 *
 * A lap starts when the timer is made active (tap start / restart), arms once
 * the car is further than `armRadius` from the gate, and completes when it
 * comes back inside `finishRadius` after at least `minLapSeconds`. Keeping this
 * pure makes the out-and-back lap testable without a browser.
 */
export class LapTimer {
  constructor({
    x = 0,
    z = 0,
    armRadius = 60,
    finishRadius = 28,
    minLapSeconds = 3,
    best = 0,
  } = {}) {
    this.startX = x
    this.startZ = z
    this.armRadius = armRadius
    this.finishRadius = finishRadius
    this.minLapSeconds = minLapSeconds
    this.best = best

    this.active = false
    this.count = 0
    this.elapsed = 0
    this.armed = false
    this.distance = 0
  }

  start() {
    this.active = true
  }

  /** Freeze the clock (fly camera or pause menu). */
  hold() {
    this.active = false
  }

  /** Restart the run: zero the lap, keep the best time. */
  restart() {
    this.count = 0
    this.elapsed = 0
    this.armed = false
    this.distance = 0
    this.active = true
  }

  /** Reset to the idle state (used on page boot). */
  reset() {
    this.active = false
    this.count = 0
    this.elapsed = 0
    this.armed = false
    this.distance = 0
  }

  /**
   * Advance the clock and check for a completed lap.
   * Returns a lap result the first frame a lap completes, otherwise null.
   */
  update(dt, x, z) {
    if (!this.active) return null

    this.elapsed += dt
    this.distance = Math.hypot(x - this.startX, z - this.startZ)

    if (this.distance > this.armRadius) this.armed = true
    if (
      !this.armed ||
      this.distance > this.finishRadius ||
      this.elapsed < this.minLapSeconds
    ) {
      return null
    }

    const time = this.elapsed
    this.count += 1
    // Timer restarts immediately, so the next lap is timed from the line.
    this.elapsed = 0
    this.armed = false

    const isBest = !this.best || time < this.best
    if (isBest) this.best = time

    return { time, count: this.count, isBest, best: this.best }
  }
}
