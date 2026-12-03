import {
  BackSide,
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
} from 'three'
import { toonMaterial } from './world.js'

const INK = 0x0b0d10
const MAX_FORWARD = 31
const MAX_REVERSE = 9
const ACCEL = 15
const BRAKE = 34
const COAST = 6

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

function inkBox(width, height, depth, y, z = 0) {
  const geometry = new BoxGeometry(width, height, depth)
  geometry.translate(0, y, z)
  return new Mesh(
    geometry,
    new MeshBasicMaterial({ color: INK, side: BackSide }),
  )
}

export class Car {
  constructor() {
    this.group = new Group()
    this.tilt = new Group()
    this.group.add(this.tilt)

    this.speed = 0
    this.heading = 0
    this.x = 0
    this.z = 0
    this.wheels = []

    const body = new Mesh(
      new BoxGeometry(2.0, 0.62, 4.2),
      toonMaterial(0x1aa35c),
    )
    body.position.y = 0.78
    this.tilt.add(body)
    this.tilt.add(inkBox(2.16, 0.78, 4.36, 0.78))

    const cabin = new Mesh(
      new BoxGeometry(1.64, 0.58, 1.9),
      toonMaterial(0xf7f3e2),
    )
    cabin.position.set(0, 1.32, -0.12)
    this.tilt.add(cabin)
    this.tilt.add(inkBox(1.8, 0.72, 2.06, 1.32, -0.12))

    // A dark windscreen band reads as glass at arcade speed.
    const glass = new Mesh(
      new BoxGeometry(1.5, 0.4, 0.06),
      new MeshBasicMaterial({ color: 0x22322c }),
    )
    glass.position.set(0, 1.36, 0.84)
    this.tilt.add(glass)

    const headlightMaterial = new MeshBasicMaterial({ color: 0xfff2ad })
    const tailMaterial = new MeshBasicMaterial({ color: 0xd8382f })
    for (const side of [-1, 1]) {
      const headlight = new Mesh(
        new BoxGeometry(0.42, 0.18, 0.1),
        headlightMaterial,
      )
      headlight.position.set(side * 0.58, 0.86, 2.12)
      this.tilt.add(headlight)

      const tail = new Mesh(
        new BoxGeometry(0.42, 0.18, 0.1),
        tailMaterial,
      )
      tail.position.set(side * 0.58, 0.86, -2.12)
      this.tilt.add(tail)
    }

    const hoodStripe = new Mesh(
      new BoxGeometry(0.46, 0.05, 1.2),
      new MeshBasicMaterial({ color: 0xf7f3e2 }),
    )
    hoodStripe.position.set(0, 1.1, 1.42)
    this.tilt.add(hoodStripe)

    const wheelGeometry = new BoxGeometry(0.42, 0.72, 0.74)
    const wheelMaterial = new MeshBasicMaterial({ color: 0x14171a })
    for (const side of [-1, 1]) {
      for (const axle of [-1.38, 1.38]) {
        const wheel = new Mesh(wheelGeometry, wheelMaterial)
        wheel.position.set(side * 0.99, 0.38, axle)
        this.tilt.add(wheel)
        this.wheels.push(wheel)
      }
    }
  }

  reset(x, z, heading) {
    this.x = x
    this.z = z
    this.heading = heading
    this.speed = 0
    this.group.position.set(x, 0.16, z)
    this.group.rotation.set(0, heading, 0)
    this.tilt.rotation.z = 0
  }

  get kmh() {
    return Math.abs(this.speed) * 3.6
  }

  update(dt, input, collider) {
    const throttle = clamp(input.throttle, -1, 1)
    const steer = clamp(input.steer, -1, 1)

    if (throttle > 0) {
      this.speed += ACCEL * throttle * dt
    } else if (throttle < 0) {
      if (this.speed > 0.4) {
        this.speed -= BRAKE * -throttle * dt
      } else {
        this.speed -= ACCEL * 0.55 * -throttle * dt
      }
    } else if (this.speed !== 0) {
      const drag = COAST * dt
      this.speed =
        Math.abs(this.speed) <= drag
          ? 0
          : this.speed - Math.sign(this.speed) * drag
    }

    this.speed = clamp(this.speed, -MAX_REVERSE, MAX_FORWARD)

    const grip = clamp(Math.abs(this.speed) / 7, 0, 1)
    const speedFactor = 1.15 - 0.5 * (Math.abs(this.speed) / MAX_FORWARD)
    const direction = this.speed < 0 ? -1 : 1
    this.heading -= steer * 1.95 * grip * speedFactor * direction * dt

    const dx = Math.sin(this.heading) * this.speed * dt
    const dz = Math.cos(this.heading) * this.speed * dt
    const resolved = collider(this.x + dx, this.z + dz, 1.7)

    if (resolved.hit) this.speed *= 0.16
    this.x = resolved.x
    this.z = resolved.z

    this.group.position.set(this.x, 0.16, this.z)
    this.group.rotation.y = this.heading

    const leanTarget = -steer * 0.055 * grip
    this.tilt.rotation.z += (leanTarget - this.tilt.rotation.z) * Math.min(1, dt * 8)

    const spin = (this.speed * dt) / 0.37
    for (const wheel of this.wheels) wheel.rotation.x -= spin
  }
}
