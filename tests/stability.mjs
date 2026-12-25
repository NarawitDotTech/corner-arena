import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Quaternion, Vector3 } from 'three'
import { measure, Motion, Pointer } from '../src/motion.ts'
import { Stabilizer } from '../src/stability.ts'
import { GripFilter, palmBasis, matchPalm } from '../src/grip.ts'
import { Face } from '../src/face.ts'
import { shot } from '../src/rally.ts'

function frame(time, dx = 0, dy = 0, z = 0, confidence = 0.99) {
  const pts = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.99,
  }))
  pts[11].x = pts[15].x = 0.62
  pts[12].x = 0.38
  pts[15].y = 0.62
  pts[16] = { x: 0.38 - dx, y: 0.5 - dy, z: 0, visibility: confidence }
  const world = structuredClone(pts)
  world[13].y = world[14].y = 0.77
  world[16].z = -z
  return { time, people: [pts], world: [world] }
}

const spread = (points) => {
  const mean = points.reduce((sum, n) => sum + n, 0) / points.length
  return Math.sqrt(
    points.reduce((sum, n) => sum + (n - mean) ** 2, 0) / points.length,
  )
}

test('steady wrist: mirrored preview and controls filter the same signed displacement', (t) => {
  const filter = new Stabilizer(),
    pointer = new Pointer()
  const old = [],
    current = [],
    rawPixels = [],
    pixels = []
  let seed = 13
  const noise = () =>
    ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.01
  let previous = 0.82
  for (let i = 1; i <= 150; i++) {
    const s = frame(i * 50, noise(), noise())
    const raw = measure(s)
    const { body, points } = filter.process(s)
    assert(pointer.move(body))
    const measured = 0.5 + 0.64 * raw.hands[1].x
    previous += 0.62 * (measured - previous)
    assert(
      Math.abs(
        1 - points[16].x - (body.x + body.width * 0.75 * body.hands[1].x),
      ) < 1e-7,
    )
    if (i > 25) {
      old.push(1100 * previous)
      current.push(1100 * pointer.x)
      rawPixels.push(480 * s.people[0][16].x)
      pixels.push(480 * points[16].x)
    }
  }
  t.diagnostic(
    'Horizontal RMS spread, px (old / new): pointer ' +
      [old, current].map((a) => spread(a).toFixed(2)).join(' / ') +
      ', overlay ' +
      [rawPixels, pixels].map((a) => spread(a).toFixed(2)).join(' / '),
  )
  assert(spread(current) < spread(old) * 0.5)
  assert(spread(pixels) < spread(rawPixels) * 0.5)
  const moved = filter.process(frame(7550, 0.05))
  assert(pointer.move(moved.body))
  assert(
    pointer.x > 0.925,
    'large intentional movement must take effect in the first sample',
  )
})

test('calibration, immediate punch, tracking dropout and fresh guard before rearming', () => {
  const filter = new Stabilizer(),
    motion = new Motion(1)
  let t = 0
  const sample = (z = 0, confidence = 0.99) => {
    const { body } = filter.process(frame((t += 50), 0, 0, z, confidence))
    if (!motion.valid(body)) {
      motion.resetStroke()
      return
    }
    return motion.sample(body).strike
  }
  for (let i = 0; i < 24; i++) sample()
  assert.equal(motion.stage, 'reach')
  sample(0.21)
  sample()
  assert.equal(motion.stage, 'ready')
  assert.equal(sample(0.24)?.type, 'Cross')
  assert.equal(sample(0.24), undefined)
  sample()
  assert.equal(sample(0.65, 0.02), undefined)
  for (let i = 0; i < 4; i++) assert.equal(sample(0.24), undefined)
  sample()
  assert.equal(sample(0.24)?.type, 'Cross')
})

test('one-frame swapped hand IDs, confidence loss and replayed timestamps cannot advance dwell', () => {
  const filter = new Stabilizer(),
    pointer = new Pointer()
  assert(pointer.move(filter.process(frame(50)).body))
  assert.equal(pointer.index, 1)
  const x = pointer.x
  pointer.dwell('next', 50)
  const swapped = frame(100)
  const pts = swapped.people[0]
  ;[pts[15], pts[16]] = [pts[16], pts[15]]
  for (const s of [swapped, frame(150)]) {
    const { body } = filter.process(s)
    assert(!pointer.move(body))
    pointer.hold(s.time)
    assert.equal(pointer.index, 1)
    assert.equal(pointer.x, x)
  }
  assert.equal(filter.process(frame(145)), null)
  assert(pointer.move(filter.process(frame(200)).body))
  assert.equal(pointer.dwell('next', 200), 0)
  const loss = filter.process(frame(250, 0, 0, 0, 0.1))
  assert(!pointer.move(loss.body))
  pointer.hold(250)
  assert.equal(pointer.index, 1)
  pointer.hold(410)
  assert.equal(pointer.index, -1)
})

