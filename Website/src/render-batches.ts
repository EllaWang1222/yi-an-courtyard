import * as T from 'three'

/** Keep logical glTF meshes for ray hits and render compatible static geometry together. */
export function batchMeshes(scene:T.Scene, meshes:{ mesh:T.Mesh; movingTree?:string }[]) {
  const exact=new Map<string,{ mesh:T.Mesh; movingTree?:string }[]>()
  const spatial=new Map<string,{ mesh:T.Mesh; movingTree?:string }[]>()
  const treeDraws=new Map<string,T.Object3D[]>()
  const copies=new Map<T.Object3D,{mesh:T.InstancedMesh;index:number}>()

  function add<K,V>(map:Map<K,V[]>, key:K, item:V) {
    const entries=map.get(key)
    if(entries)entries.push(item)
    else map.set(key,[item])
  }
  for(const entry of meshes){
    const {mesh}=entry
    const material=mesh.material as T.Material
    const coords=mesh.matrixWorld.elements
    const key=[mesh.geometry.uuid,material.uuid,entry.movingTree??'',Math.floor(coords[12]/10),Math.floor(coords[14]/10)].join('/')
    add(exact,key,entry)
  }
  for(const group of exact.values()){
    const staticEntries=group.filter(({mesh})=>mesh.matrixWorld.determinant()>0)
    const first=staticEntries[0]?.mesh
    if(first && (staticEntries.length>=6 || staticEntries.length>=2 && first.geometry.getAttribute('position').count>=900)){
      const instance=new T.InstancedMesh(first.geometry,first.material,staticEntries.length)
      staticEntries.forEach(({mesh},index)=>{
        instance.setMatrixAt(index,mesh.matrixWorld)
        mesh.visible=false
        copies.set(mesh,{mesh:instance,index})
      })
      instance.computeBoundingSphere()
      scene.add(instance)
      const movingTree=staticEntries[0].movingTree
      if(movingTree)add(treeDraws,movingTree,instance)
    }
    for(const entry of group){
      const {mesh,movingTree}=entry
      if(copies.has(mesh))continue
      const material=mesh.material as T.Material
      const p=mesh.matrixWorld.elements
      const key=[material.uuid,movingTree??'',Math.floor(p[12]/17),Math.floor(p[14]/17)].join('/')
      add(spatial,key,entry)
    }
  }

  for(const entries of spatial.values()){
    if(entries.length<2)continue
    const {mesh:first,movingTree}=entries[0]
    const material=first.material as T.Material
    const geometry=combine(entries.map(entry=>entry.mesh),material)
    const render=new T.Mesh(geometry,material)
    scene.add(render)
    for(const entry of entries)entry.mesh.visible=false
    if(movingTree)add(treeDraws,movingTree,render)
  }
  return { copies,treeDraws }
}

function combine(meshes:T.Mesh[],material:T.Material) {
  let vertexCount=0,indexCount=0
  const needsUV=Boolean((material as T.MeshStandardMaterial).map)
  const procedural=Boolean(material.userData.procedural_surface)
  for(const mesh of meshes){
    const geometry=mesh.geometry
    const count=geometry.getAttribute('position').count
    vertexCount+=count
    indexCount+=geometry.index?.count??count
  }
  const position=new Float32Array(vertexCount*3)
  const normal=new Float32Array(vertexCount*3)
  const coord=procedural?new Float32Array(vertexCount*3):null
  const uv=needsUV?new Float32Array(vertexCount*2):null
  const indices=vertexCount<65536?new Uint16Array(indexCount):new Uint32Array(indexCount)
  const normalMatrix=new T.Matrix3()
  const v=new T.Vector3(),n=new T.Vector3()
  let vertexOffset=0,indexOffset=0
  for(const mesh of meshes){
    const geometry=mesh.geometry
    const p=geometry.getAttribute('position')
    const nm=geometry.getAttribute('normal')
    const tex=geometry.getAttribute('uv')
    normalMatrix.getNormalMatrix(mesh.matrixWorld)
    for(let i=0;i<p.count;i++){
      const field=(i+vertexOffset)*3
      v.fromBufferAttribute(p,i)
      if(coord){ coord[field]=v.x;coord[field+1]=v.y;coord[field+2]=v.z }
      v.applyMatrix4(mesh.matrixWorld)
      position[field]=v.x
      position[field+1]=v.y
      position[field+2]=v.z
      if(nm) n.fromBufferAttribute(nm,i).applyMatrix3(normalMatrix).normalize()
      else n.set(0,1,0)
      normal[field]=n.x
      normal[field+1]=n.y
      normal[field+2]=n.z
      if(uv && tex){uv[(i+vertexOffset)*2]=tex.getX(i);uv[(i+vertexOffset)*2+1]=tex.getY(i)}
    }
    const index=geometry.index
    const count=index?.count??p.count
    const flip=mesh.matrixWorld.determinant()<0
    for(let i=0;i<count;i+=3){
      indices[indexOffset+i]=vertexOffset+(index?index.getX(i):i)
      const a=vertexOffset+(index?index.getX(i+1):i+1)
      const b=vertexOffset+(index?index.getX(i+2):i+2)
      indices[indexOffset+i+1]=flip?b:a
      indices[indexOffset+i+2]=flip?a:b
    }
    indexOffset+=count
    vertexOffset+=p.count
  }
  const result=new T.BufferGeometry()
  result.setAttribute('position',new T.BufferAttribute(position,3))
  result.setAttribute('normal',new T.BufferAttribute(normal,3))
  if(coord)result.setAttribute('yianCoord',new T.BufferAttribute(coord,3))
  if(uv)result.setAttribute('uv',new T.BufferAttribute(uv,2))
  result.setIndex(new T.BufferAttribute(indices,1))
  result.computeBoundingSphere()
  return result
}
