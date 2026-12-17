import * as T from 'three'

// Work on private copies of the HD primitives before instancing and ray picking.
// All tolerances and elevations below are in world metres.
type Piece={vertices:T.Vector3[],bounds:T.Box3}
function edit(mesh:T.Mesh,stride:number,fix:(piece:Piece)=>void,readOnly=false){
  const geo=readOnly?mesh.geometry:mesh.geometry.clone(),pos=geo.getAttribute('position')
  if(!Number.isInteger(stride)||pos.count%stride)return
  const inverse=mesh.matrixWorld.clone().invert()
  for(let start=0;start<pos.count;start+=stride){
    const vertices=Array.from({length:stride},(_,i)=>new T.Vector3().fromBufferAttribute(pos,start+i).applyMatrix4(mesh.matrixWorld))
    fix({vertices,bounds:new T.Box3().setFromPoints(vertices)})
    if(readOnly)continue
    vertices.forEach((v,i)=>{
      v.applyMatrix4(inverse)
      pos.setXYZ(start+i,v.x,v.y,v.z)
    })
  }
  if(readOnly)return
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
  mesh.geometry=geo
}

export function alignMasonry(root:T.Object3D){
  const stairs=new Map<string,Piece[]>()
  const walls=new Map<string,T.Mesh[]>()
  root.traverse(node=>{
    if(!(node instanceof T.Mesh))return
    const id:string=node.userData.asset_id??node.parent?.userData.asset_id??''
    const wall=id.match(/^garden_wall_(\d+)/)
    if(wall){
      if(!walls.has(wall[1]))walls.set(wall[1],[])
      walls.get(wall[1])!.push(node)
    }
    if(!/_steps_01$/.test(id))return
    // Each bevelled step was a solid box extending to the ground. Trim the
    // hidden portion at the tread below, preserving all exposed bevels.
    if(!stairs.has(id))stairs.set(id,[])
    const pieces=stairs.get(id)!
    edit(node,216,piece=>pieces.push(piece),true)
  })
  root.traverse(node=>{
    if(!(node instanceof T.Mesh))return
    const id=node.userData.asset_id??node.parent?.userData.asset_id
    const pieces=stairs.get(id)
    if(!pieces)return
    edit(node,216,({vertices,bounds})=>{
      const top=bounds.max.y
      const prev=Math.max(...pieces.map(p=>p.bounds.max.y).filter(y=>y<top-.03))
      if(!Number.isFinite(prev))return
      for(const v of vertices)if(v.y<bounds.min.y+.02)v.y+=prev-bounds.min.y-.004
    })
  })
  const adjacent=walls.get('12')
  const stone=adjacent?.find(m=>(m.material as T.Material).name.startsWith('Stone'))
  const shale=adjacent?.find(m=>(m.material as T.Material).name.startsWith('Shale'))
  for(const [key,meshes] of walls){
    const n=Number(key)
    const along=[4,5,6,10,11].includes(n)?'z':'x'
    const outer=[1,2,3,5,6,12,13].includes(n)
    const top=outer?2.2:n===11?1.7:1.4
    const floor=n===11 ? .25 : -.07
    const body=meshes.find(m=>(m.material as T.Material).name.startsWith('Limewash'))
    if(!body)continue
    // Some outer spans have only a shallow, single-course base. Use the
    // wall's own footprint and the same two profiles as the adjoining wall.
    if(stone && shale && !meshes.some(m=>(m.material as T.Material).name.startsWith('Stone'))){
      const base=meshes.find(m=>(m.material as T.Material).name.startsWith('Shale'))
      if(base){
        const across=along==='x'?'z':'x'
        for(const course of [shale,stone]){
          const strip=body.clone(false)
          strip.material=course.material
          strip.userData={...base.userData}
          edit(strip,24,({vertices,bounds})=>{
            for(const v of vertices){
              v[across]+=(v[across]===bounds.min[across]?-1:1)*(course===shale ? .06:.0125)
              v.y=v.y===bounds.min.y?0:course===shale ? .19:.11
            }
          })
          body.parent!.add(strip)
          meshes.push(strip)
        }
        base.removeFromParent()
        meshes.splice(meshes.indexOf(base),1)
      }
    }
    const count=body.geometry.getAttribute('position').count/24
    for(const mesh of meshes){
      const name=(mesh.material as T.Material).name
      const tile=name.startsWith('RoofSeam')
      const edge=name.startsWith('RoofEdge')
      const plaster=mesh===body
      edit(mesh,mesh.geometry.getAttribute('position').count/count,({vertices,bounds:b})=>{
        const low=name.startsWith('Shale')?floor-.001:name.startsWith('Stone')?floor+.175:
          tile?top-.026:edge?top+.074:top-.021
        // Match neighbouring blocks at the shared plane, including both courses of plinth.
        const pad=tile ? 0 : edge ? .003 : name.startsWith('Roof') ? .001 : .0005
        for(const v of vertices){
          if(n===4)v.x-=.21
          if(plaster)v.y=v.y>b.min.y+.5?top:floor
          else v.y+=low-b.min.y
          if(v[along]===b.min[along])v[along]-=pad
          else if(v[along]===b.max[along])v[along]+=pad
        }
      })
    }
  }
}
