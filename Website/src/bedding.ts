import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

function pattern(porcelain:boolean){
  const canvas=document.createElement('canvas')
  canvas.width=1536;canvas.height=1024
  const c=canvas.getContext('2d')!
  c.fillStyle=porcelain?'#b79562':'#a66a43'
  c.fillRect(0,0,1536,1024)
  c.strokeStyle=porcelain?'#edd7ae':'#f5d69c'
  c.lineWidth=3
  if(porcelain){
    for(let x=0;x<=1536;x+=192)for(let y=0;y<=1024;y+=192){
      c.beginPath();c.arc(x,y,96,0,Math.PI*2);c.stroke()
      for(const sign of [-1,1])for(let j=-3;j<=3;j++){
        c.beginPath();c.moveTo(x-96,y-sign*96+j*6);c.lineTo(x+96,y+sign*96+j*6);c.stroke()
      }
    }
    c.lineWidth=22;c.strokeRect(22,22,1492,980)
  }else{
    for(let j=0;j<7;j++)for(let i=0;i<9;i++){
      c.save();c.translate(i*192+j%2*96,j*170)
      c.scale(j%2?.65:1,j%2?.65:1)
      for(let k=0;k<8;k++){
        c.rotate(Math.PI/4)
        for(const r of [22,15,8]){
          c.beginPath();c.ellipse(43,0,r*1.35,r,0,0,Math.PI*2);c.stroke()
        }
      }
      c.restore()
    }
    for(const x of [0,1356]){
      c.fillStyle='#f5deb2';c.fillRect(x,0,180,1024)
      const b=x===0?100:x
      c.fillStyle='#666553';c.fillRect(b,0,80,1024)
      for(let y=0;y<1024;y+=64){
        c.beginPath();c.arc(b+40,y,27,0,Math.PI*2);c.stroke()
        c.beginPath();c.arc(b+40,y,10,0,Math.PI*2);c.stroke()
      }
    }
  }
  let seed=173
  for(let i=0;i<85000;i++){
    seed=seed*16807%2147483647
    c.fillStyle=i%2?'#54351d22':'#fffbe832'
    c.fillRect(seed%1536,(seed>>11)%1024,porcelain?3:1,2)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  return map
}

export function bedding(id:string,box:T.Box3){
  const g=new T.Group()
  box.getCenter(g.position);g.position.y=box.min.y
  const pillow=id.startsWith('pillow')
  const fabric=new T.MeshStandardMaterial({map:pattern(pillow),roughness:pillow?.26:.88})
  function layer(w:number,h:number,d:number,y:number,color:string,print=false){
    const geo=new RoundedBoxGeometry(w,h,d,8,Math.min(h*.49,.082))
    const p=geo.attributes.position
    for(let i=0;i<p.count;i++){
      let x=p.getX(i),z=p.getZ(i),v=p.getY(i)
      const a=x*2/w,b=z*2/d
      if(print)geo.attributes.uv.setXY(i,pillow?.5+b*.5:.5+a*.5,pillow?.5+a*.5:.5+b*.5)
      if(pillow){
        x*=1-.13*Math.pow(1-b*b,3)-.12*b**6
        v+=.03*b*b+.006*a*a
      }else v+=.0025*Math.sin(z*21+x*3)+.002*Math.cos(x*19+z*4)
      p.setXYZ(i,x,v,z)
    }
    geo.computeVertexNormals()
    const mesh=new T.Mesh(geo,print?fabric:new T.MeshStandardMaterial({color,roughness:pillow?.32:.9}))
    mesh.position.y=y;g.add(mesh)
  }
  if(pillow){
    layer(.36,.167,.51,.083,'#cebb94')
    layer(.368,.021,.52,.165,'',true)
  }else{
    layer(1.91,.044,1.18,.022,'#bc804e')
    layer(1.905,.049,1.17,.067,'#f7dfb3')
    layer(1.897,.048,1.16,.112,'',true)
    for(const side of [-1,1]){
      const seam=new T.Mesh(new T.CylinderGeometry(.006,.006,1.84,12),new T.MeshStandardMaterial({color:0xf5deb2}))
      seam.rotation.z=Math.PI/2;seam.position.set(0,.11,side*.58);g.add(seam)
    }
  }
  return g
}
