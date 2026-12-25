import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from '../src/session.ts'

for (const game of [0, 1, 2])
  test(
    'Play skips both calibration screens, including resume, sport ' + game,
    () => {
      const app = new Session()
      app.act('quickPlay', 50)
      assert.equal(app.screen, 'select')
      app.act('choose', 100)
      app.act('sport:' + game, 150)
      app.act('start', 200)
      assert(app.playing && app.starting)
      const hand = { x: 0.32, y: -0.1, z: 0.1, bend: 0.52, score: 0.97 }
      for (let time = 250; time <= 750; time += 50) {
        app.sample(
          {
            time,
            x: 0.5,
            y: 0.45,
            width: 0.3,
            hands: [{ ...hand, x: -0.32 }, hand],
          },
          time,
          () => '',
        )
        app.tick(0.05, time)
      }
      assert(app.playing && !app.starting)
      assert(app.motion.base && app.motion.max > 0)
      assert.equal(app.sim.tries, 0)
      assert(app.elapsed > 0)
      app.go('pause', 800)
      app.act('resume', 850)
      assert(app.playing && app.starting)
      app.tick(0.05, 2900)
      assert(app.playing)
      app.go('pause', 3000)
      app.act('next', 3100)
      assert(!app.quickPlay)
      assert.equal(app.screen, 'setup')
    },
  )
test('Quick Play waits for physical paddle without serving or silently using wrist', () => {
  const s = new Session()
  s.act('quickPlay', 50)
  s.act('sport:2', 100)
  s.act('input:red', 150)
  s.act('start', 200)
  for (let time = 600; time < 5000; time += 100) {
    s.sample(null, time, () => '')
    s.tick(0.1, time)
  }
  assert(s.starting)
  assert.equal(s.r.time, 0)
  assert(!s.motion.base)
})

for (const game of [1, 2])
  test(
    'five seconds saves the current hand with no reach or return, sport ' +
      game,
    () => {
      const s = new Session()
      s.act('sport:' + game, 50)
      s.act('start', 100)
      const send = (t, x) => {
        const hand = { x, y: -0.1, z: 0.1, bend: 0.5, score: 0.98 }
        s.sample(
          {
            time: t,
            x: 0.5,
            y: 0.4,
            width: 0.32,
            center: [x, 0.1],
            hands: [{ score: 0 }, hand],
          },
          t,
          () => '',
        )
        s.tick(0.01, t)
      }
      for (let t = 150; t < 5100; t += 50) send(t, t / 10000)
      assert(s.timedSetup)
      assert.equal(s.sim.time, 0)
      send(5100, 0.36)
      assert(s.playing)
      assert.equal(s.motion.base.center[0], 0.36)
      send(5150, 0.36)
      assert.deepEqual(s.control.aim, [0, 0])
      assert.equal(s.sim.tries, 0)
      s.go('pause', 5200)
      s.act('resume', 5300)
      assert(s.timedSetup)
      s.sample(null, 10300, () => '')
      assert(s.timedSetup)
      send(10800, 0.24)
      assert(s.playing)
      assert.equal(s.motion.base.center[0], 0.24)
    },
  )
