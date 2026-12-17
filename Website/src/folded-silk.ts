import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

function brocade(color:string, layer:number){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=768
  const c=canvas.getContext('2d')!
  c.fillStyle=color;c.fillRect(0,0,1024,768)
  function oval(x:number,y:number,w:number,h:number,a:number,fill:string){
    c.beginPath();c.ellipse(x,y,w,h,a,0,2*Math.PI);c.fillStyle=fill;c.fill()
  }
  function flower(x:number,y:number,r:number){
    for(let j=layer===2?4:1;j>0;j--){
      const n=6+j*2, size=r*(j+1)/2
      for(let k=0;k<n;k++){
        const a=k*2*Math.PI/n+j
        oval(x+size*.54*Math.cos(a),y+size*.54*Math.sin(a),size*.54,size*.28,a,
          layer===2?(k%2?'#f3b79e':'#efac95'):'#fff1ce')
      }
    }
    oval(x,y,r*.23,r*.23,0,'#c69a57')
  }
  for(let i=0;i<5;i++)for(let j=0;j<4;j++){
    const x=i*235+40+(j%2)*93,y=j*210+50+35*Math.sin(i*4+j)
    c.save();c.translate(x,y);c.rotate(-.8+.42*(i%3))
    if(layer>0){
      c.strokeStyle='#797547';c.lineWidth=3;c.beginPath();c.moveTo(-96,18);c.quadraticCurveTo(0,-13,102,5);c.stroke()
      for(let k=-2;k<=2;k++){
        const sign=k%2?1:-1
        oval(k*36+9,20*sign+3,layer===1?44:28,9,sign*.77,'#8b8959')
      }
    }
    if(layer!==1)flower(0,0,layer===2?34:32)
    c.restore()
  }
  for(let y=0;y<768;y+=3){c.fillStyle='#77523312';c.fillRect(0,y,1024,1)}
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.wrapT=T.RepeatWrapping;map.anisotropy=8
  return new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.85})
}

type Point=[number,number,number]
export function foldedSilk(bounds:T.Box3){
  const stack=new T.Group()
  bounds.getCenter(stack.position);stack.position.y=bounds.min.y+.007
  function add(geometry:T.BufferGeometry,material:T.Material,layer=3){
    const m=new T.Mesh(geometry,material)
    m.userData.asset_id='folded_silk_0'+Math.min(layer+1,3)
    stack.add(m)
    return m
  }
  // Project the embroidery continuously around the soft front fold.
  const colors=['#6e7d87','#c1be91','#c87d68','#f6dfbb']
  colors.forEach((color,i)=>{
    const cloth=brocade(color,i)
    for(const flap of [false,true]){
      const geo=new RoundedBoxGeometry(flap ? .532:.55,.029,.327,8,.014)
      const {position:p,uv}=geo.attributes
      for(let k=0;k<p.count;k++){
        const x=p.getX(k),y=p.getY(k),z=p.getZ(k)
        uv.setXY(k,.5+x/.56,(.188-z+y+(flap ? .025:0))/.42)
        p.setY(k,y+.002*Math.cos(33*x+i)+.0015*Math.sin(29*z+i))
        p.setZ(k,z+.003*Math.sin(x*36+i))
      }
      const mesh=add(geo,cloth,i)
      mesh.position.set((flap?-.009:0)+.004*Math.sin(i*3),.015+i*.052+(flap ? .024:0),.004*Math.cos(i*4))
      mesh.rotation.y=[-.022,.024,-.012,.008][i]
    }
  })
  const sage=new T.MeshStandardMaterial({color:0x858e7b,side:T.DoubleSide})
  const trim=brocade('#909a85',4)
  const ivory=new T.MeshStandardMaterial({color:0xffebca,side:T.DoubleSide})
  function band(points:Point[],width:number,mat:T.Material,vertical=false){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    const pos:number[]=[],uv:number[]=[],idx:number[]=[]
    for(let i=0;i<=48;i++){
      const t=i/48,p=path.getPointAt(t),d=path.getTangentAt(t)
      const side=vertical?new T.Vector3(1,0,0):new T.Vector3(-d.z,0,d.x).normalize()
      for(let j=0;j<=4;j++){
        const q=p.clone().addScaledVector(side,width*(j/4-.5))
        if(!vertical)q.y+=.002*Math.sin(j*Math.PI/4)
        pos.push(q.x,q.y,q.z);uv.push(t,.066+j*.026)
        const n=i*5+j
        if(i&&j)idx.push(n-6,n-5,n,n-6,n,n-1)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(idx);g.computeVertexNormals()
    add(g,mat)
  }
  // Stand the inner collar up from the neckline.
  const neck=new T.CylinderGeometry(.104,.105,.033,48,1,true,Math.PI/2,Math.PI)
  const lining=add(neck,ivory)
  lining.scale.z=.31
  lining.position.set(0,.22,-.123)
  const collar:Point[][]=[
    [[-.105,.235,-.134],[-.094,.229,-.04],[-.038,.217,.071],[.004,.216,.149]],
    [[.108,.235,-.134],[.054,.231,-.036],[-.038,.224,.071],[-.078,.219,.15]]
  ]
  band([[-.108,.234,-.134],[0,.236,-.15],[.108,.234,-.134]],.046,trim)
  for(const line of collar){
    band(line,.057,ivory)
    band(line.map(([x,y,z]):Point=>[x,y+.0015,z]),.048,trim)
  }
  for(const s of [-1,1]){
    const x=-.038+s*.024
    band([[-.038,.233,.071],[x+s*.024,.257,.047],[x+s*.078,.238,.066],
      [x+s*.056,.229,.104],[-.038,.235,.071]],.02,sage)
    band([[x,.23,.072],[x-.005,.224,.143],[x-.01,.207,.18],
      [x-.018,.122,.185],[x-.031,.055-s*.028,.193]],.031,sage,true)
  }
  const knot=add(new T.SphereGeometry(.018,28,18),sage)
  knot.scale.set(1.28,.84,1);knot.position.set(-.038,.239,.071)
  return stack
}
