import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
} from 'three'
import { toonMaterial } from './world.js'

const INK = 0x0b0d10
const MAX_FORWARD = 31
const BOOST_FORWARD = 47
const MAX_REVERSE = 9
const ACCEL = 15
const BOOST_ACCEL = 27
const BRAKE = 34
const COAST = 6

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

export const PAINTS = [
  { id: 'cyan', name: 'CYAN NEON', body: 0x1fd6e8, accent: 0x9df6ff },
  { id: 'green', name: 'NAIJA GREEN', body: 0x17a45b, accent: 0xc9f06d },
  { id: 'gold', name: 'ASO GOLD', body: 0xe8b53c, accent: 0xfff0c0 },
  { id: 'magenta', name: 'WUSE PINK', body: 0xe0559b, accent: 0xffd0e6 },
]

function inkBox(width, height, depth, y, z = 0) {
  const geometry = new BoxGeometry(width, height, depth)
  geometry.translate(0, y, z)
  return new Mesh(
    geometry,
    new MeshBasicMaterial({ color: INK, side: BackSide }),
  )
}

export class Car {
  constructor(paint = 'cyan') {
    this.group = new Group()
    this.tilt = new Group()
    this.group.add(this.tilt)

    this.speed = 0
    this.heading = 0
    this.x = 0
    this.z = 0
    this.wheels = []
    this.boost = 1
    this.boosting = false
    this.paint = PAINTS.find((p) => p.id === paint) ?? PAINTS[0]

    const body = new Mesh(
      new BoxGeometry(2.0, 0.6, 4.3),
      toonMaterial(this.paint.body),
    )
    body.position.y = 0.72
    this.body = body
    this.tilt.add(body)
    this.tilt.add(inkBox(2.18, 0.76, 4.46, 0.72))

    // low wedge nose and rear deck: the sleek "neon coupe" silhouette
    const nose = new Mesh(
      new BoxGeometry(1.86, 0.3, 1.3),
      toonMaterial(this.paint.body),
    )
    nose.position.set(0, 0.99, 1.42)
    this.tilt.add(nose)

    const cabin = new Mesh(
      new BoxGeometry(1.58, 0.56, 1.85),
      toonMaterial(0x15222a),
    )
    cabin.position.set(0, 1.3, -0.18)
    this.tilt.add(cabin)
    this.tilt.add(inkBox(1.72, 0.68, 1.99, 1.3, -0.18))

    const glass = new Mesh(
      new BoxGeometry(1.42, 0.34, 0.08),
      new MeshBasicMaterial({ color: 0x8fe8ff }),
    )
    glass.position.set(0, 1.36, 0.76)
    this.tilt.add(glass)

    const headlightMaterial = new MeshBasicMaterial({ color: 0xf4feff })
    const tailMaterial = new MeshBasicMaterial({ color: 0xff4d6d })
    for (const side of [-1, 1]) {
      const headlight = new Mesh(
        new BoxGeometry(0.48, 0.16, 0.12),
        headlightMaterial,
      )
      headlight.position.set(side * 0.6, 0.82, 2.16)
      this.tilt.add(headlight)

      const tail = new Mesh(new BoxGeometry(0.52, 0.16, 0.1), tailMaterial)
      tail.position.set(side * 0.56, 0.86, -2.17)
      this.tilt.add(tail)
    }

    const hoodStripe = new Mesh(
      new BoxGeometry(0.42, 0.05, 1.4),
      new MeshBasicMaterial({ color: 0xfff8e8 }),
    )
    hoodStripe.position.set(0, 1.12, 1.4)
    this.tilt.add(hoodStripe)

    const spoiler = new Mesh(
      new BoxGeometry(1.9, 0.12, 0.5),
      toonMaterial(this.paint.body),
    )
    spoiler.position.set(0, 1.4, -2.0)
    this.tilt.add(spoiler)
    this.tilt.add(inkBox(1.98, 0.2, 0.58, 1.4, -2.0))

    for (const side of [-1, 1]) {
      const post = new Mesh(
        new BoxGeometry(0.12, 0.5, 0.16),
        toonMaterial(this.paint.accent),
      )
      post.position.set(side * 0.72, 1.15, -2.0)
      this.tilt.add(post)
    }

    // neon underglow + a soft light pool
    const glow = new Mesh(
      new CircleGeometry(2.6, 20),
      new MeshBasicMaterial({
        color: 0x2ff0ff,
        transparent: true,
        opacity: 0.34,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    )
    glow.rotation.x = -Math.PI / 2
    glow.position.y = 0.03
    glow.scale.set(1, 1.7, 1)
    this.group.add(glow)

    const shadow = new Mesh(
      new CircleGeometry(1.9, 18),
      new MeshBasicMaterial({
        color: 0x0b0d10,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      }),
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = 0.025
    shadow.scale.set(1, 1.9, 1)
    this.group.add(shadow)

    this.flames = []
    const flameMaterial = new MeshBasicMaterial({
      color: 0xffb03a,
      transparent: true,
      opacity: 0.9,
      blending: AdditiveBlending,
      depthWrite: false,
    })
    for (const side of [-1, 1]) {
      const flame = new Mesh(new ConeGeometry(0.22, 1.5, 6), flameMaterial)
      flame.rotation.x = Math.PI / 2
      flame.position.set(side * 0.48, 0.62, -2.7)
      flame.visible = false
      this.tilt.add(flame)
      this.flames.push(flame)
    }

    const wheelGeometry = new BoxGeometry(0.42, 0.74, 0.78)
    const wheelMaterial = new MeshBasicMaterial({ color: 0x14171a })
    for (const side of [-1, 1]) {
      for (const axle of [-1.42, 1.42]) {
        const wheel = new Mesh(wheelGeometry, wheelMaterial)
        wheel.position.set(side * 1.0, 0.38, axle)
        this.tilt.add(wheel)
        this.wheels.push(wheel)
      }
    }
  }

  setPaint(id) {
    this.paint = PAINTS.find((p) => p.id === id) ?? PAINTS[0]
    this.body.material.color.setHex(this.paint.body)
  }

  reset(x, z, heading) {
    this.x = x
    this.z = z
    this.heading = heading
    this.speed = 0
    this.boost = 1
    this.group.position.set(x, 0.16, z)
    this.group.rotation.set(0, heading, 0)
    this.tilt.rotation.z = 0
  }

  addBoost(amount) {
    this.boost = clamp(this.boost + amount, 0, 1)
  }

  get kmh() {
    return Math.abs(this.speed) * 3.6
  }

  update(dt, input, collider) {
    const throttle = clamp(input.throttle, -1, 1)
    const steer = clamp(input.steer, -1, 1)
    const wantsBoost = Boolean(input.boost)
    this.boosting = wantsBoost && this.boost > 0.01 && throttle >= 0

    if (this.boosting) {
      this.boost = Math.max(0, this.boost - dt * 0.34)
    } else {
      this.boost = clamp(this.boost + dt * 0.055, 0, 1)
    }

    const maxSpeed = this.boosting ? BOOST_FORWARD : MAX_FORWARD

    if (throttle > 0) {
      const accel = this.boosting ? BOOST_ACCEL : ACCEL
      this.speed += accel * throttle * dt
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

    if (this.speed > maxSpeed) this.speed -= (this.speed - maxSpeed) * dt * 2.4
    this.speed = clamp(this.speed, -MAX_REVERSE, maxSpeed)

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
    this.tilt.rotation.z +=
      (leanTarget - this.tilt.rotation.z) * Math.min(1, dt * 8)

    const spin = (this.speed * dt) / 0.37
    for (const wheel of this.wheels) wheel.rotation.x -= spin

    for (const flame of this.flames) {
      flame.visible = this.boosting
      if (this.boosting) {
        const flicker = 0.7 + Math.random() * 0.7
        flame.scale.set(1, flicker, 1)
        flame.position.z = -2.7 - flicker * 0.4
      }
    }
  }
}
