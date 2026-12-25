import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js'
import { venue, box, canvasMap, solid, lit } from './venue'
import { Fighter, idle, teams, kits } from './fighter'
import type { Bout, Attack } from './boxing'
import { sectors } from './sports.ts'
import type { Darts } from './darts.ts'
import { blade, type Rally } from './rally.ts'
import { clamp, mix, type Control } from './motion.ts'
function disk(color: number, r: number, h: number) {
  const o = new T.Mesh(new T.CylinderGeometry(r, r, h, 100), solid(color))
  o.rotation.x = Math.PI / 2
  return o
}
function board() {
  const g = new T.Group()
  const surface = canvasMap(1536, 1536, (c) => {
    c.translate(768, 768)
    c.fillStyle = '#11131a'
    c.fillRect(-768, -768, 1536, 1536)
    function arc(r: number, a: number, b: number, color: string) {
      c.beginPath()
      c.moveTo(0, 0)
      c.arc(0, 0, r, a, b)
      c.closePath()
      c.fillStyle = color
      c.fill()
      c.strokeStyle = '#c8bdab'
      c.lineWidth = 2
      c.stroke()
    }
    sectors.forEach((v, i) => {
      const a = (i * Math.PI) / 10 - Math.PI / 2
      for (const r of [620, 586, 391, 356])
        arc(
          r,
          a - Math.PI / 20,
          a + Math.PI / 20,
          r === 620 || r === 391
            ? i % 2
              ? '#108764'
              : '#ca2334'
            : i % 2
              ? '#f2dcb4'
              : '#191921',
        )
      c.fillStyle = '#fff4de'
      c.font = '62px Arial'
      c.textAlign = 'center'
      c.fillText(String(v), 690 * Math.cos(a), 690 * Math.sin(a) + 21)
    })
    arc(59, 0, 6.284, '#158367')
    arc(25, 0, 6.284, '#db2431')
    for (let i = 0; i < 100000; i++) {
      c.fillStyle = i % 2 ? '#ffffff25' : '#00000033'
      c.fillRect(Math.random() * 1536 - 768, Math.random() * 1536 - 768, 1, 4)
    }
  })
  const front = new T.Mesh(
    new T.CircleGeometry(0.72, 128),
    new T.MeshBasicMaterial({ map: surface }),
  )
  g.add(front)
  const rim = disk(0x720e25, 0.831, 0.1)
  rim.position.z = -0.06
  g.add(rim)
  const ring = new T.Mesh(
    new T.TorusGeometry(0.768, 0.014, 12, 100),
    lit(0xffc585),
  )
  g.add(ring)
  const panel = solid(0x39281d)
  for (let i = -16; i <= 16; i++)
    box(g, panel, i * 0.17, 0, -0.166, 0.154, 4, 0.04)
  box(g, solid(0x0f2429), 0, 0, -0.134, 1.92, 4, 0.02)
  for (const i of [-1, 1]) {
    box(g, lit(0xffcc8d), i * 0.98, 0, -0.122, 0.014, 4, 0.025)
    let l = new T.PointLight(0xffab64, 1.4, 3)
    l.position.set(i, 1, 0.64)
    g.add(l)
  }
  const reticle = new T.Group()
  g.add(reticle)
  // Draw the aiming mark above the board with its own contrast keyline.
  const ink = new T.MeshBasicMaterial({ color: 0x051426 })
  const light = new T.MeshBasicMaterial({ color: 0xffffff })
  const outer = new T.Mesh(new T.RingGeometry(0.045, 0.07, 64), ink)
  const ringMark = new T.Mesh(new T.RingGeometry(0.051, 0.064, 64), light)
  ringMark.position.z = 0.002
  reticle.add(outer, ringMark)
  for (const [x, y] of [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, -1],
    [0, 1],
  ]) {
    const width = x ? 0.033 : 0.009,
      height = y ? 0.033 : 0.009
    for (const top of [false, true]) {
      const mark = new T.Mesh(
        new T.PlaneGeometry(
          width + (top ? 0 : 0.009),
          height + (top ? 0 : 0.009),
        ),
        top ? light : ink,
      )
      mark.position.set(0.085 * x, 0.085 * y, top ? 0.006 : 0.004)
      reticle.add(mark)
    }
  }
  return { g, reticle, light }
}
function court() {
  const g = new T.Group(),
    white = solid(0xfff4dc),
    steel = solid(0x0a192c)
  const parquet = canvasMap(1024, 1024, (c) => {
    c.fillStyle = '#863f3b'
    c.fillRect(0, 0, 1024, 1024)
    for (let j = 0; j < 14000; j++) {
      c.fillStyle = j % 2 ? '#fff1' : '#14090015'
      c.fillRect(Math.random() * 1024, Math.random() * 1024, 1, 3)
    }
    c.strokeStyle = '#d48265'
    c.lineWidth = 3
    c.strokeRect(246, 100, 532, 824)
  })
  box(
    g,
    new T.MeshStandardMaterial({ map: parquet, roughness: 0.66 }),
    0,
    -0.04,
    0,
    13,
    0.08,
    13,
  )
  const branding = canvasMap(1024, 256, (c) => {
    c.fillStyle = '#092641'
    c.fillRect(0, 0, 1024, 256)
    c.fillStyle = '#215780'
    c.fillRect(0, 0, 1024, 14)
    c.font = 'italic 900 90px Arial'
    c.fillStyle = '#d5e1e9'
    c.fillText('CORNER', 367, 159)
    c.fillStyle = '#cbfa2f'
    for (let i = 0; i < 3; i++) {
      c.beginPath()
      const x = 240 + i * 38
      c.moveTo(x, 160)
      c.lineTo(x + 31, 88)
      c.lineTo(x + 56, 88)
      c.lineTo(x + 25, 160)
      c.fill()
    }
  })
  const wall = new T.MeshStandardMaterial({ map: branding })
  for (let i = -2; i <= 2; i++) {
    box(g, wall, i * 2.52, 0.32, -3.57, 2.5, 0.64, 0.065)
    for (let s of [-1, 1])
      box(g, wall, 3.55 * s, 0.32, i * 2.52, 2.5, 0.64, 0.06).rotation.y =
        (-s * Math.PI) / 2
  }
  const shadow = canvasMap(128, 128, (c) => {
    const grad = c.createRadialGradient(64, 64, 6, 64, 64, 64)
    grad.addColorStop(0, '#000a')
    grad.addColorStop(1, '#0000')
    c.fillStyle = grad
    c.fillRect(0, 0, 128, 128)
  })
  const ground = new T.Mesh(
    new T.PlaneGeometry(3.6, 5),
    new T.MeshBasicMaterial({
      map: shadow,
      transparent: true,
      depthWrite: false,
    }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.y = 0.002
  g.add(ground)
  box(g, solid(0x064276), 0, 0.73, 0, 1.525, 0.06, 2.74)
  box(g, steel, 0, 0.65, 0, 1.5, 0.1, 2.72)
  for (let s of [-1, 1]) {
    box(g, white, 0.752 * s, 0.761, 0, 0.02, 0.002, 2.74)
    box(g, white, 0, 0.761, 1.36 * s, 1.52, 0.002, 0.02)
    box(g, steel, 0.82 * s, 0.83, 0, 0.024, 0.19, 0.03)
    for (let z of [-1, 1]) box(g, steel, s * 0.63, 0.31, z, 0.08, 0.62, 0.08)
  }
  box(g, white, 0, 0.761, 0, 0.005, 0.002, 2.74)
  const net = canvasMap(1024, 96, (c) => {
    c.fillStyle = '#0b111d'
    for (let i = 0; i < 1024; i += 6) c.fillRect(i, 0, 2, 96)
    for (let i = 0; i < 96; i += 6) c.fillRect(0, i, 1024, 2)
  })
  const fence = new T.Mesh(
    new T.PlaneGeometry(1.63, 0.15),
    new T.MeshBasicMaterial({ map: net, transparent: true }),
  )
  g.add(fence)
  fence.position.y = 0.838
  box(g, white, 0, 0.914, 0, 1.66, 0.009, 0.01)
  const ball = new T.Mesh(
      new T.SphereGeometry(0.031, 24, 16),
      new T.MeshStandardMaterial({
        color: 0xffb32b,
        emissive: 0xb15a0b,
        roughness: 0.43,
      }),
    ),
    shade = disk(0x001020, 0.037, 0.001)
  const outline = new T.Mesh(
    new T.SphereGeometry(0.034, 24, 16),
    new T.MeshBasicMaterial({ side: T.BackSide, color: 0x472309 }),
  )
  ball.add(outline)
  shade.rotation.x = 0
  const guide = new T.Mesh(
    new T.RingGeometry(0.15, 0.158, 80),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.89,
      depthWrite: false,
      depthTest: false,
    }),
  )
  guide.renderOrder = 5
  g.add(ball, shade, guide)
  return { g, ball, shade, guide }
}
function stance(a: Attack | undefined, t: number) {
  const p = idle()
  if (a) {
    const f = clamp((t - a.start) / a.duration, 0, 1)
    p.punch[a.strike.hand] =
      Math.sin(Math.PI * (f < 0.44 ? f / 0.88 : 0.5 + (f - 0.44) / 1.12)) ** 1.6
    p.body = a.strike.type === 'Uppercut' ? Math.sin(f * Math.PI) * 0.55 : 0
    if (a.strike.type === 'Hook') p.hook = 1
    if (p.hook) p.lean = Math.sin(f * Math.PI) * (a.strike.hand ? -0.46 : 0.46)
  }
  return p
}
export class Stage {
  renderer = new T.WebGLRenderer({
    canvas: document.querySelector('#game')!,
    antialias: true,
  })
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(39, innerWidth / innerHeight, 0.05, 54)
  ring = venue(this.scene)
  d = board()
  p = court()
  player!: Fighter
  cpu!: Fighter
  rival!: Fighter
  dart!: T.Group
  bat!: T.Group
  bot!: T.Group
  ready = false
  last = 0
  lastMenu = -3
  lastTeam = -1
  lastLevel = -1
  slowFrames = 0
  turn = 0
  zoom = 0
  constructor() {
    this.scene.add(this.d.g, this.p.g)
    this.resize()
    addEventListener('resize', () => this.resize())
  }
  resize() {
    this.lastMenu = -3
    this.camera.aspect = innerWidth / innerHeight
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25))
    this.renderer.setSize(innerWidth, innerHeight)
  }
  async load() {
    const loader = new GLTFLoader()
    loader.register((parser) => {
      Object.assign(parser, { textureLoader: new T.TextureLoader() })
      return { name: 'LocalImages', beforeRoot: async () => {} }
    })
    const [model, glove, bat, dart] = await Promise.all(
      ['boxer', 'glove', 'table-tennis-paddle', 'steel-tip-dart'].map((name) =>
        loader.loadAsync('/models/' + name + '.glb'),
      ),
    )
    this.player = new Fighter(model.scene, glove.scene)
    const walk = model.animations.find((clip) => clip.name === 'walk')
    if (walk) this.player.loadWalk(walk)
    this.cpu = new Fighter(model.scene, glove.scene)
    this.rival = new Fighter(model.scene)
    this.p.g.add(this.rival.root)
    this.scene.add(this.player.root, this.cpu.root)
    for (const fighter of [this.player, this.cpu]) {
      const shadow = new T.Mesh(
        new T.PlaneGeometry(1.5, 1),
        new T.MeshBasicMaterial({
          map: canvasMap(128, 128, (c) => {
            const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
            g.addColorStop(0, '#000b')
            g.addColorStop(1, '#0000')
            c.fillStyle = g
            c.fillRect(0, 0, 128, 128)
          }),
          transparent: true,
          depthWrite: false,
        }),
      )
      shadow.rotation.x = -Math.PI / 2
      shadow.position.y = 0.006
      fighter.root.add(shadow)
    }
    this.bat = new T.Group()
    bat.scene.scale.setScalar(blade.scale)
    bat.scene.position.set(
      0,
      -blade.centerY * blade.scale,
      -blade.centerZ * blade.scale,
    )
    this.bat.add(bat.scene)
    this.bot = this.bat.clone()
    this.bot.rotateY(Math.PI)
    this.p.g.add(this.bat, this.bot)
    const dartMesh = dart.scene.children[0] as T.Mesh
    const pos = dartMesh.geometry.attributes.position,
      tip = new T.Vector3()
    let depth = -1
    for (let i = 0; i < pos.count; i++)
      if (pos.getZ(i) - pos.getY(i) > depth) {
        tip.fromBufferAttribute(pos, i)
        depth = tip.z - tip.y
      }
    dartMesh.geometry.translate(-tip.x, -tip.y, -tip.z)
    dart.scene.quaternion.setFromUnitVectors(
      new T.Vector3(0.22, 1.77, -1.73).normalize(),
      new T.Vector3(0, 0, 1),
    )
    dart.scene.scale.setScalar(0.18)
    this.dart = new T.Group()
    this.dart.add(dart.scene)
    this.d.g.add(this.dart)
    const hdr = await new RGBELoader().loadAsync('/models/hall.hdr')
    hdr.mapping = T.EquirectangularReflectionMapping
    this.scene.background = hdr
    this.scene.backgroundIntensity = 0.25
    this.scene.backgroundBlurriness = 0.01
    this.ready = true
  }
  render(
    t: number,
    game: number,
    team: number,
    turn: number,
    control: Control,
    b: Bout,
    d: Darts,
    r: Rally,
    slow = false,
    menu = false,
    kit = -1,
    walking = false,
  ) {
    if (
      menu &&
      game >= 0 &&
      game === this.lastMenu &&
      this.lastTeam === team &&
      this.lastLevel === r.level
    )
      return
    if (
      !this.ready ||
      t - this.last <
        (menu && this.renderer.getPixelRatio() < 0.75
          ? 0.08
          : game === 0 && !menu
            ? 0.0075
            : slow
              ? 0.055
              : 0.016)
    )
      return
    if (
      this.last &&
      t - this.last > 0.24 &&
      t - this.last < 1.6 &&
      !menu &&
      this.renderer.getPixelRatio() > 0.7
    ) {
      this.renderer.setPixelRatio(0.68)
      this.renderer.setSize(innerWidth, innerHeight)
    }
    if (game === 0 && !menu && this.lastMenu === -3) {
      // Keep the camera responsive on high-DPI booth screens. Ignore isolated
      // long frames such as shader warmup and tab switches.
      const elapsed = t - this.last
      this.slowFrames =
        elapsed > 0.028 && elapsed < 0.2
          ? this.slowFrames + 1
          : Math.max(0, this.slowFrames - 2)
      if (this.slowFrames >= 10 && this.renderer.getPixelRatio() > 0.75) {
        this.renderer.setPixelRatio(
          Math.max(0.75, this.renderer.getPixelRatio() * 0.84),
        )
        this.slowFrames = 0
      }
    } else this.slowFrames = 0
    this.lastTeam = team
    this.lastLevel = r.level
    this.lastMenu = menu ? game : -3
    const dt = Math.min(0.12, t - this.last)
    this.last = t
    const C = this.camera,
      P = this.player,
      E = this.cpu
    this.scene.getObjectByName('stands')!.position.y = game === 2 ? 0.82 : 0
    this.ring.visible = game <= 0
    P.root.visible = game <= 0
    E.root.visible = game === 0
    this.d.g.visible = game === 1
    this.p.g.visible = game === 2
    P.team(team)
    P.uniforms.kit.value.set(kits[kit] ?? teams[team].color)
    E.team((team + 1) % 3)
    C.fov = 39
    if (game < 0) {
      this.turn = mix(this.turn, turn, 1 - Math.exp(-10 * dt))
      P.root.position.set(-0.67, 0, 0)
      P.root.rotation.y = 0.36 + this.turn + Math.sin(t * 0.52) * 0.14
      if (walking) P.previewWalk(t)
      else P.animate(t, { ...idle(), guard: 0.2 + 0.045 * Math.sin(t * 2) })
      C.position.set(0, 1.35, 3.18)
      C.lookAt(0.08, 0.91, 0)
    } else if (game === 0) {
      const p = stance(b.player, b.time),
        e = stance(b.bot, b.time)
      for (const i of [0, 1]) {
        const action = b.arms[i]
        const pose = action ? stance(action, b.time).punch[i] : 0
        const covering = action?.resolved && (control.cover?.[i] ?? 0) > 0.61
        p.punch[i] = covering
          ? Math.min(
              pose,
              clamp(1 - (b.time - action.start - 0.132) / 0.055, 0, 1),
            )
          : Math.max(pose, control.extension?.[i] ?? 0)
      }
      const heading = Math.atan2(b.x - b.bx, b.z - b.bz)
      P.root.position.set(b.x, 0, b.z)
      P.root.rotation.y = Math.PI + heading
      E.root.position.set(b.bx, 0, b.bz)
      E.root.rotation.y = heading
      p.recoil = Math.max(0, 1 - (b.time - b.hurt) * 4)
      p.lean -= control.lean
      p.guard = control.guard
      p.cover = control.cover
      p.crouch = control.duck
      p.step = b.step
      e.recoil = Math.max(0, 1 - (b.time - b.flinch) * 4)
      e.guard = b.guarding ? 1 : b.counterReady ? 0.08 : b.warning ? 0.64 : 0.35
      if (b.warning) {
        const load = clamp(1 - (b.next - b.time) / 0.7, 0, 1)
        e.crouch = 0.34 * load
        e.lean = (b.chain % 2 ? 1 : -1) * load * 0.38
      }
      e.lean +=
        b.time < b.evadeUntil
          ? b.direction * 0.91
          : Math.sin(b.time * 2.5) * 0.15
      e.step = b.botStep
      P.animate(t, p)
      E.animate(t + 0.5, e)
      this.zoom = mix(this.zoom, heading, 0.074)
      const x = (b.x + b.bx) / 2,
        z = (b.z + b.bz) / 2,
        angle = 0.97 + this.zoom,
        dist = 3.72 + (b.distance - 1) * 0.38
      const impact = clamp(1 - (b.time - Math.max(b.flinch, b.hurt)) * 4, 0, 1)
      C.position.set(
        x + (dist - 0.115 * impact) * Math.sin(angle),
        1.49 + 0.025 * impact,
        z + (dist - 0.115 * impact) * Math.cos(angle),
      )
      C.lookAt(x, 0.92, z)
    } else if (game === 1) {
      C.position.set(0, 0, 3.12)
      C.lookAt(0, 0, 0)
      // Correct for the slight distance from the board so the center agrees
      // with the scoring surface even near the double ring.
      const radius = (0.72 * 620) / 768
      const scale = (radius * (3.12 - 0.034)) / 3.12
      this.d.reticle.position.set(scale * d.x, scale * d.y, 0.034)
      this.d.reticle.visible = !d.target
      this.d.reticle.scale.setScalar(1 - 0.22 * d.hold)
      this.d.light.color.setHex(d.ready ? 0xd9ff4a : 0xffffff)
      this.dart.visible = true
      const f = d.target ? Math.min(1, (d.time - d.flight) / d.duration) : 0
      const draw = d.target ? 1 : d.wind
      const sx = d.side * (0.4 - 0.08 * draw) + 0.08 * d.x,
        sy = -0.29 + 0.11 * draw + 0.05 * d.y
      this.dart.position.set(
        sx * (1 - f) + (d.target?.[0] ?? 0) * radius * f,
        sy * (1 - f) + (d.target?.[1] ?? 0) * radius * f + d.arc * f * (1 - f),
        (1.8 - 0.22 * draw) * (1 - f) + 0.001,
      )
      this.dart.rotation.set(
        -0.32 + 0.55 * f + 0.2 * d.pitch,
        0.25 * d.side * (1 - f) + 0.22 * d.yaw,
        0.57 + d.roll + f * 3.7,
      )
    } else {
      C.position.set(0, 1.58, [3.04, 3.32, 3.76][r.level])
      C.lookAt(0, 0.88, 0)
      C.fov = 47
      this.p.ball.position.copy(r.ball as T.Vector3)
      this.p.shade.position.set(r.ball.x, 0.764, r.ball.z)
      this.p.ball.visible = r.state !== 'point' && !r.over
      this.p.shade.visible =
        this.p.ball.visible &&
        Math.abs(r.ball.x) < 0.76 &&
        Math.abs(r.ball.z) < 1.37
      const prediction = r.guide()
      this.p.guide.visible = !!prediction
      if (prediction) {
        this.p.guide.position.copy(prediction.position)
        this.p.guide.material.color.setHex(
          prediction.aligned ? 0xcaff2b : 0xfff8ec,
        )
      }
      this.bat.position.copy(r.bat)
      this.bat.quaternion.copy(r.rotation)
      this.rival.team((team + 1) % 3)
      this.bot.rotation.set(
        0.1 * r.botSpin - 0.06,
        0.22 - 0.38 * r.botSwing,
        1.04 + 0.28 * r.botSwing,
      )
      const gripOffset = new T.Vector3(0, -0.207, -0.045).applyQuaternion(
        this.bot.quaternion,
      )
      this.rival.rally(
        r.time,
        r.bot.clone().add(gripOffset),
        r.botRoot,
        r.botMotion,
        r.botSwing,
        r.ball.x,
      )
      // Drive the arm from the simulated blade, even at full extension.
      this.bot.position.copy(r.bot)
    }
    if (C.aspect < 1.28) C.fov *= 1.28 / C.aspect
    C.updateProjectionMatrix()
    this.renderer.render(this.scene, C)
  }
}
