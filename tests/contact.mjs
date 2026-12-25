import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 as V, Quaternion, Euler } from 'three'
import { bladeContact, Rally } from '../src/rally.ts'
import { neutral } from '../src/motion.ts'

test('Relative sweep clips depth and radius together, including parallel edges', () => {
  const a = new V(-0.4, 0, -0.2),
    b = new V(0.4, 0, 0.2)
  const t = bladeContact(a, b, 0)
  assert(t > 0 && t < 0.5)
  assert.equal(
    bladeContact(new V(-0.5, 0, 0), new V(0.5, 0, 0.6), 0),
    undefined,
  )
  const still = new V(0.205, 0, 0.055)
  assert.equal(bladeContact(still, still, 0), 0)
  assert.equal(bladeContact(still, still, 2), undefined)
  assert.equal(
    bladeContact(new V(-0.5, 0.4, 0), new V(0.5, 0.4, 0), 0),
    undefined,
  )
})

test('Rapid paddle crossing between camera frames strikes once after bounce only', () => {
  for (const bounce of [0, 1]) {
    const r = new Rally(0, 0)
    r.state = 'flight'
    r.bounce = bounce
    r.bat.set(-0.26, 1.02, 1.27)
    r.ball.set(0, 1.02, 1.2)
    r.velocity.set(0, 0, 3.8)
    r.update(0.09, {
      ...neutral(),
      aim: [0.6, 0],
      grip: {
        q: new Quaternion().setFromEuler(new Euler(0.1, 0.18, 0.23)),
        depth: 0,
        tracked: true,
      },
    })
    assert.equal(r.contacts, bounce)
    assert(r.bat.x > 0.24)
    assert.equal(r.outbound, !!bounce)
  }
})

test('Easy cue previews a playable intercept and leaves the ball unchanged', () => {
  for (const fps of [15, 30, 60, 120]) {
    const r = new Rally(0, 0)
    r.serve()
    const original = r.ball.clone()
    const cue = r.guide()
    assert(cue && !cue.aligned)
    assert.equal(cue.position.z, r.bat.z)
    assert(r.ball.equals(original))
    const aim = [cue.position.x / 0.81, (cue.position.y - 1.02) / 0.39]
    for (let i = 0; i < fps * 3 && !r.contacts; i++)
      r.update(1 / fps, { ...neutral(), aim })
    assert.equal(r.contacts, 1)
    assert(Math.abs(r.ball.x - cue.position.x) < 0.04)
    assert.equal(r.guide(), undefined)
  }
})

test('A controlled wide angle beats Easy without a forced opponent miss', () => {
  const r = new Rally(0, 0)
  r.serve()
  const control = {
    ...neutral(),
    aim: [0.37, 0],
    grip: {
      q: new Quaternion().setFromEuler(new Euler(0, -0.58, 0)),
      depth: 0,
      tracked: true,
    },
  }
  for (let i = 0; i < 300 && r.state === 'flight'; i++)
    r.update(1 / 60, control)
  assert.equal(r.score, 1)
  assert.equal(r.contacts, 1)
  assert.equal(r.bounce, 1)
  assert(r.ball.distanceTo(r.bot) > 0.15)
})

test('Net height is checked at crossing even on a descending smash', () => {
  const r = new Rally(2, 2)
  r.state = 'flight'
  r.outbound = true
  r.ball.set(0, 0.941, 0.005)
  r.velocity.set(0, -2, -10)
  r.step(0.004)
  assert(r.ball.y < 0.937)
  assert.equal(r.state, 'flight')
})
