self.exports = {}
importScripts('hands/vision.js')
;(async () => {
  const { FilesetResolver, PoseLandmarker } = self.exports
  const base = new URL('hands/', location.href).href
  const engine = await PoseLandmarker.createFromOptions(
    await FilesetResolver.forVisionTasks(base + 'wasm'),
    {
      baseOptions: { modelAssetPath: base + 'pose.task', delegate: 'CPU' },
      runningMode: 'VIDEO',
      numPoses: 2,
      minPoseDetectionConfidence: 0.58,
      minPosePresenceConfidence: 0.50,
      minTrackingConfidence: 0.46,
    },
  )
  self.onmessage = ({ data: { frame, time } }) => {
    try {
      const r = engine.detectForVideo(frame, time)
      postMessage({ time, people: r.landmarks, world: r.worldLandmarks })
    } catch (e) {
      postMessage({ error: String(e) })
    } finally {
      frame.close()
    }
  }
  postMessage({ loaded: true })
})().catch((e) => postMessage({ error: String(e) }))
