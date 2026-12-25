import { Corners, cornerMs } from './corners.ts'
import { Motion, Pointer, neutral, clamp, type Body } from './motion.ts'
import { Bout } from './boxing.ts'
import { Darts } from './darts.ts'
import { Rally } from './rally.ts'
type Screen =
  | 'corners'
  | 'check'
  | 'setup'
  | 'nickname'
  | 'calibrate'
  | 'ready'
  | 'select'
  | 'sports'
  | 'options'
  | 'play'
  | 'pause'
  | 'result'
  | 'stats'
export class Session {
  screen: Screen = 'setup'
  thai = false
  nickname = ''
  game = 0
  team = 0
  hand = -1
  boxingHand = -1
  paddle = 1
  reach = 0
  pace = 0
  difficulty = 0
  goal = 5
  free = false
  throwMode = 0
  get flatDarts() {
    return this.throwMode === 2
  }
  get squeeze() {
    return this.throwMode === 0
  }
  red = false
  tag = false
  seated = false
  kit = -1
  walking = false
  corners?: Corners
  lastPalm = -Infinity
  palmActive = false
  get physical() {
    return this.game === 2 && this.red
  }
  get pointing() {
    return (
      this.screen === 'corners' || (!!this.corners?.complete && this.navigating)
    )
  }
  get pointerSide() {
    return this.corners?.hand !== undefined && this.corners.hand >= 0
      ? this.corners.hand
      : this.paddle
  }
  get timeout() {
    return this.physical ? 30000 : 16000
  }
  get remaining() {
    return Math.max(
      0,
      Math.ceil((this.timeout - (this.last - this.lostAt)) / 1000),
    )
  }

  quickPlay = false
  sportTimer = true
  savedReach = 0
  get timedSetup() {
    return this.screen === 'calibrate' && this.game > 0 && this.sportTimer
  }
  setupSeconds(t: number) {
    return Math.max(0, Math.ceil((this.entered + cornerMs - t) / 1000))
  }

