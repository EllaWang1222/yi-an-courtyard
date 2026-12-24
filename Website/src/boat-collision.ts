import { Mesh, Vector2, Vector3, Material } from 'three'

const resolution=.09
const lotusStandOff=3.5
export const lotusReach=3.85
const key=(x:number,z:number)=>x*4096+z
const cross=(a:Vector2,b:Vector2,c:Vector2)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)

export class BoatCollision {
  private readonly obstacles=new Set<number>()
  private hull:Vector2[]=[]
  private samples:Vector2[]=[]
  readonly center={value:new Vector2(1e4,1e4)}
  private readonly planes={value:Array.from({length:24},()=>new Vector3(0,0,1))}
  private readonly planeCount={value:0}
  maskFoliage(material:Material){
    const previous=material.onBeforeCompile
    const cacheKey=material.customProgramCacheKey()
    material.customProgramCacheKey=()=>cacheKey+'/boat-clearance'
    material.onBeforeCompile=(shader,renderer)=>{
      previous.call(material,shader,renderer)
      shader.uniforms.boatCenter=this.center
      shader.uniforms.boatPlanes=this.planes
      shader.uniforms.boatPlaneCount=this.planeCount
      shader.vertexShader='varying vec2 pondPosition;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        vec4 pondPoint=vec4(transformed,1.0);
        #ifdef USE_INSTANCING
          pondPoint=instanceMatrix*pondPoint;
        #endif
        pondPosition=(modelMatrix*pondPoint).xz;
        #include <project_vertex>
      `)
      shader.fragmentShader=`varying vec2 pondPosition;
        uniform vec2 boatCenter;
        uniform vec3 boatPlanes[24];
        uniform int boatPlaneCount;
      `+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        vec2 fromBoat=pondPosition-boatCenter;
        if(boatPlaneCount>0 && dot(fromBoat,fromBoat)<6.5){
          bool inside=true;
          for(int i=0;i<24;i++){
            if(i>=boatPlaneCount)break;
            if(dot(boatPlanes[i].xy,fromBoat)+boatPlanes[i].z<0.0){inside=false;break;}
          }
          if(inside)discard;
        }
      `)
    }
  }

  private readonly hullVertices:Vector3[]=[]
  addHull(mesh:Mesh){
    const positions=mesh.geometry.getAttribute('position')
    const position=new Vector3()
    for(let i=0;i<positions.count;i++){
      this.hullVertices.push(position.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld).clone())
    }
  }
  fitHull(center:Vector3){
    const points=this.hullVertices.map(p=>new Vector2(p.x-center.x,p.z-center.z)).sort((a,b)=>a.x-b.x||a.y-b.y)
    this.hullVertices.length=0
    const half=(ordered:Vector2[])=>{
      const side:Vector2[]=[]
      for(const p of ordered){
        while(side.length>1&&cross(side[side.length-2],side[side.length-1],p)<=0)side.pop()
        side.push(p)
      }
      return side.slice(0,-1)
    }
    this.hull=[...half(points),...half(points.slice().reverse())]
    const outline=this.hull.filter((_,i)=>i%Math.ceil(this.hull.length/24)===0)
    this.planeCount.value=outline.length
    outline.forEach((a,i)=>{
      const b=outline[(i+1)%outline.length]
      const direction=b.clone().sub(a).normalize()
      const normal=new Vector2(-direction.y,direction.x)
      this.planes.value[i].set(normal.x,normal.y,-normal.dot(a)+.045)
    })
    this.center.value.set(center.x,center.z)
    this.samples=this.hull.slice()
    for(let x=-2.7;x<=2.7;x+=resolution){
      for(let z=-2.7;z<=2.7;z+=resolution){
        const p=new Vector2(x,z)
        if(this.contains(p))this.samples.push(p)
      }
    }
  }

  private contains(p:Vector2){
    return this.hull.length>2 && this.hull.every((a,i)=>cross(a,this.hull[(i+1)%this.hull.length],p)>=0)
  }

  addObstacle(mesh:Mesh){
    const positions=mesh.geometry.getAttribute('position'),indices=mesh.geometry.index
    const verts=Array.from({length:positions.count},(_,i)=>new Vector3().fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld))
    const length=indices?.count??positions.count
    for(let i=0;i+2<length;i+=3){
      const points=[0,1,2].map(j=>verts[indices?indices.getX(i+j):i+j])
      if(points.every(p=>p.y>.73) || points.every(p=>p.y<-.43))continue
      const xs=points.map(p=>p.x),zs=points.map(p=>p.z)
      if(Math.min(...xs)>-8 || Math.max(...xs)<-24)continue
      const [a,b,c]=points.map(p=>new Vector2(p.x,p.z))
      const orientation=cross(a,b,c)>=0?1:-1
      const sides:[[Vector2,Vector2],[Vector2,Vector2],[Vector2,Vector2]]=[[a,b],[b,c],[c,a]]
      const margin=.085
      for(let x=Math.floor((Math.min(...xs)-margin)/resolution);x<=Math.ceil((Math.max(...xs)+margin)/resolution);x++){
        for(let z=Math.floor((Math.min(...zs)-margin)/resolution);z<=Math.ceil((Math.max(...zs)+margin)/resolution);z++){
          if(this.obstacles.has(key(x,z)))continue
          const p=new Vector2(x*resolution,z*resolution)
          if(sides.every(([u,v])=>orientation*cross(u,v,p)>=-margin*u.distanceTo(v)))this.obstacles.add(key(x,z))
        }
      }
    }
  }

  clear(x:number,z:number,water:(x:number,z:number)=>boolean){
    return water(x,z)&&this.samples.every(p=>{
      const px=x+p.x,pz=z+p.y
      return water(px,pz)&&!this.obstacles.has(key(Math.round(px/resolution),Math.round(pz/resolution)))
    })
  }

  // The hull translates without rotating. Cache safe centres for this pond,
  // lining up one column with the narrow channel beside the pavilion.
  private readonly navigable=new Map<number,boolean>()
  route(start:Vector2,target:Vector2,lotus:boolean,clear:(x:number,z:number)=>boolean){
    const step=.23
    const score=(p:Vector2)=>Math.abs(p.distanceTo(target)-(lotus?lotusStandOff:0))
    const free=(a:Vector2,b:Vector2)=>{
      const count=Math.ceil(a.distanceTo(b)/.035)
      for(let i=1;i<=count;i++){
        if(!clear(a.x+(b.x-a.x)*i/count,a.y+(b.y-a.y)*i/count))return false
      }
      return true
    }
    const distance=start.distanceTo(target)
    if(lotus && score(start)<.14)return [start]
    const goal=lotus?target.clone().lerp(start,lotusStandOff/(distance||1)):target
    if(lotus && !distance)goal.x+=lotusStandOff
    if(free(start,goal))return [start,goal]

    type Waypoint={p:Vector2;parent?:Waypoint}
    const queue:Waypoint[]=[{p:start}]
    const seen=new Set<number>()
    let best=queue[0],error=score(start)
    for(let i=0;i<queue.length&&error>.14;i++){
      const current=queue[i]
      const col=Math.round((current.p.x+21.56)/step),row=Math.round(current.p.y/step)
      for(let x=col-1;x<=col+1;x++)for(let z=row-1;z<=row+1;z++){
        const k=key(x,z)
        if(seen.has(k)||this.navigable.get(k)===false)continue
        const p=new Vector2(x*step-21.56,z*step)
        if(!this.navigable.has(k))this.navigable.set(k,clear(p.x,p.y))
        if(!this.navigable.get(k))continue
        if(i===0&&!free(start,p))continue
        seen.add(k)
        const next={p,parent:current}
        queue.push(next)
        const cost=score(p)
        if(cost<error){best=next;error=cost}
      }
    }
    if(lotus?error>=lotusReach-lotusStandOff:error>3)return []
    const path=[best.p]
    while(best.parent){
      let next:Waypoint=best.parent
      if(!free(best.p,next.p))return []
      while(next.parent&&free(best.p,next.parent.p))next=next.parent
      path.push(next.p)
      best=next
    }
    return path.reverse()
  }

  nearest(x:number,z:number,available:(x:number,z:number)=>boolean){
    if(available(x,z))return new Vector2(x,z)
    for(let dist=.13;dist<=4;dist+=.13){
      for(let angle=0;angle<Math.PI*2;angle+=Math.PI/24){
        const px=x+Math.cos(angle)*dist,pz=z+Math.sin(angle)*dist
        if(available(px,pz))return new Vector2(px,pz)
      }
    }
    return new Vector2(x,z)
  }
}
