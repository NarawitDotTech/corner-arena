// Active in darts and bare-hand table tennis. Never wait for palm inference to update wrist position.
self.exports = {}
importScripts('hands/vision.js')
;(async () => {
  const { FilesetResolver, HandLandmarker } = self.exports
  const base = new URL('hands/', location.href).href
  const hands = await HandLandmarker.createFromOptions(
    await FilesetResolver.forVisionTasks(base + 'wasm'),
    {
      baseOptions: { modelAssetPath: base + 'hands.task', delegate: 'CPU' },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.58,
      minHandPresenceConfidence: 0.50,
      minTrackingConfidence: 0.45,
    },
  )
  self.onmessage = ({ data: { frame, time } }) => {
    try {
      const r = hands.detectForVideo(frame, time)
      postMessage({ time, people: r.landmarks, world: r.worldLandmarks })
    } catch (e) {
      postMessage({ error: String(e) })
    } finally {
      frame.close()
    }
  }
  postMessage({ loaded: true })
})().catch((e) => postMessage({ error: String(e) }))
