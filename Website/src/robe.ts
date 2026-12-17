import * as T from 'three'

export const wardrobe=new Set(['clothes_rack_01','hanging_robe_01','hanging_robe_02','hanging_robe_03'])

export function rackModel(id:string,box:T.Box3){
  const group=new T.Group()
  box.getCenter(group.position)
  group.position.y=box.max.y-.15
  const wood=new T.MeshStandardMaterial({color:0xbd9065,roughness:.6})
  if(id==='clothes_rack_01'){
    function rail(x:number,y:number,length:number,r:number,horizontal=false){
      const beam=new T.Mesh(new T.CylinderGeometry(r,r,length,32),wood)
      beam.position.set(x,y,0)
      if(horizontal)beam.rotation.z=Math.PI/2
      group.add(beam)
    }
    for(const side of [-1,1]){
      const x=side*.752
      rail(x,-.646,1.54,.043)
      rail(x,.104,.065,.051)
      const foot=new T.Mesh(new T.BoxGeometry(.116,.09,.558),wood)
      foot.position.set(x,-1.46,0)
      group.add(foot)
    }
    rail(0,0,1.86,.043,true)
    rail(0,-1.29,1.72,.033,true)
    return group
  }

  // One continuous fabric surface, split along the original three picking zones.
  const panel=Number(id.slice(-1))-1
  const positions:number[]=[],indices:number[]=[],colors:number[]=[]
  const nx=48,ny=104
  const {sin,cos,PI}=Math
  const linen=new T.Color(0xdacba6),edge=new T.Color(0xb5976c)
  for(let j=0;j<=ny;j++){
    const angle=PI*T.MathUtils.clamp((j-42)/20,0,1)
    const t=Math.max(0,42-j,j-62)/42
    for(let i=0;i<=nx;i++){
      const u=(panel+i/nx)/3
      const phase=PI*(8*u+.12*sin(6*u)+.16*t*sin(11*u))
      const fold=.5+.5*cos(phase)
      const r=.049+.024*fold+t*(.032+.128*fold+.023*sin(13*u+t))
      const hem=.74+.32*u+.055*sin(5*u+angle)+.016*cos(phase)+.08*cos(angle)
      const x=(u-.5)*(.76+.32*t)+.087-.16*t+.032*t*sin(phase)
      positions.push(x,r*sin(angle)-t*hem,r*cos(angle))
      const color=(j===1||j===ny-1||u===0||u===1?edge:linen)
      const light=.76+.24*fold+.02*sin(57*u+t)
      colors.push(color.r*light,color.g*light,color.b*light)
      if(i&&j){
        const k=j*(nx+1)+i
        indices.push(k-nx-2,k-1,k,k-nx-2,k,k-nx-1)
      }
    }
  }
  const cloth=new T.BufferGeometry()
  cloth.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  cloth.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  cloth.setIndex(indices)
  cloth.computeVertexNormals()
  group.add(new T.Mesh(cloth,new T.MeshStandardMaterial({vertexColors:true,roughness:.95,side:T.DoubleSide})))
  return group
}
