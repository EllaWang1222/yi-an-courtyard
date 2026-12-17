import * as T from 'three'

const tau=Math.PI*2
const material=(color:number,metalness=.1,roughness=.38)=>new T.MeshStandardMaterial({color,metalness,roughness})
const bronze=material(0x9e9586,.56,.34), trim=material(0xc0b4a2,.58,.28)
const dark=material(0x4e392c,.42,.5), gold=material(0xcaa25c,.72,.26)
const lacquer=material(0x542513,.12,.35), carving=material(0x894521,.15,.34)
const ivory=material(0xc5bdab,.05,.28), relief=material(0xd0c5af,.05,.36)
const jade=material(0xa2c7a7,.04,.22), pearl=material(0xebe1cf,.08,.23), blush=material(0xd79f99,.12,.28)
const mirror=new T.MeshStandardMaterial({color:0xacae9e,metalness:.61,roughness:.29})

function add(group:T.Group,geometry:T.BufferGeometry,finish:T.Material,x=0,y=0,z=0){
  const mesh=new T.Mesh(geometry,finish)
  mesh.position.set(x,y,z)
  group.add(mesh)
  return mesh
}
function ball(group:T.Group,x:number,y:number,z:number,sx:number,sy:number,sz:number,finish:T.Material){
  const piece=add(group,new T.SphereGeometry(1,20,12),finish,x,y,z)
  piece.scale.set(sx,sy,sz)
  return piece
}
function box(group:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,finish:T.Material){
  return add(group,new T.BoxGeometry(w,h,d),finish,x,y,z)
}
function line(group:T.Group,points:T.Vector3[],radius:number,finish:T.Material,closed=false){
  const curve=new T.CatmullRomCurve3(points,closed)
  return add(group,new T.TubeGeometry(curve,Math.max(12,points.length*2),radius,6,closed),finish)
}
function ring(group:T.Group,radius:number,y:number,width:number,finish:T.Material){
  const mesh=add(group,new T.TorusGeometry(radius,width,8,72),finish,0,y)
  mesh.rotation.x=Math.PI/2
}
function lathe(group:T.Group,profile:number[][],finish:T.Material,flutes=0){
  const geometry=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),96)
  if(flutes){
    const p=geometry.getAttribute('position')
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i)
      const ratio=1+.023*Math.cos(flutes*Math.atan2(z,x))
      p.setXYZ(i,x*ratio,p.getY(i),z*ratio)
    }
    geometry.computeVertexNormals()
  }
  return add(group,geometry,finish)
}
function curl(group:T.Group,point:(x:number,y:number)=>T.Vector3,scale:number,angle:number,finish:T.Material,width=.006){
  const points=Array.from({length:26},(_,i)=>{
    const t=i/25,theta=angle+6.1*t,r=scale*(1-.92*t)
    return point(r*Math.cos(theta),r*Math.sin(theta))
  })
  line(group,points,width,finish)
}