  get starting() {
    return (
      this.playing &&
      this.phase !== 'ready' &&
      (this.game > 0 ? !this.sportTimer : this.quickPlay)
    )
  }
  motion = new Motion()
  pointer = new Pointer()
  control = neutral()
  b = new Bout(0, 0)
  d = new Darts()
  r = new Rally(0, 0)
  turn = 0
  tracking = false
  seen = 0
  last = 0
  elapsed = 0
  activity = 0
  saved = false
  storageFailed = false
  private statsCache?: {
    game: number
    score: number
    sec: number
    accuracy: number
  }[]
  erase = false
  resuming = false
  resumeAt = 0
  lostAt = 0
  resting = 0
  entered = 0
  focus = ''
  progress = 0
  lastAction = 0
  missing = false
  anchor?: number[]
  previous?: Body
  get selected() {
    return this.game === 0 ? this.hand : this.paddle
  }
  get sim() {
    return [this.b, this.d, this.r][this.game]
  }
  get playing() {
    return this.screen === 'play'
  }
  get navigating() {
    return (
      !this.playing && this.screen !== 'calibrate' && this.screen !== 'corners'
    )
  }
  get showStage() {
    return ['select', 'sports', 'options', 'play', 'pause', 'result'].includes(
      this.screen,
    )
  }
  get nextMode() {
    return ['select', 'sports'].includes(this.screen) ? -1 : this.game
  }
  get stats(): {
    game: number
    score: number
    sec: number
    accuracy: number
  }[] {
    if (this.statsCache) return this.statsCache
    try {
      const rows = JSON.parse(localStorage.getItem('corner3') || '[]')
      if (!Array.isArray(rows)) throw Error('Invalid score history')
      return (this.statsCache = rows.filter(
        (row) =>
          row &&
          [0, 1, 2].includes(row.game) &&
          Number.isFinite(row.score) &&
          row.score >= 0,
      ))
    } catch {
      this.storageFailed = true
      return []
    }
  }
  get accuracy() {
    return Math.round((this.sim.landed / Math.max(1, this.sim.tries)) * 100)
  }
  get phase() {
    return this.motion.stage
  }
  go(s: Screen, t: number) {
    this.anchor =
      this.pointer.index < 0 ? undefined : [this.pointer.x, this.pointer.y]
    if (this.game === 1) this.d.cancel()
    if (s !== 'stats') this.erase = false
    this.storageFailed = false
    this.statsCache = undefined
    this.screen = s
    this.palmActive = false
    this.lastPalm = -Infinity
    this.focus = ''
    this.progress = 0
    this.entered = t
    this.resting = this.lostAt = 0
    this.control = neutral()
    this.pointer.reset()
    this.previous = undefined
    this.missing = false
  }
  calibrate(t: number) {
    this.motion = new Motion(
      this.selected,
      this.reach,
      this.seated,
      this.physical,
    )
    if ((this.game > 0 ? !this.sportTimer : this.quickPlay) && this.resuming) {
      this.resuming = false
      this.go('play', t)
      this.seen = t
    } else this.go('calibrate', t)
  }
  act(id: string, t: number) {
    if (id === 'cancel' && !this.playing) {
      if (this.screen === 'corners') this.corners = undefined
      this.go(this.resuming ? 'pause' : 'setup', t)
      return
    }
    if (!id || !this.navigating) return
    this.lastAction = t
    switch (id) {
      case 'en':
        this.thai = false
        break
      case 'th':
        this.thai = true
        break
      case 'sportTimer':
        this.sportTimer = !this.sportTimer
        break
      case 'quickPlay':
        this.sportTimer = false
        this.savedReach = 0
        this.quickPlay = true
        this.corners = undefined
        this.go('select', t)
        break
      case 'corners':
        this.sportTimer = true
        this.savedReach = 0
        this.quickPlay = false
        this.resuming = false
        this.corners = new Corners(t)
        this.go('corners', t)
        break
      case 'seated':
        this.seated = !this.seated
        break
      case 'check':
        this.go('check', t)
        break
      case 'name':
        this.go('nickname', t)
        break
      case 'delete':
        this.nickname = this.nickname.slice(0, -1)
        break
      case 'done':
        this.go('setup', t)
        break
      case 'stats':
        this.go('stats', t)
        break
      case 'clear':
        if (this.erase) {
          try {
            localStorage.removeItem('corner3')
            this.statsCache = []
            this.storageFailed = false
          } catch {
            this.storageFailed = true
          }
          this.erase = false
        } else this.erase = true
        break
      case 'calibrate':
        if (this.tracking) {
          this.sportTimer = true
          this.quickPlay = false
          this.corners = undefined
          this.resuming = false
          this.calibrate(t)
        }
        break
      case 'continue':
        if (this.tracking) this.go('select', t)
        break
      case 'walk':
        this.walking = !this.walking
        break
      case 'left':
        this.turn -= Math.PI / 2
        break
      case 'right':
        this.turn += Math.PI / 2
        break
      case 'choose':
        this.go('sports', t)
        break
      case 'avatar':
        this.go('select', t)
        break
      case 'options':
        this.go('options', t)
        break
      case 'practice':
        if (this.game === 2 && !this.free && this.goal === 5) this.goal = 11
        else {
          this.free = !this.free
          this.goal = 5
        }
        break
      case 'throwMode':
        this.throwMode = (this.throwMode + 1) % 3
        break
      case 'start': {
        this.b = new Bout(this.difficulty, this.pace)
        this.r = new Rally(
          this.difficulty,
          this.pace,
          this.free ? 0 : this.goal,
        )
        this.d = new Darts(
          this.flatDarts,
          this.difficulty,
          this.pace,
          this.squeeze,
        )
        this.elapsed = this.activity = 0
        this.saved = false
        this.resuming = true
        this.calibrate(t)
        break
      }
      case 'resume':
        this.resuming = true
        this.calibrate(t)
        break
      case 'end':
        this.go('result', t)
        break
      case 'save':
        if (!this.saved)
          try {
            this.storageFailed = false
            this.statsCache = undefined
            const previous = this.stats
            if (this.storageFailed) break
            localStorage.setItem(
              'corner3',
              JSON.stringify([
                ...previous,
                {
                  game: this.game,
                  score: this.sim.score,
                  sec: Math.round(this.activity),
                  accuracy: this.accuracy,
                },
              ]),
            )
            this.statsCache = undefined
            this.saved = true
          } catch {
            this.storageFailed = true
          }
        break
      case 'sports':
        this.go('sports', t)
        break
      case 'next':
        Object.assign(this, new Session())
        this.go('setup', t)
        break
      default: {
        const [key, v] = id.split(':')
        if (key === 'char' && this.nickname.length < 12) this.nickname += v
        if (key === 'team') {
          this.team = +v
          this.kit = -1
        }
        if (key === 'kit') this.kit = +v
        if (key === 'input') {
          this.tag = v === 'tag'
          this.red = v !== 'hand'
        }
        if (key === 'sport') {
          this.game = +v
          if (this.game === 0) this.hand = this.boxingHand
          this.go('options', t)
        }
        if (key === 'hand') {
          this.hand = +v
          if (this.screen === 'options' && this.game === 0)
            this.boxingHand = this.hand
          else if (this.hand >= 0) this.paddle = this.hand
        }
        if (key === 'paddle') this.paddle = +v
        if (key === 'level') this.difficulty = +v
        if (key === 'reach') this.reach = +v
        if (key === 'pace') this.pace = +v
      }
    }
  }
  movePointer(body: Body, t: number) {
    const palmPoint = body.palmPoint,
      map = this.corners,
      ptr = this.pointer
    if (
      map?.complete &&
      palmPoint &&
      palmPoint.hand === map.hand &&
      t - palmPoint.time <= 170
    ) {
      const p = map.project(palmPoint)
      if (!p) return false
      if (!this.palmActive) {
        ptr.reset()
        this.palmActive = true
      }
      const delta = Math.hypot(p.x - ptr.x, p.y - ptr.y)
      const gain = ptr.index < 0 || delta > 0.08 ? 1 : delta < 0.009 ? 0 : 0.38
      if (palmPoint.time > this.lastPalm) {
        ptr.x = clamp(ptr.x + gain * (p.x - ptr.x), 0.006, 0.994)
        ptr.y = clamp(ptr.y + gain * (p.y - ptr.y), 0.006, 0.994)
        ptr.index = map.hand
        ptr.seen = this.lastPalm = palmPoint.time
      }
      return ptr.index >= 0
    }
    if (map?.complete) return false
    return ptr.move(body, this.seated)
  }
  advanceCorners(t: number) {
    if (this.screen !== 'corners' || !this.corners) return
    this.corners.feed(undefined, t)
    if (this.corners.complete) {
      this.quickPlay = true
      this.go('select', t)
    }
  }
  sample(body: Body | null, t: number, hit: (x: number, y: number) => string) {
    if (t < this.entered || t < this.last) return
    this.last = t
    const fresh = body && body.hands.some((h) => h.score > 0.48)
    this.tracking = !!fresh
    if (this.screen === 'corners' && this.corners) {
      const palmPoint = body?.palmPoint
      this.corners.feed(
        palmPoint?.hand === this.pointerSide ? palmPoint : undefined,
        t,
      )
      this.advanceCorners(t)
      return
    }
    if (this.navigating) {
      if (
        !body ||
        !fresh ||
        t - this.entered < 550 ||
        !this.movePointer(body, t)
      ) {
        if (t - this.entered >= 550) this.anchor = undefined
        this.pointer.hold(t)
        this.focus = ''
        this.progress = 0
        return
      }
      if (this.anchor) {
        if (
          Math.hypot(
            this.pointer.x - this.anchor[0],
            this.pointer.y - this.anchor[1],
          ) < 0.075
        )
          return
        this.anchor = undefined
      }
      const id = hit(this.pointer.x, this.pointer.y)
      // Cycling through a value must require leaving the same physical button.
      const key = id.split(':')[0]
      const dwellKey = key === 'pace' || key === 'reach' ? key : id
      this.focus = id
      this.progress = this.pointer.dwell(dwellKey, t)
      if (this.progress >= 1) this.act(id, t)
      return
    }
    if (this.screen === 'calibrate' && t - this.entered > 60000) {
      this.act('cancel', t)
      return
    }
    if (this.timedSetup) {
      const visible =
        this.motion.valid(body) && (!this.physical || !!body.center)
      this.missing = !visible
      if (!visible) {
        if (!this.lostAt) this.lostAt = t
        if (t - this.lostAt > this.timeout) this.act('cancel', t)
        return
      }
      this.lostAt = 0
      if (this.setupSeconds(t) > 0) return
      // Sample once at the deadline. Moving and off-center hands are valid.
      // Keep the existing range map, only the sport's neutral origin changes.
      this.motion.base = {
        ...body,
        hands: body.hands.map((h) => ({ ...h })),
        center: body.center?.slice(),
      }
      this.motion.useDefaultReach(t)
      if (this.savedReach) this.motion.max = this.savedReach
      this.go('play', t)
      this.resuming = false
      this.seen = t
      if (this.game === 2) this.r.reanchor(this.control)
      return
    }
    if (this.starting) {
      // Ignore the menu-selection gesture. Establish a neutral origin in
      // the live scene, with a default reach and no guided movements.
      if (t - this.entered < 350) return
      if (!this.motion.valid(body) || (this.physical && !body.center)) {
        this.motion.base = undefined
        this.motion.start = 0
        return
      }
      this.motion.sample(body)
      if (
        this.motion.base &&
        this.motion.count >= 3 &&
        t - this.motion.start >= 110
      ) {
        this.motion.useDefaultReach(t)
        if (this.game > 0 && this.savedReach) this.motion.max = this.savedReach
        this.seen = t
        if (this.game === 2) this.r.reanchor(this.control)
      }
      return
    }
    if (!this.motion.valid(body)) {
      if (this.game === 1) this.d.cancel()
      this.motion.resetStroke()
      this.control.strike = undefined
      this.previous = undefined
      this.missing = true
      if (!this.lostAt) this.lostAt = t
      if (this.playing && t - this.lostAt > 1300) this.go('pause', t)
      if (this.screen === 'calibrate' && t - this.lostAt > this.timeout)
        this.go(this.resuming ? 'pause' : 'setup', t)
      return
    }
    const recovered = this.missing
    if (
      this.lostAt &&
      (this.phase === 'guard' || t - this.lostAt > 1500) &&
      this.screen === 'calibrate'
    )
      this.motion = new Motion(
        this.selected,
        this.reach,
        this.seated,
        this.physical,
      )
    this.missing = false
    this.lostAt = 0
    const c = this.motion.sample(body)
    if (this.screen === 'calibrate') {
      if (c.lowered) {
        if (!this.resting) this.resting = t
        if (t - this.resting > 1500) {
          this.act('cancel', t)
          return
        }
      } else this.resting = 0
      if (this.phase === 'ready') {
        if (!this.resuming) this.savedReach = this.motion.max
        this.go(this.resuming ? 'play' : 'ready', t)
        this.resuming = false
        this.seen = t
      }
      return
    }
    if (c.lowered) {
      if (this.game === 1) this.d.cancel()
      if (!this.resting) this.resting = t
      if (t - this.resting > 950) {
        this.go('pause', t)
        return
      }
    } else this.resting = 0
    const prev = this.previous
    if (
      prev &&
      t - this.seen < 450 &&
      this.motion.indices.some(
        (i) =>
          Math.hypot(
            body.hands[i].x - prev.hands[i].x,
            body.hands[i].y - prev.hands[i].y,
          ) > 0.025,
      )
    )
      this.activity += (t - this.seen) / 1000
    this.seen = t
    this.previous = body
    if (this.game > 0) {
      const p = body.hands[this.paddle],
        o = this.motion.base!.hands[this.paddle]
      const range = [1, 1.25, 1.5][this.reach]
      const scale =
        clamp(this.motion.max * 1.24, this.seated ? 0.15 : 0.19, 0.54) * range
      if (this.game === 2 && body.grip) {
        const depth = clamp(
          (p.z - o.z) / clamp(this.motion.max * 0.55, 0.095, 0.235),
        )
        c.grip = {
          ...body.grip,
          depth: this.red ? body.grip.depth : depth,
        }
      }
      // When the hand worker first becomes ready after guard capture, use
      // the same palm-to-wrist offset on both samples to avoid a target jump.
      if (body.center && !this.motion.base!.center && !this.physical) {
        this.motion.base!.center = [
          o.x + body.center[0] - p.x,
          o.y + body.center[1] - p.y,
        ]
      }
      const center = this.motion.base!.center
      c.aim =
        body.center && center
          ? body.center.map((n, i) => clamp((n - center[i]) / scale))
          : [clamp((p.x - o.x) / scale), clamp((p.y - o.y) / scale)]
      if (this.corners?.complete) {
        c.aim =
          this.corners.aim(
            (body.center && center ? body.center[0] - center[0] : p.x - o.x) /
              range,
            (body.center && center ? body.center[1] - center[1] : p.y - o.y) /
              range,
            this.motion.base!.width,
          ) ?? c.aim
      }
      if (this.game === 2 && (recovered || !prev || this.resting))
        this.r.reanchor(c)
    }
    if (this.game === 1 && !c.lowered)
      this.d.sample(body, this.motion.base!, c, this.paddle, this.motion.max)
    // Consume camera events before the next animation frame so two samples
    // between draws cannot overwrite each other's strikes.
    if (
      this.game === 0 &&
      c.strike &&
      !c.lowered &&
      (this.free || this.b.tries < 12)
    ) {
      this.b.punch(c.strike)
    }
    c.strike = undefined
    this.control = c
  }
  tick(dt: number, t: number) {
    if (!this.playing) return
    if (this.starting) {
      if (t - this.entered > this.timeout) this.go('pause', t)
      return
    }
    if (t - this.seen > 1550) {
      this.go('pause', t)
      return
    }
    if (t - this.seen > 265 && !this.missing) {
      this.missing = true
      this.previous = undefined
      this.motion.resetStroke()
      this.control.strike = undefined
      this.d.cancel()
    }
    if (this.missing || this.resting) return
    this.elapsed += dt
    this.sim.update(dt, this.control)
    this.control.strike = undefined
    if (
      !this.free &&
      (this.game === 2 ? this.r.over : this.sim.tries >= 12) &&
      (this.game === 0
        ? !this.b.player
        : this.game === 1
          ? !this.d.target
          : true)
    )
      this.go('result', t)
  }
}