// World-space MCP landmarks in the unmirrored camera convention.
function palm(side, rotation = new Quaternion()) {
  const pts = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }))
  for (const [i, x] of [
    [5, -0.035],
    [9, 0],
    [17, 0.035],
  ]) {
    const p = new Vector3(side ? x : -x, 0.08, 0).applyQuaternion(rotation)
    pts[i] = { x: -p.x, y: -p.y, z: p.z }
  }
  return pts
}

test('neutral grip and mirrored three-axis rotation on either hand, no reversed-normal jump', () => {
  const neutral = new Quaternion().setFromEuler(new Euler(0.14, -0.22, 0.07))
  for (const side of [0, 1]) {
    const filter = new GripFilter()
    let t = 0
    const send = (delta, calibrating = false) => {
      const q = palmBasis(palm(side, delta.clone().multiply(neutral)), side)
      t += 50
      return filter.read({ time: t, q }, t, calibrating)
    }
    let result = send(new Quaternion(), true)
    assert(result.tracked && result.q.angleTo(new Quaternion()) < 1e-5)
    for (const axis of ['x', 'y', 'z']) {
      const a = new Euler()
      a[axis] = 0.54
      const goal = new Quaternion().setFromEuler(a)
      for (let i = 0; i < 10; i++) {
        const next = send(goal)
        assert(next.q.angleTo(result.q) < 0.34)
        result = next
      }
      assert(result.q.angleTo(goal) < 0.05)
    }
    const reversed = send(
      new Quaternion().setFromEuler(new Euler(0, Math.PI, 0)),
    )
    assert(reversed.q.angleTo(result.q) < 1e-6)
    assert(!filter.read(undefined, t + 410, false).tracked)
  }
})

test('match the selected wrist by distance when detection order changes, reject ambiguity', () => {
  const l = frame(10).people[0]
  const s = { time: 10, people: [[l[16]], [l[15]]], world: [palm(1), palm(0)] }
  for (const side of [0, 1]) {
    assert(matchPalm(s, l, side, 0.32).q.angleTo(new Quaternion()) < 1e-6)
  }
  s.people.reverse()
  s.world.reverse()
  assert(matchPalm(s, l, 1, 0.32).q.angleTo(new Quaternion()) < 1e-6)
  s.people[0] = [l[16]]
  assert.equal(matchPalm(s, l, 1, 0.32), undefined)
  assert.equal(palmBasis(Array(21).fill({ x: 0, y: 0, z: 0 }), 1), undefined)
})

function ellipse(rx, ry, dx = 0, dy = 52) {
  const n = 216,
    data = new Uint8ClampedArray(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const x = (i % n) - n / 2 - dx,
      y = Math.floor(i / n) - n / 2 + dy
    if ((x / rx) ** 2 + (y / ry) ** 2 <= 1) data.set([193, 34, 32, 255], 4 * i)
  }
  return data
}

test('marker-free red rubber: pitch, yaw, handle roll, size depth, occlusion and edge rejection', () => {
  const face = new Face(),
    filter = new GripFilter()
  let t = 0
  const read = (data, cal = false) => face.read(data, 216, 110, (t += 50), cal)
  const base = read(ellipse(24, 24), true)
  assert(base.confidence > 0.9)
  filter.read(base, t, true)
  const normal = (v) => new Vector3(0, 0, 1).applyQuaternion(v.q)
  assert(Math.abs(normal(read(ellipse(24, 16))).y) > 0.6)
  assert(Math.abs(normal(read(ellipse(16, 24))).x) > 0.6)
  const rolled = read(ellipse(24, 24, 25, 44))
  assert(rolled.q.z < -0.2)
  let grip
  for (let i = 0; i < 10; i++)
    grip = filter.read(read(ellipse(31, 31)), t, false)
  assert(grip.depth > 0.75 && grip.depth <= 1)
  assert.equal(read(ellipse(6, 24)), undefined)
  assert.equal(read(ellipse(24, 24, 0, 98)), undefined)
  assert.equal(read(new Uint8ClampedArray(216 * 216 * 4)), undefined)
})

test('same forward stroke, different palm landmark rotations produce opposite spin and curve', () => {
  const strike = (pitch, yaw) => {
    const filter = new GripFilter()
    const stable = palmBasis(palm(1), 1)
    filter.read({ time: 100, q: stable }, 100, true)
    let grip
    for (let i = 1; i <= 8; i++) {
      const a = Math.min(i / 4, 1)
      const orientation = new Quaternion().setFromEuler(
        new Euler(pitch * a, yaw * a, 0),
      )
      const q = palmBasis(palm(1, orientation), 1)
      const time = 100 + 50 * i
      grip = filter.read({ time, q }, time, false)
    }
    return shot(new Vector3(0, 0, -0.5), grip.q, new Vector3(0, 0, 4))
  }
  const flat = strike(0, 0)
  assert(Math.abs(flat.spin) < 0.001 && Math.abs(flat.curve) < 0.001)
  assert(strike(-0.4, 0).spin * strike(0.4, 0).spin < -0.1)
  assert(strike(0, -0.4).curve * strike(0, 0.4).curve < -0.1)
})

