import { palmCenter, shape, PalmFilter, type Palm } from './hand.ts'
import { matchPalm, type Reading } from './grip.ts'
import type { Sample } from './motion.ts'

// Pair detections by the capture timestamp, never by which worker replied first.
export class PalmCamera {
  worker?: Worker
  ready = false
  busy = false
  failed = false
  reading?: Reading
  palmPoint?: Palm
  filter = new PalmFilter()
  offset = { x: 0, y: 0 }
  clear() {
    this.reading = this.palmPoint = undefined
    this.filter = new PalmFilter()
    this.poses.clear()
    this.palms.clear()
  }
  poses = new Map<number, { sample: Sample; side: number; span: number }>()
  palms = new Map<number, Sample>()
  enable(active: boolean) {
    if (!active) {
      this.worker?.terminate()
      this.worker = undefined
      this.ready = this.busy = this.failed = false
      this.clear()
    } else if (!this.worker && !this.failed) {
      const w = (this.worker = new Worker('/palm.js'))
      w.onerror = () => {
        if (this.worker === w) this.failed = true
      }
      w.onmessage = ({ data }) => {
        if (this.worker !== w) return
        if (data.error) {
          this.failed = true
          return
        }
        if (data.loaded) {
          this.ready = true
          return
        }
        this.busy = false
        this.prune(data.time)
        this.palms.set(data.time, data)
        this.match(data.time)
      }
    }
  }
  send(canvas: HTMLCanvasElement, time: number) {
    const w = this.worker
    if (!w || !this.ready || this.busy || this.failed) return
    this.busy = true
    createImageBitmap(canvas)
      .then((frame) => {
        if (w !== this.worker) {
          frame.close()
          return
        }
        w.postMessage({ frame, time }, [frame])
      })
      .catch(() => {
        if (w === this.worker) this.failed = true
      })
  }
  pose(sample: Sample, side: number, span: number) {
    this.poses.set(sample.time, { sample, side, span })
    this.match(sample.time)
    this.prune(sample.time)
  }
  // Also prune on palm arrival when no person enters the pose pipeline.
  prune(now: number) {
    for (const cache of [this.palms, this.poses])
      for (const time of cache.keys()) if (now - time > 360) cache.delete(time)
  }
  match(time: number) {
    const p = this.poses.get(time),
      h = this.palms.get(time)
    if (!p || !h) return
    const matched = matchPalm(h, p.sample.people[0], p.side, p.span)
    if (matched && (!this.reading || time > this.reading.time)) {
      this.reading = matched
      const center = palmCenter(h.people[matched.index])
      const wrist = p.sample.people[0][15 + p.side]
      this.palmPoint =
        center.x > 0 && center.x < 1 && center.y > 0 && center.y < 1
          ? this.filter.read(
              {
                ...center,
                time,
                hand: p.side,
                shape: shape(h.world[matched.index]),
              },
              p.span,
            )
          : undefined
      if (this.palmPoint)
        this.offset = {
          x: (this.palmPoint.x - (1 - wrist.x)) / 0.75 / p.span,
          y: (wrist.y - this.palmPoint.y) / p.span,
        }
    } else if (time >= (this.palmPoint?.time ?? 0)) {
      this.palmPoint = undefined
    }
    this.palms.delete(time)
    this.poses.delete(time)
  }
}
