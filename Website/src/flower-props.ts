import * as T from 'three'

export const flowerSpecies=['梅花','梨花','海棠','菊花'] as const
export type Species=typeof flowerSpecies[number]
export type DropPoint=[number,number,number]

const sphere=new T.SphereGeometry(1,14,9)
const cylinder=new T.CylinderGeometry(1,1,1,9)
const curvedPetal=new T.SphereGeometry(1,18,10)
const petalVertices=curvedPetal.getAttribute('position')
for(let i=0;i<petalVertices.count;i++){
  const x=petalVertices.getX(i)
  petalVertices.setY(i,petalVertices.getY(i)+Math.pow(Math.max(0,x),2)*1.12)
}
curvedPetal.computeVertexNormals()
const wood=new T.MeshStandardMaterial({color:0x634336,roughness:.88})
const leafColors=[0x638142,0x859052,0x48663d].map(color=>new T.MeshStandardMaterial({color,roughness:.76}))
const gold=new T.MeshStandardMaterial({color:0xe0aa42,roughness:.67})
const speciesColors:Record<Species,number[]>={
  梅花:[0xd97588,0xf2a4ac,0xb34864],
  梨花:[0xf9f3dc,0xfffcf0,0xaaba70],
  海棠:[0xf294a5,0xf8b5b9,0xd26682],
  菊花:[0xf7e2a4,0xffedba,0xe1ba5c],
}
const palettes=new Map(flowerSpecies.map(kind=>[kind,speciesColors[kind].map(color=>new T.MeshStandardMaterial({color,roughness:.62}))]))
const up=new T.Vector3(0,1,0)

function stem(group:T.Group,a:T.Vector3,b:T.Vector3,r:number) {
  const piece=new T.Mesh(cylinder,wood)
  piece.position.copy(a).lerp(b,.5)
  const direction=b.clone().sub(a)
  piece.scale.set(r,direction.length(),r)
  piece.quaternion.setFromUnitVectors(up,direction.normalize())
  group.add(piece)
}
function oval(group:T.Group,at:T.Vector3,scale:T.Vector3,mat:T.Material,rotation=0,geometry=sphere) {
  const shape=new T.Mesh(geometry,mat)
  shape.position.copy(at)
  shape.scale.copy(scale)
  shape.rotation.z=rotation
  group.add(shape)
  return shape
}
const v=(x:number,y:number,z=0)=>new T.Vector3(x,y,z)

function bloom(kind:Species,group:T.Group,at:T.Vector3,size:number,lean:number) {
  const head=new T.Group()
  head.position.copy(at)
  head.rotation.set(lean,.33,-lean*.64)
  const palette=palettes.get(kind)!
  if(kind==='菊花'){
    for(let ring=0;ring<4;ring++){
      const count=9+ring*4
      for(let i=0;i<count;i++){
        const angle=i/count*2*Math.PI+ring*.35, spread=(.2+ring*.24)*size
        const petal=oval(head,v(Math.cos(angle)*spread,(.12-ring*.075)*size,Math.sin(angle)*spread),
          v(size*.43,size*.11,size*.102),palette[ring%2],0,curvedPetal)
        petal.rotation.y=-angle
        petal.rotation.z=.22+ring*.12
      }
    }
  } else for(let i=0;i<5;i++){
    const angle=i*2*Math.PI/5
    const petal=oval(head,v(Math.cos(angle)*size*.61,0,Math.sin(angle)*size*.61),
      v(size*.64,size*.14,size*.46),palette[i%2])
    petal.rotation.y=-angle
    petal.rotation.z=.20
  }
  oval(head,v(0,size*.13),v(size*.24,size*.17,size*.24),gold)
  for(let i=0;i<6;i++){
    const angle=i*Math.PI/3
    oval(head,v(Math.cos(angle)*size*.19,size*.285,Math.sin(angle)*size*.19),v(size*.065,size*.112,size*.065),gold)
  }
  group.add(head)
}
function sprig(kind:Species) {
  const group=new T.Group()
  const forks=[[0,.155,0],[-.024,.31,.006],[.024,.47,-.027],[.07,.575,-.012]]
  let last=v(0,0)
  forks.forEach(([x,y,z],i)=>{
    const node=v(x,y,z)
    stem(group,last,node,.010-i*.0016)
    last=node
  })
  bloom(kind,group,last,kind==='菊花'?.076:.055,.38)
  const branches=kind==='菊花' ? [[-.14,.32,.04],[.115,.40,.055],[-.088,.505,-.012]]
    : [[-.16,.29,.04],[.165,.362,.045],[-.135,.461,.075],[.175,.49,-.08]]
  branches.forEach(([x,y,z],i)=>{
    const base=v(0,.148+i*.102,0)
    const mid=v(x*.57,y-.047,z*.49)
    const tip=v(x,y,z)
    stem(group,base,mid,.006)
    stem(group,mid,tip,.0044)
    const leaf=kind==='梅花'?.034:kind==='菊花'?.076:.061
    oval(group,mid.clone().add(v(-.018,-.009,.012)),v(leaf*.59,leaf,.012),leafColors[i%3],x<0?.75:-.75)
    if(i%2===0 || kind==='海棠'){
      bloom(kind,group,tip,kind==='菊花'?.063:.041+i*.003,i%2===0?.58:-.34)
    }
    const bud=tip.clone().add(v(x<0?-.042:.04,.042,.012))
    stem(group,tip,bud,.0032)
    oval(group,bud,v(.020,.029,.017),palettes.get(kind)![2],x<0?.48:-.48)
  })
  group.name='花枝 '+kind
  return group
}

