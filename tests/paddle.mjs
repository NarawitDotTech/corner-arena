import test from 'node:test'
import assert from 'node:assert/strict'
import { Face } from '../src/face.ts'

const w = 640,
  h = 480
function frame(fn) {
  const pixels = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const color = fn(x, y)
      if (color) pixels.set(color, (y * w + x) * 4)
    }
  return pixels
}

test('wrist-free red rubber in low light, motion, partial cover, loss and reacquisition', () => {
  const detector = new Face()
  const read = (x, t, cal = false, cut = false) =>
    detector.scan(
      frame(
        (i, j) =>
          ((i - x) / 26) ** 2 + ((j - 310) / 21) ** 2 <= 1 &&
          (!cut || i > x - 18) && [67, 34, 30, 255],
      ),
      w,
      h,
      142,
      t,
      cal,
      false,
    )
  assert.equal(read(420, 1, true).x, 420)
  assert(Math.abs(read(350, 51, false, true).x - 350) < 4)
  assert.equal(read(80, 84), undefined)
  assert.equal(read(80, 460).x, 80)
  assert.equal(read(5, 490), undefined)
  assert.equal(detector.diagnostic, 'Show whole paddle')
})

const image = [
  '11111111',
  '10000001',
  '10001001',
  '10001101',
  '10000101',
  '10101101',
  '10000001',
  '11111111',
]
function printed(angle, size, flip = true) {
  return frame((x, y) => {
    const i = (x - 171) / size,
      j = (y - 272) / size
    const col = Math.floor(
      4 + (flip ? -1 : 1) * (i * Math.cos(angle) + j * Math.sin(angle)),
    )
    const row = Math.floor(
      4 + (j * Math.cos(angle) - i * Math.sin(angle)) / 0.83,
    )
    const v = image[row]?.[col] === '1' ? 205 : 28
    return [v, v, v, 255]
  })
}

test('AprilTag 16h5 ID 0 in mirrored camera frame at multiple scales and rolls', () => {
  const detector = new Face()
  for (const size of [4, 7, 12])
    for (const a of [0, 0.46, Math.PI / 2, Math.PI, 4.4]) {
      const hit = detector.scan(printed(a, size), w, h, 130, 30, true, true)
      assert(hit, 'size ' + size + ' roll ' + a)
      assert(Math.hypot(hit.x - 171, hit.y - 272) < 2)
      assert(Math.abs(Math.sin(Math.atan2(hit.q.z, hit.q.w) + a / 2)) < 0.15)
    }
  assert.equal(
    detector.scan(printed(0, 7, false), w, h, 130, 90, true, true),
    undefined,
  )
})

for (const mode of ['tag', 'red'])
  test(
    mode +
      ' pixels through camera, stabilization, acquisition, return and play with hidden wrist and elbow',
    async (t) => {
      const { Capture } = await import('../src/camera.ts')
      const { Session } = await import('../src/session.ts')
      const app = new Session()
      let time = 1000
      t.mock.method(performance, 'now', () => time + 10)
      let data = new Uint8ClampedArray(w * h * 4)
      const ctx = new Proxy(
        { getImageData: () => ({ data }) },
        { get: (obj, k) => obj[k] ?? (() => {}) },
      )
      const canvas = { getContext: () => ctx }
      globalThis.document = { createElement: () => canvas }
      t.after(() => delete globalThis.document)
      const cap = new Capture(canvas, (b) => app.sample(b, time, () => ''))
      app.act('sport:2', time)
      app.act('input:' + mode, time)
      app.act('start', time)
      const pts = Array.from({ length: 33 }, () => ({
        x: 0.5,
        y: 0.5,
        z: 0,
        visibility: 0.95,
      }))
      pts[11].x = 0.62
      pts[12].x = 0.38
      pts[16].visibility = pts[14].visibility = 0
      const stream = (n) => {
        for (let i = 0; i < n; i++) {
          time += 50
          cap.configure(
            true,
            app.red,
            app.paddle,
            app.screen === 'calibrate' && app.phase === 'guard',
            app.tag,
          )
          cap.ingest({ time, people: [pts], world: [pts] })
        }
      }
      stream(65)
      assert.equal(app.phase, 'guard')
      assert.equal(app.screen, 'calibrate')
      const neutral =
        mode === 'tag'
          ? printed(0.15, 6)
          : frame(
              (x, y) => Math.hypot(x - 171, y - 272) < 32 && [189, 35, 45, 255],
            )
      data = neutral
      stream(29)
      assert.equal(app.phase, 'guard', cap.status)
      data = new Uint8ClampedArray(neutral.length)
      data.set(neutral.subarray(45 * w * 4))
      stream(4)
      assert.equal(app.screen, 'calibrate')
      data = neutral
      stream(8)
      assert.equal(app.screen, 'play')
      assert(app.control.grip.tracked)
      assert(Math.abs(app.control.aim[1]) < 0.08)
      data = new Uint8ClampedArray(neutral.length)
      stream(1)
      assert(app.missing)
      app.tick(0.05, time)
      assert.equal(app.r.time, 0)
    },
  )
