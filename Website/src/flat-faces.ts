import * as T from 'three'

// Blender boxes sometimes share a portion of a face (rails, infill, joinery).
// Subtract already occupied rectangles in their plane instead of biasing the depth buffer.
type Rect={l:number,r:number,b:number,t:number}
type Face=Rect & {tri:number,quad:number[]}
const eps=.00001
function subtract(a:Rect,b:Rect):Rect[]{
  const l=Math.max(a.l,b.l),r=Math.min(a.r,b.r),lo=Math.max(a.b,b.b),hi=Math.min(a.t,b.t)
  if(r-l<=eps||hi-lo<=eps)return [a]
  return [{...a,r:l},{...a,l:r},{l,r,b:a.b,t:lo},{l,r,b:hi,t:a.t}].filter(s=>s.r-s.l>eps&&s.t-s.b>eps)
}

export function trimSharedFaces(root:T.Object3D){
  const planes=new Map<string,Rect[]>()
  let trimmed=0
  root.traverse(mesh=>{
    if(!(mesh instanceof T.Mesh)||mesh.material.map||mesh.material.transparent)return
    const kind=mesh.userData.asset_category??mesh.parent?.userData.asset_category
    if(!['architecture','landscape','furniture'].includes(kind))return
    const geo:T.BufferGeometry=mesh.geometry,index=geo.index
    const pos=geo.getAttribute('position'),normal=geo.getAttribute('normal')
    if(!index||!normal)return
    const pts=Array.from({length:pos.count},(_,i)=>new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).toArray())
    const pairs=new Map<string,Face>()
    const cut=new Set<number>(),extra:number[]=[],normals:number[]=[]
    const inverse=mesh.matrixWorld.clone().invert()
    for(let i=0;i<index.count;i+=3){
      const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)]
      const [a,c,d]=ids.map(k=>pts[k])
      for(let axis=0;axis<3;axis++){
        if(Math.abs(a[axis]-c[axis])+Math.abs(a[axis]-d[axis])>eps)continue
        const x=(axis+1)%3,y=(axis+2)%3
        const l=Math.min(a[x],c[x],d[x]),r=Math.max(a[x],c[x],d[x])
        const b=Math.min(a[y],c[y],d[y]),t=Math.max(a[y],c[y],d[y])
        const area=(c[x]-a[x])*(d[y]-a[y])-(d[x]-a[x])*(c[y]-a[y])
        if(Math.abs(area)<.0001||Math.abs(Math.abs(area)-(r-l)*(t-b))>1e-8)continue
        const sign=Math.sign(area),depth=a[axis]
        const plane=[axis,Math.round(depth*10000),sign*Math.sign(mesh.matrixWorld.determinant())].join('/')
        const key=[plane,l,r,b,t].join('/')
        const first=pairs.get(key)
        if(!first){pairs.set(key,{tri:i,l,r,b,t,quad:ids});continue}
        pairs.delete(key)
        // Require complementary triangles covering all four corners.
        const corners=new Set([...first.quad,...ids].map(k=>Number(pts[k][x]>(l+r)/2)+2*Number(pts[k][y]>(b+t)/2)))
        if(corners.size!==4)continue
        const prior=planes.get(plane)??[]
        let pieces:Rect[]=[first]
        for(const p of prior){
          if(p.l>=r-eps||p.r<=l+eps||p.b>=t-eps||p.t<=b+eps)continue
          pieces=pieces.flatMap(s=>subtract(s,p))
        }
        prior.push({l,r,b,t})
        planes.set(plane,prior)
        if(pieces[0]===first)break
        cut.add(i);cut.add(first.tri);trimmed++
        for(const s of pieces){
          const corners=[[s.l,s.b],[s.r,s.b],[s.r,s.t],[s.l,s.t]]
          for(const k of sign>0?[0,1,2,0,2,3]:[0,2,1,0,3,2]){
            const v=new T.Vector3().setComponent(axis,depth).setComponent(x,corners[k][0]).setComponent(y,corners[k][1])
            extra.push(...v.applyMatrix4(inverse).toArray())
            normals.push(normal.getX(ids[0]),normal.getY(ids[0]),normal.getZ(ids[0]))
          }
        }
        break
      }
    }
    if(!cut.size)return
    const result=new T.BufferGeometry(),indices:number[]=[]
    for(let i=0;i<index.count;i+=3)if(!cut.has(i))indices.push(index.getX(i),index.getX(i+1),index.getX(i+2))
    for(let i=0;i<extra.length/3;i++)indices.push(pos.count+i)
    for(const [name,added] of [['position',extra],['normal',normals]] as const){
      const src=geo.getAttribute(name),buffer=new Float32Array(src.count*3+added.length)
      for(let i=0;i<src.count;i++)buffer.set([src.getX(i),src.getY(i),src.getZ(i)],i*3)
      buffer.set(added,src.count*3)
      result.setAttribute(name,new T.BufferAttribute(buffer,3))
    }
    result.setIndex(indices)
    mesh.geometry=result
  })
  return trimmed
}
