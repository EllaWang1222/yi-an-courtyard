import * as T from 'three'
import tasks from './observation.json'

export {tasks}
export const deck='observation_deck_01'
const V=T.Vector3
const origin=new V(-6,3.601,-14.45)
const polar=(angle:number,height:number,r:number)=>origin.clone().add(new V(r*Math.sin(angle),height,-r*Math.cos(angle)))
// World-space patches, sampled in metres. The ridge and the cloud use the same
// functions/centres for drawing and for sight tests.
function ridge(a:number,i:number){
  const d=Math.atan2(Math.sin(a+.17),Math.cos(a+.17))
  return (94+i*12)*(.047+i*.012+(.069+i*.005)*Math.exp(-Math.abs(d)*13)
    +.017*Math.sin(a*12+i*2)+.011*Math.cos(a*31+i)+.005*Math.sin(a*83)+.002*Math.cos(a*215))
}
const patch=(a:number,y:number,r:number,w:number,h:number)=>({center:polar(a,y,r),w,h})
export const targets:Record<string,ReturnType<typeof patch>>={
  peaks:patch(-.17,ridge(-.17,2)-1.12,118,3.8,.65),
  sky:patch(.078,20,110,5,2),rain:patch(.02,3,19,1.5,1),
  wind:patch(-.09,16,72,5,1.1),mistRain:patch(-.17,ridge(-.17,2)-1.12,118,3.8,.65),
  sun:patch(.058,14,111,2,2),crows:patch(-.115,6.9,31,2,.6),
  moon:patch(-.105,30,110,2.5,2.5),stars:patch(.154,34,110,5,2.6),
  cloud:patch(-.09,16,72,4,1.2),dew:{center:new V(-5.14,2.753,-13.47),w:.12,h:.035},
  snow:patch(.055,1.18,17,.82,.58)
}
const colors:Record<string,number[]>={
  白昼:[0xf7e9d4,0x719eca,0xffedcf,0xf9f4e8,1.76,1.42],
  黄昏:[0xffcc94,0x776e91,0xffc18c,0xe5c9bd,1.25,1.11],
  夜晚:[0x516887,0x0c1939,0xb4c8f0,0xaac5f3,.47,.58],
  清晨:[0xfde4c5,0x8ba7bc,0xffdbb5,0xdbe2ea,1.35,1.35]
}
const relief=`
float hash(vec2 p){vec3 v=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
float noise(vec2 p){
 vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fb(vec2 p){
 float a=.52,v=0.;
 for(int i=0;i<6;i++){v+=a*noise(p);p=mat2(1.68,-1.16,1.16,1.68)*p+7.2;a*=.5;}
 return v;
}`
const skyFragment=`
varying vec3 world;
uniform vec3 horizon,zenith,sun,moon,cloud;
uniform float clockTime,night,cover,gust,rainfall;
${relief}
void main(){
 vec3 d=normalize(world-cameraPosition);
 float m=length(d-normalize(moon-cameraPosition)),s=length(d-normalize(sun-cameraPosition));
 vec3 c=mix(horizon,zenith,smoothstep(-.09,.46,d.y));
 c+=vec3(1.,.53,.21)*exp(-s*7.)*(1.-night)*.62*(1.-smoothstep(.01,.92,rainfall));
 c+=vec3(.55,.70,1.)*exp(-m*15.)*night*.46;
 vec3 q=d;
 vec2 uv=vec2(atan(q.x,-q.z),asin(q.y));
 float bank=fb(uv*vec2(4.,16.)+vec2(-clockTime*.006,1.));
 c=mix(c,mix(horizon,vec3(.95,.91,.84),.38*(1.-night)),smoothstep(.5,.76,bank)*(.32+.41*cover));
 // Sample three depths across the drifting cloud bank, preserving parallax.
 vec3 ray=cloud-cameraPosition;
 vec3 p=d*dot(ray,d)-ray;
 float density=0.;
 for(int i=-1;i<=1;i++){
   vec3 b=p+d*float(i)*3.;
   vec2 st=vec2(b.x+b.z*.5-clockTime*(.23+gust*2.),b.y*1.75)+float(i)*9.;
   float n=fb(st*.28);
   float edge=length(b/vec3(14.+gust*6.,3.6-gust*1.6,7.));
   density+=smoothstep(.13,.8,n*1.25+.48-edge)*.51;
 }
 vec3 vapor=mix(horizon*.47,vec3(1.,.965,.91),(.62+.32*smoothstep(-1.,2.,p.y))*(1.-night));
 c=mix(c,vapor,step(0.,dot(ray,d))*min(1.,density)*(.2+cover*.8)*smoothstep(.03,.085,min(s,m)));
 c=mix(c,vec3(1.,.91,.65),(1.-smoothstep(.022,.024,s))*(1.-night)*(1.-cover*.84)*(1.-smoothstep(.01,.92,rainfall)));
 float lunar=.73+.37*fb(uv*115.)-m*6.;
 c=mix(c,vec3(1.,.97,.83)*lunar,(1.-smoothstep(.027,.028,m))*night);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`

