import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const quat = () => new T.Quaternion()
type Rig = Record<string, T.Bone>
export const kits = ['#ed3751', '#28d6ad', '#986dfb']
export const teams = [
  {
    name: 'เพลิง',
    color: '#ff462c',
    tone: [1, 0.91, 0.88],
    height: 1,
    width: 1,
  },
  {
    name: 'พายุ',
    color: '#35baff',
    tone: [0.55, 0.41, 0.38],
    height: 1.03,
    width: 0.97,
  },
  {
    name: 'สายฟ้า',
    color: '#ffbe32',
    tone: [1.18, 1.13, 1.07],
    height: 0.98,
    width: 1.06,
  },
]
export interface Pose {
  hook: number
  punch: number[]
  cover?: number[]
  guard: number
  recoil: number
  lean: number
  step: number
  crouch: number
  body: number
}
export function idle(): Pose {
  return {
    hook: 0,
    punch: [0, 0],
    guard: 0.42,
    recoil: 0,
    lean: 0,
    step: 0,
    crouch: 0,
    body: 0,
  }
}
const location = (o: T.Object3D) => o.getWorldPosition(v())
function aim(bone: T.Bone, origin: T.Vector3, target: T.Vector3) {
  const world = bone.getWorldQuaternion(quat())
  const rotate = quat().setFromUnitVectors(
    v(0, 1, 0).applyQuaternion(world),
    target.clone().sub(origin).normalize(),
  )
  const parent = bone.parent!.getWorldQuaternion(quat())
  bone.quaternion.copy(parent.invert().multiply(rotate).multiply(world))
}
// Two-link inverse kinematics. Project the pole onto the plane through the elbow.
function solve(
  a: T.Bone,
  b: T.Bone,
  c: T.Bone,
  target: T.Vector3,
  pole: T.Vector3,
) {
  const root = location(a),
    l1 = location(b).distanceTo(root),
    l2 = location(c).distanceTo(location(b))
  const axis = target.clone().sub(root),
    d = T.MathUtils.clamp(
      axis.length(),
      Math.abs(l1 - l2) + 0.001,
      l1 + l2 - 0.0005,
    )
  axis.normalize()
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
  const radius = Math.sqrt(Math.max(0, l1 * l1 - along * along))
  const elbow = root
    .clone()
    .addScaledVector(axis, along)
    .addScaledVector(
      pole.addScaledVector(axis, -pole.dot(axis)).normalize(),
      radius,
    )
  aim(a, root, elbow)
  aim(b, location(b), root.clone().addScaledVector(axis, d))
}
export class Fighter {
  root = new T.Group()
  rig: Rig = {}
  rest = new Map<T.Bone, T.Quaternion>()
  uniforms = { kit: { value: new T.Color() }, tone: { value: new T.Vector3() } }
  suit = -1
  private walk?: T.AnimationMixer
  private hipsRest = new T.Vector3()
  // Keep the original skinned walk clip available for the kit preview.
  // Ignore scale tracks so the fitted glove attachments keep their size.
  loadWalk(clip: T.AnimationClip) {
    const walk = clip.clone()
    walk.tracks = walk.tracks.filter(
      (track) =>
        track.name.endsWith('.quaternion') || track.name === 'Hips.position',
    )
    this.hipsRest.copy(this.rig.Hips.position)
    this.walk = new T.AnimationMixer(this.root)
    this.walk.clipAction(walk).play()
  }
  previewWalk(t: number) {
    this.walk?.setTime(t * 0.82)
  }
  constructor(model: T.Group, glove?: T.Group) {
    const body = clone(model)
    this.root.add(body)
    body.traverse((obj) => {
      if (obj instanceof T.Bone) {
        this.rig[obj.name] = obj
        this.rest.set(obj, obj.quaternion.clone())
      }
      if (obj instanceof T.SkinnedMesh) {
        obj.frustumCulled = false
        obj.castShadow = true
        this.dye(obj, false, !glove)
      }
    })
    for (const [i, name] of ['Left', 'Right'].entries()) {
      if (!glove) {
        this.rig[name + 'Hand'].scale.setScalar(0.81)
        continue
      }
      const mitt = glove.clone()
      mitt.traverse((o) => {
        if (o instanceof T.Mesh) this.dye(o, true)
      })
      mitt.scale.set(i === 0 ? 15 : -15, 15, 15)
      mitt.position.y = 6
      mitt.rotation.y = i === 0 ? 2.7 : -2.7
      this.rig[name + 'Hand'].scale.setScalar(0.31)
      mitt.scale.multiplyScalar(1 / 0.31)
      mitt.position.y = 6 / 0.31
      this.rig[name + 'Hand'].add(mitt)
    }
    this.team(0)
  }
  private dye(obj: T.Mesh, glove: boolean, shirt = false) {
    const mat = (obj.material = (
      obj.material as T.MeshStandardMaterial
    ).clone())
    mat.side = T.FrontSide
    mat.metalness = 0.13
    mat.roughness = glove ? 0.69 : 0.9
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms)
      shader.vertexShader =
        'varying vec3 restPoint; varying float restHeight;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n restPoint=position;restHeight=position.y;',
        )
      shader.fragmentShader =
        'varying vec3 restPoint; varying float restHeight; uniform vec3 kit; uniform vec3 tone;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
     #include <map_fragment>
     vec3 col=diffuseColor.rgb;
     float mask=${glove ? 'smoothstep(0.006,0.05,col.r-col.g)' : 'smoothstep(0.66,0.87,(col.r-col.g)/(col.r+0.007))*smoothstep(0.60,0.86,(col.r-col.b)/(col.r+0.007))'};
     if(restHeight>1.38) mask=0.; diffuseColor.rgb=mix(col*${glove ? 'vec3(1.)' : 'tone'},kit*(col.r*1.3+.025),mask);
     ${
       shirt
         ? `
      float across=abs(restPoint.x);
      float neckLine=1.485+min(.08,across*.81);
      if(restHeight>1.006&&restHeight<neckLine&&across<.31&&restHeight>1.+max(0.,(across-.165)*1.85)){
        float stripe=restHeight-abs(restPoint.x)*.44;
        vec3 jersey=mix(kit*.58,vec3(.009,.026,.065),smoothstep(1.24,1.255,stripe));
        if(abs(stripe-1.265)<.012||neckLine-restHeight<.012)jersey=vec3(.87);
        diffuseColor.rgb=jersey*(.86+.1*sin(restHeight*425.));
      }
     `
         : ''
     }
    `,
        )
    }
    mat.customProgramCacheKey = () =>
      glove ? 'mitten' : shirt ? 'jersey' : 'kit'
  }
  team(id: number) {
    if (id === this.suit) return
    this.suit = id
    const t = teams[id]
    this.uniforms.kit.value.set(t.color)
    this.uniforms.tone.value.fromArray(t.tone)
    this.root.scale.set(t.width, t.height, t.width)
  }
  animate(t: number, p: Pose) {
    for (const [bone, q] of this.rest) bone.quaternion.copy(q)
    const r = this.rig,
      root = this.root,
      bob = Math.sin(t * 3.7),
      twist = p.punch[1] - p.punch[0]
    const bend = 0.065 + 0.012 * bob + 0.042 * p.crouch
    if (this.walk) r.Hips.position.copy(this.hipsRest)
    r.Hips.position.y = 100.7 - bend * 100
    r.Hips.rotation.y = -0.17 + 0.18 * twist
    const rotate = (name: string, x: number, y: number, z: number) =>
      r[name].quaternion.multiply(quat().setFromEuler(new T.Euler(x, y, z)))
    rotate('Spine02', 0.055 + p.body * 0.13, 0, -p.lean * 0.27)
    rotate(
      'Spine01',
      0.086 - p.recoil * 0.26 + 0.045 * Math.abs(twist),
      -0.14 + twist * 0.58,
      -p.lean * 0.19,
    )
    rotate('Spine', 0.02, -0.08 + twist * 0.16, 0)
    rotate('neck', 0.06, 0.1, -0.06 * p.lean)
    rotate('Head', 0.045 - p.recoil * 0.29, 0.27 - twist * 0.5, 0.09 * p.lean)
    root.updateMatrixWorld(true)
    const world = (x: number, y: number, z: number) =>
      root.localToWorld(v(x, y, z))
    const dir = (x: number, y: number, z: number) =>
      v(x, y, z).applyQuaternion(root.quaternion)
    for (const [i, name] of ['Left', 'Right'].entries()) {
      const s = i === 0 ? 1 : -1,
        a = p.punch[i],
        g = p.cover?.[i] ?? p.guard
      const stride = Math.sin(t * 9) * s * p.step
      solve(
        r[name + 'UpLeg'],
        r[name + 'Leg'],
        r[name + 'Foot'],
        world(
          0.216 * s,
          0.132 + Math.max(stride, 0) * 0.074,
          0.187 * s + 0.1 * stride,
        ),
        dir(s * 0.29, 0, 1),
      )
      const foot = r[name + 'Foot']
      foot.quaternion.copy(
        foot
          .parent!.getWorldQuaternion(quat())
          .invert()
          .multiply(root.quaternion)
          .multiply(quat().setFromEuler(new T.Euler(2.36, s * 0.11, 0, 'YXZ'))),
      )
      const head = root.worldToLocal(location(r.Head))
      const x =
        T.MathUtils.lerp(head.x + 0.165 * s, 0.036 * s, a) +
        p.hook * 0.16 * s * Math.sin(a * Math.PI)
      const y = T.MathUtils.lerp(
        head.y - 0.18 + 0.188 * g + 0.012 * bob,
        1.535 - 0.26 * p.body,
        a,
      )
      const z = T.MathUtils.lerp(
        head.z + 0.268 + s * 0.055 - 0.035 * g,
        0.83,
        a,
      )
      solve(
        r[name + 'Arm'],
        r[name + 'ForeArm'],
        r[name + 'Hand'],
        world(x, y, z),
        dir(s * (0.37 + p.hook * 2.7 * a), -1 + p.hook * a * 0.78, -0.19),
      )
      const wrist = r[name + 'Hand']
      wrist.quaternion.copy(
        wrist
          .parent!.getWorldQuaternion(quat())
          .invert()
          .multiply(root.quaternion)
          .multiply(
            quat().setFromEuler(
              new T.Euler(0.41 + 1.04 * a, -s * 0.24, 0.17 * s, 'YXZ'),
            ),
          ),
      )
    }
  }

  rally(
    t: number,
    hand: T.Vector3,
    rootX: number,
    step: number,
    stroke: number,
    targetX: number,
  ) {
    const r = this.rig
    const low = T.MathUtils.clamp((1.03 - hand.y) * 4.3, 0, 1)
    this.root.position.set(rootX, 0, -1.746 + low * 0.05)
    this.root.rotation.y = 0.085 + 0.16 * stroke
    this.animate(t, {
      ...idle(),
      body: 0.86,
      step: Math.min(1, step),
      crouch: 1.35 + low * 2.15,
      lean: -0.09,
      punch: [0, 0.42 * stroke],
    })
    r.Head.rotateY(T.MathUtils.clamp((targetX - rootX) * 0.42, -0.35, 0.35))
    solve(
      r.LeftArm,
      r.LeftForeArm,
      r.LeftHand,
      v(rootX + 0.33, 1.13 + 0.05 * stroke, -1.48),
      v(0.4, -1, 0),
    )
    solve(r.RightArm, r.RightForeArm, r.RightHand, hand, v(-0.55, -1, -0.25))
    for (const [i, name] of ['Left', 'Right'].entries()) {
      const b = r[name + 'Hand']
      b.quaternion.copy(
        b
          .parent!.getWorldQuaternion(quat())
          .invert()
          .multiply(
            quat().setFromEuler(new T.Euler(1.7, i ? -0.51 : 0.35, 0.28)),
          ),
      )
    }
    return location(r.RightHand)
  }
}
