import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { Fighter } from '../src/fighter.ts'
test('skinned rival reaches the paddle at ball contact in all kits', async (t) => {
  const loader = new GLTFLoader()
  // Parse actual skin and bones without loading textures in headless Node.
  loader.register(() => ({
    name: 'NoImages',
    loadTexture() {
      return Promise.resolve(new T.Texture())
    },
  }))
  const f = readFileSync(new URL('../public/models/boxer.glb', import.meta.url))
  const model = await loader.parseAsync(
    f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength),
    '',
  )
  const rival = new Fighter(model.scene)
  let max = 0
  for (const i of [0, 1, 2]) {
    rival.team(i)
    for (const y of [0.88, 1.04, 1.27]) {
      const hand = new T.Vector3(-0.14, y, -1.4).add(
        new T.Vector3(0, -0.207, -0.045).applyEuler(
          new T.Euler(0, -0.16, 1.32),
        ),
      )
      const w = rival.rally(2, hand, 0.13, 0, 1, 0)
      max = Math.max(max, w.distanceTo(hand))
    }
  }
  t.diagnostic(
    'Maximum separation in nine nominal contact poses ' +
      Math.round(max * 1000) +
      ' mm',
  )
  assert(max < 0.025)
})

test('licensed walk clip moves the rig and guard restores the hips', async () => {
  const loader = new GLTFLoader()
  loader.register(() => ({
    name: 'SkipTextures',
    loadTexture() {
      return Promise.resolve(new T.Texture())
    },
  }))
  const file = readFileSync(
    new URL('../public/models/boxer.glb', import.meta.url),
  )
  const glb = await loader.parseAsync(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
    '',
  )
  const fighter = new Fighter(glb.scene)
  const hips = fighter.rig.Hips.position.clone()
  fighter.loadWalk(glb.animations.find((clip) => clip.name === 'walk'))
  fighter.previewWalk(0.1)
  const a = fighter.rig.LeftUpLeg.quaternion.clone()
  fighter.previewWalk(0.65)
  assert(a.angleTo(fighter.rig.LeftUpLeg.quaternion) > 0.1)
  const { idle } = await import('../src/fighter.ts')
  fighter.animate(1, idle())
  assert.equal(fighter.rig.Hips.position.x, hips.x)
  assert.equal(fighter.rig.Hips.position.z, hips.z)
})