test('red rectangular background patch near a wrist is excluded', () => {
  const patch = new Uint8ClampedArray(216 * 216 * 4)
  for (let y = 30; y < 80; y++) {
    for (let x = 87; x < 129; x++) {
      patch.set([204, 22, 35, 255], (y * 216 + x) * 4)
    }
  }
  assert.equal(new Face().read(patch, 216, 110, 100, false), undefined)
})

test('a continuous fast sweep remains responsive while an isolated jump is masked', () => {
  const filter = new Stabilizer()
  let t = 0
  // Shoulder span = 0.24 of frame width. Peak travel 0.68 spans in 33 ms.
  for (const dx of [-0.44, -0.36, -0.2, -0.037, 0.126]) {
    const sample = frame((t += 33), dx)
    const body = filter.process(sample).body
    assert(body.hands[1].score > 0.5)
    assert(Math.abs(body.hands[1].x - measure(sample).hands[1].x) < 0.015)
  }
  const freeze = filter.process(frame((t += 33), -0.35))
  assert.equal(freeze.body.hands[1].score, 0)
  assert.equal(filter.process(frame((t += 33), 0.125)).body.hands[1].score, 0)
  assert(filter.process(frame((t += 33), 0.125)).body.hands[1].score > 0.5)
})

test('long pauses invalidate the first new sample and clear velocity history', () => {
  const filter = new Stabilizer()
  filter.process(frame(33))
  assert.equal(filter.process(frame(600, 0.15)).body.hands[1].score, 0)
  assert(filter.process(frame(633, 0.15)).body.hands[1].score > 0.5)
})

test('palm worker order preserves timestamps, palm center ignores fingertip motion and mirrors once', async () => {
  const { PalmCamera } = await import('../src/palm-camera.ts')
  const camera = new PalmCamera()
  for (const t of [20, 60]) {
    const s = frame(t)
    const finger = Array.from({ length: 21 }, () => ({ ...s.people[0][16] }))
    finger[8] = { x: 0.3, y: 0.25, z: 0 }
    const hands = { time: t, people: [finger], world: [palm(1)] }
    if (t === 20) camera.pose(s, 1, 0.32)
    camera.palms.set(t, hands)
    camera.match(t)
    if (t === 60) camera.pose(s, 1, 0.32)
    assert(Math.abs(camera.palmPoint.x - 0.62) < 1e-6)
    assert.equal(camera.palmPoint.y, 0.5)
    assert.equal(camera.palmPoint.time, t)
    assert.equal(camera.poses.size, 0)
  }
  camera.clear()
  assert.equal(camera.palmPoint, undefined)
})

test('camera uses the actual paddle center for calibration with the elbow and wrist hidden', async (context) => {
  const { Capture } = await import('../src/camera.ts')
  const data = new Uint8ClampedArray(640 * 480 * 4)
  for (let y = 0; y < 480; y++)
    for (let x = 0; x < 640; x++)
      if (Math.hypot(x - 375, y - 210) < 30)
        data.set([198, 36, 45, 255], (640 * y + x) * 4)
  const c = new Proxy(
    { getImageData: () => ({ data }) },
    { get: (obj, k) => obj[k] ?? (() => {}) },
  )
  const canvas = { getContext: () => c }
  globalThis.document = { createElement: () => canvas }
  context.after(() => {
    delete globalThis.document
  })
  let body
  const camera = new Capture(canvas, (b) => {
    body = b
  })
  camera.configure(true, true, 1, true)
  for (let i = 0; i < 5; i++) {
    const s = frame(performance.now(), 0, 0, 0, 0)
    s.people[0][14].visibility = 0
    camera.ingest(s)
  }
  assert(body?.hands[1].score > 0.5, camera.status)
  assert(Math.abs(body.center[0] - 55 / 153.6) < 0.015)
  assert(Math.abs(body.center[1] - 30 / 153.6) < 0.015)
  assert(body.grip.tracked)
  const initial = camera.grip.referenceSize
  assert(initial > 0)
  camera.configure(false, false, -1, false)
  camera.configure(true, true, 1, false)
  assert.equal(camera.grip.referenceSize, initial)
})

test('boxing follows supported extension and return immediately while rejecting small uncorrelated depth noise', () => {
  const filter = new Stabilizer()
  filter.boxing = true
  const send = (time, z, bend, y = 0) => {
    const s = frame(time)
    const b = measure(s)
    Object.assign(b.hands[1], { z, bend, y })
    return filter.process(s, b).body.hands[1]
  }
  send(30, 0, 0.5)
  assert.equal(send(60, 0.008, 0.5).z, 0)
  const out = send(90, 0.068, 0.59)
  assert(out.z > 0.06 && out.bend > 0.58)
  const back = send(120, 0, 0.5, 0.17)
  assert(back.z < 0.01 && back.bend < 0.52 && back.y > 0.15)
})
