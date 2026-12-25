// Offline mesh processing of CC0 boxer. Preserve rest pose, UV seams and skin weights.
import fs from 'node:fs'
import { MeshoptSimplifier } from 'meshoptimizer'
await MeshoptSimplifier.ready
const input = fs.readFileSync(process.argv[2])
let len = input.readUInt32LE(12),
  doc = JSON.parse(input.toString('utf8', 20, 20 + len)),
  bin = input.subarray(28 + len)
function read(n, k, Type) {
  const a = doc.accessors[n],
    v = doc.bufferViews[a.bufferView]
  return new Type(
    bin.buffer,
    bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0),
    a.count * k,
  )
}
const positions = read(0, 13, Float32Array),
  indices = read(5, 1, Uint32Array)
const [lod, error] = MeshoptSimplifier.simplify(
  indices,
  positions,
  13,
  180000,
  0.004,
)
console.log(lod.length / 3, error)
const a = doc.accessors[5],
  v = doc.bufferViews[a.bufferView]
a.count = lod.length
delete a.max
delete a.min
Buffer.from(lod.buffer, lod.byteOffset, lod.byteLength).copy(
  bin,
  v.byteOffset + (a.byteOffset || 0),
)
const j = JSON.stringify(doc),
  json = Buffer.from(j.padEnd(j.length + ((4 - (j.length % 4)) % 4)))
const out = Buffer.concat([
  input.subarray(0, 20),
  json,
  input.subarray(20 + len, 28 + len),
  bin,
])
out.writeUInt32LE(out.length, 8)
out.writeUInt32LE(json.length, 12)
fs.writeFileSync('public/models/boxer.glb', out)
