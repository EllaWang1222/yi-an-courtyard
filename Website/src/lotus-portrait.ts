import * as T from 'three'

/** Isolate the largest connected blade, ignoring stalks and pod seeds that share its material. */
export function leafBlade(mesh:T.Mesh){
  const geometry=mesh.geometry
  const position=geometry.getAttribute('position'),indices=geometry.index
  const parents=Array.from({length:position.count},(_,i)=>i)
  function root(i:number):number {
    while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i]}
    return i
  }
  const join=(a:number,b:number)=>{parents[root(a)]=root(b)}
  const welded=new Map<string,number>()
  for(let i=0;i<position.count;i++){
    const key=[position.getX(i),position.getY(i),position.getZ(i)].map(n=>Math.round(n*1e6)).join(',')
    const previous=welded.get(key)
    if(previous===undefined)welded.set(key,i)
    else join(previous,i)
  }
  const count=indices?.count??position.count
  const triangle=(i:number)=>[0,1,2].map(j=>indices?indices.getX(i+j):i+j)
  for(let i=0;i<count;i+=3){
    const [a,b,c]=triangle(i)
    join(a,b)
    join(a,c)
  }
  const components=new Map<number,{area:number;indices:number[]}>()
  for(let i=0;i<count;i+=3){
    const face=triangle(i)
    const [a,b,c]=face.map(j=>new T.Vector3().fromBufferAttribute(position,j))
    const area=b.sub(a).cross(c.sub(a)).length()
    const id=root(face[0])
    const section=components.get(id)??{area:0,indices:[]}
    section.area+=area
    section.indices.push(...face)
    components.set(id,section)
  }
  return [...components.values()].sort((a,b)=>b.area-a.area)[0]
}
