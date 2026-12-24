import type { Locations, Vec } from './data'

export class Footing {
  constructor(private readonly grid: Locations['navigation'],rooms:Locations['rooms']) {
    // Some rays sampled the lawn under a raised floor. Keep the stair heights
    // outside the platform and the varying elevation of the arched bridge.
    const {origin,spacing,width,heights}=grid
    const floor=heights.slice()
    for(const room of Object.values(rooms)){
      if(room.room_id==='waterside_bridge_01')continue
      for(const [lo,hi] of room.zones){
        for(let j=Math.ceil((lo[1]-origin[1])/spacing);j<=(hi[1]-origin[1])/spacing;j++)
          for(let i=Math.ceil((lo[0]-origin[0])/spacing);i<=(hi[0]-origin[0])/spacing;i++){
            const k=j*width+i,h=heights[k]
            if(h!==null && h<hi[2]-.265)floor[k]=hi[2]
          }
      }
    }
    this.grid={...grid,heights:floor}
  }

  private address(x: number, y: number) {
    const { origin, spacing, width, depth } = this.grid
    const column = Math.round((x-origin[0])/spacing)
    const row = Math.round((y-origin[1])/spacing)
    return column >= 0 && column < width && row >= 0 && row < depth ? row*width+column : -1
  }

  water(x: number,y: number) {
    const address = this.address(x,y)
    return address >= 0 && this.grid.water[address] === 1
  }

  height(x: number, y: number, from?: number) {
    const {origin, spacing, width, depth, heights, blocked} = this.grid
    const address = this.address(x,y)
    if (address < 0 || heights[address]===null) return null
    // Keep the walk camera clear of the straightened pond wall and its plinth.
    if(y>=-15.15 && y<=1.1 && Math.abs(x+7.68)<.31)return null
    // The round stools sit diagonally between the desk and vanity. Only
    // replace their overlapping grid corners inside the clear furniture gap.
    if(Math.abs(x-14.599)<.24 && Math.abs(y-5.007)<.48)return null
    if(x>2.25 && x<4.02 && y>13.34 && y<14.43){
      if(Math.hypot(x-3.53,y-13.48)<.432 || Math.hypot(x-2.71,y-14.23)<.432)return null
    }else if(blocked[address])return null
    const nearest = heights[address] as number
    if (from!==undefined && Math.abs(nearest-from)>.265) return null

    const cx=(x-origin[0])/spacing
    const cy=(y-origin[1])/spacing
    const ix=Math.floor(cx)
    const iy=Math.floor(cy)
    let total=0, weighted=0
    for (let dy=0;dy<=1;dy++) for (let dx=0;dx<=1;dx++) {
      const col=ix+dx, row=iy+dy
      if (col<0 || row<0 || col>=width || row>=depth) continue
      const index=row*width+col
      const height=heights[index]
      if (height===null || blocked[index] || Math.abs(height-nearest)>.22) continue
      const weight=(1-Math.abs(cx-col))*(1-Math.abs(cy-row))
      weighted+=height*weight
      total+=weight
    }
    const height = total>.0001 ? weighted/total : nearest
    return from===undefined || Math.abs(height-from)<=.265 ? height : null
  }

  // Search only connected floor cells. Every shortcut is swept at walking
  // resolution, including the transitions from off-grid player positions.
  route(start:Vec,goal:Vec,score:(p:Vec)=>number){
    const {origin,spacing,width,heights}=this.grid
    const first=this.address(start[0],start[1])
    if(first<0)return []
    const cells=new Int32Array(heights.length)
    const parent=new Int32Array(heights.length).fill(-1)
    const pos=(k:number):Vec=>{
      if(k===first)return start
      const x=origin[0]+k%width*spacing,y=origin[1]+Math.floor(k/width)*spacing
      return [x,y,this.height(x,y)!]
    }
    const clear=(a:Vec,b:Vec)=>{
      const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.035)
      let z=a[2]
      for(let i=1;i<=n;i++){
        const x=a[0]+(b[0]-a[0])*i/n,y=a[1]+(b[1]-a[1])*i/n
        const h=this.height(x,y,z)
        if(h===null)return false
        // Leave a margin around corners so that a different animation
        // frame rate cannot sample a blocked cell between the probes.
        if(n>7 && (this.height(x-.035,y,h)===null || this.height(x+.035,y,h)===null ||
          this.height(x,y-.035,h)===null || this.height(x,y+.035,h)===null))return false
        z=h
      }
      return true
    }
    let end=-1,best=Infinity,count=1
    cells[0]=parent[first]=first
    for(let at=0;at<count;at++){
      const k=cells[at],p=pos(k)
      if(Math.abs(p[0]-goal[0])<5 && Math.abs(p[1]-goal[1])<5){
        const s=score(p)
        if(s<best){best=s;end=k}
      }
      for(const i of [k-width,k+width,k-1,k+1]){
        if(parent[i]!==-1 || Math.abs(i%width-k%width)>1)continue
        const q=pos(i)
        if(q[2]===null||Math.abs(q[2]-p[2])>.265||k===first&&!clear(p,q))continue
        cells[count++]=i
        parent[i]=k
      }
    }
    if(end<0)return []
    const path=[pos(end)]
    for(let i=end;i!==first;) {
      let next=parent[i]
      while(next!==first && clear(pos(i),pos(parent[next])))next=parent[next]
      if(!clear(pos(i),pos(next)))return []
      path.push(pos(next))
      i=next
    }
    return path.reverse()
  }

  nearest(focus: Vec, radius=2) {
    const [x,y,z]=focus
    let best: Vec | undefined
    let bestScore = Infinity
    const step=this.grid.spacing
    const cells=Math.ceil(radius/step)
    for(let iy=-cells;iy<=cells;iy++) for(let ix=-cells;ix<=cells;ix++) {
      const px=x+ix*step, py=y+iy*step
      const height=this.height(px,py)
      if(height===null)continue
      const score=Math.hypot(ix*step,iy*step)+Math.abs(height-z)*3
      if(score>=bestScore)continue
      best=[px,py,height]
      bestScore=score
    }
    return best
  }
}
