import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from '../src/session.ts'
for (const game of [1, 2])
  test('Manual reach survives skipping sport setup ' + game, () => {
    const app = new Session()
    app.savedReach = 0.28
    app.act('sport:' + game, 1)
    app.act('sportTimer', 2)
    app.act('start', 3)
    assert(app.starting && app.playing)
    const hand = { x: 0.32, y: -0.1, z: 0.1, bend: 0.52, score: 0.97 }
    for (let time = 50; time <= 800; time += 50) {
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
    assert(app.motion.base && !app.starting && app.elapsed > 0)
    assert.equal(app.motion.max, 0.28)
    assert.equal(app.sim.tries, 0)
  })
test('Anonymous local save requires consent and retries after storage failure', (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  let data = null,
    blocked = true
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => data,
      setItem: (key, value) => {
        if (blocked) throw Error('full')
        data = value
      },
    },
  })
  const app = new Session()
  app.nickname = 'PRIVATE'
  app.go('result', 1)
  assert.equal(data, null)
  app.act('save', 2)
  assert(app.storageFailed && !app.saved)
  blocked = false
  app.act('save', 3)
  app.act('save', 4)
  assert(!app.storageFailed && app.saved)
  assert.equal(JSON.parse(data).length, 1)
  assert(!data.includes('PRIVATE'))
})
