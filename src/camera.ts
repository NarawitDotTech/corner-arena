import { PalmCamera } from './palm-camera.ts'
import { GripFilter } from './grip.ts'
import { Face } from './face.ts'
import { Stabilizer } from './stability.ts'
import { measure, type Body, type Sample } from './motion.ts'
export class Capture {
  palm = new PalmCamera()
  grip = new GripFilter()
  face = new Face()
  table = false
  calibrating = false
  mode = ''
  tag = false
  pointing = false
  centerOffset = { x: 0, y: 0 }
  offsetValid = false
  configure(
    table: boolean,
    red: boolean,
    side: number,
    calibrating: boolean,
    tag = false,
    pointing = false,
  ) {
    red = table && red && side >= 0
    this.tag = tag
    this.pointing = pointing
    const mode = [table, red, side, tag, pointing].join('-')
    if (this.mode !== mode || (calibrating && !this.calibrating)) {
      // Preserve the calibrated orientation and apparent size across the ready screen.
      if (calibrating) {
        this.face = new Face()
        this.grip = new GripFilter()
      }
      this.palm.clear()
      this.stable.reset()
      this.offsetValid = false
      this.mode = mode
    }
    this.table = table
    this.red = red
    this.hand = side
    this.calibrating = calibrating
    this.palm.enable((pointing || table) && !red)
  }
  stable = new Stabilizer()
  mirror = document.createElement('canvas')
  snapshot = document.createElement('canvas')
  lastPoseAt = -Infinity
  video = document.createElement('video')
  worker?: Worker
  stream?: MediaStream
  generation = 0
  busy = false
  ready = false
  lastVideo = -1
  lastGood = 0
  lastFrame = 0
  sent = 0
  delay = 0
  fps = 0
  status = 'Starting camera'
  issue = ''
  score = 0
  hand = -1
  red = false
  testing = false
  ctx: CanvasRenderingContext2D
  constructor(
    public preview: HTMLCanvasElement,
    public onSample: (b: Body | null) => void,
  ) {
    this.ctx = preview.getContext('2d', { willReadFrequently: true })!
    this.mirror.width = 640
    this.mirror.height = 480
    this.snapshot.width = 640
    this.snapshot.height = 480
    this.video.muted = true
    this.video.playsInline = true
  }
  stop() {
    this.palm.enable(false)
    this.stable.reset()
    this.lastPoseAt = -Infinity
    this.lastGood = 0
    this.fps = 0
    this.generation++
    this.worker?.terminate()
    this.stream?.getTracks().forEach((t) => t.stop())
    this.video.srcObject = null
    this.worker = undefined
    this.busy = false
    this.ready = false
    this.lastVideo = -1
    this.score = 0
  }
  fail(s: string) {
    this.stop()
    this.status = 'Camera unavailable'
    this.issue = s
    this.onSample(null)
  }
  async open() {
    this.stop()
    const id = this.generation
    this.issue = ''
    this.status = 'Allow camera access'
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
      return this.fail(
        'Start the local launcher and use localhost in Chrome or Edge.',
      )
    try {
      const src = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
          facingMode: 'user',
        },
      })
      if (this.generation !== id) {
        src.getTracks().forEach((t) => t.stop())
        return
      }
      const track = src.getVideoTracks()[0]
      track.onended = () => {
        if (id === this.generation)
          this.fail('Camera disconnected. Reconnect it and reload.')
      }
      this.stream = src
      this.video.srcObject = src
      this.status = 'Starting video'
      await Promise.race([
        this.video.play(),
        new Promise((_, reject) =>
          setTimeout(
            () =>
              reject(
                Error('No video after 10 s. Check the camera privacy shutter.'),
              ),
            10000,
          ),
        ),
      ])
    } catch (e) {
      if (id !== this.generation) return
      const err = e as Error
      const why: Record<string, string> = {
        NotAllowedError:
          'Camera blocked. Allow camera access in browser and system settings, then reload.',
        NotFoundError: 'No camera found. Connect a webcam and reload.',
        NotReadableError:
          'Camera busy or unavailable. Close other camera apps and reload.',
      }
      return this.fail(why[err.name] ?? err.message)
    }
    if (id !== this.generation) return
    this.lastFrame = performance.now()
    this.status = 'Loading body tracker'
    const w = (this.worker = new Worker('/tracking.js'))
    w.onerror = (e) => {
      if (id === this.generation)
        this.fail('Tracker startup failed: ' + e.message)
    }
    w.onmessage = ({ data }) => {
      if (id !== this.generation) return
      if (data.error) return this.fail('Local pose model failed: ' + data.error)
      if (data.loaded) {
        this.ready = true
        this.status = 'Looking for shoulders'
        return
      }
      this.busy = false
      this.ingest(data)
      // If a new camera frame arrived during inference, take the latest one
      // immediately. Never build a queue of stale bitmaps.
      if (
        this.lastFrame > data.time &&
        this.video.readyState >= 2 &&
        performance.now() - this.lastFrame < 90 &&
        !document.hidden
      )
        this.send(w, this.lastFrame, id)
    }
    setTimeout(() => {
      if (id === this.generation && !this.ready)
        this.fail('Tracker timed out. Check the hands folder and reload.')
    }, 25000)
    const watch = () => {
      if (id !== this.generation) return
      const now = performance.now()
      if (document.hidden) {
        this.lastFrame = now
        this.sent = now
      }
      if (now - this.lastFrame > 7000)
        return this.fail('No new frames. Check camera power and reload.')
      if (this.busy && now - this.sent > 7000)
        return this.fail('Tracker stopped responding. Reload to restart.')
      setTimeout(watch, 500)
    }
    watch()
    // Never queue inference behind a slow frame, or process the same presented frame twice.
    const loop = (_: number, meta?: VideoFrameCallbackMetadata) => {
      if (id !== this.generation) return
      const stamp = meta?.mediaTime ?? this.video.currentTime
      if (
        !document.hidden &&
        this.video.readyState >= 2 &&
        stamp !== this.lastVideo
      ) {
        this.lastVideo = stamp
        this.lastFrame = performance.now()
        if (!this.ready) this.previewFrame()
        else if (!this.busy) this.send(w, this.lastFrame, id)
      }
      if (typeof this.video.requestVideoFrameCallback === 'function')
        this.video.requestVideoFrameCallback(loop)
      else requestAnimationFrame(loop)
    }
    if (typeof this.video.requestVideoFrameCallback === 'function')
      this.video.requestVideoFrameCallback(loop)
    else requestAnimationFrame(loop)
  }
  previewFrame(source: CanvasImageSource = this.video) {
    const c = this.ctx
    c.setTransform(-1, 0, 0, 1, 480, 0)
    c.drawImage(source, 0, 0, 480, 360)
    c.resetTransform()
  }
  async send(w: Worker, time: number, id: number) {
    this.busy = true
    this.sent = time
    try {
      const frame = await createImageBitmap(this.video, {
        resizeWidth: 640,
        resizeHeight: 480,
        resizeQuality: 'low',
      })
      if (id !== this.generation) {
        frame.close()
        return
      }
      this.snapshot.getContext('2d')!.drawImage(frame, 0, 0)
      w.postMessage({ frame, time }, [frame])
      this.palm.send(this.snapshot, time)
    } catch (e) {
      if (id === this.generation)
        this.fail('Video capture failed: ' + String(e))
    }
  }
  ingest(sample: Sample) {
    const now = performance.now()
    this.delay = Math.round(now - sample.time)
    this.fps =
      0.75 * this.fps + (0.25 * 1000) / Math.max(1, now - this.lastGood)
    this.lastGood = now
    this.score = 0
    if (this.delay > 260 || document.hidden) {
      this.palm.clear()
      this.status = 'Tracking too slow'
      this.previewFrame(this.snapshot)
      this.onSample(null)
      return
    }
    const raw = measure(sample),
      c = this.ctx
    if (!raw) {
      this.palm.clear()
      if (sample.people.length > 1 || now - this.lastPoseAt > 145)
        this.previewFrame(this.snapshot)
      if (sample.people.length > 1) this.stable.reset()
      this.status =
        sample.people.length > 1
          ? 'One player only'
          : 'Center your head and shoulders'
      this.onSample(null)
      return
    }
    this.previewFrame(this.snapshot)
    if (this.red) {
      const i = this.hand
      const p = sample.people[0][15 + i]
      const m = this.mirror.getContext('2d', { willReadFrequently: true })!
      m.setTransform(-1, 0, 0, 1, 640, 0)
      m.drawImage(this.snapshot, 0, 0)
      const span = raw.width * 480
      const face = this.face.scan(
        m.getImageData(0, 0, 640, 480).data,
        640,
        480,
        span,
        sample.time,
        this.calibrating,
        this.tag,
        raw.hands[i].score > 0.5
          ? { x: (1 - p.x) * 640, y: p.y * 480 }
          : undefined,
      )
      if (!face) {
        this.status = this.face.diagnostic
        this.onSample(null)
        return
      }
      // The face is the control point throughout calibration AND play.
      // Wrist visibility is only a ranking hint. Never substitute its depth.
      const x = (face.x - raw.x * 640) / span
      const y = (raw.y * 480 - face.y) / span
      raw.center = [x, y]
      raw.hands[i] = { x, y, score: face.confidence, z: 0, bend: 0 }
      raw.grip = this.grip.read(face, sample.time, this.calibrating)
    } else if (this.table || this.pointing) {
      const side =
        this.hand >= 0
          ? this.hand
          : raw.hands[0].score > 0.5 &&
              (raw.hands[1].score <= 0.5 || raw.hands[0].y > raw.hands[1].y)
            ? 0
            : 1
      this.palm.pose(sample, side, raw.width)
      const palmPoint = this.palm.palmPoint
      if (
        palmPoint &&
        palmPoint.hand === side &&
        sample.time - palmPoint.time <= 165
      )
        raw.palmPoint = palmPoint
      if (this.table && this.hand >= 0)
        raw.grip = this.grip.read(
          this.palm.reading,
          sample.time,
          this.calibrating,
        )
    }
    // A visible wrist can still drive lateral aiming while the elbow is
    // obscured by the forearm. Require current, independent palm evidence.
    if (raw.palmPoint && sample.time - raw.palmPoint.time <= 90) {
      const i = raw.palmPoint.hand,
        wrist = sample.people[0][15 + i]
      if (
        (wrist.visibility ?? 0) >= 0.72 &&
        wrist.x > 0.01 &&
        wrist.x < 0.99 &&
        wrist.y > 0.01 &&
        wrist.y < 0.99
      )
        raw.hands[i].score = Math.max(0.65, raw.hands[i].score)
    }
    const filtered = this.stable.process(sample, raw)
    if (!filtered) {
      this.status = 'Center your head and shoulders'
      this.onSample(null)
      return
    }
    this.lastPoseAt = now
    const { body, points: l } = filtered
    if (this.red) {
      const selected = body.hands[this.hand]
      body.center = [selected.x, selected.y]
    }
    if (body.palmPoint && body.hands[body.palmPoint.hand].score <= 0.5)
      body.palmPoint = undefined
    if (this.table && !this.red && this.hand >= 0) {
      // Apply the palm offset measured on the matching frame to today's wrist.
      // Heading changes smoothly and the fast pose stream drives translation.
      const h = body.hands[this.hand]
      if (body.palmPoint) {
        const { x, y } = this.palm.offset
        const gain = this.offsetValid ? 0.35 : 1
        this.centerOffset.x += gain * (x - this.centerOffset.x)
        this.centerOffset.y += gain * (y - this.centerOffset.y)
        this.offsetValid = true
      }
      if (this.offsetValid)
        body.center = [h.x + this.centerOffset.x, h.y + this.centerOffset.y]
    }
    this.score =
      this.hand < 0
        ? Math.max(...body.hands.map((h) => h.score))
        : body.hands[this.hand].score
    for (let i = 0; i < 2; i++) {
      const chain =
        this.red && i === this.hand
          ? [11 + i, 13 + i]
          : [11 + i, 13 + i, 15 + i, 19 + i]
      c.lineWidth = 4
      c.strokeStyle = c.fillStyle =
        i === this.hand || this.hand === -1 ? '#5affc6' : '#ffffff88'
      c.beginPath()
      for (const k of chain) {
        const a = l[k]
        if ((a.visibility ?? 0) < 0.42) break
        c.lineTo((1 - a.x) * 480, a.y * 360)
      }
      c.stroke()
      for (const k of chain) {
        const a = l[k]
        if ((a.visibility ?? 0) < 0.42) break
        c.beginPath()
        c.arc((1 - a.x) * 480, a.y * 360, k < 15 ? 5 : 7, 0, 7)
        c.fill()
      }
    }
    if (body.center && this.hand >= 0) {
      const wrist = sample.people[0][15 + this.hand]
      const u = (body.x + body.center[0] * body.width * 0.75) * 480,
        v = (body.y - body.center[1] * body.width) * 360
      c.strokeStyle = '#ffe083'
      c.lineWidth = 2
      c.beginPath()
      if ((wrist.visibility ?? 0) > 0.5)
        c.moveTo((1 - wrist.x) * 480, wrist.y * 360)
      c.lineTo(u, v)
      c.stroke()
      c.beginPath()
      c.arc(u, v, 5, 0, 2 * Math.PI)
      c.stroke()
    }
    if (body.palmPoint && this.pointing) {
      c.beginPath()
      c.arc(body.palmPoint.x * 480, body.palmPoint.y * 360, 7, 0, 2 * Math.PI)
      c.fillStyle = '#ffe083'
      c.fill()
    }
    this.status =
      this.score <= 0.48
        ? this.red
          ? 'Hold paddle steady'
          : 'Show your wrist and elbow'
        : this.table && body.grip
          ? this.red
            ? this.face.diagnostic
            : body.grip.tracked
              ? 'Palm tracked'
              : this.palm.failed
                ? 'Palm model unavailable'
                : 'Show your palm'
          : 'Tracking'
    if (this.pointing && !body.palmPoint && !this.red && this.score > 0.5)
      this.status = this.palm.failed
        ? 'Palm model unavailable'
        : 'Show your palm'
    this.onSample(body)
  }
}