export class Observatory {
  readonly group=new T.Group()
  readonly book=new T.Group()
  private dew=new T.Group()
  private birds=new T.Group()
  private stars=new T.BufferGeometry()
  private ridges:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>[]=[]
  private drifts=new T.BufferGeometry()
  private valley=new T.PointsMaterial({color:0xffffff,size:.105,vertexColors:true,transparent:true,depthWrite:false})
  private roofs:T.Box3[]=[]
  private drops=new T.BufferGeometry()
  private flakes=new T.BufferGeometry()
  private rain=new T.LineBasicMaterial({color:0xc3d6df,transparent:true,depthWrite:false})
  private snow=new T.PointsMaterial({color:0xffffff,size:.105,transparent:true,depthWrite:false})
  private u={
    horizon:{value:new T.Color()},zenith:{value:new T.Color()},sun:{value:targets.sun.center.clone()},
    moon:{value:targets.moon.center.clone()},cloud:{value:targets.cloud.center},
    rainfall:{value:0},clockTime:{value:0},night:{value:0},cover:{value:0},gust:{value:0}
  }
  private fog=new T.FogExp2(0xf7e9d4,.003)
  private mix={night:0,cover:0,gust:0,rain:0,snow:0,dew:0,birds:0,alt:55,fog:.003}
  private previous=0
  private changed=0
  private elapsed=0
  private blockers:{box:T.Box3;mesh:T.Mesh}[]=[]
  time='白昼'
  weather='晴'
  active=false
  get ready(){return performance.now()-this.changed>=1150}
  constructor(private scene:T.Scene,private hemi:T.HemisphereLight,private light:T.DirectionalLight){
    this.group.name='ObservatoryEnvironment'
    this.group.visible=false
    scene.add(this.group)
    let seed=2817
    const rand=()=>((seed=seed*16807%2147483647)/2147483647)
    const dome=new T.Mesh(new T.SphereGeometry(133,72,40),new T.ShaderMaterial({
      uniforms:this.u,side:T.BackSide,depthWrite:false,
      vertexShader:'varying vec3 world;void main(){world=cameraPosition+position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}',
      fragmentShader:skyFragment
    }))
    dome.frustumCulled=false
    dome.renderOrder=-10
    this.group.add(dome)
    // Two nearer foothills face the open valley only, well beyond the garden wall.
    for(let i=-2;i<3;i++){
      const pts:number[]=[],indices:number[]=[],tints:number[]=[]
      for(let j=0;j<=1536;j++){
        const a=i<0?(j/768-1)*1.14:j*Math.PI/768,r=94+i*12
        const top=i<0?i*.62+.35*Math.sin(a*6+2*i)+.16*Math.sin(a*14+i)+.05*Math.cos(a*33)+.018*Math.sin(215*a):ridge(a,i)
        for(let k=0;k<=12;k++){
          const t=k/12
          // Base rests on the exported backdrop, outside its four existing hills.
          const floor=-1.414-origin.y
          const h=T.MathUtils.lerp(top,floor,t)
          const p=i<0
            ?new V(origin.x+Math.tan(a)*(i===-2?8:10),origin.y+h,
              (i===-2?-22.3:-27.6)+t*(3.6+.34*Math.cos(17*a)))
            :polar(a,h,r-Math.sqrt(t)*(3+Math.sin(32*a)+Math.cos(81*a)))
          pts.push(...p.toArray())
          const shade=.84+.1*Math.sin(41*a+t*17)+.065*Math.sin(135*a+t*26)+.09*rand()+.22*t
          tints.push(shade,shade,shade)
          const n=j*13+k
          if(j&&k)indices.push(n,n-1,n-14,n,n-14,n-13)
        }
      }
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(pts,3))
      geo.setAttribute('color',new T.Float32BufferAttribute(tints,3))
      geo.setIndex(indices)
      const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
      mesh.material.onBeforeCompile=shader=>{
        shader.uniforms.horizon=this.u.horizon
        shader.uniforms.night=this.u.night
        shader.vertexShader='varying vec3 land;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n land=position;')
        shader.fragmentShader=`varying vec3 land;uniform vec3 horizon;uniform float night;
          ${relief}
        `+shader.fragmentShader.replace('#include <opaque_fragment>',`
          vec2 p=vec2(atan(land.x+6.,-land.z-14.45)*36.,land.y);
          float streak=fb(p*vec2(.68,.22)+land.z*.09);
          float rock=fb(p*vec2(3.,1.7)+streak*2.);
          float vapor=fb(p*vec2(.09,.65)+land.z*.06);
          float slope=clamp(.45+streak*.72+.41*(rock-.5),.24,1.3);
          float valley=1.-smoothstep(-1.,8.,p.y+vapor*2.);
          outgoingLight=mix(outgoingLight*slope,horizon*(.88-.14*night),
            clamp((vapor-.35)*.46+valley*(.19+.45*vapor),0.,.84));
          outgoingLight=mix(outgoingLight,horizon*.68,1.-smoothstep(-1.42,.9,land.y));
          #include <opaque_fragment>
        `)
      }
      this.group.add(mesh);this.ridges.push(mesh)
    }
    const dots:number[]=[],mag:number[]=[]
    for(let i=0;i<1450;i++){
      const p=i<80?targets.stars.center.clone().add(new V((rand()-.5)*14,(rand()-.5)*7,0)):polar(rand()*6.283,rand()*78,100)
      if(p.distanceTo(targets.moon.center)<4)continue
      dots.push(...p.toArray());mag.push(rand()**3)
    }
    this.stars.setAttribute('position',new T.Float32BufferAttribute(dots,3))
    this.stars.setAttribute('mag',new T.Float32BufferAttribute(mag,1))
    this.group.add(new T.Points(this.stars,new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:this.u,
      vertexShader:'attribute float mag;uniform float clockTime,night;varying float opacity;void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=1.7+mag*3.;opacity=night*(.47+.44*mag+.085*sin(position.x*12.+clockTime*1.8));}',
      fragmentShader:'varying float opacity;void main(){gl_FragColor=vec4(.94,.96,1.,opacity*(1.-smoothstep(.07,.5,length(gl_PointCoord-.5))));}'
    })))
    this.drops.setAttribute('position',new T.BufferAttribute(new Float32Array(16200*6),3))
    this.flakes.setAttribute('position',new T.BufferAttribute(new Float32Array(13500*3),3))
    const count=32
    this.drifts.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3))
    this.drifts.setAttribute('color',new T.BufferAttribute(new Float32Array(count*4).fill(1),4))
    const flake=document.createElement('canvas')
    flake.width=flake.height=64
    const pen=flake.getContext('2d')!
    const glow=pen.createRadialGradient(32,32,0,32,32,32)
    glow.addColorStop(0,'white')
    glow.addColorStop(.32,'rgba(255,255,255,.82)')
    glow.addColorStop(1,'rgba(255,255,255,0)')
    pen.fillStyle=glow
    pen.fillRect(0,0,64,64)
    this.snow.map=this.valley.map=new T.CanvasTexture(flake)
    const drift=new T.Points(this.drifts,this.valley)
    drift.frustumCulled=false
    this.group.add(drift)
    const rain=new T.LineSegments(this.drops,this.rain),snow=new T.Points(this.flakes,this.snow)
    rain.frustumCulled=snow.frustumCulled=false
    this.group.add(rain,snow,this.birds,this.dew,this.book)
    const feather=new T.MeshBasicMaterial({color:0x332b30,side:T.DoubleSide,transparent:true})
    for(let i=0;i<5;i++){
      const bird=new T.Group()
      for(const side of [-1,1]){
        const wing=new T.BufferGeometry()
        wing.setAttribute('position',new T.Float32BufferAttribute([0,0,0,.25,.18,.03,.57,.12,0,.26,.06,-.08,0,-.065,-.1],3))
        wing.setIndex([0,1,3,1,2,3,0,3,4])
        const part=new T.Mesh(wing,feather)
        part.scale.x=side;bird.add(part)
      }
      bird.position.copy(targets.crows.center).add(new V((i-2)*1.33,Math.sin(i*2)*.68,i%2))
      this.birds.add(bird)
    }
    const box=(w:number,h:number,d:number,c:number,x:number,y:number,z:number)=>{
      const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color:c}))
      mesh.position.set(x,y,z);this.book.add(mesh)
    }
    this.book.position.set(-4.57,2.732,-13.15)
    this.book.rotation.y=-.16
    box(.52,.046,.34,0xefe1bb,0,.026,0)
    for(const y of [.003,.053])box(.54,.006,.355,0x294956,0,y,0)
    box(.085,.002,.25,0xf4e7c9,.153,.057,0)
    for(let j=0;j<5;j++)box(.04,.003,.004,0xe4cd94,-.243,.057,j*.064-.128)
    const label=document.createElement('canvas');label.width=128;label.height=384
    const ctx=label.getContext('2d')!
    ctx.fillStyle='#423525';ctx.font='86px serif'
    Array.from('漱玉词').forEach((c,i)=>ctx.fillText(c,20,100+i*116))
    const title=new T.Mesh(new T.PlaneGeometry(.084,.244),new T.MeshBasicMaterial({map:new T.CanvasTexture(label),transparent:true}))
    title.rotation.x=-Math.PI/2;title.position.set(.153,.059,0);this.book.add(title)
    const bead=new T.SphereGeometry(1,12,8)
    const frost=new T.MeshStandardMaterial({color:0xeafaff,roughness:.08,transparent:true})
    for(let i=0;i<114;i++){
      const p=new T.Mesh(bead,frost)
      p.position.set(-5.14+(rand()-.5)*.34,2.733,-13.47+(rand()-.5)*.15)
      p.scale.setScalar(.0015+rand()**4*.012);p.scale.y*=.73;this.dew.add(p)
    }
  }
  register(mesh:T.Mesh){
    const geo=mesh.geometry
    if(!geo.boundingBox)geo.computeBoundingBox()
    const box=geo.boundingBox!.clone().applyMatrix4(mesh.matrixWorld)
    if(String(mesh.userData.asset_id||mesh.parent?.userData.asset_id).includes('clay_roof'))this.roofs.push(box)
    if(box.max.y>2.7)this.blockers.push({box,mesh})
  }
  set(time:string,weather:string){
    this.time=time;this.weather=weather
    this.changed=performance.now()
  }
  setOverview(overview:boolean){
    this.ridges.forEach((mesh,i)=>{mesh.visible=!overview || i===this.ridges.length-1})
  }
  enable(on:boolean,night:boolean){
    if(on===this.active)return
    this.active=on
    if(on&&!this.group.visible){
      this.group.visible=true
      this.scene.fog=this.fog
      this.set(night?'夜晚':'白昼','晴')
      this.previous=0;this.tick(performance.now())
    }
  }
  reset(){
    this.active=this.group.visible=false
    this.scene.fog=null
    this.light.position.set(-13,28,26)
    this.set('白昼','晴')
  }
  tick(now:number){
    const dt=this.previous?Math.min(.5,(now-this.previous)/1000):2
    this.previous=now
    const f=1-Math.exp(-Math.max(dt,0)*4.3)
    this.elapsed+=Math.max(dt,0)
    const t=this.elapsed,u=this.u,m=this.mix,w=this.weather
    const [h,z,l,a,li,hi]=colors[this.time]
    const goal={night:+(this.time==='夜晚'),cover:({'雨':.92,'雪':.86,'雾':1,'大风':.83,'霜露':.32}[w]??.06),
      gust:+(w==='大风'),rain:+(w==='雨'),snow:+(w==='雪'),dew:+(w==='霜露'),birds:+(this.time==='黄昏'),
      alt:this.time==='黄昏'?14:this.time==='白昼'?61:38,fog:w==='雾'?.017:w==='雨'||w==='雪'?.012:.004}
    for(const k of Object.keys(goal) as (keyof typeof goal)[])m[k]+=(goal[k]-m[k])*f
    const color=(c:number)=>new T.Color(c)
    u.horizon.value.lerp(color(h).lerp(color(0xb8c6cd),goal.cover*.69),f)
    u.zenith.value.lerp(color(z).lerp(color(0x758495),goal.cover*.72),f)
    u.rainfall.value=m.rain;u.clockTime.value=t;u.night.value=m.night;u.cover.value=m.cover;u.gust.value=m.gust
    u.sun.value.y=origin.y+m.alt
    u.moon.value.y=origin.y+30+(1-m.night)*22
    this.hemi.color.lerp(color(a).lerp(color(0xc7d6e2),goal.cover*.7),f)
    this.light.color.lerp(color(l),f)
    this.hemi.intensity+=(hi-this.hemi.intensity)*f
    this.light.intensity+=(li*(1-.38*goal.cover)-this.light.intensity)*f
    this.light.position.lerp(new V().copy(m.night>.5?u.moon.value:u.sun.value).sub(origin),f)
    this.fog.color.copy(u.horizon.value);this.fog.density=m.fog
    this.ridges.forEach((mesh,i)=>mesh.material.color.copy(color(i<2?0x394f47:0x506d68)).lerp(color(0x15263a),m.night).lerp(u.horizon.value,.024+i*.068))
    this.birds.visible=m.birds>.005
    this.birds.children.forEach((bird,i)=>{
      bird.position.x=targets.crows.center.x+(i-2)*1.33+.65*Math.sin(.5*t)
      bird.children.forEach((wing,j)=>{
        wing.rotation.z=(j?1:-1)*(.48*Math.sin(4*t+i)-.15)
        ;(wing as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>).material.opacity=m.birds
      })
    })
    this.dew.visible=m.dew>.005
    ;(this.dew.children[0] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material.opacity=m.dew*.71
    this.rain.opacity=.76*m.rain
    this.valley.opacity=this.snow.opacity=.86*m.snow
    this.drifts.setDrawRange(0,m.snow>.001?Infinity:0)
    if(m.snow>.001){
      const flakes=this.drifts.getAttribute('position'),color=this.drifts.getAttribute('color')
      const c=targets.snow.center
      // Fade the extra valley flakes in and out well beyond the guide.
      for(let i=0;i<flakes.count;i++){
        const phase=i*2.4,wind=t*(.46+.15*Math.cos(i))+phase
        const fall=(i*.618+t*(.11+.038*Math.sin(i*17)))%1
        flakes.setXYZ(i,c.x+3.7*Math.sin(phase)*Math.cos(i*5)+.67*Math.sin(wind),
          c.y+7*(.5-fall)+.15*Math.sin(wind*1.7),c.z+3.2*Math.cos(i*13)+.42*Math.cos(wind))
        color.setW(i,Math.sin(fall*Math.PI))
      }
      flakes.needsUpdate=color.needsUpdate=true
    }
    for(const [geo,rain] of [[this.drops,true],[this.flakes,false]] as const){
      const visible=(rain?m.rain:m.snow)>.001
      geo.setDrawRange(0,visible?Infinity:0)
      if(!visible)continue
      const p=geo.getAttribute('position')
      for(let i=0;i<p.count;i+=rain?2:1){
        let x=-55+(i*19.719+t*(rain?2:.24)+Math.cos(i)*3+110)%110
        let y=26-(i*9.481+t*(rain?14:1.05+.34*Math.sin(i*13))+Math.sin(i)*3+26)%26
        let z=-60+(i*5.732+Math.cos(i)*2)%110
        if(!rain){
          const breeze=t*(.56+.17*Math.cos(i))+i*2.4
          x+=.72*Math.sin(breeze)+.27*Math.sin(t*.38+z*.2)
          z+=.42*Math.cos(breeze*.8)
          y+=.16*Math.sin(breeze*1.7)
        }
        const covered=y<9&&this.roofs.some(b=>x>=b.min.x&&x<=b.max.x&&z>=b.min.z&&z<=b.max.z&&y<b.max.y+.4)
        const altitude=covered?-10:y
        p.setXYZ(i,x,altitude,z)
        if(rain)p.setXYZ(i+1,x+.054,altitude-.37,z)
      }
      p.needsUpdate=true
    }
  }
  check(id:string,camera:T.PerspectiveCamera,frame:HTMLElement,canvas:HTMLElement){
    camera.updateMatrixWorld(true)
    const {center,w,h}=targets[id],ray=new T.Raycaster()
    const rect=frame.getBoundingClientRect(),view=canvas.getBoundingClientRect()
    let framed=0,clear=0
    for(const [dx,dy] of [[0,0],[-1,0],[1,0],[0,1],[0,-1],[-.65,.65],[.65,.65],[-.65,-.65],[.65,-.65]]){
      const p=center.clone().add(new V(dx*w,dy*h,0))
      if(id==='peaks'||id==='mistRain'){
        const a=-.17+dx*w/118
        p.copy(polar(a,ridge(a,2)-1.12+dy*h,118))
      }
      const clip=p.clone().project(camera)
      const x=view.left+(clip.x+1)*view.width/2,y=view.top+(1-clip.y)*view.height/2
      if(Math.abs(clip.z)>1||x<rect.left||x>rect.right||y<rect.top||y>rect.bottom)continue
      framed++
      const d=p.sub(camera.position)
      ray.far=d.length()-.015
      ray.set(camera.position,d.normalize())
      if(this.blockers.some(({box,mesh})=>ray.ray.intersectsBox(box)&&ray.intersectObject(mesh,false).length))continue
      if(id==='peaks'||id==='mistRain'){
        // Accept only samples that hit actual terrain, even at its uneven crest.
        ray.far=127
        if(!ray.intersectObjects(this.ridges,false).length)continue
      }else if(ray.intersectObjects(this.ridges,false).length)continue
      if(ray.intersectObject(this.book,true).length)continue
      clear++
    }
    return {framed,clear,ok:clear>=(['moon','sun'].includes(id)?7:5)}
  }
}
