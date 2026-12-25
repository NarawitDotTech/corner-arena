import * as T from 'three'
export function canvasMap(
  w: number,
  h: number,
  paint: (c: CanvasRenderingContext2D) => void,
) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  paint(c.getContext('2d')!)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
export const solid = (color: number) =>
  new T.MeshStandardMaterial({ color, roughness: 0.68 })
export const lit = (color: number) => new T.MeshBasicMaterial({ color })
export function box(
  group: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const o = new T.Mesh(new T.BoxGeometry(w, h, d), m)
  o.position.set(x, y, z)
  group.add(o)
  return o
}
export function venue(scene: T.Scene) {
  const ring = new T.Group(),
    crowd = new T.Group()
  crowd.name = 'stands'
  scene.add(ring, crowd)
  scene.background = new T.Color(0x050812)
  scene.fog = new T.FogExp2(0x0c1625, 0.06)
  scene.add(new T.HemisphereLight(0xfff3e7, 0x8299bd, 1.55))
  for (const [x, y, z, c, p] of [
    [3, 5, 1, 0xffdfbc, 2.3],
    [-3, 3, -3, 0x81d8ff, 3.6],
    [-2, 2, 3, 0xffac7e, 1.6],
  ]) {
    const light = new T.DirectionalLight(c, p)
    light.position.set(x, y, z)
    scene.add(light)
  }
  const mat = canvasMap(1536, 1536, (c) => {
    c.fillStyle = '#253b54'
    c.fillRect(0, 0, 1536, 1536)
    for (let i = 0; i < 50000; i++) {
      c.fillStyle = i % 2 ? '#fff1' : '#0001'
      c.fillRect(Math.random() * 1536, Math.random() * 1536, 1, 3)
    }
    c.translate(768, 768)
    c.rotate(-0.8)
    c.strokeStyle = '#8299b4'
    c.lineWidth = 5
    for (const r of [356, 390]) {
      c.beginPath()
      c.arc(0, 0, r, 0, 6.284)
      c.stroke()
    }
    c.font = 'italic 900 132px Arial'
    c.fillStyle = '#b5c3d5'
    c.textAlign = 'center'
    c.fillText('CORNER', 0, 45)
    c.fillStyle = '#ffb334'
    for (let k = -1; k <= 1; k++) c.fillRect(k * 50 - 18, -145, 32, 34)
  })
  const deck = box(
    ring,
    new T.MeshStandardMaterial({ map: mat }),
    0,
    -0.1,
    0,
    6.8,
    0.2,
    6.8,
  )
  deck.receiveShadow = true
  const dark = solid(0x111a27),
    white = solid(0xf4efe4),
    red = solid(0xcc2033),
    blue = solid(0x1149c5)
  for (let i = 0; i < 4; i++) {
    const side = new T.Group()
    ring.add(side)
    side.rotation.y = (i * Math.PI) / 2
    box(side, dark, 3.2, 0.8, -3.2, 0.19, 1.6, 0.19)
    box(
      side,
      [red, white, blue, white][i],
      3.09,
      0.83,
      -3.09,
      0.29,
      1.34,
      0.29,
    ).rotation.y = -0.785
    for (let j = 0; j < 4; j++) {
      const rope = new T.Mesh(
        new T.CylinderGeometry(0.024, 0.024, 6.36, 12),
        [blue, white, white, red][j],
      )
      rope.position.set(0, 0.39 + j * 0.31, -3.16)
      rope.rotation.z = 1.571
      side.add(rope)
    }
    for (const x of [-1.84, 1.84])
      box(side, dark, x, 0.856, -3.16, 0.055, 1, 0.05)
  }
  const strip = canvasMap(2048, 128, (c) => {
    c.fillStyle = '#091738'
    c.fillRect(0, 0, 2048, 128)
    c.font = 'italic 900 84px Arial'
    for (let i = 0; i < 4; i++) {
      c.fillStyle = '#ffb540'
      c.fillText('///', 512 * i + 22, 94)
      c.fillStyle = '#cadaff'
      c.fillText('CORNER', 512 * i + 101, 94)
    }
    c.fillStyle = '#60a8fc'
    c.fillRect(0, 120, 2048, 6)
  })
  const banner = new T.MeshBasicMaterial({ map: strip })
  const flare = canvasMap(128, 128, (c) => {
    let g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.15, '#c8e4ff80')
    g.addColorStop(1, '#2267ff00')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  const lights = new T.SpriteMaterial({
    map: flare,
    blending: T.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  })
  const led = lit(0xfffcf2)
  for (let i = 0; i < 12; i++) {
    const bank = new T.Group()
    bank.rotation.y = (i * Math.PI) / 6
    crowd.add(bank)
    box(bank, banner, 0, 1.4, -8, 4.28, 0.29, 0.1)
    box(bank, dark, 0, 3.65, -7, 3.2, 0.42, 0.15)
    for (const x of [-1.36, -0.96, -0.56, 0.56, 0.96, 1.36]) {
      box(bank, led, x, 3.62, -6.89, 0.31, 0.22, 0.1)
      let s = new T.Sprite(lights)
      s.position.set(x, 3.62, -6.77)
      s.scale.set(2, 1.8, 1)
      bank.add(s)
    }
  }
  const dots = new T.BufferGeometry(),
    pts = [],
    colors = []
  for (let i = 0; i < 4600; i++) {
    let a = Math.random() * 6.28,
      r = 7 + Math.random() * 5,
      y = 0.12 + (r - 7) * 0.58 + Math.random() * 0.5
    pts.push(r * Math.sin(a), y, r * Math.cos(a))
    let b = Math.random() ** 6
    colors.push(b * 0.8, b * 0.84, b)
  }
  dots.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  dots.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  crowd.add(
    new T.Points(
      dots,
      new T.PointsMaterial({
        map: flare,
        size: 0.114,
        transparent: true,
        depthWrite: false,
        vertexColors: true,
      }),
    ),
  )
  return ring
}