export class FlowerProps {
  private drops=new Map<string,{object:T.Group; rest:DropPoint; from:DropPoint; start:number}>()
  private planted=new Map<string,T.Group>()
  private pickable:T.Mesh[]=[]
  constructor(private readonly scene:T.Scene, private readonly redraw:()=>void) {}
  get pickMeshes(){return this.pickable}
  get falling(){return [...this.drops.values()].some(drop=>drop.start>0)}

  drop(kind:Species,rest:DropPoint,animate=true,from:DropPoint=[rest[0],rest[1]+1.12,rest[2]]) {
    if(this.drops.has(kind))return
    const object=sprig(kind)
    object.name='落在地上的'+kind
    object.position.set(...(animate?from:rest))
    object.rotation.set(1.47,0,-.77)
    object.traverse(child=>{
      if(child instanceof T.Mesh){
        child.userData.flowerPickup=kind
        this.pickable.push(child)
      }
    })
    this.scene.add(object)
    this.drops.set(kind,{object,rest,from,start:animate?performance.now():0})
    this.redraw()
  }
  advance(time:number) {
    let changed=false
    for(const entry of this.drops.values()){
      if(!entry.start)continue
      const t=Math.max(0,Math.min(1,(time-entry.start)/670))
      entry.object.position.set(
        T.MathUtils.lerp(entry.from[0],entry.rest[0],t),
        T.MathUtils.lerp(entry.from[1],entry.rest[1],t*t),
        T.MathUtils.lerp(entry.from[2],entry.rest[2],t),
      )
      entry.object.rotation.x=1.47*t
      if(t===1)entry.start=0
      changed=true
    }
    return changed
  }
  take(kind:Species) {
    const drop=this.drops.get(kind)
    if(!drop || drop.start)return false
    drop.object.removeFromParent()
    this.drops.delete(kind)
    this.pickable=this.pickable.filter(mesh=>mesh.parent!==null && mesh.userData.flowerPickup!==kind)
    this.redraw()
    return true
  }
  plant(kind:Species,mouth:DropPoint) {
    if(this.planted.has(kind))return
    const object=sprig(kind)
    object.name='瓶插'+kind
    object.position.set(mouth[0],mouth[1]-.16,mouth[2])
    object.rotation.y=.70
    object.scale.setScalar(.92)
    this.scene.add(object)
    this.planted.set(kind,object)
    this.redraw()
  }
  reset() {
    for(const drop of this.drops.values())drop.object.removeFromParent()
    for(const object of this.planted.values())object.removeFromParent()
    this.drops.clear()
    this.planted.clear()
    this.pickable=[]
    this.redraw()
  }
}
