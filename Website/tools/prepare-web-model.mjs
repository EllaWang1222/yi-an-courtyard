import assert from 'node:assert/strict'
import { stat, writeFile } from 'node:fs/promises'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { dedup, quantize, reorder } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
})
const source = '../Exports/yi_an_courtyard.glb'
const destination = '../Exports/yi_an_courtyard_web.glb'
const document = await io.read(source)
const root = document.getRoot()
const nodes = root.listNodes()
const counts = new Map()
const samples = new Map()
for (const node of nodes) {
  const mesh = node.getMesh()
  if (!mesh) continue
  counts.set(mesh, (counts.get(mesh) ?? 0) + 1)
  samples.set(mesh, node.getExtras())
}

function indexedTriangles(mesh) {
  return mesh.listPrimitives().reduce((sum, prim)=>sum+(prim.getIndices()?.getCount() ?? 0)/3,0)
}

function budget(data, copies) {
  const id = data.asset_id ?? ''
  if (id.startsWith('ground_cover')) return [95,.12]
  if (id.startsWith('lotus')) return [640,.13]
  if (id.startsWith('willow_tree')) return [25000,.04]
  if (id.startsWith('bamboo_cluster')) return [5000,.10]
  if (id.includes('_tree_') && data.role==='part') return [230,.12]
  if (id.startsWith('chrysanthemum')) return [3600,.12]
  if (data.asset_category==='vegetation') return [7200,.11]
  if (id.startsWith('incense_burner')) return [11500,.06]
  if (data.asset_category==='instrument') return [11500,.045]
  if (id.startsWith('drum_stool')) return [2500,.045]
  if (data.asset_category==='architecture' || data.asset_category==='transport') return [copies>1?3500:16000,.028]
  return [copies>1?2000:8500,.047]
}

function compact(primitive, indices) {
  const originalFirst=indices[0]
  const [remap, count] = MeshoptSimplifier.compactMesh(indices)
  const remapped = count <= 65536 ? Uint16Array.from(indices) : indices
  assert.equal(remapped[0],remap[originalFirst])
  const buffer = primitive.getIndices().getBuffer()
  primitive.setIndices(document.createAccessor().setType('SCALAR').setArray(remapped).setBuffer(buffer))
  for (const semantic of primitive.listSemantics()) {
    const old = primitive.getAttribute(semantic)
    const stride = old.getElementSize()
    const sourceArray = old.getArray()
    const compacted = new sourceArray.constructor(stride*count)
    for(let vertex=0;vertex<remap.length;vertex++) {
      const next = remap[vertex]
      if (next!==0xffffffff)
        for(let j=0;j<stride;j++) compacted[next*stride+j]=sourceArray[vertex*stride+j]
    }
    primitive.setAttribute(semantic,document.createAccessor().setBuffer(buffer).setType(old.getType()).setNormalized(old.getNormalized()).setArray(compacted))
  }
}

let before=0, after=0
for (const [mesh, copies] of counts) {
  const triangleCount = indexedTriangles(mesh)
  before += triangleCount*copies
  const extra = samples.get(mesh)
  const [limit, error] = budget(extra,copies)
  if (triangleCount > limit) {
    for (const primitive of mesh.listPrimitives()) {
      const input = primitive.getIndices()?.getArray()
      const positions = primitive.getAttribute('POSITION')?.getArray()
      if (!(positions instanceof Float32Array) || !input || input.length<36) continue
      const target = Math.max(27, Math.round(input.length/3*limit/triangleCount)*3)
      if(input.length<=target)continue
      const indices=new Uint32Array(input)
      let [simplified] = MeshoptSimplifier.simplify(indices,positions,3,target,error,['Permissive'])
      // Thin leaves and flower petals have many independent borders.
      if (simplified.length>target*1.8 && extra.asset_category==='vegetation') {
        const [sloppy] = MeshoptSimplifier.simplifySloppy(indices,positions,3,null,target,error)
        if (sloppy.length>=27 && sloppy.length<simplified.length) simplified=sloppy
      }
      if (simplified.length>0 && simplified.length<input.length) compact(primitive,simplified)
    }
  }
  after += indexedTriangles(mesh)*copies
}
for(const accessor of root.listAccessors()) {
  if (accessor.listParents().every(parent=>parent===root)) accessor.dispose()
}
await document.transform(dedup(), quantize({pattern:/^NORMAL$/,quantizeNormal:8,cleanup:false}),
  reorder({encoder:MeshoptEncoder,target:'size'}))
document.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({
  method: EXTMeshoptCompression.EncoderMethod.FILTER,
})
await io.write(destination,document)
const verified = await io.read(destination)
const ids = scene=>scene.listNodes().map(node=>node.getExtras().asset_id).sort()
assert.deepEqual(ids(verified.getRoot()),ids(root))
const sizes = {sourceBytes:(await stat(source)).size,webBytes:(await stat(destination)).size,
  visibleTrianglesBefore:before,visibleTrianglesWeb:after,assetNodes:root.listNodes().length}
await writeFile('../Documentation/Web_Runtime_Model.json', JSON.stringify(sizes,null,2))
console.log(sizes)

