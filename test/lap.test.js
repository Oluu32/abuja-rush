import test from 'node:test'
import assert from 'node:assert/strict'
import { LapTimer } from '../src/lap.js'

const DT = 1 / 60

/** Move in a straight line from A to B, ticking the timer each frame. */
function travel(timer, from, to, seconds, events = []) {
  const frames = Math.round(seconds / DT)
  for (let i = 1; i <= frames; i++) {
    const t = i / frames
    const x = from[0] + (to[0] - from[0]) * t
    const z = from[1] + (to[1] - from[1]) * t
    const result = timer.update(DT, x, z)
    if (result) events.push(result)
  }
  return events
}

test('a complete out-and-back lap records a time', () => {
  const timer = new LapTimer({ x: 0, z: 0, armRadius: 60, finishRadius: 28 })
  timer.start()

  const events = []
  travel(timer, [0, 0], [0, -120], 6, events)
  assert.equal(events.length, 0, 'must not finish before coming back')

  travel(timer, [0, -120], [0, 0], 6, events)

  assert.equal(events.length, 1, 'lap should complete once')
  assert.equal(events[0].count, 1)
  assert.ok(events[0].time > 10 && events[0].time < 13, 'lap time ~12s')
  assert.equal(events[0].isBest, true)
  assert.equal(timer.best, events[0].time)
  assert.ok(timer.elapsed < 2, 'timer restarts after the line')
  assert.equal(timer.armed, false, 'must leave again for the next lap')
})

test('small wiggles around the gate never complete a lap', () => {
  const timer = new LapTimer({ x: 0, z: 0 })
  timer.start()

  const events = []
  for (let i = 0; i < 1200; i++) {
    const x = Math.sin(i / 20) * 35
    const z = Math.cos(i / 20) * 20
    const result = timer.update(DT, x, z)
    if (result) events.push(result)
  }

  assert.equal(events.length, 0)
  assert.equal(timer.count, 0)
})

test('best time only improves, and restart keeps it', () => {
  const timer = new LapTimer({ x: 0, z: 0 })
  timer.start()

  const slow = []
  travel(timer, [0, 0], [0, -120], 8, slow)
  travel(timer, [0, -120], [0, 0], 8, slow)
  assert.equal(slow.length, 1)
  const slowBest = timer.best
  assert.ok(slowBest > 14)

  const fast = []
  travel(timer, [0, 0], [0, -120], 4, fast)
  travel(timer, [0, -120], [0, 0], 4, fast)
  assert.equal(fast.length, 1, 'second lap completes')
  assert.equal(timer.count, 2)
  assert.ok(fast[0].time < slowBest)
  assert.equal(timer.best, fast[0].time)

  timer.restart()
  assert.equal(timer.count, 0)
  assert.equal(timer.elapsed, 0)
  assert.equal(timer.best, fast[0].time)
  assert.equal(timer.active, true)
})

test('a lap faster than the minimum time is ignored', () => {
  const timer = new LapTimer({ x: 0, z: 0, minLapSeconds: 5 })
  timer.start()

  const events = []
  // Teleport out and back inside 2 seconds.
  travel(timer, [0, 0], [0, -100], 1, events)
  travel(timer, [0, -100], [0, 0], 1, events)

  assert.equal(events.length, 0)
  assert.equal(timer.count, 0)
  assert.equal(timer.best, 0)
})

test('held timer does not accumulate time', () => {
  const timer = new LapTimer({ x: 0, z: 0 })
  timer.start()
  timer.update(1, 0, -10)
  const before = timer.elapsed
  timer.hold()
  timer.update(10, 0, -10)
  assert.equal(timer.elapsed, before)

  timer.start()
  timer.update(1, 0, -10)
  assert.equal(timer.elapsed, before + 1)
})
