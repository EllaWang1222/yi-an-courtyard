import type { Locations, Vec } from './data'

export class Footing {
  constructor(private readonly grid: Locations['navigation']) {}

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