const purpleGlaze=material(0xaea9b2,.12,.24)
purpleGlaze.onBeforeCompile=shader=>{
  shader.vertexShader='varying float glazeHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n glazeHeight=position.y;')
  shader.fragmentShader='varying float glazeHeight;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float glazeCloud=sin(vViewPosition.x*1020.0)*sin(vViewPosition.y*880.0)*.018;
    diffuseColor.rgb=mix(vec3(.25,.23,.32),vec3(.46,.63,.59),smoothstep(.26,.49,glazeHeight))+glazeCloud;`)
}

function incenseBox(group:T.Group,style:number){
  const finish=[lacquer,ivory,purpleGlaze][style]
  const foot=style===2?carving:finish
  const domed=style!==0
  lathe(group,[[0,.025],[.27,.025],[.31,.039],[.31,.07],[0,.07]],foot)
  lathe(group,[[0,.05],[.29,.05],[.38,.074],[.44,.115],[.476,.18],[.483,.235],[.477,.244],[0,.244]],finish,style===1?27:0)
  lathe(group,[[0,.25],[.467,.25],[.481,.259],[.48,.313],[.46,.368],[.41,.406],[.32,.424],[.14,.432],[0,.433]].map(([r,y])=>[r,!domed&&y>.32?.347:y]),finish,style===1?27:0)
  ring(group,.475,.247,.005,style===1?dark:carving)
  if(style===0){
    ring(group,.468,.341,.009,dark)
    ring(group,.452,.349,.006,carving)
    for(let i=0;i<10;i++){
      const a=i*tau/10
      curl(group,(x,y)=>new T.Vector3(.27*Math.cos(a)+x,.351,.27*Math.sin(a)+y),.125,a,carving,.009)
      curl(group,(x,y)=>new T.Vector3(.12*Math.cos(a)+x,.353,.12*Math.sin(a)+y),.059,a,carving)
      for(const height of [.152,.298]){
        curl(group,(x,y)=>new T.Vector3(.478*Math.cos(a+x*2.09),height+y*.57,.478*Math.sin(a+x*2.09)),.096,a,carving)
      }
    }
  }
  if(style===1){
    ring(group,.255,.428,.004,relief)
    for(let i=0;i<8;i++){
      const a=i*tau/8
      const petal=ball(group,.137*Math.cos(a),.43,.137*Math.sin(a),.10,.009,.054,relief)
      petal.rotation.y=-a
    }
    ball(group,0,.437,0,.064,.013,.064,relief)
  }
}

function comb(group:T.Group){
  const arch=(x:number)=>.50*Math.sqrt(Math.max(0,1-(x/.50)**2))
  const spine=(x:number)=>.34*Math.sqrt(Math.max(0,1-(x/.50)**2))+.018
  const points=(height:(x:number)=>number)=>Array.from({length:65},(_,i)=>{
    const x=-.49+.98*i/64
    return new T.Vector3(x,.025,height(x)-.235)
  })
  line(group,points(arch),.012,bronze)
  line(group,points(spine),.019,bronze)
  for(let i=0;i<47;i++){
    const x=-.474+.948*i/46,h=spine(x)
    line(group,[new T.Vector3(x,.013,-.237),new T.Vector3(x-.002,.017,-.206),new T.Vector3(x,.025,h-.239)],.0054,trim)
  }
  for(let i=1;i<15;i++){
    const x=-.48+i*.064,center=(arch(x)+spine(x))/2-.235
    for(let j=0;j<4;j++){
      const angle=j*tau/4
      line(group,Array.from({length:16},(_,k)=>{
        const a=k*tau/16,r=.021*(1-.22*Math.cos(a))
        return new T.Vector3(x+.026*Math.cos(angle)+r*Math.cos(a),.031,center+.036*Math.sin(angle)+r*Math.sin(a)*.76)
      }),.005,bronze,true)
    }
    ball(group,x,.033,center,.010,.012,.013,trim)
  }
}

function hairpin(group:T.Group){
  for(const offset of [-.071,.105]){
    const flower=new T.Group()
    flower.position.z=offset
    flower.rotation.y=offset>0?.09:-.08
    group.add(flower)
    line(flower,[new T.Vector3(-.45,.016,-.06),new T.Vector3(-.12,.025,-.022),new T.Vector3(.26,.031,.013)],.009,gold)
    ball(flower,-.45,.018,-.06,.019,.016,.019,gold)
    for(let i=0;i<5;i++){
      const a=i*tau/5
      const petal=ball(flower,.28+.077*Math.cos(a),.031,.012+.075*Math.sin(a),.083,.025,.054,jade)
      petal.rotation.y=-a
      ball(flower,.28+.027*Math.cos(a),.065,.012+.026*Math.sin(a),.011,.011,.011,gold)
    }
    ball(flower,.28,.069,.012,.016,.015,.016,pearl)
    curl(flower,(x,z)=>new T.Vector3(.424+x,.036,.045+z),.04,-2.8,gold,.005)
    ball(flower,.465,.04,.069,.022,.023,.022,pearl)
    for(let i=0;i<5;i++){
      const z=.098+i*.032
      ringBead(flower,.264-i*.029,z,i)
    }
  }
}
function ringBead(group:T.Group,x:number,z:number,i:number){
  const link=add(group,new T.TorusGeometry(.014,.004,7,16),gold,x,.013,z)
  link.rotation.x=Math.PI/2
  const scale=i===4?.028:.013
  ball(group,x-.015,.026,z+.012,scale*.72,scale*.61,scale,i===4?jade:i===3?blush:pearl)
}

function engraving(group:T.Group,cx:number,y:number,z:number,w:number){
  for(const dir of [-1,1]){
    curl(group,(x,t)=>new T.Vector3(cx+dir*(w*.24+x),y+t,z),w*.19,0,trim,w*.013)
    curl(group,(x,t)=>new T.Vector3(cx+dir*(w*.37+x),y+t*.75,z),w*.08,2,trim,w*.009)
  }
  for(let i=0;i<8;i++){
    const a=i*tau/8
    const petal=ball(group,cx+w*.076*Math.cos(a),y+w*.068*Math.sin(a),z,w*.063,w*.026,w*.015,trim)
    petal.rotation.z=a
  }
}
function drawer(group:T.Group,y:number,z:number,h:number){
  box(group,0,y,z,.90,h,.051,bronze)
  for(const side of [-1,1]){
    box(group,0,y+side*(h/2-.016),z+.029,.86,.010,.013,trim)
    box(group,side*.423,y,z+.029,.010,h*.86,.013,trim)
    engraving(group,side*.215,y,z+.032,.375)
  }
  ball(group,0,y,z+.055,.042,.038,.035,trim)
}
function mirrorBox(group:T.Group){
  box(group,0,.038,0,1,.070,.61,bronze)
  box(group,0,.302,-.018,.88,.504,.51,dark)
  for(let i=0;i<3;i++)drawer(group,.153+i*.183,.264+i*.016,.153)
  box(group,0,.57,.01,.90,.041,.55,bronze)
  box(group,0,.625,-.263,.91,.12,.034,bronze)
  const liner=material(0x9c7450,.06,.55)
  box(group,0,.599,.016,.81,.018,.47,liner)
  for(const x of [-.24,.21]){
    box(group,x,.635,-.034,.235,.07,.27,gold)
    for(let i=0;i<8;i++)box(group,x-.097+i*.027,.670,-.034,.008,.006,.254,trim)
  }
  for(const side of [-1,1]){
    box(group,side*.446,.626,.013,.03,.12,.55,bronze)
    ball(group,side*.461,.42,0,.021,.048,.034,trim)
  }
  const handle=[[-.456,.45],[-.456,.84],[-.444,.98],[-.38,1.025],[-.24,1.033],[-.10,1.058],[0,1.074],[.10,1.058],[.24,1.033],[.38,1.025],[.444,.98],[.456,.84],[.456,.45]]
  line(group,handle.map(([x,y])=>new T.Vector3(x,y,-.018)),.023,bronze)
  line(group,handle.map(([x,y])=>new T.Vector3(x,y,.003)),.009,trim)
  engraving(group,0,1.057,.012,.18)
}
function vanityMirror(group:T.Group){
  for(const x of [-.42,.42])for(const z of [-.15,.16])ball(group,x,.057,z,.069,.057,.065,bronze)
  box(group,0,.097,0,1,.064,.43,bronze)
  box(group,0,.23,0,.85,.225,.30,dark)
  drawer(group,.229,.147,.213)
  const contour=(i:number,size:number,z:number)=>{
    const a=i*tau/96,r=1+.025*Math.cos(8*a)+.013*Math.sin(4*a)
    return new T.Vector3(.385*Math.cos(a)*r*size,.766+.447*Math.sin(a)*r*size,z)
  }
  const shape=new T.Shape()
  for(let i=0;i<=96;i++){
    const p=contour(i,1,0)
    if(i===0)shape.moveTo(p.x,p.y)
    else shape.lineTo(p.x,p.y)
  }
  add(group,new T.ExtrudeGeometry(shape,{depth:.012,bevelEnabled:true,bevelSize:.012,bevelThickness:.008,bevelSegments:3}),mirror,0,0,-.013)
  for(const [size,width,finish] of [[1,.025,bronze],[.945,.008,trim],[1.071,.011,trim]] as const){
    line(group,Array.from({length:96},(_,i)=>contour(i,size,.016)),width,finish,true)
  }
  for(let i=0;i<24;i++){
    const p=contour(i*4,1.015,.035)
    curl(group,(x,y)=>new T.Vector3(p.x+x,p.y+y,p.z),.019,i*.27,trim,.0036)
  }
  for(const dir of [-1,1]){
    line(group,[[.395,.12],[.393,.34],[.423,.46],[.471,.62],[.468,.794]].map(([x,y])=>new T.Vector3(x*dir,y,-.012)),.028,bronze)
    ball(group,dir*.44,.788,.009,.049,.046,.049,trim)
    engraving(group,dir*.29,.353,.027,.23)
  }
}

export function vanityModel(id:string,bounds:T.Box3){
  const group=new T.Group()
  const center=bounds.getCenter(new T.Vector3()), width=bounds.max.x-bounds.min.x
  group.position.set(center.x,bounds.min.y,center.z)
  group.scale.setScalar(width)
  switch(id){
    case 'powder_01': incenseBox(group,0);break
    case 'scent_01': incenseBox(group,1);break
    case 'huadian_01': incenseBox(group,2);break
    case 'comb_01': case 'comb_02': comb(group);group.scale.z*=.91;break
    case 'hairpins_01': hairpin(group);break
    case 'bronze_mirror_02': vanityMirror(group);break
    case 'lidded_box_09': case 'lidded_box_10':
      mirrorBox(group)
      group.scale.y*=.84
      break
  }
  return group
}
